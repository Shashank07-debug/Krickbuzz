package com.krikbuzz.krikbuzz_live_backend.simulator.engine;

import java.util.Arrays;
import java.util.random.RandomGenerator;

public final class OutcomeDistribution {

    private static final SimOutcome[] VALUES = SimOutcome.values();
    private static final int TOTAL = Arrays.stream(VALUES).mapToInt(SimOutcome::weight).sum();

    private OutcomeDistribution() {
    }

    public static SimOutcome pick(RandomGenerator rng) {
        int r = rng.nextInt(TOTAL);
        for (SimOutcome outcome : VALUES) {
            r -= outcome.weight();
            if (r < 0) {
                return outcome;
            }
        }
        throw new IllegalStateException("unreachable");
    }
}