package com.krikbuzz.krikbuzz_live_backend.unit.scoring;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.krikbuzz.krikbuzz_live_backend.enums.ExtraType;
import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;
import com.krikbuzz.krikbuzz_live_backend.service.ScoreState;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.Delivery;
import org.junit.jupiter.api.Test;

class DeliveryTest {

    @Test
    void invalidCombinationsAreRejected() {
        assertThatThrownBy(() -> new Delivery(0, 0, false, null, null, true)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Delivery(0, 1, true, ExtraType.WIDE, null, true)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Delivery(0, 1, false, ExtraType.WIDE, WicketType.STUMPED, true)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Delivery(0, 1, false, ExtraType.NO_BALL, WicketType.BOWLED, true)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Delivery(7, 0, true, null, null, true)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void aRunOutCanFallOnANoBall() {
        assertThat(new Delivery(0, 1, false, ExtraType.NO_BALL, WicketType.RUN_OUT, true).wicket()).isTrue();
    }

    @Test
    void scoreStateCountsExtrasAndOnlyLegalBalls() {
        ScoreState s = ScoreState.ZERO
                .after(Delivery.legalRuns(4))
                .after(Delivery.wide())
                .after(Delivery.noBall(6))
                .after(Delivery.wicket(WicketType.BOWLED, 0, true));
        assertThat(s.runs()).isEqualTo(12);
        assertThat(s.wickets()).isEqualTo(1);
        assertThat(s.legalBalls()).isEqualTo(2);
        assertThat(ScoreState.from(s.toSnapshot())).isEqualTo(s);
    }
}