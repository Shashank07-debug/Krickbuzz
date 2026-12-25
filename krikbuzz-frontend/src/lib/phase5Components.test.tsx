import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthCallbackPage } from '../pages/AuthCallbackPage';
import { ChatTab } from '../components/tabs/ChatTab';
import { PredictTab } from '../components/tabs/PredictTab';
import { useAuthStore } from '../stores/useAuthStore';
import { useChatStore } from '../stores/useChatStore';
import { useMatchStore } from '../stores/useMatchStore';
import { useMotionStore } from '../stores/useMotionStore';
import { usePredictionStore } from '../stores/usePredictionStore';
import { LiveMatchClient, WS_OPEN, type WebSocketLike } from './liveMatchClient';
import { EffectController } from './effectController';
import type { MatchView } from '../types/match';

function makeMatch(overrides: Partial<MatchView> = {}): MatchView {
  return {
    id: 'demo',
    teamA: 'Bengaluru Blasters',
    teamB: 'Chennai Chargers',
    status: 'LIVE',
    innings: 1,
    over: 2,
    lastSeq: 100,
    score: { runs: 15, wickets: 0, overs: '1.3', runRate: 10 },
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
  close(): void {
    this.readyState = 3;
  }
}

function makeValidJwt(): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(
    JSON.stringify({ sub: '1', role: 'FAN', exp })
  )}.sig`;
}

describe('Auth 401 handling', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('verifySession logs out cleanly with notice on 401 from /api/auth/me', async () => {
    const token = makeValidJwt();
    useAuthStore.getState().setSession(token, {
      id: 1,
      email: 'fan@example.com',
      name: 'Rohan',
      role: 'FAN',
    });

    globalThis.fetch = vi.fn(async () => new Response('', { status: 401 }));

    await useAuthStore.getState().verifySession();

    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().notice).toMatch(/expired/i);
    expect(window.localStorage.getItem('krikbuzz:auth')).toBeNull();
  });

  it('hides Google sign-in button while VITE_GOOGLE_ENABLED=false', async () => {
    vi.resetModules();
    vi.doMock('./env', () => ({
      ENV: {
        apiUrl: 'https://krickbuzz-sepp.onrender.com',
        wsUrl: 'wss://krickbuzz-sepp.onrender.com',
        googleEnabled: false,
      },
      buildWsUrl: (id: string, since: number) => `wss://example/ws?matchId=${id}&since=${since}`,
    }));
    const { LoginPage: FlagOffLogin } = await import('../pages/LoginPage');
    render(
      <MemoryRouter initialEntries={['/login']}>
        <FlagOffLogin />
      </MemoryRouter>
    );
    expect(screen.queryByText(/google/i)).toBeNull();
    vi.doUnmock('./env');
    vi.resetModules();
  });
});

describe('AuthCallbackPage', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
    window.history.replaceState(null, '', '/auth/callback');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('clears #code hash immediately and exchanges code only once under StrictMode', async () => {
    const token = makeValidJwt();
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            token,
            user: { id: 9, email: 'g@example.com', name: 'Ananya', role: 'FAN' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
    );
    globalThis.fetch = fetchMock;

    window.history.replaceState(null, '', '/auth/callback#code=one-time-abc');

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/auth/callback']}>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/match/demo" element={<div>Match screen</div>} />
          </Routes>
        </MemoryRouter>
      </StrictMode>
    );

    // Hash must be wiped synchronously during effect setup
    expect(window.location.hash).toBe('');

    await waitFor(() => {
      expect(screen.getByText('Match screen')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/auth/oauth/exchange');
    expect(useAuthStore.getState().user?.name).toBe('Ananya');
  });

  it.each([
    ['no_email', /did not share an email/i],
    ['email_unverified', /not verified/i],
    ['email_in_use', /this email already has a password account\. sign in with your password\./i],
    ['oauth_failed', /google sign-in failed/i],
  ])('clears #error=%s and shows plain error message without calling exchange', async (code, expected) => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    window.history.replaceState(null, '', `/auth/callback#error=${code}`);

    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <AuthCallbackPage />
      </MemoryRouter>
    );

    expect(window.location.hash).toBe('');
    expect(await screen.findByRole('alert')).toHaveTextContent(expected);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows error when neither code nor error is present in hash', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <AuthCallbackPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/missing sign-in code/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ChatTab errors, rollback, and match switching', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().setSession(makeValidJwt(), {
      id: 1,
      email: 'fan@example.com',
      name: 'Rohan',
      role: 'FAN',
    });
    useChatStore.getState().resetForMatch('demo');
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('shows plain 429 rate-limit message (no Retry-After), rolls back optimistic row, and restores draft', async () => {
    globalThis.fetch = vi.fn(async (_url, init) => {
      if (!init?.method || init.method === 'GET') {
        return new Response(JSON.stringify({ messages: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ status: 429, error: 'RATE_LIMITED', message: '5 messages per 10 seconds' }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      );
    });

    render(
      <MemoryRouter>
        <ChatTab matchId="demo" />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText('Write a message');
    fireEvent.change(input, { target: { value: 'Come on!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/5 messages per 10 seconds/i);
    expect(useChatStore.getState().messages).toHaveLength(0);
    expect((input as HTMLInputElement).value).toBe('Come on!');
  });

  it('shows plain 422 MESSAGE_BLOCKED error (omitting timestamp) and rolls back', async () => {
    globalThis.fetch = vi.fn(async (_url, init) => {
      if (!init?.method || init.method === 'GET') {
        return new Response(JSON.stringify({ messages: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          status: 422,
          error: 'MESSAGE_BLOCKED',
          message: 'Message blocked by moderation',
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } }
      );
    });

    render(
      <MemoryRouter>
        <ChatTab matchId="demo" />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText('Write a message');
    fireEvent.change(input, { target: { value: 'bad message' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/blocked by moderation/i);
    expect(useChatStore.getState().messages).toHaveLength(0);
  });

  it('logs out cleanly on 401 when posting chat', async () => {
    globalThis.fetch = vi.fn(async (_url, init) => {
      if (!init?.method || init.method === 'GET') {
        return new Response(JSON.stringify({ messages: [] }), { status: 200 });
      }
      return new Response('', { status: 401 });
    });

    render(
      <MemoryRouter>
        <ChatTab matchId="demo" />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText('Write a message');
    fireEvent.change(input, { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(useAuthStore.getState().token).toBeNull();
    });
  });

  it('resets messages when switching matchId', async () => {
    useChatStore.getState().setHistory('demo', [
      { type: 'chat', id: 1, name: 'A', text: 'Old match msg', createdAt: new Date().toISOString() },
    ]);

    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ messages: [] }), { status: 200 })
    );

    render(
      <MemoryRouter>
        <ChatTab matchId="other-match" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(useChatStore.getState().matchId).toBe('other-match');
      expect(useChatStore.getState().messages).toHaveLength(0);
    });
  });
});

describe('PredictTab errors and confetti win trigger', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().setSession(makeValidJwt(), {
      id: 1,
      email: 'fan@example.com',
      name: 'Rohan',
      role: 'FAN',
    });
    useMatchStore.getState().resetForMatch('demo');
    useMatchStore.getState().setMatchMeta(makeMatch(), Date.now());
    useMotionStore.getState().resetEffects();
    usePredictionStore.getState().clearForUser(1);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('refetches match on 409 PREDICTION_LOCKED', async () => {
    const onRefetchMatch = vi.fn();
    globalThis.fetch = vi.fn(async (_url, init) => {
      if (!init?.method || init.method === 'GET') {
        return new Response(JSON.stringify({ leaderboard: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          status: 409,
          error: 'PREDICTION_LOCKED',
          message: 'This over is not open for predictions',
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    });

    render(
      <MemoryRouter>
        <PredictTab
          matchId="demo"
          match={makeMatch()}
          currentOverBalls={[]}
          onRefetchMatch={onRefetchMatch}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /6-10/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/just locked/i);
    expect(onRefetchMatch).toHaveBeenCalledTimes(1);
  });

  it('shows clear message on 409 ALREADY_PREDICTED', async () => {
    globalThis.fetch = vi.fn(async (_url, init) => {
      if (!init?.method || init.method === 'GET') {
        return new Response(JSON.stringify({ leaderboard: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          status: 409,
          error: 'ALREADY_PREDICTED',
          message: 'You already predicted this over',
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    });

    render(
      <MemoryRouter>
        <PredictTab
          matchId="demo"
          match={makeMatch()}
          currentOverBalls={[]}
          onRefetchMatch={vi.fn()}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /11\+/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/already submitted/i);
  });

  it('triggers prediction_win confetti when live over_scored settles a winning pick', async () => {
    let socket: FakeWebSocket | undefined;
    const client = new LiveMatchClient({
      fetchMatch: async () => makeMatch({ lastSeq: 100 }),
      fetchBallsSince: async () => [],
      fetchSummary: async () => null,
      effectController: new EffectController(),
      createWebSocket: (url) => {
        socket = new FakeWebSocket(url);
        return socket;
      },
      isOnline: () => true,
      isDocumentVisible: () => true,
    });

    usePredictionStore.getState().addPick({
      userId: 1,
      matchId: 'demo',
      innings: 1,
      over: 3,
      bucket: '6-10',
      submittedAfterSeq: 100,
    });

    client.start('demo');
    await waitFor(() => {
      expect(socket).toBeDefined();
    });
    socket!.emitOpen();

    // Ingest ball 106 so maxSeenSeq advances past submittedAfterSeq (100)
    useMatchStore.getState().ingestBall(
      {
        type: 'ball',
        seq: 106,
        innings: 1,
        over: 3,
        ballInOver: 6,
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
        score: { runs: 25, wickets: 0, overs: '3.0', runRate: 8.33 },
      },
      Date.now()
    );

    socket!.emitMessage({
      type: 'over_scored',
      matchId: 'demo',
      innings: 1,
      over: 3,
      runs: 8,
      bucket: '6-10',
    });

    expect(useMotionStore.getState().activeEffect).toMatchObject({
      kind: 'prediction_win',
      payload: { points: 10 },
    });
    client.stop();
  });
});
