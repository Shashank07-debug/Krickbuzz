package com.krikbuzz.krikbuzz_live_backend.controller;

import java.util.*;
import java.util.function.*;
import java.util.stream.Collectors;

import com.krikbuzz.krikbuzz_live_backend.ai.LlmClient;
import com.krikbuzz.krikbuzz_live_backend.entity.*;
import com.krikbuzz.krikbuzz_live_backend.enums.*;
import com.krikbuzz.krikbuzz_live_backend.repository.*;
import org.springframework.web.bind.annotation.*;

@RestController
public class AskController {

    record Question(String question) {
    }

    private static final String REFUSE = "I can't answer that from this match's data.";

    private final MatchRepository matches;
    private final BallRepository balls;
    private final LlmClient llm;

    public AskController(MatchRepository matches, BallRepository balls, LlmClient llm) {
        this.matches = matches;
        this.balls = balls;
        this.llm = llm;
    }

    @PostMapping("/api/matches/{id}/ask")
    public Map<String, String> ask(@PathVariable String id, @RequestBody Question body) {
        String q = body.question() == null ? "" : body.question().toLowerCase().trim();
        Match m = matches.findById(id).orElse(null);
        if (m == null || q.isEmpty() || q.length() > 200
                || q.matches(".*\\b(will|predict|win|last match)\\b.*")) {
            return Map.of("answer", REFUSE);
        }
        List<Ball> list = balls.findByMatchIdAndCycleAndInningsOrderBySeqAsc(
                id, m.getCurrentCycle(), m.getCurrentInnings());
        if (list.isEmpty()) return Map.of("answer", "No balls have been bowled yet.");
        return Map.of("answer", answer(q, list));
    }

    private String answer(String q, List<Ball> list) {
        for (Ball b : list) {
            for (String name : List.of(b.getBatter(), b.getBowler())) {
                if (mentions(q, name)) return player(name, list);
            }
        }
        String intent = intent(q);
        if (intent.equals("NONE")) {
            intent = llm.ask("Classify the cricket question. Reply with one word: TOP_SCORER, TOP_WICKETS, "
                            + "SCORE, FOURS, SIXES or NONE. Use NONE if unsure.", q)
                    .map(s -> s.trim().toUpperCase()).orElse("NONE");
        }
        return switch (intent) {
            case "TOP_SCORER" -> top(list, Ball::getBatter, Ball::getRunsBat, "Top scorer", "runs");
            case "TOP_WICKETS" -> top(list, Ball::getBowler, b -> credited(b) ? 1 : 0, "Most wickets", "wickets");
            case "SCORE" -> score(list);
            case "FOURS" -> "Fours this innings: " + list.stream().filter(b -> b.getRunsBat() == 4).count() + ".";
            case "SIXES" -> "Sixes this innings: " + list.stream().filter(b -> b.getRunsBat() == 6).count() + ".";
            default -> REFUSE;
        };
    }

    private static String intent(String q) {
        if (q.contains("top scorer") || q.contains("most runs")) return "TOP_SCORER";
        if (q.contains("most wickets") || q.contains("best bowler")) return "TOP_WICKETS";
        if (q.contains("score") || q.contains("run rate")) return "SCORE";
        if (q.contains("four")) return "FOURS";
        if (q.contains("six")) return "SIXES";
        return "NONE";
    }

    private static boolean mentions(String q, String name) {
        Set<String> words = new HashSet<>(Arrays.asList(q.split("\\W+")));
        return Arrays.stream(name.toLowerCase().split(" ")).anyMatch(p -> p.length() > 2 && words.contains(p));
    }

    private static boolean credited(Ball b) {
        return b.isWicket() && b.getWicketType() != WicketType.RUN_OUT;
    }

    private static String top(List<Ball> list, Function<Ball, String> who, ToIntFunction<Ball> value,
                              String label, String unit) {
        Map<String, Integer> totals = list.stream()
                .collect(Collectors.groupingBy(who, Collectors.summingInt(value)));
        int best = Collections.max(totals.values());
        if (best == 0) return "No " + unit + " yet this innings.";
        String names = totals.entrySet().stream().filter(e -> e.getValue() == best)
                .map(Map.Entry::getKey).collect(Collectors.joining(" and "));
        return label + " this innings: " + names + " with " + best + " " + unit + ".";
    }

    private static String score(List<Ball> list) {
        var s = list.get(list.size() - 1).getScoreAfter();
        double rate = s.getLegalBalls() == 0 ? 0 : s.getRuns() * 6.0 / s.getLegalBalls();
        return "Score is %d/%d after %d.%d overs, run rate %.2f.".formatted(
                s.getRuns(), s.getWickets(), s.getLegalBalls() / 6, s.getLegalBalls() % 6, rate);
    }

    private static String player(String name, List<Ball> list) {
        int runs = list.stream().filter(b -> b.getBatter().equals(name)).mapToInt(Ball::getRunsBat).sum();
        long wickets = list.stream().filter(b -> b.getBowler().equals(name) && credited(b)).count();
        return name + " this innings: " + runs + " runs with the bat, " + wickets + " wickets.";
    }
}