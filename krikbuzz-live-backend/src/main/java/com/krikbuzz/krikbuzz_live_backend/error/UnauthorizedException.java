package com.krikbuzz.krikbuzz_live_backend.error;

import com.krikbuzz.krikbuzz_live_backend.enums.ErrorCode;
import org.springframework.http.HttpStatus;

public class UnauthorizedException extends ApiException {
    public UnauthorizedException(ErrorCode code, String message) {
        super(HttpStatus.UNAUTHORIZED, code, message);
    }
}
