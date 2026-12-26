package com.krikbuzz.krikbuzz_live_backend.controller;

import java.util.*;

import com.krikbuzz.krikbuzz_live_backend.entity.*;
import com.krikbuzz.krikbuzz_live_backend.error.NotFoundException;
import com.krikbuzz.krikbuzz_live_backend.repository.*;
import com.krikbuzz.krikbuzz_live_backend.service.ScorecardCalculator;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class MatchInfoController {

    record PlayerView(Long id, String name, String role, int battingOrder) {
    }

    record TeamView(String name, String code, List<PlayerView> players) {
    }

    record Innings(int innings, String battingTeam, String bowlingTeam,
                   ScorecardCalculator.Card card, List<String> yetToBat) {
    }

    record BattingStats(long balls, long runs, long fours, long sixes, long dismissals, double strikeRate) {
    }

    record BowlingStats(String overs, long runs, long wickets, double economy) {
    }

    record PlayerCard(Long id, String name, String team, String teamCode, String role, boolean inXi,
                      String statsSource, BattingStats batting, BowlingStats bowling, long favouriteVotes) {
    }

    private final MatchRepository matches;
    private final PlayerRepository players;
    private final BallRepository balls;
    private final JdbcTemplate jdbc;

    public MatchInfoController(MatchRepository matches, PlayerRepository players,
                               BallRepository balls, JdbcTemplate jdbc) {
        this.matches = matches;
        this.players = players;
        this.balls = balls;
        this.jdbc = jdbc;
    }

    @GetMapping("/matches/{id}/lineups")
    public Map<String, List<TeamView>> lineups(@PathVariable String id) {
        Match m = match(id);
        return Map.of("teams", List.of(team(m.getTeamA()), team(m.getTeamB())));
    }

    @GetMapping("/matches/{id}/scorecard")
    public Map<String, List<Innings>> scorecard(@PathVariable String id) {
        Match m = match(id);
        List<Innings> result = new ArrayList<>();
        for (int n = 1; n <= 2; n++) {
            List<Ball> list = balls.findByMatchIdAndCycleAndInningsOrderBySeqAsc(id, m.getCurrentCycle(), n);
            if (list.isEmpty()) continue;
            String batting = n == 1 ? m.getTeamA() : m.getTeamB();
            String bowling = n == 1 ? m.getTeamB() : m.getTeamA();
            var card = ScorecardCalculator.of(list);
            Set<String> batted = new HashSet<>();
            card.batting().forEach(x -> batted.add(x.name()));
            List<String> yet = players.findByTeamOrderByIdAsc(batting).stream()
                    .map(Player::getName).filter(p -> !batted.contains(p)).toList();
            result.add(new Innings(n, batting, bowling, card, yet));
        }
        return Map.of("innings", result);
    }

    @GetMapping("/players/{playerId}")
    public PlayerCard player(@PathVariable long playerId) {
        Player p = players.findById(playerId)
                .orElseThrow(() -> new NotFoundException("Unknown player"));
        String name = p.getName();

        var bat = jdbc.queryForMap("""
                select count(*) filter (where extra_type is distinct from 'WIDE') as balls,
                       coalesce(sum(runs_bat), 0) as runs,
                       count(*) filter (where runs_bat = 4) as fours,
                       count(*) filter (where runs_bat = 6) as sixes
                from balls where batter = ?""", name);
        long out = jdbc.queryForObject("select count(*) from balls where dismissed = ?", Long.class, name);
        var bowl = jdbc.queryForMap("""
                select count(*) filter (where legal) as balls,
                       coalesce(sum(runs_bat + case when extra_type in ('WIDE', 'NO_BALL')
                                                    then extras else 0 end), 0) as runs,
                       count(*) filter (where is_wicket and wicket_type <> 'RUN_OUT') as wickets
                from balls where bowler = ?""", name);
        long votes = jdbc.queryForObject("select count(*) from favourite_votes where player_id = ?",
                Long.class, playerId);
        String code = jdbc.queryForObject("select code from teams where name = ?", String.class, p.getTeam());

        long faced = num(bat, "balls"), runs = num(bat, "runs");
        long bowled = num(bowl, "balls"), conceded = num(bowl, "runs");
        return new PlayerCard(p.getId(), name, p.getTeam(), code, p.getRole().name(), p.isInXi(), "simulated",
                new BattingStats(faced, runs, num(bat, "fours"), num(bat, "sixes"), out,
                        ScorecardCalculator.ratio(runs * 100.0, faced)),
                new BowlingStats(bowled / 6 + "." + bowled % 6, conceded, num(bowl, "wickets"),
                        ScorecardCalculator.ratio(conceded * 6.0, bowled)),
                votes);
    }

    private Match match(String id) {
        return matches.findById(id).orElseThrow(() -> new NotFoundException("Unknown match"));
    }

    private TeamView team(String name) {
        String code = jdbc.queryForObject("select code from teams where name = ?", String.class, name);
        List<PlayerView> list = new ArrayList<>();
        for (Player p : players.findByTeamOrderByIdAsc(name)) {
            list.add(new PlayerView(p.getId(), p.getName(), p.getRole().name(), list.size() + 1));
        }
        return new TeamView(name, code, list);
    }

    private static long num(Map<String, Object> row, String key) {
        return ((Number) row.get(key)).longValue();
    }
}
