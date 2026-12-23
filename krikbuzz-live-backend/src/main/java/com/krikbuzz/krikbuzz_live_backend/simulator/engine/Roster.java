package com.krikbuzz.krikbuzz_live_backend.simulator.engine;

import java.util.List;

/** Names in batting order, and the names allowed to bowl, for each team. */
public record Roster(List<String> battingA, List<String> bowlersA, List<String> battingB, List<String> bowlersB) {

    public Roster {
        battingA = List.copyOf(battingA);
        bowlersA = List.copyOf(bowlersA);
        battingB = List.copyOf(battingB);
        bowlersB = List.copyOf(bowlersB);
        if (battingA.size() < 3 || battingB.size() < 3) {
            throw new IllegalArgumentException("Each team needs at least 3 batters");
        }
        if (bowlersA.size() < 2 || bowlersB.size() < 2) {
            throw new IllegalArgumentException("Each team needs at least 2 bowlers, so an over never repeats a bowler");
        }
    }

    public List<String> batting(int innings) {
        return innings == 1 ? battingA : battingB;
    }

    /** The side that is not batting. */
    public List<String> bowling(int innings) {
        return innings == 1 ? bowlersB : bowlersA;
    }
}