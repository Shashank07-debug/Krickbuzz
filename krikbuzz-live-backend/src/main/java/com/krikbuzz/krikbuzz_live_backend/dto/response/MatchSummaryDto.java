package com.krikbuzz.krikbuzz_live_backend.dto.response;


import com.krikbuzz.krikbuzz_live_backend.entity.Match;
import com.krikbuzz.krikbuzz_live_backend.enums.MatchStatus;

public record MatchSummaryDto(String id, String teamA, String teamB, MatchStatus status) {

    public static MatchSummaryDto from(Match m) {
        return new MatchSummaryDto(m.getId(), m.getTeamA(), m.getTeamB(), m.getStatus());
    }
}
