import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BallView, MatchView } from '../types/match';
import {
  LiveMatchClient,
  WS_OPEN,
  type WebSocketLike,
} from './liveMatchClient';
import { useMatchStore } from '../stores/useMatchStore';
import { computeBackoffMs, getBootstrapSince } from './ballStoreLogic';

class FakeWebSocket implements WebSocketLike {
  readonly url: string;
  readyState = 0;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  closed = false;

  constructor(url: string) {
    this.url = url;
  }

  emitOpen(): void {
    this.readyState = WS_OPEN;
    this.onopen?.(new Event('open'));
  }

  emitMessage(data: unknown): void {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent<string>);
  }

  emitClose(code = 1006): void {
    this.readyState = 3;
    this.onclose?.({ code } as CloseEvent);
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
  }
}

function makeBall(overrides: Partial<BallView> & { seq: number }): BallView {
  return {
    type: 'ball',
    innings: 1,
    over: 1,
    ballInOver: ((overrides.seq - 1) % 6) + 1,
    legal: true,
    runsBat: 1,
    extras: 0,
    extraType: null,
    wicket: false,
    wicketType: null,
    dismissed: null,
    batter: 'Arjun Rao',
    nonStriker: 'Vikram Sethi',
    bowler: 'Harsh Vyas',
    commentary: `Ball ${overrides.seq}`,
    score: { runs: overrides.seq, wickets: 0, overs: `0.${((overrides.seq - 1) % 6) + 1}`, runRate: 6 },
    ...overrides,
  };
}

function makeMatch(overrides: Partial<MatchView> = {}): MatchView {
  return {
    id: 'demo',
    teamA: 'Bengaluru Blasters',
    teamB: 'Chennai Chargers',
    status: 'LIVE',
    innings: 1,
    over: 1,
    lastSeq: 500,
    score: { runs: 10, wickets: 0, overs: '1.0', runRate: 10 },
    batters: { striker: 'Arjun Rao', nonStriker: 'Vikram Sethi' },
    bowler: 'Harsh Vyas',
    nextPredictableOver: { innings: 1, over: 2 },
    ...overrides,
  };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('ballStoreLogic helpers', () => {
  it('computes bootstrap since window without ever passing 0 when lastSeq > 120', () => {
    expect(getBootstrapSince(1930)).toBe(1810);
    expect(getBootstrapSince(120)).toBe(0);
    expect(getBootstrapSince(40)).toBe(0);
  });

  it('computes jittered exponential backoff capped at 15s', () => {
    expect(computeBackoffMs(0, () => 0)).toBe(1000);
    expect(computeBackoffMs(1, () => 0)).toBe(2000);
    expect(computeBackoffMs(2, () => 0)).toBe(4000);
    expect(computeBackoffMs(3, () => 0)).toBe(8000);
    expect(computeBackoffMs(4, () => 0)).toBe(15_000);
    expect(computeBackoffMs(10, () => 1)).toBe(15_000);
    expect(computeBackoffMs(0, () => 1)).toBe(1250);
  });
});

describe('LiveMatchClient', () => {
  let sockets: FakeWebSocket[];
  let nowMs: number;
  let online: boolean;
  let visible: boolean;
  let client: LiveMatchClient | null;

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    nowMs = 100_000;
    online = true;
    visible = true;
    client = null;
    useMatchStore.getState().resetForMatch('demo');
  });

  afterEach(() => {
    client?.stop();
    vi.useRealTimers();
  });

  function createClient(overrides: {
    fetchMatch?: (id: string) => Promise<MatchView>;
    fetchBallsSince?: (id: string, since: number) => Promise<BallView[]>;
  } = {}) {
    const fetchMatch = vi.fn(overrides.fetchMatch ?? (async () => makeMatch()));
    const fetchBallsSince = vi.fn(
      overrides.fetchBallsSince ?? (async () => [makeBall({ seq: 500 }), makeBall({ seq: 501 })])
    );
    const fetchSummary = vi.fn(async () => null);

    client = new LiveMatchClient({
      fetchMatch,
      fetchBallsSince,
      fetchSummary,
      createWebSocket: (url) => {
        const ws = new FakeWebSocket(url);
        sockets.push(ws);
        return ws;
      },
      now: () => nowMs,
      random: () => 0,
      isOnline: () => online,
      isDocumentVisible: () => visible,
    });

    return { client, fetchMatch, fetchBallsSince, fetchSummary };
  }

  it('bootstraps with since=max(0, lastSeq-120) and opens WS with highest loaded seq', async () => {
    const { client: c, fetchMatch, fetchBallsSince } = createClient({
      fetchMatch: async () => makeMatch({ lastSeq: 1930 }),
      fetchBallsSince: async () => [makeBall({ seq: 1930 }), makeBall({ seq: 1932 })],
    });
    c.start('demo');
    await flushMicrotasks();

    expect(fetchMatch).toHaveBeenCalledTimes(1);
    expect(fetchBallsSince).toHaveBeenCalledWith('demo', 1810, expect.anything());
    expect(sockets).toHaveLength(1);
    expect(sockets[0]?.url).toContain('matchId=demo');
    expect(sockets[0]?.url).toContain('since=1932');
  });

  it('falls back to match.lastSeq when bootstrap returns no balls', async () => {
    const { client: c } = createClient({
      fetchMatch: async () => makeMatch({ lastSeq: 777 }),
      fetchBallsSince: async () => [],
    });
    c.start('demo');
    await flushMicrotasks();

    expect(sockets[0]?.url).toContain('since=777');
  });

  it('deduplicates repeated balls and preserves commentary', async () => {
    const { client: c } = createClient({
      fetchMatch: async () => makeMatch({ lastSeq: 500 }),
      fetchBallsSince: async () => [makeBall({ seq: 500, commentary: 'Initial line' })],
    });
    c.start('demo');
    await flushMicrotasks();
    sockets[0]?.emitOpen();

    sockets[0]?.emitMessage(makeBall({ seq: 500, commentary: null }));
    sockets[0]?.emitMessage(makeBall({ seq: 501, commentary: 'First 501' }));
    sockets[0]?.emitMessage(makeBall({ seq: 501, commentary: null }));

    const state = useMatchStore.getState();
    expect(state.balls.map((b) => b.seq)).toEqual([500, 501]);
    expect(state.balls[0]?.commentary).toBe('Initial line');
    expect(state.balls[1]?.commentary).toBe('First 501');
    expect(state.duplicateCount).toBe(2);
  });

  it('applies early commentary before ball arrives and lets repeated commentary overwrite', async () => {
    const { client: c } = createClient({
      fetchMatch: async () => makeMatch({ lastSeq: 500 }),
      fetchBallsSince: async () => [makeBall({ seq: 500 })],
    });
    c.start('demo');
    await flushMicrotasks();
    sockets[0]?.emitOpen();

    // Commentary arrives BEFORE ball 501
    sockets[0]?.emitMessage({ type: 'commentary', ballSeq: 501, text: 'Fallback line' });
    expect(useMatchStore.getState().balls.map((b) => b.seq)).toEqual([500]);

    // Ball 501 arrives with null commentary -> gets early text immediately
    sockets[0]?.emitMessage(makeBall({ seq: 501, commentary: null }));
    expect(useMatchStore.getState().balls.find((b) => b.seq === 501)?.commentary).toBe(
      'Fallback line'
    );

    // Upgraded LLM commentary overwrites fallback
    sockets[0]?.emitMessage({ type: 'commentary', ballSeq: 501, text: 'Cracked through covers!' });
    expect(useMatchStore.getState().balls.find((b) => b.seq === 501)?.commentary).toBe(
      'Cracked through covers!'
    );
  });

  it('backfills gaps when a ball seq jumps or heartbeat latestSeq moves ahead', async () => {
    const fetchBallsSince = vi.fn(async (_id: string, since: number) => {
      if (since === 380) return [makeBall({ seq: 500 })];
      if (since === 500) return [makeBall({ seq: 501 }), makeBall({ seq: 502 })];
      if (since === 502) return [makeBall({ seq: 503 })];
      return [];
    });
    const { client: c } = createClient({
      fetchMatch: async () => makeMatch({ lastSeq: 500 }),
      fetchBallsSince,
    });
    c.start('demo');
    await flushMicrotasks();
    sockets[0]?.emitOpen();

    // Jump from 500 to 502 (missing 501)
    sockets[0]?.emitMessage(makeBall({ seq: 502 }));
    await flushMicrotasks();
    expect(useMatchStore.getState().balls.map((b) => b.seq)).toEqual([500, 501, 502]);

    // Heartbeat reveals 503 was missed
    sockets[0]?.emitMessage({
      type: 'heartbeat',
      matchId: 'demo',
      latestSeq: 503,
      ts: new Date().toISOString(),
    });
    await flushMicrotasks();
    expect(useMatchStore.getState().balls.map((b) => b.seq)).toEqual([500, 501, 502, 503]);
  });

  it('reconnects with jittered backoff using maxSeenSeq as since value', async () => {
    const { client: c } = createClient({
      fetchMatch: async () => makeMatch({ lastSeq: 500 }),
      fetchBallsSince: async () => [makeBall({ seq: 500 })],
    });
    c.start('demo');
    await flushMicrotasks();
    sockets[0]?.emitOpen();
    sockets[0]?.emitMessage(makeBall({ seq: 504 }));

    // Drop socket -> 1st reconnect at 1000ms with since=504
    sockets[0]?.emitClose(1006);
    expect(useMatchStore.getState().connectionState).toBe('reconnecting');

    await vi.advanceTimersByTimeAsync(999);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);
    expect(sockets[1]?.url).toContain('since=504');

    // Drop again -> 2nd reconnect at 2000ms
    sockets[1]?.emitClose(1006);
    await vi.advanceTimersByTimeAsync(1999);
    expect(sockets).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(3);
  });

  it('reconnects immediately when coming back online or when tab becomes visible', async () => {
    const { client: c } = createClient({
      fetchMatch: async () => makeMatch({ lastSeq: 500 }),
      fetchBallsSince: async () => [makeBall({ seq: 500 })],
    });
    c.start('demo');
    await flushMicrotasks();
    sockets[0]?.emitOpen();

    online = false;
    window.dispatchEvent(new Event('offline'));
    expect(useMatchStore.getState().connectionState).toBe('offline');

    online = true;
    window.dispatchEvent(new Event('online'));
    expect(sockets).toHaveLength(2);
    expect(sockets[1]?.url).toContain('since=500');

    // Simulate drop while hidden, then tab visible
    visible = false;
    sockets[1]?.emitClose(1006);
    visible = true;
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sockets).toHaveLength(3);
  });

  it('detects simulator loop reset and refetches match metadata', async () => {
    const fetchMatch = vi
      .fn<() => Promise<MatchView>>()
      .mockResolvedValueOnce(makeMatch({ innings: 2, over: 5, lastSeq: 530 }))
      .mockResolvedValueOnce(
        makeMatch({ innings: 1, over: 1, lastSeq: 531, nextPredictableOver: { innings: 1, over: 2 } })
      );

    const { client: c } = createClient({
      fetchMatch,
      fetchBallsSince: async () => [
        makeBall({ seq: 530, innings: 2, over: 5, ballInOver: 6, score: { runs: 48, wickets: 3, overs: '5.0', runRate: 9.6 } }),
      ],
    });
    c.start('demo');
    await flushMicrotasks();
    sockets[0]?.emitOpen();

    // New loop starts: seq increments to 531, innings drops 2 -> 1, runs reset to 4
    sockets[0]?.emitMessage(
      makeBall({
        seq: 531,
        innings: 1,
        over: 1,
        ballInOver: 1,
        runsBat: 4,
        score: { runs: 4, wickets: 0, overs: '0.1', runRate: 24 },
      })
    );
    await flushMicrotasks();

    const state = useMatchStore.getState();
    expect(state.loopResetCount).toBe(1);
    expect(state.balls.map((b) => b.seq)).toEqual([531]);
    expect(fetchMatch).toHaveBeenCalledTimes(2);
    expect(state.match?.nextPredictableOver).toEqual({ innings: 1, over: 2 });
  });

  it('detects seq going backwards on heartbeat and clears stale state to reload', async () => {
    const fetchMatch = vi
      .fn<() => Promise<MatchView>>()
      .mockResolvedValueOnce(makeMatch({ lastSeq: 500 }))
      .mockResolvedValueOnce(makeMatch({ lastSeq: 12 }));
    const fetchBallsSince = vi
      .fn<(id: string, since: number) => Promise<BallView[]>>()
      .mockResolvedValueOnce([makeBall({ seq: 500 })])
      .mockResolvedValueOnce([makeBall({ seq: 12 })]);

    const { client: c } = createClient({ fetchMatch, fetchBallsSince });
    c.start('demo');
    await flushMicrotasks();
    sockets[0]?.emitOpen();

    sockets[0]?.emitMessage({
      type: 'heartbeat',
      matchId: 'demo',
      latestSeq: 12,
      ts: new Date().toISOString(),
    });
    await flushMicrotasks();

    expect(fetchMatch).toHaveBeenCalledTimes(2);
    expect(useMatchStore.getState().balls.map((b) => b.seq)).toEqual([12]);
    expect(useMatchStore.getState().maxSeenSeq).toBe(12);
    expect(sockets[1]?.url).toContain('since=12');
  });

  it('refetches match status and shows PAUSED after 10s of unchanged latestSeq with heartbeats', async () => {
    const fetchMatch = vi
      .fn<() => Promise<MatchView>>()
      .mockResolvedValueOnce(makeMatch({ status: 'LIVE', lastSeq: 500 }))
      .mockResolvedValueOnce(makeMatch({ status: 'PAUSED', lastSeq: 500 }));

    const { client: c } = createClient({
      fetchMatch,
      fetchBallsSince: async () => [makeBall({ seq: 500 })],
    });
    c.start('demo');
    await flushMicrotasks();
    sockets[0]?.emitOpen();

    // Advance 6s with heartbeat at same seq
    nowMs += 6000;
    await vi.advanceTimersByTimeAsync(6000);
    sockets[0]?.emitMessage({
      type: 'heartbeat',
      matchId: 'demo',
      latestSeq: 500,
      ts: new Date().toISOString(),
    });
    expect(fetchMatch).toHaveBeenCalledTimes(1);

    // Advance another 5s (total 11s stale) -> checkStalePause triggers refetch -> PAUSED
    nowMs += 5000;
    await vi.advanceTimersByTimeAsync(5000);
    await flushMicrotasks();

    expect(fetchMatch).toHaveBeenCalledTimes(2);
    expect(useMatchStore.getState().match?.status).toBe('PAUSED');
  });

  it('preserves balls that arrive while the initial REST load is still in flight', async () => {
    let resolveBalls!: (balls: BallView[]) => void;
    const { client: c } = createClient({
      fetchMatch: async () => makeMatch({ lastSeq: 500 }),
      fetchBallsSince: () =>
        new Promise<BallView[]>((res) => {
          resolveBalls = res;
        }),
    });

    c.start('demo');
    await flushMicrotasks();

    // While /balls is still pending, ball 501 + early commentary arrive into the store
    useMatchStore.getState().ingestCommentary(501, 'Live early line');
    useMatchStore.getState().ingestBall(makeBall({ seq: 501, commentary: null }), nowMs);

    // Now REST load resolves with balls 499, 500 (missing 501)
    resolveBalls([makeBall({ seq: 499 }), makeBall({ seq: 500 })]);
    await flushMicrotasks();

    const state = useMatchStore.getState();
    expect(state.balls.map((b) => b.seq)).toEqual([499, 500, 501]);
    expect(state.balls[2]?.commentary).toBe('Live early line');
    expect(sockets[0]?.url).toContain('since=501');
  });

  it('sets slowWake flag if initial REST load stalls past 3.5s', async () => {
    const { client: c } = createClient({
      fetchMatch: () => new Promise<MatchView>(() => {}),
    });
    c.start('demo');
    expect(useMatchStore.getState().slowWake).toBe(false);

    await vi.advanceTimersByTimeAsync(3500);
    expect(useMatchStore.getState().slowWake).toBe(true);
  });
});
