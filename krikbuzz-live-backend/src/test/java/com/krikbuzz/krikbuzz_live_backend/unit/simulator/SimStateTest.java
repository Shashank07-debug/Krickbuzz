package com.krikbuzz.krikbuzz_live_backend.unit.simulator;

import static org.assertj.core.api.Assertions.assertThat;

import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;
import com.krikbuzz.krikbuzz_live_backend.service.ScoreState;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.Delivery;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.Roster;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.SimState;
import com.krikbuzz.krikbuzz_live_backend.simulator.engine.Step;
import com.krikbuzz.krikbuzz_live_backend.support.TestRoster;
import org.junit.jupiter.api.Test;

class SimStateTest {

    private static final int OVERS = 5;
    private final Roster roster = TestRoster.create();

    private SimState start() {
        return SimState.start(1, 1, roster);
    }

    private SimState playDots(SimState s, int count) {
        for (int i = 0; i < count; i++) {
            s = s.apply(Delivery.legalRuns(0), roster, OVERS).next();
        }
        return s;
    }

    @Test
    void startUsesBattingOrderAndTheOtherTeamsBowler() {
        SimState s = start();
        assertThat(s.striker()).isEqualTo("A1");
        assertThat(s.nonStriker()).isEqualTo("A2");
        assertThat(s.bowler()).isEqualTo("B7");
    }

    @Test
    void sixLegalBallsEndTheOverSwapEndsAndChangeBowler() {
        SimState s = playDots(start(), 5);
        assertThat(s.over()).isEqualTo(1);
        Step last = s.apply(Delivery.legalRuns(0), roster, OVERS);
        assertThat(last.overClosed()).isTrue();
        assertThat(last.ball().ballInOver()).isEqualTo(6);
        assertThat(last.next().over()).isEqualTo(2);
        assertThat(last.next().legalBallsInOver()).isZero();
        assertThat(last.next().striker()).isEqualTo("A2");
        assertThat(last.next().nonStriker()).isEqualTo("A1");
        assertThat(last.next().bowler()).isEqualTo("B8");
    }

    @Test
    void aWideIsNotALegalBall() {
        Step step = start().apply(Delivery.wide(), roster, OVERS);
        assertThat(step.ball().ballInOver()).isZero();
        assertThat(step.ball().legal()).isFalse();
        assertThat(step.overClosed()).isFalse();
        assertThat(step.next().legalBallsInOver()).isZero();
        assertThat(step.next().score().runs()).isEqualTo(1);
        assertThat(step.next().score().legalBalls()).isZero();
        assertThat(step.next().striker()).isEqualTo("A1");
    }

    @Test
    void aNoBallSingleAddsTwoRunsAndSwapsStrike() {
        Step step = start().apply(Delivery.noBall(1), roster, OVERS);
        assertThat(step.next().score().runs()).isEqualTo(2);
        assertThat(step.next().striker()).isEqualTo("A2");
        assertThat(step.next().legalBallsInOver()).isZero();
    }

    @Test
    void oddRunsSwapTheBatters() {
        assertThat(start().apply(Delivery.legalRuns(1), roster, OVERS).next().striker()).isEqualTo("A2");
        assertThat(start().apply(Delivery.legalRuns(2), roster, OVERS).next().striker()).isEqualTo("A1");
        assertThat(start().apply(Delivery.legalRuns(3), roster, OVERS).next().striker()).isEqualTo("A2");
    }

    @Test
    void aWicketBringsInTheNextBatterInOrder() {
        Step step = start().apply(Delivery.wicket(WicketType.BOWLED, 0, true), roster, OVERS);
        assertThat(step.ball().dismissed()).isEqualTo("A1");
        assertThat(step.next().striker()).isEqualTo("A3");
        assertThat(step.next().nonStriker()).isEqualTo("A2");
        assertThat(step.next().dismissed()).containsExactly("A1");
        assertThat(step.next().score().wickets()).isEqualTo(1);

        Step second = step.next().apply(Delivery.wicket(WicketType.CAUGHT, 0, true), roster, OVERS);
        assertThat(second.next().striker()).isEqualTo("A4");
        assertThat(second.next().dismissed()).containsExactly("A1", "A3");
    }

    @Test
    void aRunOutCanTakeTheNonStriker() {
        Step step = start().apply(Delivery.wicket(WicketType.RUN_OUT, 0, false), roster, OVERS);
        assertThat(step.ball().dismissed()).isEqualTo("A2");
        assertThat(step.next().striker()).isEqualTo("A1");
        assertThat(step.next().nonStriker()).isEqualTo("A3");
    }

    @Test
    void aRunOutAfterOneRunSwapsEnds() {
        Step step = start().apply(Delivery.wicket(WicketType.RUN_OUT, 1, true), roster, OVERS);
        assertThat(step.next().striker()).isEqualTo("A2");
        assertThat(step.next().nonStriker()).isEqualTo("A3");
    }

    @Test
    void inningsEndsAfterAllOversAndTheOtherTeamBats() {
        SimState s = start();
        Step last = null;
        for (int i = 0; i < 30; i++) {
            last = s.apply(Delivery.legalRuns(0), roster, OVERS);
            s = last.next();
        }
        assertThat(last.inningsEnded()).isTrue();
        assertThat(last.cycleEnded()).isFalse();
        assertThat(last.overClosed()).isTrue();
        assertThat(last.ball().overIndex()).isEqualTo(5);
        assertThat(s.innings()).isEqualTo(2);
        assertThat(s.over()).isEqualTo(1);
        assertThat(s.score()).isEqualTo(ScoreState.ZERO);
        assertThat(s.striker()).isEqualTo("B1");
        assertThat(s.nonStriker()).isEqualTo("B2");
        assertThat(s.bowler()).isEqualTo("A7");
        assertThat(s.dismissed()).isEmpty();
    }

    @Test
    void theNextLoopContinuesTheOverIndex() {
        SimState s = playDots(start(), 60);
        assertThat(s.cycle()).isEqualTo(2);
        assertThat(s.innings()).isEqualTo(1);
        assertThat(s.striker()).isEqualTo("A1");
        assertThat(s.apply(Delivery.legalRuns(0), roster, OVERS).ball().overIndex()).isEqualTo(11);
    }

    @Test
    void widesAloneNeverEndAnInnings() {
        SimState s = start();
        for (int i = 0; i < 40; i++) {
            s = s.apply(Delivery.wide(), roster, OVERS).next();
        }
        assertThat(s.innings()).isEqualTo(1);
        assertThat(s.score().runs()).isEqualTo(40);
        assertThat(s.score().legalBalls()).isZero();
    }
}