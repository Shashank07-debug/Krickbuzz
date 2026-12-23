package com.krikbuzz.krikbuzz_live_backend.simulator.engine;

import com.krikbuzz.krikbuzz_live_backend.service.scoring.Delivery;
import com.krikbuzz.krikbuzz_live_backend.service.scoring.OverIndex;
import com.krikbuzz.krikbuzz_live_backend.service.ScoreState;
import java.util.ArrayList;
import java.util.List;

/**
 * Where the match is before the next delivery. Pure and immutable: apply() returns what to store and the
 * next state. Rules: an odd number of bat runs swaps the batters, the end of an over swaps them again and
 * brings on the next bowler, a wicket brings in the next batter in batting order, and an innings ends after
 * oversPerInnings * 6 legal balls.
 */
public record SimState(
        int cycle, int innings, int over, int legalBallsInOver, ScoreState score,
        String striker, String nonStriker, String bowler, List<String> dismissed) {

    public static final int BALLS_PER_OVER = 6;

    public SimState {
        dismissed = List.copyOf(dismissed);
    }

    public static SimState start(int cycle, int innings, Roster roster) {
        List<String> batting = roster.batting(innings);
        return new SimState(cycle, innings, 1, 0, ScoreState.ZERO,
                batting.get(0), batting.get(1), roster.bowling(innings).get(0), List.of());
    }

    public Step apply(Delivery d, Roster roster, int oversPerInnings) {
        int ballInOver = legalBallsInOver + (d.legal() ? 1 : 0);
        ScoreState newScore = score.after(d);
        String dismissedName = d.wicket() ? (d.dismissStriker() ? striker : nonStriker) : null;

        BallFacts facts = new BallFacts(
                cycle, innings, over, OverIndex.of(cycle, innings, over, oversPerInnings), ballInOver,
                d.legal(), d.runsBat(), d.extras(), d.extraType(),
                d.wicket(), d.wicketType(), dismissedName,
                striker, nonStriker, bowler, newScore);

        boolean overClosed = d.legal() && ballInOver == BALLS_PER_OVER;
        boolean inningsEnded = newScore.legalBalls() >= oversPerInnings * BALLS_PER_OVER;
        boolean cycleEnded = inningsEnded && innings == 2;

        if (inningsEnded) {
            SimState fresh = cycleEnded ? start(cycle + 1, 1, roster) : start(cycle, 2, roster);
            return new Step(facts, fresh, true, true, cycleEnded);
        }

        String newStriker = striker;
        String newNonStriker = nonStriker;
        List<String> newDismissed = dismissed;

        if (d.wicket()) {
            newDismissed = append(dismissed, dismissedName);
            String survivor = d.dismissStriker() ? nonStriker : striker;
            String replacement = nextBatter(roster.batting(innings), newDismissed, survivor);
            if (d.dismissStriker()) {
                newStriker = replacement;
            } else {
                newNonStriker = replacement;
            }
        }
        if (d.runsBat() % 2 == 1) {
            String tmp = newStriker;
            newStriker = newNonStriker;
            newNonStriker = tmp;
        }

        String newBowler = bowler;
        int newOver = over;
        int newLegalBalls = ballInOver;
        if (overClosed) {
            String tmp = newStriker;
            newStriker = newNonStriker;
            newNonStriker = tmp;
            newBowler = nextBowler(roster.bowling(innings), bowler);
            newOver = over + 1;
            newLegalBalls = 0;
        }

        SimState next = new SimState(cycle, innings, newOver, newLegalBalls, newScore,
                newStriker, newNonStriker, newBowler, newDismissed);
        return new Step(facts, next, overClosed, false, false);
    }

    private static String nextBatter(List<String> battingOrder, List<String> out, String survivor) {
        for (String name : battingOrder) {
            if (!out.contains(name) && !name.equals(survivor)) {
                return name;
            }
        }
        throw new IllegalStateException("No batter left to come in");
    }

    private static String nextBowler(List<String> bowlers, String current) {
        int i = bowlers.indexOf(current);
        return bowlers.get((i + 1) % bowlers.size());
    }

    private static List<String> append(List<String> list, String item) {
        List<String> copy = new ArrayList<>(list);
        copy.add(item);
        return copy;
    }
}