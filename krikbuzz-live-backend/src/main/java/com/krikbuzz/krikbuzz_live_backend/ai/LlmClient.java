package com.krikbuzz.krikbuzz_live_backend.ai;

import java.time.Duration;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.*;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.json.JsonMapper;

@Component
public class LlmClient {

    /** HIGH is chat moderation and Ask. LOW is commentary and summaries, which may use only 70% of a model's limit. */
    public enum Priority { HIGH, LOW }

    private static final class State {
        final ArrayDeque<Long> calls = new ArrayDeque<>();
        int failures;
        long blockedUntil;
    }

    private static final Logger log = LoggerFactory.getLogger(LlmClient.class);
    private static final long TOTAL_BUDGET_MS = 8_000;
    private static final double LOW_SHARE = 0.7;

    private final LlmProperties props;
    private final JsonMapper json;
    private final RestClient http;
    private final Map<Integer, State> states = new ConcurrentHashMap<>();

    public LlmClient(LlmProperties props, JsonMapper json) {
        this.props = props;
        this.json = json;
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(2));
        factory.setReadTimeout(Duration.ofSeconds(6));
        this.http = RestClient.builder().requestFactory(factory).build();
    }

    public Optional<String> ask(String system, String user) {
        return ask(Priority.HIGH, system, user);
    }

    public Optional<String> ask(Priority priority, String system, String user) {
        if (props.providers() == null) return Optional.empty();
        long start = System.currentTimeMillis();
        List<LlmProperties.Provider> providers = props.providers();
        for (int i = 0; i < providers.size(); i++) {
            var p = providers.get(i);
            if (blank(p.key()) || blank(p.model())) continue;
            if (System.currentTimeMillis() - start > TOTAL_BUDGET_MS) break;
            State state = states.computeIfAbsent(i, k -> new State());
            if (!reserve(state, p, priority)) continue;
            try {
                String body = http.post().uri(p.url() + "/chat/completions")
                        .header("Authorization", "Bearer " + p.key())
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("model", p.model(), "messages", List.of(
                                Map.of("role", "system", "content", system),
                                Map.of("role", "user", "content", user))))
                        .retrieve().body(String.class);
                String text = json.readTree(body).path("choices").path(0)
                        .path("message").path("content").asString("").trim();
                if (!text.isEmpty()) {
                    synchronized (state) {
                        state.failures = 0;
                    }
                    return Optional.of(text);
                }
            } catch (RestClientResponseException e) {
                fail(state, p, e.getStatusCode().value());
            } catch (RuntimeException e) {
                fail(state, p, -1);
            }
        }
        return Optional.empty();
    }

    /** Takes one call from this model's per-minute allowance, or says no. */
    private boolean reserve(State state, LlmProperties.Provider p, Priority priority) {
        long now = System.currentTimeMillis();
        synchronized (state) {
            if (now < state.blockedUntil) return false;
            while (!state.calls.isEmpty() && now - state.calls.peekFirst() >= 60_000) {
                state.calls.pollFirst();
            }
            int rpm = p.rpm() == null ? 0 : p.rpm();
            if (rpm > 0) {
                int cap = priority == Priority.HIGH ? rpm : (int) (rpm * LOW_SHARE);
                if (state.calls.size() >= cap) return false;
            }
            state.calls.addLast(now);
            return true;
        }
    }

    private void fail(State state, LlmProperties.Provider p, int status) {
        long pause;
        synchronized (state) {
            state.failures++;
            if (status == 429) pause = 60_000L << Math.min(state.failures - 1, 3);   // 1, 2, 4, 8 minutes
            else if (status == 401 || status == 403 || status == 404) pause = 600_000;
            else if (state.failures >= 3) pause = 30_000;
            else pause = 0;
            if (pause > 0) state.blockedUntil = System.currentTimeMillis() + pause;
        }
        log.warn("Model {} failed (status {}){}", p.model(), status,
                pause > 0 ? ", skipped for " + pause / 1000 + " s" : "");
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }
}