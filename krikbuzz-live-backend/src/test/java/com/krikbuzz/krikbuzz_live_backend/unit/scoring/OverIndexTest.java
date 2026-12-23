package com.krikbuzz.krikbuzz_live_backend.unit.scoring;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.krikbuzz.krikbuzz_live_backend.service.scoring.OverIndex;
import org.junit.jupiter.api.Test;

class OverIndexTest {

    @Test
    void indexesContinueAcrossInningsAndLoops() {
        assertThat(OverIndex.of(1, 1, 1, 5)).isEqualTo(1);
        assertThat(OverIndex.of(1, 1, 5, 5)).isEqualTo(5);
        assertThat(OverIndex.of(1, 2, 1, 5)).isEqualTo(6);
        assertThat(OverIndex.of(2, 1, 1, 5)).isEqualTo(11);
    }

    @Test
    void positionOfReversesOf() {
        for (long i = 1; i <= 100; i++) {
            OverIndex.Position p = OverIndex.positionOf(i, 5);
            assertThat(OverIndex.of(p.cycle(), p.innings(), p.over(), 5)).isEqualTo(i);
        }
    }

    @Test
    void invalidInputsAreRejected() {
        assertThatThrownBy(() -> OverIndex.of(1, 1, 6, 5)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> OverIndex.of(1, 3, 1, 5)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> OverIndex.of(0, 1, 1, 5)).isInstanceOf(IllegalArgumentException.class);
    }
}