import { beforeEach, describe, expect, it } from 'vitest';
import { isJwtExpired, useAuthStore } from '../stores/useAuthStore';
import { useChatStore } from '../stores/useChatStore';
import { usePredictionStore } from '../stores/usePredictionStore';
import {
  ballsUntilOverStarts,
  matchLeaderboardRow,
  scoreBucket,
  trySettleFromBalls,
  trySettleWithOverScored,
  type LocalPick,
} from './predictionLogic';
import { parseApiError } from './api';
import type { BallView } from '../types/match';

function makeFakeJwt(expSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({ sub: '1', role: 'FAN', exp: expSeconds }));
  return `${header}.${payload}.sig`;
}

function makeBall(overrides: Partial<BallView> & { seq: number }): BallView {
  return {
    type: 'ball',
    innings: 1,
    over: 3,
    ballInOver: 1,
    legal: true,
    runsBat: 2,
    extras: 0,
    extraType: null,
    wicket: false,
    wicketType: null,
    dismissed: null,
    batter: 'Arjun Rao',
    nonStriker: 'Vikram Sethi',
    bowler: 'Sourav Das',
    commentary: null,
    score: { runs: 20, wickets: 0, overs: '2.1', runRate: 9.23 },
    ...overrides,
  };
}

describe('Auth store & JWT helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
  });

  it('detects expired vs valid JWT exp claims', () => {
    const nowMs = 1_700_000_000_000;
    const expired = makeFakeJwt(Math.floor(nowMs / 1000) - 10);
    const valid = makeFakeJwt(Math.floor(nowMs / 1000) + 3600);
    expect(isJwtExpired(expired, nowMs)).toBe(true);
    expect(isJwtExpired(valid, nowMs)).toBe(false);
  });

  it('sets session and logs out cleanly with optional notice', () => {
    useAuthStore.getState().setSession('tok', {
      id: 7,
      email: 'fan@example.com',
      name: 'Rohan',
      role: 'FAN',
    });
    expect(useAuthStore.getState().user?.name).toBe('Rohan');

    useAuthStore.getState().logout('Session expired');
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().notice).toBe('Session expired');
  });
});

describe('Prediction logic & settlement', () => {
  beforeEach(() => {
    window.localStorage.clear();
    usePredictionStore.getState().clearForUser(1);
  });

  it('scores exact (10), adjacent (3), and opposite (0) buckets accurately', () => {
    expect(scoreBucket('0-5', 5)).toEqual({ points: 10, exact: true, actualBucket: '0-5' });
    expect(scoreBucket('6-10', 8)).toEqual({ points: 10, exact: true, actualBucket: '6-10' });
    expect(scoreBucket('11+', 14)).toEqual({ points: 10, exact: true, actualBucket: '11+' });
    expect(scoreBucket('0-5', 7)).toEqual({ points: 3, exact: false, actualBucket: '6-10' });
    expect(scoreBucket('11+', 9)).toEqual({ points: 3, exact: false, actualBucket: '6-10' });
    expect(scoreBucket('0-5', 12)).toEqual({ points: 0, exact: false, actualBucket: '11+' });
  });

  it('calculates legal balls remaining before next over starts', () => {
    expect(ballsUntilOverStarts(1, 2, 4, 1, 3)).toBe(2);
    expect(ballsUntilOverStarts(1, 5, 5, 2, 1)).toBe(1);
    expect(ballsUntilOverStarts(1, 4, 6, 2, 1)).toBe(6);
  });

  it('settles via over_scored only after submittedAfterSeq and only once', () => {
    const pick: LocalPick = {
      id: 'p1',
      userId: 1,
      matchId: 'demo',
      innings: 1,
      over: 3,
      bucket: '6-10',
      submittedAfterSeq: 100,
      submittedAt: 1000,
      status: 'open',
    };

    // Event before/at submittedAfterSeq must be ignored
    expect(
      trySettleWithOverScored(
        pick,
        { type: 'over_scored', matchId: 'demo', innings: 1, over: 3, runs: 8, bucket: '6-10' },
        100
      )
    ).toBeNull();

    const settled = trySettleWithOverScored(
      pick,
      { type: 'over_scored', matchId: 'demo', innings: 1, over: 3, runs: 8, bucket: '6-10' },
      115
    );
    expect(settled).toMatchObject({ status: 'settled', points: 10, exact: true, settledVia: 'ws' });

    // Second event for next loop must NOT re-settle
    expect(
      settled &&
        trySettleWithOverScored(
          settled,
          { type: 'over_scored', matchId: 'demo', innings: 1, over: 3, runs: 1, bucket: '0-5' },
          180
        )
    ).toBeNull();
  });

  it('falls back to loaded balls or marks unavailable when over_scored was missed', () => {
    const pick: LocalPick = {
      id: 'p2',
      userId: 1,
      matchId: 'demo',
      innings: 1,
      over: 3,
      bucket: '11+',
      submittedAfterSeq: 100,
      submittedAt: 1000,
      status: 'open',
    };

    const completeOver: BallView[] = [
      makeBall({ seq: 101, runsBat: 2, ballInOver: 1 }),
      makeBall({ seq: 102, runsBat: 4, ballInOver: 2 }),
      makeBall({ seq: 103, runsBat: 0, extras: 1, extraType: 'WIDE', legal: false, ballInOver: 2 }),
      makeBall({ seq: 104, runsBat: 6, ballInOver: 3 }),
      makeBall({ seq: 105, runsBat: 0, ballInOver: 4 }),
      makeBall({ seq: 106, runsBat: 0, ballInOver: 5 }),
      makeBall({ seq: 107, runsBat: 0, ballInOver: 6 }),
    ];

    const fromBalls = trySettleFromBalls(pick, completeOver);
    expect(fromBalls).toMatchObject({
      status: 'settled',
      actualRuns: 13,
      actualBucket: '11+',
      points: 10,
      settledVia: 'balls',
    });

    // If only over 4 balls exist after submittedAfterSeq -> unavailable
    const missedOver = [makeBall({ seq: 120, innings: 1, over: 4, ballInOver: 1 })];
    expect(trySettleFromBalls(pick, missedOver)).toMatchObject({ status: 'unavailable' });
  });

  it('matches leaderboard name only when unique and flags duplicate names as ambiguous', () => {
    const unique = [
      { rank: 1, name: 'Ananya', points: 20, correct: 2 },
      { rank: 2, name: 'Rohan', points: 10, correct: 1 },
    ];
    expect(matchLeaderboardRow(unique, 'rohan')).toEqual({
      matchedRow: unique[1],
      ambiguous: false,
    });

    const dupes = [
      { rank: 1, name: 'Rohan', points: 20, correct: 2 },
      { rank: 2, name: 'rohan', points: 10, correct: 1 },
    ];
    expect(matchLeaderboardRow(dupes, 'Rohan')).toEqual({
      matchedRow: null,
      ambiguous: true,
    });
  });
});

describe('Chat store optimistic send & rollback', () => {
  beforeEach(() => {
    useChatStore.getState().resetForMatch('demo');
  });

  it('adds optimistic message, deduplicates WS echo, and rolls back on failure', () => {
    const store = useChatStore.getState();
    store.addOptimistic('tmp-1', 'Rohan', 'Great boundary!');
    expect(useChatStore.getState().messages).toHaveLength(1);
    expect(useChatStore.getState().messages[0]?.status).toBe('sending');

    // WS echo arrives BEFORE HTTP 201
    store.ingestLiveMessage({
      type: 'chat',
      id: 42,
      name: 'Rohan',
      text: 'Great boundary!',
      createdAt: new Date().toISOString(),
    });
    store.confirmOptimistic('tmp-1', {
      type: 'chat',
      id: 42,
      name: 'Rohan',
      text: 'Great boundary!',
      createdAt: new Date().toISOString(),
    });
    expect(useChatStore.getState().messages).toHaveLength(1);
    expect(useChatStore.getState().messages[0]?.id).toBe(42);
    expect(useChatStore.getState().messages[0]?.status).toBe('confirmed');

    // Failed message rolls back cleanly
    store.addOptimistic('tmp-2', 'Rohan', 'blocked text');
    expect(useChatStore.getState().messages).toHaveLength(2);
    store.rollbackOptimistic('tmp-2');
    expect(useChatStore.getState().messages).toHaveLength(1);
  });
});

describe('Defensive API error parsing', () => {
  it('handles empty 404 bodies and ChatController errors omitting timestamp', async () => {
    const empty404 = new Response('', { status: 404, statusText: 'Not Found' });
    const err1 = await parseApiError(empty404);
    expect(err1.status).toBe(404);
    expect(err1.message).toBe('Match not found');

    const chat422 = new Response(
      JSON.stringify({ status: 422, error: 'MESSAGE_BLOCKED', message: 'Message blocked by moderation' }),
      { status: 422, headers: { 'Content-Type': 'application/json' } }
    );
    const err2 = await parseApiError(chat422);
    expect(err2.status).toBe(422);
    expect(err2.code).toBe('MESSAGE_BLOCKED');
  });
});
