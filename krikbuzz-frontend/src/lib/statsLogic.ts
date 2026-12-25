import type { BallView, WicketType } from '../types/match';
import { ballRunsTotal } from './ballFormat';

export interface OverBarDatum {
  over: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: number;
}

export interface RunWormPoint {
  index: number;
  label: string;
  overDecimal: number; // e.g. 1.5 for 1 over 3 balls
  runs: number;
  wickets: number;
  isWicket: boolean;
  seq: number;
}

export interface PartnershipStat {
  runs: number;
  balls: number; // legal balls since last wicket (or start of loaded slice)
  batters: string[];
  partial: boolean;
}

export interface LastWicketStat {
  dismissed: string;
  wicketType: WicketType | null;
  bowler: string;
  overLabel: string;
  scoreAtFall: string;
}

export interface BatterLine {
  name: string;
  runs: number;
  balls: number; // legal balls + no-balls faced
  fours: number;
  sixes: number;
  strikeRate: number;
  out: boolean;
}

export interface BowlerLine {
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number; // bat + wides + no-balls
  wickets: number; // excludes RUN_OUT
  economy: number;
  wides: number;
  noBalls: number;
}

export interface InningsStats {
  innings: number;
  isCompleteInnings: boolean;
  ballsLoaded: number;
  totalRuns: number;
  totalWickets: number;
  extras: number;
  fours: number;
  sixes: number;
  overBars: OverBarDatum[];
  wormPoints: RunWormPoint[];
  partnership: PartnershipStat | null;
  lastWicket: LastWicketStat | null;
  batters: BatterLine[];
  bowlers: BowlerLine[];
}

/**
 * Returns only balls from the latest continuous innings slice (ascending seq).
 * Resets automatically on innings change or simulator loop reset.
 */
export function getCurrentInningsBalls(ballsAsc: BallView[]): BallView[] {
  if (ballsAsc.length === 0) return [];
  const sorted = [...ballsAsc].sort((a, b) => a.seq - b.seq);
  let startIdx = 0;

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (!prev || !curr) continue;
    const inningsChanged = curr.innings !== prev.innings;
    const overWentBack = curr.over < prev.over;
    const runsWentBack = curr.score.runs < prev.score.runs;
    if (inningsChanged || overWentBack || runsWentBack) {
      startIdx = i;
    }
  }

  return sorted.slice(startIdx);
}

/**
 * Determines whether the loaded innings slice begins at the very first ball
 * of the innings (no prior deliveries missing).
 */
export function isSliceCompleteInnings(inningsBalls: BallView[]): boolean {
  const first = inningsBalls[0];
  if (!first) return false;
  if (first.over !== 1) return false;
  // First delivery of an innings has ballInOver <= 1 (0 for wide/no-ball, 1 for legal)
  if (first.legal) {
    return first.ballInOver === 1;
  }
  return first.ballInOver === 0;
}

function formatOversFromLegal(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function computeInningsStats(ballsAsc: BallView[]): InningsStats | null {
  const list = getCurrentInningsBalls(ballsAsc);
  const first = list[0];
  const last = list[list.length - 1];
  if (!first || !last) return null;

  const isCompleteInnings = isSliceCompleteInnings(list);
  const overMap = new Map<number, OverBarDatum>();
  const wormPoints: RunWormPoint[] = [];

  if (isCompleteInnings) {
    wormPoints.push({
      index: 0,
      label: '0.0',
      overDecimal: 0,
      runs: 0,
      wickets: 0,
      isWicket: false,
      seq: first.seq - 1,
    });
  }

  const batterMap = new Map<string, BatterLine>();
  const bowlerMap = new Map<string, BowlerLine>();

  let extras = 0;
  let fours = 0;
  let sixes = 0;
  let lastWicketIdx = -1;
  let lastWicket: LastWicketStat | null = null;

  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!b) continue;
    const total = ballRunsTotal(b);
    extras += b.extras;
    if (b.runsBat === 4) fours++;
    if (b.runsBat === 6) sixes++;

    // Over bars
    const overEntry = overMap.get(b.over) ?? {
      over: b.over,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      extras: 0,
    };
    overEntry.runs += total;
    overEntry.extras += b.extras;
    if (b.legal) overEntry.legalBalls += 1;
    if (b.wicket) overEntry.wickets += 1;
    overMap.set(b.over, overEntry);

    // Run worm points (cumulative score from server score snapshot)
    const completedOvers = Math.max(0, b.over - 1);
    const overDecimal = completedOvers + b.ballInOver / 6;
    wormPoints.push({
      index: wormPoints.length,
      label: `${completedOvers}.${b.ballInOver}`,
      overDecimal,
      runs: b.score.runs,
      wickets: b.score.wickets,
      isWicket: b.wicket,
      seq: b.seq,
    });

    // Batter figures
    const bat = batterMap.get(b.batter) ?? {
      name: b.batter,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      out: false,
    };
    bat.runs += b.runsBat;
    if (b.extraType !== 'WIDE') bat.balls += 1;
    if (b.runsBat === 4) bat.fours += 1;
    if (b.runsBat === 6) bat.sixes += 1;
    batterMap.set(b.batter, bat);

    if (!batterMap.has(b.nonStriker)) {
      batterMap.set(b.nonStriker, {
        name: b.nonStriker,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        out: false,
      });
    }

    if (b.wicket && b.dismissed) {
      const dismissedBat = batterMap.get(b.dismissed) ?? {
        name: b.dismissed,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        out: true,
      };
      dismissedBat.out = true;
      batterMap.set(b.dismissed, dismissedBat);

      lastWicketIdx = i;
      lastWicket = {
        dismissed: b.dismissed,
        wicketType: b.wicketType,
        bowler: b.bowler,
        overLabel: `${completedOvers}.${b.ballInOver}`,
        scoreAtFall: `${b.score.runs}/${b.score.wickets}`,
      };
    }

    // Bowler figures (byes/leg-byes do not count against bowler; RUN_OUT not credited)
    const bowl = bowlerMap.get(b.bowler) ?? {
      name: b.bowler,
      legalBalls: 0,
      overs: '0.0',
      runsConceded: 0,
      wickets: 0,
      economy: 0,
      wides: 0,
      noBalls: 0,
    };
    if (b.legal) bowl.legalBalls += 1;
    if (b.extraType === 'WIDE') {
      bowl.wides += 1;
      bowl.runsConceded += total;
    } else if (b.extraType === 'NO_BALL') {
      bowl.noBalls += 1;
      bowl.runsConceded += total;
    } else if (b.extraType === 'BYE' || b.extraType === 'LEG_BYE') {
      bowl.runsConceded += b.runsBat;
    } else {
      bowl.runsConceded += b.runsBat;
    }
    if (b.wicket && b.wicketType !== 'RUN_OUT') {
      bowl.wickets += 1;
    }
    bowlerMap.set(b.bowler, bowl);
  }

  // Partnership since last wicket (or start of loaded slice)
  const standStart = lastWicketIdx + 1;
  const standBalls = list.slice(standStart);
  let partnership: PartnershipStat | null = null;
  if (standBalls.length > 0) {
    const pRuns = standBalls.reduce((sum, b) => sum + ballRunsTotal(b), 0);
    const pLegal = standBalls.filter((b) => b.legal).length;
    const latestStandBall = standBalls[standBalls.length - 1];
    const batterNames = latestStandBall
      ? Array.from(new Set([latestStandBall.batter, latestStandBall.nonStriker]))
      : [];
    partnership = {
      runs: pRuns,
      balls: pLegal,
      batters: batterNames,
      partial: lastWicketIdx === -1 && !isCompleteInnings,
    };
  }

  const batters = Array.from(batterMap.values())
    .map((bat) => ({
      ...bat,
      strikeRate: bat.balls > 0 ? Math.round((bat.runs * 1000) / bat.balls) / 10 : 0,
    }))
    .filter((bat) => bat.balls > 0 || bat.runs > 0 || bat.out)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls);

  const bowlers = Array.from(bowlerMap.values())
    .map((bowl) => ({
      ...bowl,
      overs: formatOversFromLegal(bowl.legalBalls),
      economy:
        bowl.legalBalls > 0
          ? Math.round((bowl.runsConceded * 600) / bowl.legalBalls) / 100
          : 0,
    }))
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);

  const overBars = Array.from(overMap.values()).sort((a, b) => a.over - b.over);

  return {
    innings: last.innings,
    isCompleteInnings,
    ballsLoaded: list.length,
    totalRuns: isCompleteInnings
      ? last.score.runs
      : list.reduce((sum, b) => sum + ballRunsTotal(b), 0),
    totalWickets: isCompleteInnings
      ? last.score.wickets
      : list.reduce((sum, b) => sum + (b.wicket ? 1 : 0), 0),
    extras,
    fours,
    sixes,
    overBars,
    wormPoints,
    partnership,
    lastWicket,
    batters,
    bowlers,
  };
}
