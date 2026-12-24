package com.krikbuzz.krikbuzz_live_backend.controller;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;

import com.krikbuzz.krikbuzz_live_backend.error.BadRequestException;
import com.krikbuzz.krikbuzz_live_backend.websocket.BallSaved;
import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.jwk.*;
import com.nimbusds.jose.util.Base64URL;
import com.nimbusds.jwt.*;
import org.slf4j.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/push")
public class PushController {

    record Subscription(String endpoint) {
    }

    private static final String KEY = "krik:push";
    private static final Logger log = LoggerFactory.getLogger(PushController.class);
    private static final List<String> HOSTS = List.of(
            "fcm.googleapis.com", "updates.push.services.mozilla.com",
            "web.push.apple.com", ".notify.windows.com");

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private final ExecutorService worker = Executors.newVirtualThreadPerTaskExecutor();
    private final StringRedisTemplate redis;
    private final String publicKey;
    private final String privateKey;
    private final String subject;

    public PushController(StringRedisTemplate redis,
                          @Value("${VAPID_PUBLIC_KEY:}") String publicKey,
                          @Value("${VAPID_PRIVATE_KEY:}") String privateKey,
                          @Value("${VAPID_SUBJECT:}") String subject) {
        this.redis = redis;
        this.publicKey = publicKey;
        this.privateKey = privateKey;
        this.subject = subject;
    }

    @GetMapping("/key")
    public Map<String, String> key() {
        return Map.of("publicKey", publicKey);
    }

    @PostMapping("/subscribe")
    public Map<String, String> subscribe(@RequestBody Subscription body) {
        if (!allowed(body.endpoint())) {
            throw new BadRequestException("Unsupported push endpoint");
        }
        redis.opsForSet().add(KEY, body.endpoint());
        return Map.of("status", "subscribed");
    }

    @TransactionalEventListener
    public void onBall(BallSaved event) {
        if (event.ball().isWicket() && !publicKey.isBlank() && !privateKey.isBlank()) {
            worker.execute(this::sendAll);
        }
    }

    private void sendAll() {
        Set<String> endpoints = redis.opsForSet().members(KEY);
        if (endpoints == null) return;
        for (String endpoint : endpoints) {
            worker.execute(() -> send(endpoint));
        }
    }

    private void send(String endpoint) {
        try {
            URI uri = URI.create(endpoint);
            var request = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(5))
                    .header("Authorization", "vapid t=" + token(uri) + ", k=" + publicKey)
                    .header("TTL", "60")
                    .POST(HttpRequest.BodyPublishers.noBody())
                    .build();
            int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            log.info("Push sent, status {}", status);
            if (status == 404 || status == 410) redis.opsForSet().remove(KEY, endpoint);
        } catch (Exception e) {
            log.warn("Push failed: {}", e.getClass().getSimpleName());
        }
    }

    private String token(URI endpoint) throws JOSEException {
        byte[] point = new Base64URL(publicKey).decode();
        ECKey key = new ECKey.Builder(Curve.P_256,
                Base64URL.encode(Arrays.copyOfRange(point, 1, 33)),
                Base64URL.encode(Arrays.copyOfRange(point, 33, 65)))
                .d(new Base64URL(privateKey))
                .build();
        var claims = new JWTClaimsSet.Builder()
                .audience(endpoint.getScheme() + "://" + endpoint.getHost())
                .expirationTime(new Date(System.currentTimeMillis() + 3_600_000))
                .subject(subject)
                .build();
        var jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.ES256), claims);
        jwt.sign(new ECDSASigner(key));
        return jwt.serialize();
    }

    private static boolean allowed(String endpoint) {
        try {
            URI uri = URI.create(endpoint);
            String host = uri.getHost();
            return "https".equals(uri.getScheme()) && host != null && HOSTS.stream()
                    .anyMatch(h -> h.startsWith(".") ? host.endsWith(h) : host.equals(h));
        } catch (RuntimeException e) {
            return false;
        }
    }
}