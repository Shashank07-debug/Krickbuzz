package com.krikbuzz.krikbuzz_live_backend.service;

import java.util.*;

import com.krikbuzz.krikbuzz_live_backend.entity.Ball;
import com.krikbuzz.krikbuzz_live_backend.enums.ExtraType;
import com.krikbuzz.krikbuzz_live_backend.enums.WicketType;

public final class ScorecardCalculator {

    public record Batting(String name, int runs, int balls, int fours, int sixes,
                          double strikeRate, boolean out, String howOut) {
    }

    public record Bowling(String name, String overs, int maidens, int runs, int wickets, double economy) {
    }

    public record Card(List<Batting> batting, List<Bowling> bowling, int total, int wickets,
                       String overs, int extras) {
    }

    private static final class Bat {
        int runs, balls, fours, sixes;
        String howOut;
    }

    private static final class Bowl {
        int balls, runs, wickets, maidens;
    }

    private ScorecardCalculator() {
    }

    /** Balls of one innings, in seq order. */
    public static Card of(List<Ball> list) {
        Map<String, Bat> batting = new LinkedHashMap<>();
        Map<String, Bowl> bowling = new LinkedHashMap<>();
        Map<Integer, int[]> overs = new HashMap<>();      // over -> {legal balls, runs charged}
        Map<Integer, String> overBowler = new HashMap<>();
        int total = 0, wickets = 0, legal = 0, extras = 0;

        for (Ball b : list) {
            Bat bat = batting.computeIfAbsent(b.getBatter(), k -> new Bat());
            batting.computeIfAbsent(b.getNonStriker(), k -> new Bat());
            Bowl bowl = bowling.computeIfAbsent(b.getBowler(), k -> new Bowl());

            bat.runs += b.getRunsBat();
            if (b.getExtraType() != ExtraType.WIDE) bat.balls++;
            if (b.getRunsBat() == 4) bat.fours++;
            if (b.getRunsBat() == 6) bat.sixes++;

            boolean charged = b.getExtraType() == ExtraType.WIDE || b.getExtraType() == ExtraType.NO_BALL;
            int conceded = b.getRunsBat() + (charged ? b.getExtras() : 0);
            bowl.runs += conceded;
            if (b.isLegal()) {
                bowl.balls++;
                legal++;
            }
            if (b.isWicket()) {
                wickets++;
                boolean runOut = b.getWicketType() == WicketType.RUN_OUT;
                if (!runOut) bowl.wickets++;
                batting.computeIfAbsent(b.getDismissed(), k -> new Bat()).howOut =
                        runOut ? "run out" : b.getWicketType().name().toLowerCase() + " b " + b.getBowler();
            }
            int[] over = overs.computeIfAbsent(b.getOverNo(), k -> new int[2]);
            if (b.isLegal()) over[0]++;
            over[1] += conceded;
            overBowler.put(b.getOverNo(), b.getBowler());
            total += b.getRunsBat() + b.getExtras();
            extras += b.getExtras();
        }

        overs.forEach((no, o) -> {
            if (o[0] == 6 && o[1] == 0) bowling.get(overBowler.get(no)).maidens++;
        });

        List<Batting> bats = batting.entrySet().stream().map(e -> {
            Bat x = e.getValue();
            return new Batting(e.getKey(), x.runs, x.balls, x.fours, x.sixes,
                    ratio(x.runs * 100.0, x.balls), x.howOut != null, x.howOut);
        }).toList();
        List<Bowling> bowls = bowling.entrySet().stream().map(e -> {
            Bowl x = e.getValue();
            return new Bowling(e.getKey(), overs(x.balls), x.maidens, x.runs, x.wickets,
                    ratio(x.runs * 6.0, x.balls));
        }).toList();
        return new Card(bats, bowls, total, wickets, overs(legal), extras);
    }

    public static String overs(int balls) {
        return balls / 6 + "." + balls % 6;
    }

    public static double ratio(double top, long bottom) {
        return bottom == 0 ? 0 : Math.round(top * 100 / bottom) / 100.0;
    }
}