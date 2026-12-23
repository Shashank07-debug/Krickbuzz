package com.krikbuzz.krikbuzz_live_backend.ai;

import java.time.Duration;
import java.util.*;
import org.slf4j.*;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

@Component
public class LlmClient {

    private static final Logger log = LoggerFactory.getLogger(LlmClient.class);
    private final LlmProperties props;
    private final JsonMapper json;
    private final RestClient http;

    public LlmClient(LlmProperties props, JsonMapper json) {
        this.props = props;
        this.json = json;
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(2));
        factory.setReadTimeout(Duration.ofSeconds(4));
        this.http = RestClient.builder().requestFactory(factory).build();
    }

    public Optional<String> ask(String system, String user) {
        if (props.providers() == null) return Optional.empty();
        for (var p : props.providers()) {
            if (p.key() == null || p.key().isBlank() || p.model() == null || p.model().isBlank()) continue;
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
                if (!text.isEmpty()) return Optional.of(text);
            } catch (RuntimeException e) {
                log.warn("Model {} failed: {}", p.model(), e.getClass().getSimpleName());
            }
        }
        return Optional.empty();
    }
}