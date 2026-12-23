package com.krikbuzz.krikbuzz_live_backend.controller;

import java.util.Map;

import com.krikbuzz.krikbuzz_live_backend.entity.SimCommand;
import com.krikbuzz.krikbuzz_live_backend.enums.SimCommandType;
import com.krikbuzz.krikbuzz_live_backend.enums.SimEvent;
import com.krikbuzz.krikbuzz_live_backend.error.BadRequestException;
import com.krikbuzz.krikbuzz_live_backend.repository.MatchRepository;
import com.krikbuzz.krikbuzz_live_backend.repository.SimCommandRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/matches")
public class SimulateController {

    record Command(SimCommandType type, SimEvent event) {
    }

    private final MatchRepository matches;
    private final SimCommandRepository commands;

    public SimulateController(MatchRepository matches, SimCommandRepository commands) {
        this.matches = matches;
        this.commands = commands;
    }

    @PostMapping("/{id}/simulate")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> simulate(@PathVariable String id, @RequestBody Command body) {
        if (body.type() == null || (body.type() == SimCommandType.INJECT_EVENT && body.event() == null)) {
            throw new BadRequestException("type is required, and INJECT_EVENT also needs event");
        }
        if (!matches.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        commands.save(SimCommand.builder()
                .matchId(id)
                .type(body.type())
                .payload(body.event() == null ? null : body.event().name())
                .build());
        return ResponseEntity.accepted().body(Map.of("status", "queued"));
    }
}
