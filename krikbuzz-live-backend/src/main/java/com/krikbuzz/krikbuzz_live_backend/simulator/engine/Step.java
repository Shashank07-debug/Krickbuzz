package com.krikbuzz.krikbuzz_live_backend.simulator.engine;

public record Step(BallFacts ball, SimState next, boolean overClosed, boolean inningsEnded, boolean cycleEnded) {
}
