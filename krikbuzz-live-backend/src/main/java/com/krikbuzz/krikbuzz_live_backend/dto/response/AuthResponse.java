package com.krikbuzz.krikbuzz_live_backend.dto.response;

public record AuthResponse(String token, UserDto user) {
}