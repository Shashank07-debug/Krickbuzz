import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BallView, MatchView } from '../types/match';
import {
  EFFECT_DURATIONS_MS,
  EffectController,
  RECONNECT_REPLAY_SUPPRESS_MS,
  classifyBallEffect,
} from './effectController';
import { LiveMatchClient, WS_OPEN, type WebSocketLike } from './liveMatchClient';
import { useMatchStore } from '../stores/useMatchStore';
import { useMotionStore } from '../stores/useMotionStore';

function makeBall(overrides: Partial<BallView> & { seq: number }): BallView {
  return {
    type: 'ball',
    innings: 1,
    over: 2,
    ballInOver: 3,
    legal: true,
    runsBat: 0,
    extras: 0,
    extraType: null,
    wicket: false,
    wicketType: null,
    dismissed: null,
    batter: 'Arjun Rao',
    nonStriker: 'Vikram Sethi',
    bowler: 'Sourav Das',
    commentary: null,
    score: { runs: 20, wickets: 0, overs: '1.3', runRate: 13.33 },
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
    over: 2,
    lastSeq: 100,
    score: { runs: 20, wickets: 0, overs: '1.3', runRate: 13.33 },
    batters: { striker: 'Arjun Rao', nonStriker: 'Vikram Sethi' },
    bowler: 'Sourav Das',
    nextPredictableOver: { innings: 1, over: 3 },
    ...overrides,
  };
}

class FakeWebSocket implements WebSocketLike {
  readonly url: string;
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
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
  emitClose(): void {
    this.readyState = 3;
    this.onclose?.({ code: 1006 } as CloseEvent);
  }
  close(): void {
    this.readyState = 3;
  }
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('EffectController rules & priority', () => {
  it('matches spec durations and keeps over summary under 2s', () => {
    expect(EFFECT_DURATIONS_MS.four).toBe(700);
    expect(EFFECT_DURATIONS_MS.six).toBe(1100);
    expect(EFFECT_DURATIONS_MS.wicket).toBe(1400);
    expect(EFFECT_DURATIONS_MS.over_end).toBeLessThan(2000);
  });

  it('prioritizes wicket > six > four > over_end and emits one effect per seq', () => {
    const wicketAndSix = makeBall({ seq: 1, wicket: true, wicketType: 'RUN_OUT', runsBat: 6, ballInOver: 6 });
    expect(classifyBallEffect(wicketAndSix, { overRuns: 10, overWickets: 1 })?.kind).toBe('wicket');

    const sixAtOverEnd = makeBall({ seq: 2, runsBat: 6, ballInOver: 6, legal: true });
    expect(classifyBallEffect(sixAtOverEnd, { overRuns: 12, overWickets: 0 })?.kind).toBe('six');

    const fourAtOverEnd = makeBall({ seq: 3, runsBat: 4, ballInOver: 6, legal: true });
    expect(classifyBallEffect(fourAtOverEnd, { overRuns: 8, overWickets: 0 })?.kind).toBe('four');

    const singleAtOverEnd = makeBall({ seq: 4, runsBat: 1, ballInOver: 6, legal: true });
    expect(classifyBallEffect(singleAtOverEnd, { overRuns: 5, overWickets: 0 })?.kind).toBe('over_end');
  });

  it('ignores bootstrap, backfill, replay, hidden tab, and duplicate seq', () => {
    const ctrl = new EffectController();

    expect(
      ctrl.handleBall(makeBall({ seq: 1, runsBat: 4 }), 'bootstrap', {
        isDocumentVisible: true,
        nowMs: 1000,
      }).action
    ).toBe('ignore');

    expect(
      ctrl.handleBall(makeBall({ seq: 2, runsBat: 6 }), 'backfill', {
        isDocumentVisible: true,
        nowMs: 1000,
      }).action
    ).toBe('ignore');

    expect(
      ctrl.handleBall(makeBall({ seq: 3, wicket: true }), 'replay', {
        isDocumentVisible: true,
        nowMs: 1000,
      }).action
    ).toBe('ignore');

    // Hidden tab never triggers, and never replays later if same seq re-arrives
    expect(
      ctrl.handleBall(makeBall({ seq: 4, runsBat: 6 }), 'live', {
        isDocumentVisible: false,
        nowMs: 1000,
      }).action
    ).toBe('ignore');
    expect(
      ctrl.handleBall(makeBall({ seq: 4, runsBat: 6 }), 'live', {
        isDocumentVisible: true,
        nowMs: 2000,
      }).action
    ).toBe('ignore');

    // Fresh live ball plays once, duplicate is ignored
    expect(
      ctrl.handleBall(makeBall({ seq: 5, runsBat: 4 }), 'live', {
        isDocumentVisible: true,
        nowMs: 3000,
      })
    ).toMatchObject({ action: 'play', effect: { kind: 'four', seq: 5 } });

    expect(
      ctrl.handleBall(makeBall({ seq: 5, runsBat: 4 }), 'live', {
        isDocumentVisible: true,
        nowMs: 3200,
      }).action
    ).toBe('ignore');
  });

  it('cuts running effect when a new live delivery arrives (never queues)', () => {
    const ctrl = new EffectController();

    const first = ctrl.handleBall(makeBall({ seq: 10, wicket: true }), 'live', {
      isDocumentVisible: true,
      nowMs: 1000,
    });
    expect(first.action).toBe('play');
    expect(first.effect?.kind).toBe('wicket');

    // Plain dot cuts running wicket immediately
    const dot = ctrl.handleBall(makeBall({ seq: 11, runsBat: 0 }), 'live', {
      isDocumentVisible: true,
      nowMs: 1500,
    });
    expect(dot.action).toBe('cut');
    expect(ctrl.getActive()).toBeNull();

    // New six replaces running four immediately
    ctrl.handleBall(makeBall({ seq: 12, runsBat: 4 }), 'live', {
      isDocumentVisible: true,
      nowMs: 2000,
    });
    const six = ctrl.handleBall(makeBall({ seq: 13, runsBat: 6 }), 'live', {
      isDocumentVisible: true,
      nowMs: 2300,
    });
    expect(six.action).toBe('play');
    expect(six.effect?.kind).toBe('six');
    expect(ctrl.getActive()?.seq).toBe(13);
  });

  it('blocks lower-priority direct cheer during an active wicket effect', () => {
    const ctrl = new EffectController();
    ctrl.handleBall(makeBall({ seq: 20, wicket: true }), 'live', {
      isDocumentVisible: true,
      nowMs: 1000,
    });

    const cheer = ctrl.triggerDirect('cheer', 'live', {}, 1400);
    expect(cheer.action).toBe('ignore');
    expect(ctrl.getActive()?.kind).toBe('wicket');
  });
});

describe('LiveMatchClient + EffectController integration', () => {
  let sockets: FakeWebSocket[];
  let nowMs: number;
  let visible: boolean;
  let client: LiveMatchClient | null;
  let ctrl: EffectController;

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    nowMs = 10_000;
    visible = true;
    client = null;
    ctrl = new EffectController();
    useMatchStore.getState().resetForMatch('demo');
    useMotionStore.getState().resetEffects();
  });

  afterEach(() => {
    client?.stop();
    vi.useRealTimers();
  });

  it('stays silent on bootstrap, backfill, reconnect replay, and hidden tab; plays live balls', async () => {
    const fetchBallsSince = vi.fn(async (_id: string, since: number) => {
      if (since === 0) return [makeBall({ seq: 100, wicket: true })];
      if (since === 101) return [makeBall({ seq: 102, runsBat: 6 })];
      return [];
    });

    client = new LiveMatchClient({
      fetchMatch: async () => makeMatch({ lastSeq: 100 }),
      fetchBallsSince,
      fetchSummary: async () => null,
      effectController: ctrl,
      createWebSocket: (url) => {
        const ws = new FakeWebSocket(url);
        sockets.push(ws);
        return ws;
      },
      now: () => nowMs,
      random: () => 0,
      isOnline: () => true,
      isDocumentVisible: () => visible,
    });

    client.start('demo');
    await flushMicrotasks();
    // Bootstrap wicket must NOT trigger
    expect(useMotionStore.getState().activeEffect).toBeNull();

    sockets[0]?.emitOpen();

    // Live four DOES trigger
    sockets[0]?.emitMessage(makeBall({ seq: 101, runsBat: 4 }));
    expect(useMotionStore.getState().activeEffect?.kind).toBe('four');
    expect(useMotionStore.getState().lastLiveSlotSeq).toBe(101);

    // Jump to 103 (gap 102 backfilled as six) -> backfill six must NOT override 103
    sockets[0]?.emitMessage(makeBall({ seq: 103, runsBat: 0 }));
    await flushMicrotasks();
    expect(useMotionStore.getState().activeEffect).toBeNull();

    // Drop and reconnect -> balls arriving during replay suppress window must stay silent
    sockets[0]?.emitClose();
    await vi.advanceTimersByTimeAsync(1000);
    sockets[1]?.emitOpen();
    sockets[1]?.emitMessage(makeBall({ seq: 104, wicket: true }));
    expect(useMotionStore.getState().activeEffect).toBeNull();

    // After suppress window, live six plays
    nowMs += RECONNECT_REPLAY_SUPPRESS_MS + 50;
    sockets[1]?.emitMessage(makeBall({ seq: 105, runsBat: 6 }));
    expect(useMotionStore.getState().activeEffect?.kind).toBe('six');

    // Tab hidden -> new wicket does NOT play and does NOT replay on visible
    visible = false;
    useMotionStore.getState().setActiveEffect(null);
    sockets[1]?.emitMessage(makeBall({ seq: 106, wicket: true }));
    expect(useMotionStore.getState().activeEffect).toBeNull();
    visible = true;
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(useMotionStore.getState().activeEffect).toBeNull();
  });
});
