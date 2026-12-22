package com.krikbuzz.krikbuzz_live_backend.enums;

import java.util.Arrays;
import java.util.Optional;

public enum Bucket {
    B0_5("0-5"), B6_10("6-10"), B11_PLUS("11+");

    private final String label;

    Bucket(String label) { this.label = label; }

    public String label() { return label; }

    /** Bucket that a runs total falls into. */
    public static Bucket forRuns(int runs) {
        if (runs <= 5) return B0_5;
        if (runs <= 10) return B6_10;
        return B11_PLUS;
    }

    /** Parses the API strings "0-5", "6-10", "11+". Empty means the input was invalid (return 400). */
    public static Optional<Bucket> fromLabel(String text) {
        return Arrays.stream(values()).filter(b -> b.label.equals(text)).findFirst();
    }

    /** One step apart in the order 0-5, 6-10, 11+. */
    public boolean isAdjacentTo(Bucket other) {
        return Math.abs(this.ordinal() - other.ordinal()) == 1;
    }
}