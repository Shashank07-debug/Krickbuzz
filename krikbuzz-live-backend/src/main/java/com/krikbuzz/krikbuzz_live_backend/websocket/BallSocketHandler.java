package com.krikbuzz.krikbuzz_live_backend.websocket;

import com.krikbuzz.krikbuzz_live_backend.controller.MatchController.BallView;
import com.krikbuzz.krikbuzz_live_backend.entity.Ball;
import com.krikbuzz.krikbuzz_live_backend.repository.BallRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.MatchRepository;
import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.locks.ReentrantLock;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.adapter.NativeWebSocketSession;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.json.JsonMapper;

@Component
public class BallSocketHandler extends TextWebSocketHandler {

    public static final String CHANNEL = "krik:fanout";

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
    private final StringRedisTemplate redis;

    public BallSocketHandler(BallRepository balls, MatchRepository matches,
                             JsonMapper json, StringRedisTemplate redis) {
        this.balls = balls;
        this.matches = matches;
        this.json = json;
        this.redis = redis;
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
        if (session instanceof NativeWebSocketSession ws) {
            var nativeSession = ws.getNativeSession(jakarta.websocket.Session.class);
            if (nativeSession != null) {
                nativeSession.getUserProperties()
                        .put("org.apache.tomcat.websocket.BLOCKING_SEND_TIMEOUT", 2000L);
            }
        }
        Client client = new Client(session, matchId, since);
        client.lock.lock();                      // live balls wait until replay is done
        try {
            clients.put(session.getId(), client);
            markViewers(matchId);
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
        publish(ball.getMatchId(), ball.getSeq(), toJson(ball));
    }

    public void broadcast(String matchId, Object message) {
        publish(matchId, -1, json.writeValueAsString(message));
    }

    private void publish(String matchId, long seq, String payload) {
        String message = matchId + "\n" + seq + "\n" + payload;
        try {
            redis.convertAndSend(CHANNEL, message);
        } catch (RuntimeException e) {
            receive(message);                    // Redis down: serve local clients
        }
    }

    /** Called for every message on the Redis channel, on every instance. */
    public void receive(String message) {
        String[] part = message.split("\n", 3);
        long seq = Long.parseLong(part[1]);
        for (Client client : clients.values()) {
            if (!client.matchId.equals(part[0])) continue;
            sender.execute(() -> {
                if (seq >= 0) deliver(client, seq, part[2]);
                else send(client, new TextMessage(part[2]));
            });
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

    private void send(Client client, WebSocketMessage<?> message) {
        client.lock.lock();
        try {
            client.session.sendMessage(message);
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

    @Scheduled(fixedRate = 5000)
    public void heartbeat() {
        Map<String, Long> latest = new java.util.HashMap<>();
        for (Client client : clients.values()) {
            long seq = latest.computeIfAbsent(client.matchId, id -> {
                markViewers(id);
                return matches.findById(id).map(m -> m.getLastSeq()).orElse(0L);
            });
            sender.execute(() -> beat(client, seq));
        }
    }

    private void beat(Client client, long latestSeq) {
        client.lock.lock();
        try {
            if (latestSeq > client.lastSeq) catchUp(client);   // repair a missed ball
            client.session.sendMessage(new TextMessage(json.writeValueAsString(Map.of(
                    "type", "heartbeat",
                    "matchId", client.matchId,
                    "latestSeq", latestSeq,
                    "ts", java.time.Instant.now().toString()))));
        } catch (IOException | RuntimeException e) {
            drop(client);
        } finally {
            client.lock.unlock();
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

    /** True if any instance has a viewer for this match. */
    public boolean hasClients(String matchId) {
        try {
            return Boolean.TRUE.equals(redis.hasKey("krik:viewers:" + matchId));
        } catch (RuntimeException e) {
            return clients.values().stream().anyMatch(c -> c.matchId.equals(matchId));
        }
    }

    private void markViewers(String matchId) {
        try {
            redis.opsForValue().set("krik:viewers:" + matchId, "1", Duration.ofSeconds(60));
        } catch (RuntimeException ignored) {
            // Redis down: the feed still works
        }
    }

    private String toJson(Ball ball) {
        return json.writeValueAsString(BallView.of(ball));
    }
}