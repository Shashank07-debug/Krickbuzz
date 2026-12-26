package com.krikbuzz.krikbuzz_live_backend.controller;

import java.util.*;

import com.krikbuzz.krikbuzz_live_backend.error.BadRequestException;
import com.krikbuzz.krikbuzz_live_backend.error.NotFoundException;
import com.krikbuzz.krikbuzz_live_backend.security.CurrentUser;
import com.krikbuzz.krikbuzz_live_backend.websocket.BallSocketHandler;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/matches/{id}")
public class FavouriteController {

    record Vote(Long playerId) {
    }

    record Row(int rank, long playerId, String name, String team, long votes) {
    }

    private final JdbcTemplate jdbc;
    private final BallSocketHandler socket;

    public FavouriteController(JdbcTemplate jdbc, BallSocketHandler socket) {
        this.jdbc = jdbc;
        this.socket = socket;
    }

    /** One vote per fan per match. Voting again changes it. */
    @PostMapping("/favourite")
    public Map<String, Object> vote(@PathVariable String id, @RequestBody Vote body) {
        long userId = CurrentUser.requireId();
        requireMatch(id);
        if (body.playerId() == null) throw new BadRequestException("playerId is required");
        Long valid = jdbc.queryForObject("""
                select count(*) from players p join matches m on p.team in (m.team_a, m.team_b)
                where m.id = ? and p.id = ? and p.in_xi""", Long.class, id, body.playerId());
        if (valid == 0) throw new BadRequestException("That player is not playing in this match");

        jdbc.update("""
                insert into favourite_votes (user_id, match_id, player_id) values (?, ?, ?)
                on conflict (user_id, match_id)
                do update set player_id = excluded.player_id, updated_at = now()""",
                userId, id, body.playerId());

        List<Row> rows = rows(id);
        socket.broadcast(id, Map.of("type", "favourites", "matchId", id, "rows", rows));
        return Map.of("playerId", body.playerId(), "leaderboard", rows);
    }

    @GetMapping("/favourite")
    public Map<String, Long> mine(@PathVariable String id) {
        long userId = CurrentUser.requireId();
        requireMatch(id);
        List<Long> found = jdbc.queryForList(
                "select player_id from favourite_votes where user_id = ? and match_id = ?",
                Long.class, userId, id);
        return Collections.singletonMap("playerId", found.isEmpty() ? null : found.get(0));
    }

    @GetMapping("/favourites")
    public Map<String, List<Row>> leaderboard(@PathVariable String id) {
        requireMatch(id);
        return Map.of("leaderboard", rows(id));
    }

    private List<Row> rows(String matchId) {
        return jdbc.query("""
                select p.id, p.name, p.team, count(*) as votes
                from favourite_votes v join players p on p.id = v.player_id
                where v.match_id = ?
                group by p.id, p.name, p.team
                order by votes desc, p.name
                limit 20""",
                (rs, i) -> new Row(i + 1, rs.getLong("id"), rs.getString("name"),
                        rs.getString("team"), rs.getLong("votes")),
                matchId);
    }

    private void requireMatch(String id) {
        Long n = jdbc.queryForObject("select count(*) from matches where id = ?", Long.class, id);
        if (n == 0) throw new NotFoundException("Unknown match");
    }
}