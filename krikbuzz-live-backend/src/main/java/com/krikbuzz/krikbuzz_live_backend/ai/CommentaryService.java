package com.krikbuzz.krikbuzz_live_backend.ai;

import java.util.Map;
import java.util.concurrent.*;

import com.krikbuzz.krikbuzz_live_backend.entity.*;
import com.krikbuzz.krikbuzz_live_backend.repository.BallRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.PlayerRepository;
import com.krikbuzz.krikbuzz_live_backend.websocket.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class CommentaryService {

    private final ExecutorService worker = Executors.newVirtualThreadPerTaskExecutor();
    private final Semaphore slots = new Semaphore(3);
    private final LlmClient llm;
    private final BallRepository balls;
    private final PlayerRepository players;
    private final BallSocketHandler socket;
    private final TransactionTemplate tx;

    public CommentaryService(LlmClient llm, BallRepository balls, PlayerRepository players,
                             BallSocketHandler socket, TransactionTemplate tx) {
        this.llm = llm;
        this.balls = balls;
        this.players = players;
        this.socket = socket;
        this.tx = tx;
    }

    @TransactionalEventListener
    public void onBall(BallSaved event) {
        worker.execute(() -> write(event.ball()));
    }

    private void write(Ball b) {
        String line = fallback(b);
        if (socket.hasClients(b.getMatchId()) && slots.tryAcquire()) {   // saves free quota
            try {
                line = line = llm.ask(LlmClient.Priority.LOW, "Write one lively cricket commentary line under 20 words. "
                                        + "Use only the facts given. Do not use any digits.",
                                b.getBowler() + " to " + b.getBatter() + ": " + outcome(b))
                        .map(s -> s.replace("\n", " "))
                        .filter(s -> s.length() <= 300 && !s.matches(".*\\d.*"))
                        .filter(s -> !namesOtherPlayer(s, b))
                        .orElse(line);
            } finally {
                slots.release();
            }
        }
        String text = line;
        tx.executeWithoutResult(s -> balls.updateCommentary(b.getMatchId(), b.getSeq(), text));
        socket.broadcast(b.getMatchId(), Map.of("type", "commentary", "ballSeq", b.getSeq(), "text", text));
    }

    private boolean namesOtherPlayer(String line, Ball b) {
        String allowed = (b.getBatter() + " " + b.getBowler() + " " + b.getDismissed()).toLowerCase();
        String text = " " + line.toLowerCase().replaceAll("[^a-z]+", " ") + " ";
        return players.findAllByOrderByTeamAscIdAsc().stream()
                .flatMap(p -> java.util.Arrays.stream(p.getName().toLowerCase().split(" ")))
                .anyMatch(part -> text.contains(" " + part + " ") && !allowed.contains(part));
    }

    private static String outcome(Ball b) {
        if (b.isWicket()) return "wicket, " + b.getWicketType() + ", " + b.getDismissed() + " is out";
        if (b.getExtraType() != null) return b.getExtraType().name();
        if (b.getRunsBat() == 4) return "four";
        if (b.getRunsBat() == 6) return "six";
        if (b.getRunsBat() == 0) return "dot ball";
        return b.getRunsBat() + " run(s)";
    }

    private static String fallback(Ball b) {
        return b.getBowler() + " to " + b.getBatter() + ", " + outcome(b) + ".";
    }
}