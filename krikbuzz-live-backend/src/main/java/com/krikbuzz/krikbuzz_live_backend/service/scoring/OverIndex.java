package com.krikbuzz.krikbuzz_live_backend.service.scoring;
/**
 * Turns (cycle, innings, over) into one number that never repeats, even when the simulator loops.
 * With 5 overs per innings: cycle 1 innings 1 over 1 is 1, cycle 1 innings 2 over 1 is 6, cycle 2 innings 1 over 1 is 11.
 */
public final class OverIndex {

    public record Position(int cycle, int innings, int over) {
    }

    private OverIndex() {
    }

    public static long of(int cycle, int innings, int over, int oversPerInnings) {
        if (oversPerInnings < 1) {
            throw new IllegalArgumentException("oversPerInnings must be at least 1");
        }
        if (cycle < 1) {
            throw new IllegalArgumentException("cycle must be at least 1");
        }
        if (innings < 1 || innings > 2) {
            throw new IllegalArgumentException("innings must be 1 or 2");
        }
        if (over < 1 || over > oversPerInnings) {
            throw new IllegalArgumentException("over must be between 1 and " + oversPerInnings);
        }
        long inningsBlock = (cycle - 1L) * 2 + (innings - 1);
        return inningsBlock * oversPerInnings + over;
    }

    public static Position positionOf(long overIndex, int oversPerInnings) {
        if (oversPerInnings < 1 || overIndex < 1) {
            throw new IllegalArgumentException("overIndex and oversPerInnings must be at least 1");
        }
        long zeroBased = overIndex - 1;
        int over = (int) (zeroBased % oversPerInnings) + 1;
        long block = zeroBased / oversPerInnings;
        return new Position((int) (block / 2) + 1, (int) (block % 2) + 1, over);
    }
}