package com.krikbuzz.krikbuzz_live_backend.simulator.engine;

public enum SimOutcome {
    DOT(35), SINGLE(30), TWO(8), FOUR(12), SIX(5), WICKET(4), WIDE(4), NO_BALL(2);

    private final int weight;

    SimOutcome(int weight) {
        this.weight = weight;
    }

    public int weight() {
        return weight;
    }
}