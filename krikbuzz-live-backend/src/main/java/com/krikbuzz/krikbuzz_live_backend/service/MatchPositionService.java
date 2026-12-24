package com.krikbuzz.krikbuzz_live_backend.service;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import com.krikbuzz.krikbuzz_live_backend.config.AppProperties;
import com.krikbuzz.krikbuzz_live_backend.entity.*;
import com.krikbuzz.krikbuzz_live_backend.enums.PlayerRole;
import com.krikbuzz.krikbuzz_live_backend.repository.*;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.Delivery;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.OverIndex;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.*;
import org.springframework.stereotype.Service;

@Service
public class MatchPositionService {

    public record Positions(String striker, String nonStriker, String bowler, int nextInnings, int nextOver) {
    }

    private record Cached(long seq, Positions positions) {
    }

    private final Map<String, Cached> cache = new ConcurrentHashMap<>();
    private final BallRepository balls;
    private final PlayerRepository players;
    private final AppProperties props;

    public MatchPositionService(BallRepository balls, PlayerRepository players, AppProperties props) {
        this.balls = balls;
        this.players = players;
        this.props = props;
    }

    public Positions of(Match match) {
        Cached hit = cache.get(match.getId());
        if (hit != null && hit.seq() == match.getLastSeq()) return hit.positions();
        Positions fresh = compute(match);
        cache.put(match.getId(), new Cached(match.getLastSeq(), fresh));
        return fresh;
    }

    private Positions compute(Match match) {
        int overs = props.simulator().oversPerInnings();
        var next = OverIndex.positionOf(match.getCurrentOverIndex() + 1, overs);
        Roster roster = roster(match);

        Ball last = balls.findTopByMatchIdOrderBySeqDesc(match.getId()).orElse(null);
        SimState s;
        if (last == null) {
            s = SimState.start(Math.max(1, match.getCurrentCycle()), 1, roster);
        } else {
            s = SimState.start(last.getCycle(), last.getInnings(), roster);
            for (Ball b : balls.findByMatchIdAndCycleAndInningsOrderBySeqAsc(
                    match.getId(), last.getCycle(), last.getInnings())) {
                boolean striker = !s.nonStriker().equals(b.getDismissed());
                Delivery d = new Delivery(b.getRunsBat(), b.getExtras(), b.isLegal(),
                        b.getExtraType(), b.getWicketType(), striker);
                s = s.apply(d, roster, overs).next();
            }
        }
        return new Positions(s.striker(), s.nonStriker(), s.bowler(), next.innings(), next.over());
    }

    private Roster roster(Match m) {
        List<Player> a = players.findByTeamOrderByIdAsc(m.getTeamA());
        List<Player> b = players.findByTeamOrderByIdAsc(m.getTeamB());
        return new Roster(names(a), bowlers(a), names(b), bowlers(b));
    }

    private static List<String> names(List<Player> team) {
        return team.stream().map(Player::getName).toList();
    }

    private static List<String> bowlers(List<Player> team) {
        return team.stream()
                .filter(p -> p.getRole() == PlayerRole.BOWLER || p.getRole() == PlayerRole.ALL_ROUNDER)
                .map(Player::getName).toList();
    }
}