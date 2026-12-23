package com.krikbuzz.krikbuzz_live_backend.simulator.engine;

import com.krikbuzz.krikbuzz_live_backend.enums.SimEvent;
import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.Delivery;
import java.util.random.RandomGenerator;

/**
 * Builds a valid delivery. The last-wicket pair stays together: with 9 wickets down, a wicket outcome
 * becomes a dot. That keeps every over complete, so every prediction can be scored.
 */
public final class BallGenerator {

    public static final int MAX_WICKETS = 9;

    private static final WicketType[] WICKET_TYPES =
            {WicketType.BOWLED, WicketType.CAUGHT, WicketType.LBW, WicketType.STUMPED, WicketType.RUN_OUT};
    private static final int[] WICKET_WEIGHTS = {30, 40, 15, 5, 10};
    private static final int[] NO_BALL_RUNS = {0, 1, 4, 6};
    private static final int[] NO_BALL_WEIGHTS = {50, 30, 15, 5};

    private BallGenerator() {
    }

    public static Delivery next(SimState state, RandomGenerator rng) {
        return generate(state, OutcomeDistribution.pick(rng), rng);
    }

    /** Used by POST /simulate to inject a specific event. */
    public static Delivery forced(SimState state, SimEvent event, RandomGenerator rng) {
        SimOutcome outcome = switch (event) {
            case WICKET -> SimOutcome.WICKET;
            case FOUR -> SimOutcome.FOUR;
            case SIX -> SimOutcome.SIX;
            case WIDE -> SimOutcome.WIDE;
            case NO_BALL -> SimOutcome.NO_BALL;
            case DOT -> SimOutcome.DOT;
        };
        return generate(state, outcome, rng);
    }

    static Delivery generate(SimState state, SimOutcome outcome, RandomGenerator rng) {
        return switch (outcome) {
            case DOT -> Delivery.legalRuns(0);
            case SINGLE -> Delivery.legalRuns(1);
            case TWO -> Delivery.legalRuns(2);
            case FOUR -> Delivery.legalRuns(4);
            case SIX -> Delivery.legalRuns(6);
            case WIDE -> Delivery.wide();
            case NO_BALL -> Delivery.noBall(NO_BALL_RUNS[weightedIndex(NO_BALL_WEIGHTS, rng)]);
            case WICKET -> state.score().wickets() >= MAX_WICKETS
                    ? Delivery.legalRuns(0)
                    : wicket(rng);
        };
    }

    private static Delivery wicket(RandomGenerator rng) {
        WicketType type = WICKET_TYPES[weightedIndex(WICKET_WEIGHTS, rng)];
        if (type == WicketType.RUN_OUT) {
            // Either batter can be run out, and the batters may have run one before it happened.
            return Delivery.wicket(type, rng.nextInt(2), rng.nextBoolean());
        }
        return Delivery.wicket(type, 0, true);
    }

    private static int weightedIndex(int[] weights, RandomGenerator rng) {
        int total = 0;
        for (int w : weights) {
            total += w;
        }
        int r = rng.nextInt(total);
        for (int i = 0; i < weights.length; i++) {
            r -= weights[i];
            if (r < 0) {
                return i;
            }
        }
        throw new IllegalStateException("unreachable");
    }
}