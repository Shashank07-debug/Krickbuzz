package com.krikbuzz.krikbuzz_live_backend.dto.response;

public record HealthResponse(String status) {

    public static HealthResponse ok() {
        return new HealthResponse("ok");
    }
}
