package com.krikbuzz.krikbuzz_live_backend.controller;

import com.krikbuzz.krikbuzz_live_backend.entity.Ball;
import com.krikbuzz.krikbuzz_live_backend.entity.Match;
import com.krikbuzz.krikbuzz_live_backend.entity.ScoreSnapshot;
import com.krikbuzz.krikbuzz_live_backend.enums.ExtraType;
import com.krikbuzz.krikbuzz_live_backend.enums.MatchStatus;
import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;
import com.krikbuzz.krikbuzz_live_backend.repository.BallRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.MatchRepository;
import com.krikbuzz.krikbuzz_live_backend.service.MatchPositionService;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/matches")
public class MatchController {

    public record Score(int runs, int wickets, String overs, double runRate) {
        static Score of(ScoreSnapshot s) {
            int legal = s == null ? 0 : s.getLegalBalls();
            int runs = s == null ? 0 : s.getRuns();
            int wickets = s == null ? 0 : s.getWickets();
            double rate = legal == 0 ? 0 : Math.round(runs * 600.0 / legal) / 100.0;
            return new Score(runs, wickets, legal / 6 + "." + legal % 6, rate);
        }
    }
    public record Batters(String striker, String nonStriker) {
    }

    public record OverRef(int innings, int over) {
    }

    public record MatchView(String id, String teamA, String teamB, MatchStatus status,
                     int innings, int over, long lastSeq, Score score,
                     Batters batters, String bowler, OverRef nextPredictableOver) {
    }

    public record BallView(String type, long seq, int innings, int over, int ballInOver, boolean legal,
                    int runsBat, int extras, ExtraType extraType, boolean wicket, WicketType wicketType,
                    String dismissed, String batter, String nonStriker, String bowler,
                    String commentary, Score score) {
        public static BallView of(Ball b) {
            return new BallView("ball", b.getSeq(), b.getInnings(), b.getOverNo(), b.getBallInOver(),
                    b.isLegal(), b.getRunsBat(), b.getExtras(), b.getExtraType(), b.isWicket(),
                    b.getWicketType(), b.getDismissed(), b.getBatter(), b.getNonStriker(),
                    b.getBowler(), b.getCommentary(), Score.of(b.getScoreAfter()));
        }
    }

    private final MatchRepository matches;
    private final BallRepository balls;
    private final MatchPositionService positions;

    public MatchController(MatchRepository matches, BallRepository balls, MatchPositionService positions) {
        this.matches = matches;
        this.balls = balls;
        this.positions = positions;
    }

    @GetMapping
    public Map<String, List<MatchView>> list() {
        return Map.of("matches", matches.findAll().stream().map(this::view).toList());
    }

    @GetMapping("/{id}")
    public ResponseEntity<MatchView> get(@PathVariable String id) {
        return ResponseEntity.of(matches.findById(id).map(this::view));
    }

    @GetMapping("/{id}/balls")
    public ResponseEntity<Map<String, List<BallView>>> balls(@PathVariable String id,
                                                             @RequestParam(defaultValue = "0") long since) {
        if (!matches.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        List<BallView> result = balls
                .findByMatchIdAndSeqGreaterThanOrderBySeqAsc(id, since, Pageable.unpaged())
                .stream().map(BallView::of).toList();
        return ResponseEntity.ok(Map.of("balls", result));
    }

    private MatchView view(Match m) {
        Ball last = balls.findTopByMatchIdOrderBySeqDesc(m.getId()).orElse(null);
        var p = positions.of(m);
        return new MatchView(m.getId(), m.getTeamA(), m.getTeamB(), m.getStatus(),
                m.getCurrentInnings(), m.getCurrentOver(), m.getLastSeq(),
                Score.of(last == null ? null : last.getScoreAfter()),
                new Batters(p.striker(), p.nonStriker()), p.bowler(),
                new OverRef(p.nextInnings(), p.nextOver()));
    }
}