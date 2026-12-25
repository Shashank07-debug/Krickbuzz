import type { BallView } from '../types/match';

export const BOOTSTRAP_WINDOW_BALLS = 120;
export const BACKOFF_BASE_MS = 1000;
export const BACKOFF_MAX_MS = 15_000;
export const PAUSE_STALE_MS = 10_000;
export const SLOW_WAKE_MS = 3_500;

export function getBootstrapSince(lastSeq: number): number {
  return Math.max(0, Math.floor(lastSeq) - BOOTSTRAP_WINDOW_BALLS);
}

/**
 * Exponential backoff: 1s, 2s, 4s, 8s, capped at 15s, with 0-25% positive jitter.
 */
export function computeBackoffMs(attempt: number, random: () => number = Math.random): number {
  const exp = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempt));
  const jitter = exp * 0.25 * Math.min(1, Math.max(0, random()));
  return Math.min(BACKOFF_MAX_MS, Math.round(exp + jitter));
}

/**
 * Detects when the simulator wrapped to a new loop or new innings.
 * BallView omits cycle and overIndex, so we compare innings, over, and runs.
 */
export function isLoopOrInningsReset(prev: BallView, next: BallView): boolean {
  if (next.innings < prev.innings) return true;
  if (next.innings === prev.innings && next.over < prev.over) return true;
  if (next.innings === prev.innings && next.score.runs < prev.score.runs) return true;
  return false;
}

/**
 * True when the simulator explicitly started a brand-new loop (innings 2 -> 1, or
 * same innings resetting back to over 1 / lower runs).
 */
export function isNewLoopStart(prev: BallView, next: BallView): boolean {
  if (next.innings < prev.innings) return true;
  if (next.innings === prev.innings && next.over < prev.over) return true;
  if (next.innings === prev.innings && next.score.runs < prev.score.runs) return true;
  return false;
}

/**
 * Filters a sorted ascending list of balls down to the latest simulator loop
 * (so old loops from the 120-ball bootstrap window do not pollute the feed).
 */
export function filterToLatestLoop(ballsAsc: BallView[]): BallView[] {
  if (ballsAsc.length <= 1) return ballsAsc;
  let startIdx = 0;
  for (let i = 1; i < ballsAsc.length; i++) {
    const prev = ballsAsc[i - 1];
    const curr = ballsAsc[i];
    if (prev && curr && isNewLoopStart(prev, curr)) {
      startIdx = i;
    }
  }
  return ballsAsc.slice(startIdx);
}

export function applyPendingCommentary(
  ball: BallView,
  pendingCommentary: Record<number, string>
): BallView {
  const pending = pendingCommentary[ball.seq];
  if (pending !== undefined) {
    return { ...ball, commentary: pending };
  }
  return ball;
}

/**
 * Returns the seq right before the earliest detected gap above `anchorSeq`,
 * or null if all balls after `anchorSeq` are contiguous.
 */
export function findGapSince(sortedSeqs: number[], anchorSeq: number): number | null {
  if (sortedSeqs.length === 0) return null;
  let prev = sortedSeqs[0] ?? anchorSeq;
  for (let i = 1; i < sortedSeqs.length; i++) {
    const curr = sortedSeqs[i] ?? prev;
    if (curr > prev + 1) {
      return prev;
    }
    prev = curr;
  }
  return null;
}

export function getHighestSeq(balls: BallView[]): number | null {
  if (balls.length === 0) return null;
  let max = balls[0]?.seq ?? 0;
  for (let i = 1; i < balls.length; i++) {
    const seq = balls[i]?.seq ?? max;
    if (seq > max) max = seq;
  }
  return max;
}
