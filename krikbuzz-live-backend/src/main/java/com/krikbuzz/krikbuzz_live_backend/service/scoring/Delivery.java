package com.krikbuzz.krikbuzz_live_backend.service.scoring;

import com.krikbuzz.krikbuzz_live_backend.enums.ExtraType;
import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;

/**
 * One delivery, before names are attached. The constructor enforces the same rules as the database
 * constraints on the balls table, so an invalid delivery fails in a unit test and not in Postgres.
 */
public record Delivery(int runsBat, int extras, boolean legal, ExtraType extraType,
                       WicketType wicketType, boolean dismissStriker) {

    public Delivery {
        if (runsBat < 0 || runsBat > 6) {
            throw new IllegalArgumentException("runsBat must be 0 to 6");
        }
        boolean extraMatchesLegality = legal
                ? (extraType == null || extraType == ExtraType.BYE || extraType == ExtraType.LEG_BYE)
                : (extraType == ExtraType.WIDE || extraType == ExtraType.NO_BALL);
        if (!extraMatchesLegality) {
            throw new IllegalArgumentException("A wide or no-ball is never legal, and a legal ball has no wide or no-ball");
        }
        if (extraType == null ? extras != 0 : extras < 1) {
            throw new IllegalArgumentException("extras must be 0 without an extra type and at least 1 with one");
        }
        if (wicketType != null && !legal && !(extraType == ExtraType.NO_BALL && wicketType == WicketType.RUN_OUT)) {
            throw new IllegalArgumentException("Only a run-out can fall on a no-ball, and never on a wide");
        }
    }

    public boolean wicket() {
        return wicketType != null;
    }

    public static Delivery legalRuns(int runs) {
        return new Delivery(runs, 0, true, null, null, true);
    }

    public static Delivery wicket(WicketType type, int runsBat, boolean dismissStriker) {
        return new Delivery(runsBat, 0, true, null, type, dismissStriker);
    }

    public static Delivery wide() {
        return new Delivery(0, 1, false, ExtraType.WIDE, null, true);
    }

    public static Delivery noBall(int runsOffBat) {
        return new Delivery(runsOffBat, 1, false, ExtraType.NO_BALL, null, true);
    }
}