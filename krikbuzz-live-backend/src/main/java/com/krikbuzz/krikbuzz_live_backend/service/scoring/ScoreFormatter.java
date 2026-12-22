package com.krikbuzz.krikbuzz_live_backend.service.scoring;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class ScoreFormatter {

    private static final BigDecimal BALLS_PER_OVER = BigDecimal.valueOf(6);

    private ScoreFormatter() {
    }

    /** Overs as O.B from legal balls: 20 legal balls is "3.2", 24 is "4.0". */
    public static String overs(int legalBalls) {
        if (legalBalls < 0) {
            throw new IllegalArgumentException("legalBalls must not be negative");
        }
        return (legalBalls / 6) + "." + (legalBalls % 6);
    }

    /** Runs / (legalBalls / 6), one decimal, half up. 27 runs after 20 legal balls is 8.1. Zero balls gives 0.0. */
    public static double runRate(int runs, int legalBalls) {
        if (legalBalls <= 0) {
            return 0.0;
        }
        return BigDecimal.valueOf(runs)
                .multiply(BALLS_PER_OVER)
                .divide(BigDecimal.valueOf(legalBalls), 1, RoundingMode.HALF_UP)
                .doubleValue();
    }
}