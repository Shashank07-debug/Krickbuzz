package com.krikbuzz.krikbuzz_live_backend.ai;

import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.krikbuzz.krikbuzz_live_backend.entity.*;
import com.krikbuzz.krikbuzz_live_backend.repository.BallRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.MatchRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.PlayerRepository;
import com.krikbuzz.krikbuzz_live_backend.websocket.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class CommentaryService {

    private static final int BATCH_SIZE = 10;
    private static final Pattern NUMBERED = Pattern.compile("(?m)^\\s*(\\d+)\\s*[:.)]\\s*(.+)$");

    private final ExecutorService worker = Executors.newVirtualThreadPerTaskExecutor();
    private final Semaphore slots = new Semaphore(3);
    private final Map<String, List<Ball>> pending = new HashMap<>();
    private final LlmClient llm;
    private final BallRepository balls;
    private final PlayerRepository players;
    private final BallSocketHandler socket;
    private final TransactionTemplate tx;
    private final MatchRepository matches;

    public CommentaryService(LlmClient llm, BallRepository balls, PlayerRepository players,
                             BallSocketHandler socket, TransactionTemplate tx, MatchRepository matches) {
        this.llm = llm;
        this.balls = balls;
        this.players = players;
        this.socket = socket;
        this.tx = tx;
        this.matches = matches;
    }

    @TransactionalEventListener
    public void onBall(BallSaved event) {
        worker.execute(() -> handle(event.ball()));
    }

    private void handle(Ball b) {
        publish(b, fallback(b));
        if (!socket.hasClients(b.getMatchId())) return;      // no viewers, no model calls
        List<Ball> batch = add(b);
        if (batch != null && slots.tryAcquire()) {
            try {
                enhance(batch);
            } finally {
                slots.release();
            }
        }
    }

    /** Returns a full batch once enough balls have collected, otherwise null. */
    private synchronized List<Ball> add(Ball b) {
        List<Ball> list = pending.computeIfAbsent(b.getMatchId(), k -> new ArrayList<>());
        list.add(b);
        return list.size() >= BATCH_SIZE ? pending.remove(b.getMatchId()) : null;
    }

    private void enhance(List<Ball> batch) {
        StringBuilder facts = new StringBuilder();
        for (int i = 0; i < batch.size(); i++) {
            Ball b = batch.get(i);
            facts.append(i + 1).append(": ").append(b.getBowler()).append(" to ")
                    .append(b.getBatter()).append(": ").append(outcome(b)).append('\n');
        }
        String system = "Write one lively cricket commentary line under 20 words for each numbered ball. "
                + "Reply with one line per ball, as number, colon, text. "
                + "Use only the facts given for that ball. Do not use digits inside the text.";

        llm.ask(LlmClient.Priority.LOW, system, facts.toString()).ifPresent(reply -> {
            Match match = matches.findById(batch.get(0).getMatchId()).orElseThrow();
            List<String> names = players
                    .findByTeamInOrderByTeamAscIdAsc(List.of(match.getTeamA(), match.getTeamB()))
                    .stream()
                    .flatMap(p -> Arrays.stream(p.getName().toLowerCase().split(" ")))
                    .toList();
            Set<Integer> done = new HashSet<>();
            Matcher m = NUMBERED.matcher(reply);
            while (m.find()) {
                if (m.group(1).length() > 2) continue;
                int i = Integer.parseInt(m.group(1)) - 1;
                String line = m.group(2).trim();
                if (i < 0 || i >= batch.size() || !done.add(i)) continue;
                Ball b = batch.get(i);
                if (line.length() > 300 || line.matches(".*\\d.*") || namesOtherPlayer(line, b, names)) continue;
                publish(b, line);
            }
        });
    }

    private void publish(Ball b, String text) {
        tx.executeWithoutResult(s -> balls.updateCommentary(b.getMatchId(), b.getSeq(), text));
        socket.broadcast(b.getMatchId(), Map.of("type", "commentary", "ballSeq", b.getSeq(), "text", text));
    }

    private static boolean namesOtherPlayer(String line, Ball b, List<String> names) {
        String allowed = (b.getBatter() + " " + b.getBowler() + " " + b.getDismissed()).toLowerCase();
        String text = " " + line.toLowerCase().replaceAll("[^a-z]+", " ") + " ";
        return names.stream().anyMatch(part -> text.contains(" " + part + " ") && !allowed.contains(part));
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