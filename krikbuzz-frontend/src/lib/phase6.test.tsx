import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BallView, MatchSummary, MatchView } from '../types/match';
import { computeInningsStats, getCurrentInningsBalls, isSliceCompleteInnings } from './statsLogic';
import { readLastScorecard, saveLastScorecard } from './scorecardCache';
import { LiveMatchClient, WS_OPEN, type WebSocketLike } from './liveMatchClient';
import { EffectController } from './effectController';
import { ApiError } from './api';
import * as apiModule from './api';
import { useAuthStore } from '../stores/useAuthStore';
import { useMatchStore } from '../stores/useMatchStore';
import AdminPage from '../pages/AdminPage';

function makeMatch(overrides: Partial<MatchView> = {}): MatchView {
  return {
    id: 'demo',
    teamA: 'Mumbai Mavericks',
    teamB: 'Delhi Defenders',
    status: 'LIVE',
    innings: 1,
    over: 2,
    lastSeq: 12,
    score: { runs: 18, wickets: 1, overs: '1.3', runRate: 12 },
    batters: { striker: 'Rohan Iyer', nonStriker: 'Karan Nair' },
    bowler: 'Dev Patel',
    nextPredictableOver: { innings: 1, over: 3 },
    ...overrides,
  };
}

function makeBall(overrides: Partial<BallView> = {}): BallView {
  return {
    type: 'ball',
    seq: 1,
    innings: 1,
    over: 1,
    ballInOver: 1,
    legal: true,
    runsBat: 0,
    extras: 0,
    extraType: null,
    wicket: false,
    wicketType: null,
    dismissed: null,
    batter: 'A. Sharma',
    nonStriker: 'R. Verma',
    bowler: 'J. Bumrah',
    commentary: 'dot ball',
    score: { runs: 0, wickets: 0, overs: '0.1', runRate: 0 },
    ...overrides,
  };
}

function makeValidJwt(role: 'FAN' | 'ADMIN' = 'ADMIN'): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(
    JSON.stringify({ sub: '42', role, exp })
  )}.sig`;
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
  close(): void {
    this.readyState = 3;
  }
}

describe('statsLogic', () => {
  it('returns null when there are no balls', () => {
    expect(computeInningsStats([])).toBeNull();
    expect(getCurrentInningsBalls([])).toEqual([]);
  });

  it('computes complete innings stats accurately including extras and bowler rules', () => {
    const balls: BallView[] = [
      makeBall({
        seq: 1,
        over: 1,
        ballInOver: 1,
        runsBat: 4,
        score: { runs: 4, wickets: 0, overs: '0.1', runRate: 24 },
      }),
      makeBall({
        seq: 2,
        over: 1,
        ballInOver: 1,
        legal: false,
        runsBat: 0,
        extras: 1,
        extraType: 'WIDE',
        score: { runs: 5, wickets: 0, overs: '0.1', runRate: 30 },
      }),
      makeBall({
        seq: 3,
        over: 1,
        ballInOver: 2,
        runsBat: 0,
        extras: 2,
        extraType: 'LEG_BYE',
        score: { runs: 7, wickets: 0, overs: '0.2', runRate: 21 },
      }),
      makeBall({
        seq: 4,
        over: 1,
        ballInOver: 2,
        legal: false,
        runsBat: 6,
        extras: 1,
        extraType: 'NO_BALL',
        score: { runs: 14, wickets: 0, overs: '0.2', runRate: 42 },
      }),
      makeBall({
        seq: 5,
        over: 1,
        ballInOver: 3,
        wicket: true,
        wicketType: 'BOWLED',
        dismissed: 'A. Sharma',
        score: { runs: 14, wickets: 1, overs: '0.3', runRate: 28 },
      }),
      makeBall({
        seq: 6,
        over: 2,
        ballInOver: 1,
        batter: 'R. Verma',
        nonStriker: 'V. Kohli',
        bowler: 'M. Shami',
        wicket: true,
        wicketType: 'RUN_OUT',
        dismissed: 'V. Kohli',
        runsBat: 1,
        score: { runs: 15, wickets: 2, overs: '1.1', runRate: 12.86 },
      }),
      makeBall({
        seq: 7,
        over: 2,
        ballInOver: 2,
        batter: 'R. Verma',
        nonStriker: 'S. Iyer',
        bowler: 'M. Shami',
        runsBat: 4,
        score: { runs: 19, wickets: 2, overs: '1.2', runRate: 14.25 },
      }),
    ];

    const stats = computeInningsStats(balls);
    expect(stats).not.toBeNull();
    expect(stats!.isCompleteInnings).toBe(true);
    expect(stats!.totalRuns).toBe(19);
    expect(stats!.totalWickets).toBe(2);
    expect(stats!.extras).toBe(4);
    expect(stats!.fours).toBe(2);
    expect(stats!.sixes).toBe(1);

    // Run worm starts at 0.0 for complete innings + 7 balls
    expect(stats!.wormPoints).toHaveLength(8);
    expect(stats!.wormPoints[0]?.runs).toBe(0);
    expect(stats!.wormPoints.filter((p) => p.isWicket)).toHaveLength(2);

    // Over bars group runs, extras, wickets
    expect(stats!.overBars).toEqual([
      { over: 1, runs: 14, wickets: 1, legalBalls: 3, extras: 4 },
      { over: 2, runs: 5, wickets: 1, legalBalls: 2, extras: 0 },
    ]);

    // Partnership resets after last wicket (seq 6)
    expect(stats!.partnership).toEqual({
      runs: 4,
      balls: 1,
      batters: ['R. Verma', 'S. Iyer'],
      partial: false,
    });

    expect(stats!.lastWicket).toEqual({
      dismissed: 'V. Kohli',
      wicketType: 'RUN_OUT',
      bowler: 'M. Shami',
      overLabel: '1.1',
      scoreAtFall: '15/2',
    });

    // Batter A. Sharma: 4 + 6 = 10 runs, faces legal ball 1, leg bye 3, no-ball 4, wicket 5 (wide excluded)
    const sharma = stats!.batters.find((b) => b.name === 'A. Sharma');
    expect(sharma).toMatchObject({ runs: 10, balls: 4, fours: 1, sixes: 1, out: true });

    // Bowler J. Bumrah: 4 + 1 (wide) + 7 (no-ball+6) = 12 runs (leg-bye excluded), 1 wicket (BOWLED)
    const bumrah = stats!.bowlers.find((b) => b.name === 'J. Bumrah');
    expect(bumrah).toMatchObject({
      legalBalls: 3,
      overs: '0.3',
      runsConceded: 12,
      wickets: 1,
      wides: 1,
      noBalls: 1,
    });

    // Bowler M. Shami: RUN_OUT is NOT credited to bowler
    const shami = stats!.bowlers.find((b) => b.name === 'M. Shami');
    expect(shami).toMatchObject({
      legalBalls: 2,
      overs: '0.2',
      runsConceded: 5,
      wickets: 0,
    });
  });

  it('flags partial slices honestly and does not start run worm at 0', () => {
    const partialBalls: BallView[] = [
      makeBall({
        seq: 50,
        over: 4,
        ballInOver: 2,
        runsBat: 2,
        score: { runs: 42, wickets: 1, overs: '3.2', runRate: 12.6 },
      }),
      makeBall({
        seq: 51,
        over: 4,
        ballInOver: 3,
        runsBat: 4,
        score: { runs: 46, wickets: 1, overs: '3.3', runRate: 13.1 },
      }),
    ];

    expect(isSliceCompleteInnings(partialBalls)).toBe(false);
    const stats = computeInningsStats(partialBalls)!;
    expect(stats.isCompleteInnings).toBe(false);
    expect(stats.totalRuns).toBe(6);
    expect(stats.totalWickets).toBe(0);
    expect(stats.wormPoints).toHaveLength(2);
    expect(stats.wormPoints[0]?.runs).toBe(42);
    expect(stats.partnership?.partial).toBe(true);
  });

  it('recognizes a wide/no-ball as the very first delivery of a complete innings', () => {
    const firstBallWide = makeBall({
      seq: 1,
      over: 1,
      ballInOver: 0,
      legal: false,
      extraType: 'WIDE',
      extras: 1,
      score: { runs: 1, wickets: 0, overs: '0.0', runRate: 0 },
    });
    expect(isSliceCompleteInnings([firstBallWide])).toBe(true);
  });

  it('resets stats slice on innings change and on simulator loop reset', () => {
    const mixed: BallView[] = [
      makeBall({
        seq: 10,
        innings: 1,
        over: 3,
        ballInOver: 6,
        runsBat: 4,
        score: { runs: 30, wickets: 1, overs: '3.0', runRate: 10 },
      }),
      makeBall({
        seq: 11,
        innings: 2,
        over: 1,
        ballInOver: 1,
        runsBat: 6,
        score: { runs: 6, wickets: 0, overs: '0.1', runRate: 36 },
      }),
      makeBall({
        seq: 12,
        innings: 2,
        over: 2,
        ballInOver: 1,
        runsBat: 1,
        score: { runs: 7, wickets: 0, overs: '1.1', runRate: 6 },
      }),
      // Loop reset: seq rises, innings/over/runs go backwards
      makeBall({
        seq: 13,
        innings: 1,
        over: 1,
        ballInOver: 1,
        runsBat: 2,
        score: { runs: 2, wickets: 0, overs: '0.1', runRate: 12 },
      }),
    ];

    const slice = getCurrentInningsBalls(mixed);
    expect(slice.map((b) => b.seq)).toEqual([13]);

    const stats = computeInningsStats(mixed)!;
    expect(stats.innings).toBe(1);
    expect(stats.isCompleteInnings).toBe(true);
    expect(stats.totalRuns).toBe(2);
    expect(stats.sixes).toBe(0);
  });
});

describe('AdminPage role guard and controls', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      token: null,
      user: null,
      notice: null,
    });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('prompts signed-out users to sign in', () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/sign in required/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute(
      'href',
      '/login?next=%2Fadmin'
    );
  });

  it('blocks FAN accounts with a 403 access denied view', async () => {
    const token = makeValidJwt('FAN');
    const apiMeSpy = vi.spyOn(apiModule, 'apiMe').mockResolvedValue({
      id: 2,
      email: 'fan@example.com',
      name: 'Riya',
      role: 'FAN',
    });
    useAuthStore.setState({
      token,
      user: { id: 2, email: 'fan@example.com', name: 'Riya', role: 'FAN' },
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(apiMeSpy).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText(/access denied \(403\)/i)).toBeInTheDocument();
    expect(screen.getByText(/admin only/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^wicket$/i })).not.toBeInTheDocument();
  });

  it('renders admin controls, blocks double taps, shows queued, and refetches on START/PAUSE', async () => {
    const token = makeValidJwt('ADMIN');
    const fetchMatchSpy = vi.spyOn(apiModule, 'fetchMatch').mockResolvedValue(makeMatch());
    vi.spyOn(apiModule, 'fetchMatches').mockResolvedValue([makeMatch()]);
    vi.spyOn(apiModule, 'apiMe').mockResolvedValue({
      id: 1,
      email: 'admin@example.com',
      name: 'Chief',
      role: 'ADMIN',
    });

    let resolveSim!: (value: { status: string }) => void;
    const postSimSpy = vi.spyOn(apiModule, 'postSimulate').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSim = resolve;
        })
    );

    useAuthStore.setState({
      token,
      user: { id: 1, email: 'admin@example.com', name: 'Chief', role: 'ADMIN' },
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(fetchMatchSpy).toHaveBeenCalledTimes(1);
    });

    for (const label of ['Start', 'Pause', 'Wicket', 'Four', 'Six', 'Wide', 'No ball', 'Dot']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${label}$`, 'i') })).toBeInTheDocument();
    }

    const fourBtn = screen.getByRole('button', { name: /^four$/i });
    fireEvent.click(fourBtn);
    fireEvent.click(fourBtn); // double tap while in flight

    expect(postSimSpy).toHaveBeenCalledTimes(1);
    expect(postSimSpy).toHaveBeenCalledWith('demo', { type: 'INJECT_EVENT', event: 'FOUR' }, token);

    resolveSim({ status: 'queued' });
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Four: queued.');
    });

    // PAUSE should trigger immediate match refetch
    postSimSpy.mockResolvedValueOnce({ status: 'queued' });
    fireEvent.click(screen.getByRole('button', { name: /^pause$/i }));

    await waitFor(() => {
      expect(postSimSpy).toHaveBeenLastCalledWith('demo', { type: 'PAUSE' }, token);
      expect(fetchMatchSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('status')).toHaveTextContent(/Pause: queued/i);
    });
  });

  it('logs out cleanly on 401 and shows plain error on 403', async () => {
    const token = makeValidJwt('ADMIN');
    vi.spyOn(apiModule, 'fetchMatch').mockResolvedValue(makeMatch());
    vi.spyOn(apiModule, 'fetchMatches').mockResolvedValue([makeMatch()]);
    vi.spyOn(apiModule, 'apiMe').mockResolvedValue({
      id: 1,
      email: 'admin@example.com',
      name: 'Chief',
      role: 'ADMIN',
    });
    const postSimSpy = vi
      .spyOn(apiModule, 'postSimulate')
      .mockRejectedValueOnce(new ApiError({ status: 403, error: 'FORBIDDEN', message: 'Forbidden' }))
      .mockRejectedValueOnce(
        new ApiError({ status: 401, error: 'UNAUTHORIZED', message: 'Expired' })
      );

    useAuthStore.setState({
      token,
      user: { id: 1, email: 'admin@example.com', name: 'Chief', role: 'ADMIN' },
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminPage />
      </MemoryRouter>
    );

    await screen.findByRole('button', { name: /^dot$/i });

    fireEvent.click(screen.getByRole('button', { name: /^dot$/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/forbidden \(403\)/i);
    });

    fireEvent.click(screen.getByRole('button', { name: /^six$/i }));
    await waitFor(() => {
      expect(postSimSpy).toHaveBeenCalledTimes(2);
      expect(useAuthStore.getState().token).toBeNull();
      expect(useAuthStore.getState().user).toBeNull();
    });
  });
});

describe('scorecardCache and offline state', () => {
  beforeEach(() => {
    localStorage.clear();
    useMatchStore.getState().resetForMatch('demo');
  });

  it('stores only non-auth scorecard snapshot capped to 36 balls', () => {
    const match = makeMatch();
    const balls = Array.from({ length: 45 }, (_, idx) =>
      makeBall({ seq: idx + 1, runsBat: 1 })
    );
    const summary: MatchSummary = {
      type: 'summary',
      innings: 1,
      summary: 'Strong start',
      highlights: ['45 runs'],
    };

    saveLastScorecard('demo', match, balls, summary, 1700000000000);
    const raw = localStorage.getItem('krikbuzz:lastScorecard:demo')!;
    expect(raw).not.toMatch(/token|password|email/i);

    const cached = readLastScorecard('demo');
    expect(cached).not.toBeNull();
    expect(cached!.balls).toHaveLength(36);
    expect(cached!.balls[0]?.seq).toBe(10);
    expect(cached!.summary?.summary).toBe('Strong start');
    expect(cached!.savedAt).toBe(1700000000000);
  });

  it('returns null for corrupt cache entries', () => {
    localStorage.setItem('krikbuzz:lastScorecard:demo', '{bad-json');
    expect(readLastScorecard('demo')).toBeNull();
  });

  it('hydrates cached scorecard as offline (never live) when starting offline', async () => {
    const cachedMatch = makeMatch({ status: 'LIVE', score: { runs: 55, wickets: 2, overs: '4.1', runRate: 13.2 } });
    saveLastScorecard('demo', cachedMatch, [makeBall({ seq: 25 })], null, 1700000005000);

    const client = new LiveMatchClient({
      fetchMatch: vi.fn(),
      fetchBallsSince: vi.fn(),
      fetchSummary: vi.fn(),
      createWebSocket: vi.fn(),
      effectController: new EffectController(),
      isOnline: () => false,
    });

    client.start('demo');
    await Promise.resolve();

    const state = useMatchStore.getState();
    expect(state.connectionState).toBe('offline');
    expect(state.isCachedSnapshot).toBe(true);
    expect(state.match?.score.runs).toBe(55);
    expect(state.lastUpdatedAt).toBe(1700000005000);
    expect(state.error).toBeNull();
    client.stop();
  });

  it('shows offline error state when offline with no cache, and clears cached flag on live bootstrap', async () => {
    const sockets: FakeWebSocket[] = [];
    let online = false;
    const client = new LiveMatchClient({
      fetchMatch: vi.fn().mockResolvedValue(makeMatch({ lastSeq: 10 })),
      fetchBallsSince: vi.fn().mockResolvedValue([makeBall({ seq: 10 })]),
      fetchSummary: vi.fn().mockResolvedValue(null),
      createWebSocket: (url) => {
        const ws = new FakeWebSocket(url);
        sockets.push(ws);
        return ws;
      },
      effectController: new EffectController(),
      isOnline: () => online,
    });

    client.start('demo');
    await Promise.resolve();
    expect(useMatchStore.getState().connectionState).toBe('offline');
    expect(useMatchStore.getState().error).toMatch(/offline/i);

    // Now come back online with a cached snapshot present
    saveLastScorecard('demo', makeMatch({ lastSeq: 5 }), [makeBall({ seq: 5 })], null, 1700000000000);
    useMatchStore.getState().applyCachedSnapshot(readLastScorecard('demo')!);
    expect(useMatchStore.getState().isCachedSnapshot).toBe(true);

    online = true;
    client.retry();
    await waitFor(() => {
      expect(sockets.length).toBe(1);
    });
    sockets[0]!.emitOpen();

    expect(useMatchStore.getState().isCachedSnapshot).toBe(false);
    expect(useMatchStore.getState().connectionState).toBe('live');
    client.stop();
  });
});
