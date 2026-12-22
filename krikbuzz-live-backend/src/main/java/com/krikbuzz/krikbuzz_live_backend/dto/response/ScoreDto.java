package com.krikbuzz.krikbuzz_live_backend.dto.response;

import com.krikbuzz.krikbuzz_live_backend.entity.ScoreSnapshot;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.ScoreFormatter;

public record ScoreDto(int runs, int wickets, String overs, double runRate) {

    public static ScoreDto of(int runs, int wickets, int legalBalls) {
        return new ScoreDto(runs, wickets, ScoreFormatter.overs(legalBalls), ScoreFormatter.runRate(runs, legalBalls));
    }

    public static ScoreDto from(ScoreSnapshot s) {
        return of(s.getRuns(), s.getWickets(), s.getLegalBalls());
    }

    public static ScoreDto zero() {
        return of(0, 0, 0);
    }
}
