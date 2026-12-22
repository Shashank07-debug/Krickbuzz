package com.krikbuzz.krikbuzz_live_backend.dto.response;

import com.krikbuzz.krikbuzz_live_backend.enums.MatchStatus;

public record MatchStateDto(
        String id,
        String teamA,
        String teamB,
        MatchStatus status,
        int innings,
        int over,
        long lastSeq,
        ScoreDto score,
        BattersDto batters,
        String bowler,
        OverRefDto nextPredictableOver) {
}