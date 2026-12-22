package com.krikbuzz.krikbuzz_live_backend.error;

import com.krikbuzz.krikbuzz_live_backend.enums.ErrorCode;
import org.springframework.http.HttpStatus;

public class NotFoundException extends ApiException {
    public NotFoundException(String message) {
        super(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, message);
    }
}