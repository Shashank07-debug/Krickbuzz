package com.krikbuzz.krikbuzz_live_backend.controller;

import com.krikbuzz.krikbuzz_live_backend.dto.response.HealthResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class HealthController {

    @GetMapping("/health")
    public HealthResponse health() {
        return HealthResponse.ok();
    }
}