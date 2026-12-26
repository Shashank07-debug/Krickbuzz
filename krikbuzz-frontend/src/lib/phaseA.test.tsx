import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BallView, LineupsResponse, MatchView } from '../types/match';
import { parseWsMessage } from '../types/live';
import * as apiModule from './api';
import { LiveMatchClient, WS_OPEN, type WebSocketLike } from './liveMatchClient';
import { EffectController } from './effectController';
import { saveHubMatches } from './scorecardCache';
import { sortMatchesWithDemoFirst } from '../hooks/useMatchesHub';
import { useAuthStore } from '../stores/useAuthStore';
import { useChatStore } from '../stores/useChatStore';
import { useFavouriteStore } from '../stores/useFavouriteStore';
import { useMatchStore } from '../stores/useMatchStore';
import { HubPage } from '../pages/HubPage';
import AdminPage from '../pages/AdminPage';

function makeMatch(id: string, teamA: string, teamB: string, overrides: Partial<MatchView> = {}): MatchView {
  return {
    id,
    teamA,
    teamB,
    status: 'LIVE',
    innings: 1,
    over: 2,
    lastSeq: 10,
    score: { runs: 18, wickets: 1, overs: '1.3', runRate: 12 },
    batters: { striker: 'Batter One', nonStriker: 'Batter Two' },
    bowler: 'Bowler One',
    nextPredictableOver: { innings: 1, over: 3 },
    ...overrides,
  };
}

function makeBall(seq: number, overrides: Partial<BallView> = {}): BallView {
  return {
    type: 'ball',
    seq,
    innings: 1,
    over: 1,
    ballInOver: Math.min(6, seq),
    legal: true,
    runsBat: 1,
    extras: 0,
    extraType: null,
    wicket: false,
    wicketType: null,
    dismissed: null,
    batter: 'Batter One',
    nonStriker: 'Batter Two',
    bowler: 'Bowler One',
    commentary: `Ball ${seq}`,
    score: { runs: seq, wickets: 0, overs: '0.1', runRate: 6 },
    ...overrides,
  };
}

function makeLineups(nameA: string, codeA: string, nameB: string, codeB: string): LineupsResponse {
  return {
    teams: [
      { name: nameA, code: codeA, players: [{ id: 1, name: 'P1', role: 'BATTER', battingOrder: 1 }] },
      { name: nameB, code: codeB, players: [{ id: 2, name: 'P2', role: 'BOWLER', battingOrder: 1 }] },
    ],
  };
}

class FakeWebSocket implements WebSocketLike {
  readonly url: string;
  readyState = 0;
  closed = false;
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
  close(): void {
    this.closed = true;
    this.readyState = 3;
  }
}

function makeValidJwt(role: 'FAN' | 'ADMIN' = 'ADMIN'): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(
    JSON.stringify({ sub: '1', role, exp })
  )}.sig`;
}

function renderWithQuery(node: React.ReactNode, initialEntry = '/') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/" element={node} />
          <Route path="/admin" element={node} />
          <Route path="/match/:id" element={<div>Match page</div>} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Phase A: multi-match switching and WS isolation', () => {
  beforeEach(() => {
    localStorage.clear();
    useMatchStore.getState().resetForMatch('demo');
    useChatStore.getState().resetForMatch('demo');
    useFavouriteStore.getState().resetForMatch('demo');
  });

  it('parses valid favourites WS messages and rejects malformed ones', () => {
    const valid = parseWsMessage(
      JSON.stringify({
        type: 'favourites',
        matchId: 'm2',
        rows: [{ rank: 1, playerId: 9, name: 'Rohit Sharma', team: 'Mumbai Indians', votes: 4 }],
      })
    );
    expect(valid?.type).toBe('favourites');

    const bad = parseWsMessage(JSON.stringify({ type: 'favourites', rows: [] }));
    expect(bad).toBeNull();
  });

  it('closes old socket, clears stores, and ignores mismatched matchId frames when switching matches', async () => {
    const sockets: FakeWebSocket[] = [];
    const matchDemo = makeMatch('demo', 'Royal Challengers Bengaluru', 'Chennai Super Kings', { lastSeq: 10 });
    const matchM2 = makeMatch('m2', 'Mumbai Indians', 'Kolkata Knight Riders', { lastSeq: 4 });

    const client = new LiveMatchClient({
      fetchMatch: vi.fn(async (id) => (id === 'demo' ? matchDemo : matchM2)),
      fetchBallsSince: vi.fn(async (id) => (id === 'demo' ? [makeBall(10)] : [makeBall(4)])),
      fetchSummary: vi.fn(async () => null),
      createWebSocket: (url) => {
        const ws = new FakeWebSocket(url);
        sockets.push(ws);
        return ws;
      },
      effectController: new EffectController(),
      isOnline: () => true,
    });

    client.start('demo');
    await waitFor(() => expect(sockets.length).toBe(1));
    sockets[0]!.emitOpen();

    useChatStore.getState().ingestLiveMessage({
      type: 'chat',
      id: 99,
      name: 'Fan',
      text: 'Demo only chat',
      createdAt: '2026-12-26T00:00:00Z',
    });
    useFavouriteStore.getState().setFavourites('demo', [
      { rank: 1, playerId: 101, name: 'Virat Kohli', team: 'Royal Challengers Bengaluru', votes: 5 },
    ]);
    useFavouriteStore.getState().setMyPlayerId('demo', 101);
    useMatchStore.getState().ingestLeaderboard([
      { rank: 1, name: 'Alpha', points: 20, correct: 2 },
    ]);

    // Switch to m2
    client.start('m2');
    expect(sockets[0]!.closed).toBe(true);
    expect(useChatStore.getState().messages).toHaveLength(0);
    expect(useFavouriteStore.getState().rows).toHaveLength(0);
    expect(useFavouriteStore.getState().myPlayerId).toBeNull();
    expect(useMatchStore.getState().leaderboard).toHaveLength(0);

    await waitFor(() => expect(sockets.length).toBe(2));
    expect(sockets[1]!.url).toContain('matchId=m2');
    sockets[1]!.emitOpen();

    // Send mismatched matchId frames -> must be ignored
    sockets[1]!.emitMessage({
      type: 'leaderboard',
      matchId: 'demo',
      rows: [{ rank: 1, name: 'Leaked', points: 99, correct: 9 }],
    });
    sockets[1]!.emitMessage({
      type: 'favourites',
      matchId: 'demo',
      rows: [{ rank: 1, playerId: 101, name: 'Leaked Player', team: 'RCB', votes: 12 }],
    });
    expect(useMatchStore.getState().leaderboard).toHaveLength(0);
    expect(useFavouriteStore.getState().rows).toHaveLength(0);

    // Send valid m2 favourites frame -> accepted
    sockets[1]!.emitMessage({
      type: 'favourites',
      matchId: 'm2',
      rows: [{ rank: 1, playerId: 55, name: 'Jasprit Bumrah', team: 'Mumbai Indians', votes: 3 }],
    });
    expect(useFavouriteStore.getState().rows).toHaveLength(1);
    expect(useFavouriteStore.getState().rows[0]?.name).toBe('Jasprit Bumrah');

    client.stop();
  });

  it('drops late backfill responses belonging to a previous match', async () => {
    let resolveBackfill!: (balls: BallView[]) => void;
    const sockets: FakeWebSocket[] = [];
    const fetchBallsSpy = vi.fn((id: string, since: number) => {
      if (id === 'demo' && since === 10) {
        return new Promise<BallView[]>((res) => {
          resolveBackfill = res;
        });
      }
      return Promise.resolve([makeBall(id === 'demo' ? 10 : 2)]);
    });

    const client = new LiveMatchClient({
      fetchMatch: vi.fn(async (id) =>
        id === 'demo'
          ? makeMatch('demo', 'Team A', 'Team B', { lastSeq: 10 })
          : makeMatch('m2', 'Team C', 'Team D', { lastSeq: 2 })
      ),
      fetchBallsSince: fetchBallsSpy,
      fetchSummary: vi.fn(async () => null),
      createWebSocket: (url) => {
        const ws = new FakeWebSocket(url);
        sockets.push(ws);
        return ws;
      },
      effectController: new EffectController(),
      isOnline: () => true,
    });

    client.start('demo');
    await waitFor(() => expect(sockets.length).toBe(1));
    sockets[0]!.emitOpen();

    // Trigger gap backfill on demo
    sockets[0]!.emitMessage({ type: 'heartbeat', matchId: 'demo', latestSeq: 15, ts: '' });
    await waitFor(() => expect(resolveBackfill).toBeDefined());

    // Switch to m2 before demo backfill resolves
    client.start('m2');
    await waitFor(() => expect(sockets.length).toBe(2));
    resolveBackfill([makeBall(11), makeBall(12), makeBall(13)]);
    await Promise.resolve();

    expect(useMatchStore.getState().matchId).toBe('m2');
    expect(useMatchStore.getState().balls.map((b) => b.seq)).toEqual([2]);
    client.stop();
  });
});

describe('Phase A: HubPage', () => {
  const originalOnLine = Object.getOwnPropertyDescriptor(navigator, 'onLine');

  function setOnline(online: boolean) {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => online,
    });
  }

  beforeEach(() => {
    localStorage.clear();
    setOnline(true);
    useAuthStore.setState({ token: null, user: null, notice: null });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalOnLine) {
      Object.defineProperty(navigator, 'onLine', originalOnLine);
    }
    vi.restoreAllMocks();
  });

  it('sorts demo first, then live matches, then paused matches', () => {
    const sorted = sortMatchesWithDemoFirst([
      makeMatch('m3', 'Sunrisers Hyderabad', 'Rajasthan Royals', { status: 'PAUSED' }),
      makeMatch('m2', 'Mumbai Indians', 'Kolkata Knight Riders', { status: 'LIVE' }),
      makeMatch('demo', 'Royal Challengers Bengaluru', 'Chennai Super Kings', { status: 'LIVE' }),
    ]);
    expect(sorted.map((m) => m.id)).toEqual(['demo', 'm2', 'm3']);
  });

  it('renders 5 match cards with demo featured and real lineup team codes', async () => {
    const list = [
      makeMatch('m2', 'Mumbai Indians', 'Kolkata Knight Riders', { status: 'PAUSED' }),
      makeMatch('demo', 'Royal Challengers Bengaluru', 'Chennai Super Kings', { status: 'LIVE' }),
      makeMatch('m3', 'Sunrisers Hyderabad', 'Rajasthan Royals', { status: 'PAUSED' }),
      makeMatch('m4', 'Gujarat Titans', 'Punjab Kings', { status: 'PAUSED' }),
      makeMatch('m5', 'Delhi Capitals', 'Lucknow Super Giants', { status: 'PAUSED' }),
    ];
    vi.spyOn(apiModule, 'fetchMatches').mockResolvedValue(list);
    vi.spyOn(apiModule, 'fetchLineups').mockImplementation(async (id) => {
      if (id === 'demo') return makeLineups('Royal Challengers Bengaluru', 'RCB', 'Chennai Super Kings', 'CSK');
      if (id === 'm2') return makeLineups('Mumbai Indians', 'MI', 'Kolkata Knight Riders', 'KKR');
      if (id === 'm3') return makeLineups('Sunrisers Hyderabad', 'SRH', 'Rajasthan Royals', 'RR');
      if (id === 'm4') return makeLineups('Gujarat Titans', 'GT', 'Punjab Kings', 'PBKS');
      return makeLineups('Delhi Capitals', 'DC', 'Lucknow Super Giants', 'LSG');
    });

    renderWithQuery(<HubPage />);

    expect(await screen.findByText(/featured/i)).toBeInTheDocument();
    expect((await screen.findAllByText('PBKS')).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /open match/i })).toHaveLength(5);
    expect(screen.getByText('1/5 live')).toBeInTheDocument();
  });

  it('shows cached hub snapshot marked Cached when offline', async () => {
    saveHubMatches(
      [makeMatch('demo', 'Royal Challengers Bengaluru', 'Chennai Super Kings')],
      1700000000000
    );
    setOnline(false);

    renderWithQuery(<HubPage />);

    expect(await screen.findByRole('status')).toHaveTextContent(/cached · last updated/i);
    const card = screen.getByRole('link', { name: /open match/i });
    expect(within(card).getByText(/^cached$/i)).toBeInTheDocument();
    expect(within(card).queryByText(/^live$/i)).toBeNull();
  });

  it('shows empty state when API returns zero matches', async () => {
    vi.spyOn(apiModule, 'fetchMatches').mockResolvedValue([]);
    renderWithQuery(<HubPage />);
    expect(await screen.findByText(/no matches scheduled/i)).toBeInTheDocument();
  });
});

describe('Phase A: AdminPage match selector', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      token: makeValidJwt('ADMIN'),
      user: { id: 1, email: 'admin@example.com', name: 'Chief', role: 'ADMIN' },
      notice: null,
    });
    vi.restoreAllMocks();
  });

  it('switches controlled match and sends simulate strictly to the selected match', async () => {
    const matchDemo = makeMatch('demo', 'Royal Challengers Bengaluru', 'Chennai Super Kings');
    const matchM2 = makeMatch('m2', 'Mumbai Indians', 'Kolkata Knight Riders', { status: 'PAUSED' });

    vi.spyOn(apiModule, 'apiMe').mockResolvedValue({
      id: 1,
      email: 'admin@example.com',
      name: 'Chief',
      role: 'ADMIN',
    });
    vi.spyOn(apiModule, 'fetchMatches').mockResolvedValue([matchDemo, matchM2]);
    vi.spyOn(apiModule, 'fetchMatch').mockImplementation(async (id) =>
      id === 'm2' ? matchM2 : matchDemo
    );
    const postSimSpy = vi.spyOn(apiModule, 'postSimulate').mockResolvedValue({ status: 'queued' });

    renderWithQuery(<AdminPage />, '/admin');

    const select = await screen.findByLabelText(/target match/i);
    fireEvent.change(select, { target: { value: 'm2' } });

    await waitFor(() => {
      expect(screen.getByText(/controlling:/i)).toHaveTextContent('m2');
    });

    fireEvent.click(screen.getByRole('button', { name: /^start$/i }));

    await waitFor(() => {
      expect(postSimSpy).toHaveBeenCalledWith('m2', { type: 'START' }, expect.any(String));
      expect(screen.getByRole('status')).toHaveTextContent('[m2] Start: queued');
    });
  });
});
