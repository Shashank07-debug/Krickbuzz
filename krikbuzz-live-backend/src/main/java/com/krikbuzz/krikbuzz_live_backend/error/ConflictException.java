package com.krikbuzz.krikbuzz_live_backend.error;

import com.krikbuzz.krikbuzz_live_backend.enums.ErrorCode;
import org.springframework.http.HttpStatus;

public class ConflictException extends ApiException {
    public ConflictException(ErrorCode code, String message) {
        super(HttpStatus.CONFLICT, code, message);
    }
}
