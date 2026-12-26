package com.krikbuzz.krikbuzz_live_backend.controller;

import java.util.*;
import java.util.function.*;
import java.util.regex.*;
import java.util.stream.Collectors;

import com.krikbuzz.krikbuzz_live_backend.ai.LlmClient;
import com.krikbuzz.krikbuzz_live_backend.entity.*;
import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;
import com.krikbuzz.krikbuzz_live_backend.repository.*;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
public class AskController {

    record Question(String question) {
    }

    private static final String REFUSE = "I can't answer that from this match's data.";

    private static final Set<String> KNOWN = Set.of(("who what whats is are was the a an of in this innings match so far "
            + "how many much has have had hit hits scored score scoring runs run top highest scorer most wickets wicket "
            + "best bowler current rate fours four sixes six extras last ball over fallen taken did by for me tell now total")
            .split(" "));

    private final MatchRepository matches;
    private final BallRepository balls;
    private final PlayerRepository players;
    private final LlmClient llm;

    public AskController(MatchRepository matches, BallRepository balls, PlayerRepository players, LlmClient llm) {
        this.matches = matches;
        this.balls = balls;
        this.players = players;
        this.llm = llm;
    }

    @PostMapping("/api/matches/{id}/ask")
    public ResponseEntity<Map<String, String>> ask(@PathVariable String id, @RequestBody Question body) {
        Match m = matches.findById(id).orElse(null);
        if (m == null) return ResponseEntity.notFound().build();
        String raw = body.question() == null ? "" : body.question().trim();
        if (raw.isEmpty() || raw.length() > 200) return reply(REFUSE);
        String q = raw.toLowerCase().replaceAll("['’]s\\b", "").replaceAll("[^a-z0-9 ]", " ").trim();
        if (q.matches(".*\\b(will|win|predict|career|yesterday|last match)\\b.*")) return reply(REFUSE);

        List<Ball> list = balls.findByMatchIdAndCycleAndInningsOrderBySeqAsc(
                id, m.getCurrentCycle(), m.getCurrentInnings());
        if (list.isEmpty()) return reply("No balls have been bowled yet.");
        return reply(answer(q, list, m));
    }

    private static ResponseEntity<Map<String, String>> reply(String answer) {
        return ResponseEntity.ok(Map.of("answer", answer));
    }

    private String answer(String q, List<Ball> list, Match match) {
        Map<String, Integer> found = new HashMap<>();
        List<String> unknown = new ArrayList<>();
        List<Player> roster = players.findByTeamInOrderByTeamAscIdAsc(List.of(match.getTeamA(), match.getTeamB()));

        for (String word : q.split("\\s+")) {
            if (KNOWN.contains(word) || word.matches("\\d+")) continue;
            boolean matched = false;
            for (Player p : roster) {
                int best = 0;
                for (String part : p.getName().toLowerCase().split(" ")) {
                    int allowed = part.length() <= 3 ? 0 : part.length() <= 5 ? 1 : 2;
                    int d = distance(word, part);
                    if (d <= allowed) best = Math.max(best, d == 0 ? 3 : 1);
                }
                if (best > 0) {
                    found.merge(p.getName(), best, Integer::sum);
                    matched = true;
                }
            }
            if (!matched) unknown.add(word);
        }

        if (!found.isEmpty()) {
            if (!unknown.isEmpty() || q.matches(".*\\b(over|rate)\\b.*")) return REFUSE;
            int top = Collections.max(found.values());
            List<String> names = found.entrySet().stream().filter(e -> e.getValue() == top)
                    .map(Map.Entry::getKey).sorted().toList();
            if (names.size() > 1) return "Did you mean " + String.join(" or ", names) + "?";
            return player(names.get(0), q, list);
        }

        String intent = unknown.isEmpty() ? intent(q) : "NONE";
        if (intent.equals("NONE")) {
            intent = llm.ask("Classify a question about the current cricket innings. Reply with one word: "
                            + "TOP_SCORER, TOP_WICKETS, SCORE, RUN_RATE, FOURS, SIXES, EXTRAS, LAST_BALL or NONE. "
                            + "Reply NONE if it names any person or team, asks about an over, another match "
                            + "or the future, or if you are unsure.", q)
                    .map(s -> s.trim().toUpperCase()).orElse("NONE");
        }

        return switch (intent) {
            case "OVER" -> over(q, list);
            case "TOP_SCORER" -> top(list, Ball::getBatter, Ball::getRunsBat, "Top scorer", "runs");
            case "TOP_WICKETS" -> top(list, Ball::getBowler, b -> credited(b) ? 1 : 0, "Most wickets", "wickets");
            case "SCORE" -> score(list);
            case "RUN_RATE" -> "Current run rate: " + String.format("%.2f", rate(list)) + ".";
            case "FOURS" -> "Fours this innings: " + count(list, b -> b.getRunsBat() == 4) + ".";
            case "SIXES" -> "Sixes this innings: " + count(list, b -> b.getRunsBat() == 6) + ".";
            case "WICKETS" -> "Wickets fallen: " + count(list, Ball::isWicket) + ".";
            case "EXTRAS" -> "Extras this innings: " + list.stream().mapToInt(Ball::getExtras).sum() + ".";
            case "LAST_BALL" -> lastBall(list.get(list.size() - 1));
            default -> REFUSE;
        };
    }

    private static String intent(String q) {
        if (q.matches(".*\\bover \\d+\\b.*") || q.contains("last over")) {
            return q.startsWith("who") ? "NONE" : "OVER";
        }
        if (q.contains("last ball")) return "LAST_BALL";
        if (q.contains("extras")) return "EXTRAS";
        if (q.contains("run rate")) return "RUN_RATE";
        if (q.contains("top scorer") || q.contains("highest scorer") || q.contains("most runs")) return "TOP_SCORER";
        if (q.contains("most wickets") || q.contains("best bowler")) return "TOP_WICKETS";
        if (q.contains("four")) return "FOURS";
        if (q.contains("six")) return "SIXES";
        if (q.contains("wicket")) return "WICKETS";
        if (q.contains("score") || q.contains("how many runs") || q.contains("total")) return "SCORE";
        return "NONE";
    }

    private static String over(String q, List<Ball> list) {
        Matcher m = Pattern.compile("\\bover (\\d{1,2})\\b").matcher(q);
        int over = m.find() ? Integer.parseInt(m.group(1))
                : list.stream().filter(b -> b.isLegal() && b.getBallInOver() == 6)
                .mapToInt(Ball::getOverNo).max().orElse(0);
        List<Ball> in = list.stream().filter(b -> b.getOverNo() == over).toList();
        if (in.isEmpty()) return "That over has not been bowled yet.";
        boolean done = in.stream().anyMatch(b -> b.isLegal() && b.getBallInOver() == 6);
        return "Over " + over + (done ? "" : " (in progress)") + ": "
                + in.stream().mapToInt(b -> b.getRunsBat() + b.getExtras()).sum() + " runs.";
    }

    private static String player(String name, String q, List<Ball> list) {
        List<Ball> faced = list.stream().filter(b -> b.getBatter().equals(name)).toList();
        if (q.contains("four")) return name + " fours: " + count(faced, b -> b.getRunsBat() == 4) + ".";
        if (q.contains("six")) return name + " sixes: " + count(faced, b -> b.getRunsBat() == 6) + ".";
        long wickets = count(list, b -> b.getBowler().equals(name) && credited(b));
        if (q.contains("wicket")) return name + " wickets: " + wickets + ".";
        int runs = faced.stream().mapToInt(Ball::getRunsBat).sum();
        return name + " this innings: " + runs + " runs with the bat, " + wickets + " wickets.";
    }

    private static String lastBall(Ball b) {
        String result = b.isWicket() ? "wicket, " + b.getDismissed() + " out"
                : (b.getRunsBat() + b.getExtras()) + " run(s)";
        return "Last ball: " + b.getBowler() + " to " + b.getBatter() + ", " + result + ".";
    }

    private static long count(List<Ball> list, Predicate<Ball> test) {
        return list.stream().filter(test).count();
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

    private static double rate(List<Ball> list) {
        var s = list.get(list.size() - 1).getScoreAfter();
        return s.getLegalBalls() == 0 ? 0 : s.getRuns() * 6.0 / s.getLegalBalls();
    }

    private static String score(List<Ball> list) {
        var s = list.get(list.size() - 1).getScoreAfter();
        return "Score is %d/%d after %d.%d overs, run rate %.2f.".formatted(
                s.getRuns(), s.getWickets(), s.getLegalBalls() / 6, s.getLegalBalls() % 6, rate(list));
    }

    private static int distance(String a, String b) {
        int[] row = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) row[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            int diagonal = row[0];
            row[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int above = row[j];
                row[j] = Math.min(Math.min(row[j] + 1, row[j - 1] + 1),
                        diagonal + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
                diagonal = above;
            }
        }
        return row[b.length()];
    }
}