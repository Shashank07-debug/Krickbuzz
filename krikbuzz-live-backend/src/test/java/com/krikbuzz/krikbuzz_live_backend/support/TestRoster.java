package com.krikbuzz.krikbuzz_live_backend.support;

import com.krikbuzz.krikbuzz_live_backend.simulator.engine.Roster;
import java.util.List;
import java.util.stream.IntStream;

public final class TestRoster {

    private TestRoster() {
    }

    /** Team A batters A1 to A11 with bowlers A7 to A11. Team B is the same with B names. */
    public static Roster create() {
        List<String> a = IntStream.rangeClosed(1, 11).mapToObj(i -> "A" + i).toList();
        List<String> b = IntStream.rangeClosed(1, 11).mapToObj(i -> "B" + i).toList();
        return new Roster(a, a.subList(6, 11), b, b.subList(6, 11));
    }
}
