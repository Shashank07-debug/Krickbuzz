package com.krikbuzz.krikbuzz_live_backend.dto.ws;

import com.krikbuzz.krikbuzz_live_backend.dto.response.ScoreDto;

import java.time.Instant;

/**
 * The contract ball. The only message type that carries "seq". It carries the whole scoreboard,
 * so clients never recompute it. "over" is 1-based. "ball" is the number of legal balls completed
 * in that over after this delivery (0 to 6).
 */
public record BallMessage(
        String type,
        long seq,
        String matchId,
        int innings,
        int over,
        int ball,
        boolean legal,
        int batRuns,
        int extras,
        String extraType,
        boolean wicket,
        String batter,
        String bowler,
        ScoreDto score,
        String commentary,
        Instant ts) {

    public static final String TYPE = "ball";
}