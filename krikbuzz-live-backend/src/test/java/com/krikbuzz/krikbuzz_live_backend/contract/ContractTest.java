package com.krikbuzz.krikbuzz_live_backend.contract;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@EnabledIfEnvironmentVariable(named = "CONTRACT_BASE_URL", matches = ".+")
class ContractTest {

    private static final String BASE = System.getenv("CONTRACT_BASE_URL");
    private static final HttpClient HTTP = HttpClient.newHttpClient();
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String EMAIL = "contract" + System.currentTimeMillis() + "@example.com";
    private static final String PASSWORD = "Passw0rd-Test1";
    private static String token;

    record Reply(int status, JsonNode body) {
    }

    @BeforeAll
    static void signup() throws Exception {
        Reply r = post("/api/auth/signup",
                "{\"email\":\"%s\",\"password\":\"%s\",\"name\":\"Contract\"}".formatted(EMAIL, PASSWORD), null);
        assertThat(r.status()).isEqualTo(201);
        assertThat(r.body().path("user").path("role").asString()).isEqualTo("FAN");
        token = r.body().path("token").asString();
        assertThat(token).isNotBlank();
    }

    @Test
    void health() throws Exception {
        Reply r = get("/api/health");
        assertThat(r.status()).isEqualTo(200);
        assertThat(r.body().path("status").asString()).isEqualTo("ok");
    }

    @Test
    void login() throws Exception {
        Reply r = post("/api/auth/login",
                "{\"email\":\"%s\",\"password\":\"%s\"}".formatted(EMAIL, PASSWORD), null);
        assertThat(r.status()).isEqualTo(200);
        assertThat(r.body().path("token").asString()).isNotBlank();
    }

    @Test
    void matchesAndBalls() throws Exception {
        assertThat(get("/api/matches").status()).isEqualTo(200);
        JsonNode balls = get("/api/matches/demo/balls?since=0").body().path("balls");
        assertThat(balls.isArray()).isTrue();
        assertThat(balls.size()).isPositive();
        long first = balls.get(0).path("seq").asLong();
        for (int i = 0; i < balls.size(); i++) {
            assertThat(balls.get(i).path("type").asString()).isEqualTo("ball");
            assertThat(balls.get(i).path("seq").asLong()).isEqualTo(first + i);
        }
    }

    @Test
    void predictionOnceOnly() throws Exception {
        long last = get("/api/matches/demo").body().path("lastSeq").asLong();
        JsonNode ball = get("/api/matches/demo/balls?since=" + (last - 1)).body().path("balls").get(0);
        int index = (ball.path("innings").asInt() - 1) * 5 + ball.path("over").asInt() - 1;
        int target = (index + 2) % 10;                 // two overs ahead, so it is still open
        String body = "{\"innings\":%d,\"over\":%d,\"bucket\":\"6-10\"}"
                .formatted(target / 5 + 1, target % 5 + 1);
        assertThat(post("/api/matches/demo/predictions", body, token).status()).isEqualTo(201);
        assertThat(post("/api/matches/demo/predictions", body, token).status()).isEqualTo(409);
        assertThat(get("/api/matches/demo/leaderboard").status()).isEqualTo(200);
    }

    @Test
    void chat() throws Exception {
        assertThat(post("/api/matches/demo/chat", "{\"text\":\"What a shot!\"}", null).status()).isEqualTo(401);
        assertThat(post("/api/matches/demo/chat", "{\"text\":\"What a shot!\"}", token).status()).isEqualTo(201);
        assertThat(post("/api/matches/demo/chat", "{\"text\":\"you idiot\"}", token).status()).isEqualTo(422);
    }

    @Test
    void ask() throws Exception {
        Reply r = post("/api/matches/demo/ask", "{\"question\":\"who will win?\"}", null);
        assertThat(r.status()).isEqualTo(200);
        assertThat(r.body().path("answer").asString()).contains("can't answer");
    }

    @Test
    void simulateIsAdminOnly() throws Exception {
        String body = "{\"type\":\"PAUSE\"}";
        assertThat(post("/api/matches/demo/simulate", body, null).status()).isEqualTo(401);
        assertThat(post("/api/matches/demo/simulate", body, token).status()).isEqualTo(403);
    }

    private static Reply get(String path) throws Exception {
        return send(HttpRequest.newBuilder(URI.create(BASE + path)).build());
    }

    private static Reply post(String path, String body, String bearer) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create(BASE + path))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));
        if (bearer != null) builder.header("Authorization", "Bearer " + bearer);
        return send(builder.build());
    }

    private static Reply send(HttpRequest request) throws Exception {
        var response = HTTP.send(request, HttpResponse.BodyHandlers.ofString());
        return new Reply(response.statusCode(), JSON.readTree(response.body()));
    }
}