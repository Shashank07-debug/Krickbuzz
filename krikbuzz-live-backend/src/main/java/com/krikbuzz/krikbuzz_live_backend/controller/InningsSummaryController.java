package com.krikbuzz.krikbuzz_live_backend.controller;

import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;
import java.util.stream.Collectors;

import com.krikbuzz.krikbuzz_live_backend.ai.LlmClient;
import com.krikbuzz.krikbuzz_live_backend.config.AppProperties;
import com.krikbuzz.krikbuzz_live_backend.entity.Ball;
import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;
import com.krikbuzz.krikbuzz_live_backend.repository.BallRepository;
import com.krikbuzz.krikbuzz_live_backend.websocket.*;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.bind.annotation.*;

@RestController
public class InningsSummaryController {

    record Summary(String type, int innings, String summary, List<String> highlights) {
    }

    private final Map<String, Summary> latest = new ConcurrentHashMap<>();
    private final ExecutorService worker = Executors.newVirtualThreadPerTaskExecutor();
    private final BallRepository balls;
    private final LlmClient llm;
    private final BallSocketHandler socket;
    private final int legalPerInnings;

    public InningsSummaryController(BallRepository balls, LlmClient llm,
                                    BallSocketHandler socket, AppProperties props) {
        this.balls = balls;
        this.llm = llm;
        this.socket = socket;
        this.legalPerInnings = props.simulator().oversPerInnings() * 6;
    }

    @TransactionalEventListener
    public void onBall(BallSaved event) {
        Ball b = event.ball();
        if (b.isLegal() && b.getScoreAfter().getLegalBalls() == legalPerInnings) {
            worker.execute(() -> build(b));
        }
    }

    @GetMapping("/api/matches/{id}/summary")
    public ResponseEntity<Summary> summary(@PathVariable String id) {
        return ResponseEntity.of(Optional.ofNullable(latest.get(id)));
    }

    private void build(Ball last) {
        List<Ball> list = balls.findByMatchIdAndCycleAndInningsOrderBySeqAsc(
                last.getMatchId(), last.getCycle(), last.getInnings());
        var score = last.getScoreAfter();

        ToIntFunction<Ball> wicket =
                b -> b.isWicket() && b.getWicketType() != WicketType.RUN_OUT ? 1 : 0;
        int bowlerWickets = list.stream().mapToInt(wicket).sum();

        List<String> highlights = List.of(
                "Total: %d/%d.".formatted(score.getRuns(), score.getWickets()),
                "Top scorer: " + best(list, Ball::getBatter, Ball::getRunsBat) + " runs.",
                bowlerWickets == 0
                        ? "No bowler took a wicket."
                        : "Best bowler: " + best(list, Ball::getBowler, wicket) + " wickets.");

        String text = llm.ask(LlmClient.Priority.LOW, "Summarise this cricket innings in two short sentences. "
                        + "Use only these facts and do not use any digits.", String.join(" ", highlights))
                .filter(s -> !s.matches("(?s).*\\d.*"))
                .orElse("The innings is complete.");

        Summary summary = new Summary("summary", last.getInnings(), text, highlights);
        latest.put(last.getMatchId(), summary);
        socket.broadcast(last.getMatchId(), summary);
    }

    private static String best(List<Ball> list, Function<Ball, String> who, ToIntFunction<Ball> value) {
        var top = list.stream()
                .collect(Collectors.groupingBy(who, Collectors.summingInt(value)))
                .entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow();
        return top.getKey() + " with " + top.getValue();
    }
}