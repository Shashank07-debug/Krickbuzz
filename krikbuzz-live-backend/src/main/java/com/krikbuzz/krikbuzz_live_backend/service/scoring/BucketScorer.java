package com.krikbuzz.krikbuzz_live_backend.service.scoring;

import com.krikbuzz.krikbuzz_live_backend.enums.Bucket;

public final class BucketScorer {

    public static final int EXACT_POINTS = 10;
    public static final int ADJACENT_POINTS = 3;

    public record Result(int points, boolean exact) {
    }

    private BucketScorer() {
    }

    /** 10 for the right bucket, 3 for a bucket one step away, 0 otherwise. overRuns includes extras. */
    public static Result score(Bucket predicted, int overRuns) {
        Bucket actual = Bucket.forRuns(overRuns);
        if (predicted == actual) {
            return new Result(EXACT_POINTS, true);
        }
        if (predicted.isAdjacentTo(actual)) {
            return new Result(ADJACENT_POINTS, false);
        }
        return new Result(0, false);
    }
}
