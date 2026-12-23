package com.krikbuzz.krikbuzz_live_backend.unit.scoring;

import static org.assertj.core.api.Assertions.assertThat;

import com.krikbuzz.krikbuzz_live_backend.enums.Bucket;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.BucketScorer;
import org.junit.jupiter.api.Test;

class BucketScorerTest {

    @Test
    void bucketEdges() {
        assertThat(Bucket.forRuns(5)).isEqualTo(Bucket.B0_5);
        assertThat(Bucket.forRuns(6)).isEqualTo(Bucket.B6_10);
        assertThat(Bucket.forRuns(10)).isEqualTo(Bucket.B6_10);
        assertThat(Bucket.forRuns(11)).isEqualTo(Bucket.B11_PLUS);
    }

    @Test
    void rightBucketScoresTen() {
        BucketScorer.Result r = BucketScorer.score(Bucket.B6_10, 8);
        assertThat(r.points()).isEqualTo(10);
        assertThat(r.exact()).isTrue();
    }

    @Test
    void adjacentBucketScoresThree() {
        assertThat(BucketScorer.score(Bucket.B0_5, 8).points()).isEqualTo(3);
        assertThat(BucketScorer.score(Bucket.B11_PLUS, 8).points()).isEqualTo(3);
        assertThat(BucketScorer.score(Bucket.B0_5, 8).exact()).isFalse();
    }

    @Test
    void farBucketScoresNothing() {
        assertThat(BucketScorer.score(Bucket.B0_5, 14).points()).isZero();
        assertThat(BucketScorer.score(Bucket.B11_PLUS, 3).points()).isZero();
    }
}