package com.krikbuzz.krikbuzz_live_backend.security;

class OAuthLoginException extends RuntimeException {

    private final String reason;

    OAuthLoginException(String reason) {
        super(reason);
        this.reason = reason;
    }

    String reason() {
        return reason;
    }
}
