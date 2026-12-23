package com.krikbuzz.krikbuzz_live_backend.unit.simulator;

import static org.assertj.core.api.Assertions.assertThat;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

import com.krikbuzz.krikbuzz_live_backend.enums.SimEvent;
import com.krikbuzz.krikbuzz_live_backend.service.ScoreState;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.Delivery;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.*;
import com.krikbuzz.krikbuzz_live_backend.support.TestRoster;
import org.junit.jupiter.api.Test;

class BallGeneratorTest {

    private static final int OVERS = 5;
    private final Roster roster = TestRoster.create();

    @Test
    void sixThousandDeliveriesKeepEveryRuleIntact() {
        Random rng = new Random(7);
        SimState sim = SimState.start(1, 1, roster);
        Map<Long, Integer> legalPerOver = new HashMap<>();
        long previousIndex = 0;
        boolean previousClosed = false;
        int runs = 0;
        int cycles = 0;

        for (int i = 0; i < 6000; i++) {
            Delivery d = BallGenerator.next(sim, rng);
            Step step = sim.apply(d, roster, OVERS);
            BallFacts b = step.ball();
            legalPerOver.merge(b.overIndex(), d.legal() ? 1 : 0, Integer::sum);

            if (previousClosed) {
                assertThat(b.overIndex()).isEqualTo(previousIndex + 1);
            } else if (previousIndex > 0) {
                assertThat(b.overIndex()).isEqualTo(previousIndex);
            }
            runs += d.runsBat() + d.extras();
            assertThat(b.scoreAfter().runs()).isEqualTo(runs);
            assertThat(b.scoreAfter().wickets()).isLessThanOrEqualTo(BallGenerator.MAX_WICKETS);
            assertThat(b.batter()).isNotEqualTo(b.nonStriker());
            assertThat(b.dismissed() != null).isEqualTo(b.wicket());
            if (step.overClosed()) {
                assertThat(legalPerOver.get(b.overIndex())).isEqualTo(6);
            }
            if (step.inningsEnded()) {
                assertThat(b.scoreAfter().legalBalls()).isEqualTo(OVERS * 6);
                runs = 0;
            }
            if (step.cycleEnded()) {
                cycles++;
            }
            previousClosed = step.overClosed();
            previousIndex = b.overIndex();
            sim = step.next();
        }
        assertThat(cycles).isGreaterThanOrEqualTo(10);
    }

    @Test
    void theLastWicketPairStaysTogether() {
        List<String> nine = List.of("A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9");
        SimState ninthDown = new SimState(1, 1, 1, 0, new ScoreState(10, 9, 3), "A10", "A11", "B7", nine);
        assertThat(BallGenerator.forced(ninthDown, SimEvent.WICKET, new Random(1)).wicket()).isFalse();

        SimState eighthDown = new SimState(1, 1, 1, 0, new ScoreState(10, 8, 3), "A10", "A11", "B7", nine.subList(0, 8));
        assertThat(BallGenerator.forced(eighthDown, SimEvent.WICKET, new Random(1)).wicket()).isTrue();
    }

    @Test
    void forcedEventsProduceWhatTheyName() {
        SimState s = SimState.start(1, 1, roster);
        assertThat(BallGenerator.forced(s, SimEvent.FOUR, new Random(1)).runsBat()).isEqualTo(4);
        assertThat(BallGenerator.forced(s, SimEvent.SIX, new Random(1)).runsBat()).isEqualTo(6);
        assertThat(BallGenerator.forced(s, SimEvent.WIDE, new Random(1)).legal()).isFalse();
        assertThat(BallGenerator.forced(s, SimEvent.NO_BALL, new Random(1)).legal()).isFalse();
        assertThat(BallGenerator.forced(s, SimEvent.DOT, new Random(1)).runsBat()).isZero();
    }

    @Test
    void outcomeWeightsMatchTheBlueprint() {
        assertThat(Arrays.stream(SimOutcome.values()).mapToInt(SimOutcome::weight).sum()).isEqualTo(100);

        Random rng = new Random(42);
        Map<SimOutcome, Integer> counts = new EnumMap<>(SimOutcome.class);
        for (int i = 0; i < 100_000; i++) {
            counts.merge(OutcomeDistribution.pick(rng), 1, Integer::sum);
        }
        assertThat(counts.get(SimOutcome.DOT) / 100_000.0).isBetween(0.33, 0.37);
        assertThat(counts.get(SimOutcome.WICKET) / 100_000.0).isBetween(0.03, 0.05);
    }
}