package com.krikbuzz.krikbuzz_live_backend.websocket;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.*;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final BallSocketHandler handler;

    public WebSocketConfig(BallSocketHandler handler) {
        this.handler = handler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        // Public, read-only feed with no cookies, so any origin may connect.
        registry.addHandler(handler, "/ws").setAllowedOriginPatterns("*");
    }
}