package com.krikbuzz.krikbuzz_live_backend.controller;

import java.util.Map;

import com.krikbuzz.krikbuzz_live_backend.service.PredictionService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/matches/{id}")
public class PredictionController {

    record Request(int innings, int over, String bucket) {
    }

    private final PredictionService service;

    public PredictionController(PredictionService service) {
        this.service = service;
    }

    @PostMapping("/predictions")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, String> predict(@PathVariable String id, @RequestBody Request body) {
        service.predict(id, body.innings(), body.over(), body.bucket());
        return Map.of("status", "accepted");
    }

    @GetMapping("/leaderboard")
    public Map<String, Object> leaderboard(@PathVariable String id) {
        return Map.of("leaderboard", service.leaderboard(id));
    }
}