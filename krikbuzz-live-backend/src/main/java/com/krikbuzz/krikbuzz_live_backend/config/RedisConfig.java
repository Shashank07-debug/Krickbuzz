package com.krikbuzz.krikbuzz_live_backend.config;

import java.nio.charset.StandardCharsets;

import com.krikbuzz.krikbuzz_live_backend.websocket.BallSocketHandler;
import org.springframework.context.annotation.*;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;

@Configuration
public class RedisConfig {

    @Bean
    RedisMessageListenerContainer fanout(RedisConnectionFactory factory, BallSocketHandler handler) {
        var container = new RedisMessageListenerContainer();
        container.setConnectionFactory(factory);
        container.addMessageListener(
                (message, pattern) -> handler.receive(new String(message.getBody(), StandardCharsets.UTF_8)),
                new ChannelTopic(BallSocketHandler.CHANNEL));
        return container;
    }
}