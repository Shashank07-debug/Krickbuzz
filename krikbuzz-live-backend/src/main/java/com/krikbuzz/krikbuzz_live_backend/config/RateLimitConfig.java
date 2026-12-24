package com.krikbuzz.krikbuzz_live_backend.config;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

import jakarta.servlet.http.*;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.*;

@Configuration
public class RateLimitConfig implements WebMvcConfigurer {

    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(limit("login", 5)).addPathPatterns("/api/auth/login");
        registry.addInterceptor(limit("ask", 10)).addPathPatterns("/api/matches/*/ask");
    }

    private HandlerInterceptor limit(String name, int max) {
        return new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response,
                                     Object handler) throws Exception {
                if (!"POST".equals(request.getMethod())) return true;
                long now = System.currentTimeMillis();
                boolean[] allowed = {false};
                hits.compute(name + ":" + request.getRemoteAddr(), (key, times) -> {
                    if (times == null) times = new ArrayDeque<>();
                    while (!times.isEmpty() && now - times.peekFirst() >= 60_000) times.pollFirst();
                    if (times.size() < max) {
                        times.addLast(now);
                        allowed[0] = true;
                    }
                    return times;
                });
                if (allowed[0]) return true;
                response.setStatus(429);
                response.setHeader("Retry-After", "60");
                response.setContentType("application/json");
                response.getWriter().write(
                        "{\"status\":429,\"error\":\"RATE_LIMITED\",\"message\":\"Too many requests, try again in a minute\"}");
                return false;
            }
        };
    }

    @Scheduled(fixedDelay = 300_000)
    void cleanUp() {
        long now = System.currentTimeMillis();
        hits.keySet().forEach(key -> hits.computeIfPresent(key,
                (k, times) -> times.isEmpty() || now - times.peekLast() >= 60_000 ? null : times));
    }
}
