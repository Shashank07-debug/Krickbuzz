package com.krikbuzz.krikbuzz_live_backend.entity;

import jakarta.persistence.*;
import lombok.*;

@Embeddable
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor
public class ScoreSnapshot {

    @Column(name = "score_runs", nullable = false)
    private int runs;

    @Column(name = "score_wickets", nullable = false)
    private int wickets;

    @Column(name = "score_legal_balls", nullable = false)
    private int legalBalls;     // cumulative in the innings, after this ball
}