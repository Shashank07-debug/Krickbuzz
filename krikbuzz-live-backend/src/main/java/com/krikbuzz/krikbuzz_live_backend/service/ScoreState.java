package com.krikbuzz.krikbuzz_live_backend.service;

import com.krikbuzz.krikbuzz_live_backend.entity.ScoreSnapshot;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.Delivery;

/** Runs, wickets and legal balls in the current innings. Immutable. */
public record ScoreState(int runs, int wickets, int legalBalls) {

    public static final ScoreState ZERO = new ScoreState(0, 0, 0);

    public ScoreState after(Delivery d) {
        return new ScoreState(
                runs + d.runsBat() + d.extras(),
                wickets + (d.wicket() ? 1 : 0),
                legalBalls + (d.legal() ? 1 : 0));
    }

    public static ScoreState from(ScoreSnapshot s) {
        return new ScoreState(s.getRuns(), s.getWickets(), s.getLegalBalls());
    }

    public ScoreSnapshot toSnapshot() {
        return new ScoreSnapshot(runs, wickets, legalBalls);
    }
}