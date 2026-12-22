package com.krikbuzz.krikbuzz_live_backend.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "krikbuzz")
public record AppProperties(
        @Valid @NotNull Jwt jwt,
        @Valid @NotNull Admin admin,
        @NotBlank String frontendUrl,
        @Valid @NotNull Cors cors,
        @Valid @NotNull SecurityProps security,
        @Valid @NotNull Simulator simulator,
        @Valid @NotNull Oauth oauth) {

    /** secret is used as raw text bytes. HS256 needs at least 32 bytes. */
    public record Jwt(@NotBlank @Size(min = 32) String secret, @NotBlank String issuer, @NotNull Duration ttl) {
    }

    public record Admin(String email, String password) {
    }

    public record Cors(@NotEmpty List<String> allowedOrigins) {
    }

    public record SecurityProps(@Min(10) @Max(14) int bcryptStrength) {
    }

    public record Simulator(boolean enabled, boolean autostart, @NotBlank String matchId,
                            @Min(1) int oversPerInnings, @Min(200) long tickMs) {
    }

    public record Oauth(boolean enabled, Google google) {
        public record Google(String clientId, String clientSecret) {
        }
    }
}