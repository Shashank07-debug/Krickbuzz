package com.krikbuzz.krikbuzz_live_backend.ai;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "llm")
public record LlmProperties(List<Provider> providers) {
    /** rpm is the calls per minute you allow for this model. 0 means no limit. */
    public record Provider(String url, String key, String model, Integer rpm) {
    }
}