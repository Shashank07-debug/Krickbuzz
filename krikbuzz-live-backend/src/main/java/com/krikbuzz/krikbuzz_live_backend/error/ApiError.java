package com.krikbuzz.krikbuzz_live_backend.error;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.krikbuzz.krikbuzz_live_backend.enums.ErrorCode;

import java.time.Instant;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiError(int status, String error, String message, Instant timestamp, List<FieldViolation> details) {

    public record FieldViolation(String field, String message) {
    }

    public static ApiError of(int status, ErrorCode code, String message) {
        return new ApiError(status, code.name(), message, Instant.now(), null);
    }

    public static ApiError of(int status, ErrorCode code, String message, List<FieldViolation> details) {
        return new ApiError(status, code.name(), message, Instant.now(), details);
    }
}