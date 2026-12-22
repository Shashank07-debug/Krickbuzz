package com.krikbuzz.krikbuzz_live_backend.dto.response;

public record AcceptedResponse(boolean accepted) {

    public static AcceptedResponse yes() {
        return new AcceptedResponse(true);
    }
}