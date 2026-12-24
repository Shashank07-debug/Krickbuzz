package com.krikbuzz.krikbuzz_live_backend.websocket;

import com.krikbuzz.krikbuzz_live_backend.controller.MatchController.BallView;
import com.krikbuzz.krikbuzz_live_backend.entity.Ball;
import com.krikbuzz.krikbuzz_live_backend.repository.BallRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.MatchRepository;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.locks.ReentrantLock;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.json.JsonMapper;

@Component
public class BallSocketHandler extends TextWebSocketHandler {

    private static final class Client {
        final WebSocketSession session;
        final String matchId;
        final ReentrantLock lock = new ReentrantLock();
        long lastSeq;

        Client(WebSocketSession session, String matchId, long since) {
            this.session = session;
            this.matchId = matchId;
            this.lastSeq = since;
        }
    }

    private final Map<String, Client> clients = new ConcurrentHashMap<>();
    private final ExecutorService sender = Executors.newVirtualThreadPerTaskExecutor();
    private final BallRepository balls;
    private final MatchRepository matches;
    private final JsonMapper json;

    public BallSocketHandler(BallRepository balls, MatchRepository matches, JsonMapper json) {
        this.balls = balls;
        this.matches = matches;
        this.json = json;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        var params = UriComponentsBuilder.fromUri(session.getUri()).build().getQueryParams();
        String matchId = params.getFirst("matchId");
        long since;
        try {
            String raw = params.getFirst("since");
            since = raw == null ? 0 : Long.parseLong(raw);
        } catch (NumberFormatException e) {
            session.close(CloseStatus.BAD_DATA);
            return;
        }
        if (matchId == null || !matches.existsById(matchId)) {
            session.close(CloseStatus.BAD_DATA);
            return;
        }
        Client client = new Client(session, matchId, since);
        client.lock.lock();                      // live balls wait until replay is done
        try {
            clients.put(session.getId(), client);
            catchUp(client);
        } finally {
            client.lock.unlock();
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        clients.remove(session.getId());
    }

    /** Runs only after the ball is committed. */
    @TransactionalEventListener
    public void onBall(BallSaved event) {
        Ball ball = event.ball();
        String payload = toJson(ball);
        for (Client client : clients.values()) {
            if (client.matchId.equals(ball.getMatchId())) {
                sender.execute(() -> deliver(client, ball.getSeq(), payload));
            }
        }
    }

    private void deliver(Client client, long seq, String payload) {
        client.lock.lock();
        try {
            if (seq == client.lastSeq + 1) {
                client.session.sendMessage(new TextMessage(payload));
                client.lastSeq = seq;
            } else if (seq > client.lastSeq) {
                catchUp(client);                 // fill the gap from the database
            }
        } catch (IOException | RuntimeException e) {
            drop(client);
        } finally {
            client.lock.unlock();
        }
    }

    private void catchUp(Client client) throws IOException {
        List<Ball> page;
        do {
            page = balls.findByMatchIdAndSeqGreaterThanOrderBySeqAsc(
                    client.matchId, client.lastSeq, PageRequest.ofSize(500));
            for (Ball b : page) {
                client.session.sendMessage(new TextMessage(toJson(b)));
                client.lastSeq = b.getSeq();
            }
        } while (page.size() == 500);
    }

    @Scheduled(fixedRate = 25000)
    public void heartbeat() {
        for (Client client : clients.values()) {
            sender.execute(() -> {
                client.lock.lock();
                try {
                    client.session.sendMessage(new PingMessage());
                } catch (IOException | RuntimeException e) {
                    drop(client);
                } finally {
                    client.lock.unlock();
                }
            });
        }
    }

    private void drop(Client client) {
        clients.remove(client.session.getId());
        try {
            client.session.close(CloseStatus.SERVER_ERROR);
        } catch (IOException ignored) {
            // already closed
        }
    }

    public void broadcast(String matchId, Object message) {
        String payload = json.writeValueAsString(message);
        for (Client client : clients.values()) {
            if (!client.matchId.equals(matchId)) continue;
            sender.execute(() -> {
                client.lock.lock();
                try {
                    client.session.sendMessage(new TextMessage(payload));
                } catch (IOException | RuntimeException e) {
                    drop(client);
                } finally {
                    client.lock.unlock();
                }
            });
        }
    }

    public boolean hasClients(String matchId) {
        return clients.values().stream().anyMatch(c -> c.matchId.equals(matchId));
    }

    private String toJson(Ball ball) {
        return json.writeValueAsString(BallView.of(ball));
    }
}