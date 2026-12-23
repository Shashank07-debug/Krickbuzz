package com.krikbuzz.krikbuzz_live_backend.ai;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "llm")
public record LlmProperties(List<Provider> providers) {
    public record Provider(String url, String key, String model) {
    }
}