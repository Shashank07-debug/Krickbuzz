package com.krikbuzz.krikbuzz_live_backend.simulator.engine;

import com.krikbuzz.krikbuzz_live_backend.enums.ExtraType;
import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;
import com.krikbuzz.krikbuzz_live_backend.service.ScoreState;

public record BallFacts(
        int cycle, int innings, int overNo, long overIndex, int ballInOver,
        boolean legal, int runsBat, int extras, ExtraType extraType,
        boolean wicket, WicketType wicketType, String dismissed,
        String batter, String nonStriker, String bowler,
        ScoreState scoreAfter) {
}