import type { BallView, BucketLabel } from '../types/match';
import type { LeaderboardRow, OverScoredMessage } from '../types/live';
import { ballRunsTotal } from './ballFormat';

export const BUCKET_ORDER: BucketLabel[] = ['0-5', '6-10', '11+'];

export function bucketForRuns(runs: number): BucketLabel {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scoreBucket(
  predicted: BucketLabel,
  actualRuns: number
): { points: number; exact: boolean; actualBucket: BucketLabel } {
  const actualBucket = bucketForRuns(actualRuns);
  if (predicted === actualBucket) {
    return { points: 10, exact: true, actualBucket };
  }
  const pIdx = BUCKET_ORDER.indexOf(predicted);
  const aIdx = BUCKET_ORDER.indexOf(actualBucket);
  if (Math.abs(pIdx - aIdx) === 1) {
    return { points: 3, exact: false, actualBucket };
  }
  return { points: 0, exact: false, actualBucket };
}

export interface LocalPick {
  id: string;
  userId: number;
  matchId: string;
  innings: number;
  over: number;
  bucket: BucketLabel;
  submittedAfterSeq: number;
  submittedAt: number;
  status: 'open' | 'settled' | 'unavailable';
  actualRuns?: number;
  actualBucket?: BucketLabel;
  points?: number;
  exact?: boolean;
  settledVia?: 'ws' | 'balls';
  settledAtSeq?: number;
}

/**
 * Computes how many legal balls remain before `nextPredictableOver` starts.
 */
export function ballsUntilOverStarts(
  currentInnings: number,
  currentOver: number,
  legalBallsInCurrentOver: number,
  nextInnings: number,
  nextOver: number,
  oversPerInnings = 5
): number {
  const currentLeft = Math.max(0, 6 - legalBallsInCurrentOver);
  if (nextInnings === currentInnings && nextOver === currentOver + 1) {
    return currentLeft;
  }
  if (nextInnings === currentInnings && nextOver > currentOver) {
    return currentLeft + (nextOver - currentOver - 1) * 6;
  }
  if (nextInnings !== currentInnings) {
    const remainingOversInCurrent = Math.max(0, oversPerInnings - currentOver);
    return currentLeft + remainingOversInCurrent * 6 + Math.max(0, nextOver - 1) * 6;
  }
  return 0;
}

/**
 * Settles an open pick against an incoming `over_scored` WS message if it is
 * the first matching (innings, over) after `submittedAfterSeq`.
 */
export function trySettleWithOverScored(
  pick: LocalPick,
  msg: OverScoredMessage,
  currentMaxSeq: number
): LocalPick | null {
  if (pick.status !== 'open') return null;
  if (pick.matchId !== msg.matchId) return null;
  if (pick.innings !== msg.innings || pick.over !== msg.over) return null;
  if (currentMaxSeq <= pick.submittedAfterSeq) return null;

  const scored = scoreBucket(pick.bucket, msg.runs);
  return {
    ...pick,
    status: 'settled',
    actualRuns: msg.runs,
    actualBucket: scored.actualBucket,
    points: scored.points,
    exact: scored.exact,
    settledVia: 'ws',
    settledAtSeq: currentMaxSeq,
  };
}

/**
 * Fallback settlement when `over_scored` was missed (offline or backgrounded).
 * Inspects loaded balls strictly after `submittedAfterSeq`.
 * If play already moved past the target over without complete balls, marks `unavailable`.
 */
export function trySettleFromBalls(
  pick: LocalPick,
  ballsAsc: BallView[]
): LocalPick | null {
  if (pick.status !== 'open') return null;

  const afterSubmit = ballsAsc.filter((b) => b.seq > pick.submittedAfterSeq);
  if (afterSubmit.length === 0) return null;

  const targetBalls = afterSubmit.filter(
    (b) => b.innings === pick.innings && b.over === pick.over
  );

  // Check if the first occurrence of (innings, over) after submittedAfterSeq finished
  if (targetBalls.length > 0) {
    const firstCluster: BallView[] = [];
    for (const b of targetBalls) {
      const prev = firstCluster[firstCluster.length - 1];
      if (prev && b.ballInOver < prev.ballInOver) break; // next loop started
      firstCluster.push(b);
    }

    const finished = firstCluster.some((b) => b.legal && b.ballInOver === 6);
    if (finished) {
      const totalRuns = firstCluster.reduce((sum, b) => sum + ballRunsTotal(b), 0);
      const scored = scoreBucket(pick.bucket, totalRuns);
      const lastBall = firstCluster[firstCluster.length - 1];
      return {
        ...pick,
        status: 'settled',
        actualRuns: totalRuns,
        actualBucket: scored.actualBucket,
        points: scored.points,
        exact: scored.exact,
        settledVia: 'balls',
        ...(lastBall ? { settledAtSeq: lastBall.seq } : {}),
      };
    }
  }

  // Detect if play has moved past the target over without us having all 6 legal balls
  const latest = afterSubmit[afterSubmit.length - 1];
  if (!latest) return null;

  const passedTarget =
    latest.innings > pick.innings ||
    (latest.innings === pick.innings && latest.over > pick.over);

  if (passedTarget) {
    return {
      ...pick,
      status: 'unavailable',
    };
  }

  return null;
}

export interface LeaderboardMatchResult {
  matchedRow: LeaderboardRow | null;
  ambiguous: boolean;
}

/**
 * Leaderboard rows have no user ID and display names can repeat.
 * Match only when exactly one row matches; never guess on duplicates.
 */
export function matchLeaderboardRow(
  rows: LeaderboardRow[],
  myName: string | null | undefined
): LeaderboardMatchResult {
  if (!myName || !myName.trim()) {
    return { matchedRow: null, ambiguous: false };
  }
  const needle = myName.trim().toLowerCase();
  const matches = rows.filter((r) => r.name.trim().toLowerCase() === needle);
  if (matches.length === 1) {
    return { matchedRow: matches[0] ?? null, ambiguous: false };
  }
  if (matches.length > 1) {
    return { matchedRow: null, ambiguous: true };
  }
  return { matchedRow: null, ambiguous: false };
}
