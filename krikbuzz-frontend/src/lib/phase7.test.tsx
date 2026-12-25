import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseBooleanFlag } from './env';
import {
  OAUTH_RETURN_KEY,
  consumeOAuthReturnPath,
  rememberOAuthReturnPath,
  safeReturnPath,
} from './authRedirect';
import { useAuthStore } from '../stores/useAuthStore';
import { useChatStore } from '../stores/useChatStore';
import { useMatchStore } from '../stores/useMatchStore';
import { OverStrip } from '../components/OverStrip';
import { ChatTab } from '../components/tabs/ChatTab';
import { AskTab } from '../components/tabs/AskTab';
import { PredictTab } from '../components/tabs/PredictTab';
import type { MatchView } from '../types/match';

function makeValidJwt(): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(
    JSON.stringify({ sub: '7', role: 'FAN', exp })
  )}.sig`;
}

function makeMatch(): MatchView {
  return {
    id: 'demo',
    teamA: 'Bengaluru Blasters',
    teamB: 'Chennai Chargers',
    status: 'LIVE',
    innings: 1,
    over: 2,
    lastSeq: 20,
    score: { runs: 14, wickets: 0, overs: '1.2', runRate: 10.5 },
    batters: { striker: 'Arjun Rao', nonStriker: 'Vikram Sethi' },
    bowler: 'Sourav Das',
    nextPredictableOver: { innings: 1, over: 3 },
  };
}

describe('Step 0: Google OAuth flag, UI, and callback', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    useAuthStore.getState().logout();
    window.history.replaceState(null, '', '/auth/callback');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.doUnmock('./env');
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it('parses VITE_GOOGLE_ENABLED safely for case and whitespace', () => {
    expect(parseBooleanFlag('true')).toBe(true);
    expect(parseBooleanFlag(' TRUE ')).toBe(true);
    expect(parseBooleanFlag('false')).toBe(false);
    expect(parseBooleanFlag('')).toBe(false);
    expect(parseBooleanFlag(undefined)).toBe(false);
  });

  it('sanitizes OAuth return path against open redirects', () => {
    expect(safeReturnPath('/match/demo?tab=predict')).toBe('/match/demo?tab=predict');
    expect(safeReturnPath('//evil.example')).toBe('/match/demo');
    expect(safeReturnPath('https://evil.example')).toBe('/match/demo');
    expect(safeReturnPath(null)).toBe('/match/demo');

    rememberOAuthReturnPath('/match/demo?tab=chat');
    expect(window.sessionStorage.getItem(OAUTH_RETURN_KEY)).toBe('/match/demo?tab=chat');
    expect(consumeOAuthReturnPath()).toBe('/match/demo?tab=chat');
    expect(consumeOAuthReturnPath()).toBe('/match/demo');
  });

  it('shows "or" divider and Continue with Google on Login and Signup when flag is true', async () => {
    vi.resetModules();
    vi.doMock('./env', () => ({
      ENV: {
        apiUrl: 'https://krickbuzz-sepp.onrender.com',
        wsUrl: 'wss://krickbuzz-sepp.onrender.com',
        googleEnabled: true,
      },
      buildWsUrl: (id: string, since: number) => `wss://example/ws?matchId=${id}&since=${since}`,
    }));
    const { LoginPage } = await import('../pages/LoginPage');
    const { SignupPage } = await import('../pages/SignupPage');

    const { unmount } = render(
      <MemoryRouter initialEntries={['/login?next=%2Fmatch%2Fdemo%3Ftab%3Dpredict']}>
        <LoginPage />
      </MemoryRouter>
    );

    const loginLink = screen.getByRole('link', { name: /continue with google/i });
    expect(loginLink).toHaveAttribute(
      'href',
      'https://krickbuzz-sepp.onrender.com/oauth2/authorization/google'
    );
    expect(screen.getByText(/^or$/i)).toBeInTheDocument();
    loginLink.addEventListener('click', (e) => e.preventDefault());
    fireEvent.click(loginLink);
    expect(window.sessionStorage.getItem(OAUTH_RETURN_KEY)).toBe('/match/demo?tab=predict');
    unmount();

    render(
      <MemoryRouter initialEntries={['/signup?next=%2Fmatch%2Fdemo%3Ftab%3Dchat']}>
        <SignupPage />
      </MemoryRouter>
    );
    const signupLink = screen.getByRole('link', { name: /continue with google/i });
    expect(signupLink).toHaveAttribute(
      'href',
      'https://krickbuzz-sepp.onrender.com/oauth2/authorization/google'
    );
    expect(screen.getByText(/^or$/i)).toBeInTheDocument();
  });

  it('hides Continue with Google on both Login and Signup when flag is false', async () => {
    vi.resetModules();
    vi.doMock('./env', () => ({
      ENV: {
        apiUrl: 'https://krickbuzz-sepp.onrender.com',
        wsUrl: 'wss://krickbuzz-sepp.onrender.com',
        googleEnabled: false,
      },
      buildWsUrl: (id: string, since: number) => `wss://example/ws?matchId=${id}&since=${since}`,
    }));
    const { LoginPage } = await import('../pages/LoginPage');
    const { SignupPage } = await import('../pages/SignupPage');

    const { unmount } = render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    );
    expect(screen.queryByText(/continue with google/i)).toBeNull();
    unmount();

    render(
      <MemoryRouter initialEntries={['/signup']}>
        <SignupPage />
      </MemoryRouter>
    );
    expect(screen.queryByText(/continue with google/i)).toBeNull();
  });

  it('returns fan to saved route after single OAuth exchange under StrictMode', async () => {
    rememberOAuthReturnPath('/match/demo?tab=predict');
    const token = makeValidJwt();
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            token,
            user: { id: 7, email: 'g@example.com', name: 'Kabir', role: 'FAN' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
    );
    globalThis.fetch = fetchMock;
    window.history.replaceState(null, '', '/auth/callback#code=secret-once-123');

    const { AuthCallbackPage } = await import('../pages/AuthCallbackPage');
    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/auth/callback']}>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/match/demo" element={<div>Returned to predict</div>} />
          </Routes>
        </MemoryRouter>
      </StrictMode>
    );

    expect(window.location.hash).toBe('');
    await waitFor(() => {
      expect(screen.getByText('Returned to predict')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem(OAUTH_RETURN_KEY)).toBeNull();
  });
});

describe('Step 2: Offline mid-action, rapid taps, and OverStrip shortcut', () => {
  const originalFetch = globalThis.fetch;
  const originalOnLine = Object.getOwnPropertyDescriptor(navigator, 'onLine');

  function setOnline(online: boolean) {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => online,
    });
  }

  beforeEach(() => {
    setOnline(true);
    useMatchStore.getState().resetForMatch('demo');
    useChatStore.getState().resetForMatch('demo');
    useAuthStore.getState().setSession(makeValidJwt(), {
      id: 7,
      email: 'fan@example.com',
      name: 'Kabir',
      role: 'FAN',
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalOnLine) {
      Object.defineProperty(navigator, 'onLine', originalOnLine);
    }
    vi.restoreAllMocks();
  });

  it('shows plain offline errors in Chat, Ask, and Predict without sending requests', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ messages: [], leaderboard: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock;

    // Chat
    const chatRender = render(
      <MemoryRouter>
        <ChatTab matchId="demo" />
      </MemoryRouter>
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    fetchMock.mockClear();
    setOnline(false);

    fireEvent.change(screen.getByLabelText(/send a chat message/i), {
      target: { value: 'Six incoming' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send message/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/offline/i);
    expect(fetchMock).not.toHaveBeenCalled();
    chatRender.unmount();

    // Ask
    const askRender = render(<AskTab matchId="demo" />);
    fireEvent.click(screen.getByRole('button', { name: /what is the score/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/offline/i);
    expect(fetchMock).not.toHaveBeenCalled();
    askRender.unmount();

    // Predict
    setOnline(true);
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
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    fetchMock.mockClear();
    setOnline(false);

    fireEvent.click(screen.getByRole('button', { name: /6-10/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/offline/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('prevents rapid double taps on Predict from firing duplicate POST requests', async () => {
    let resolvePost!: (res: Response) => void;
    const fetchMock = vi.fn<typeof fetch>((url, init) => {
      if (String(url).includes('/leaderboard')) {
        return Promise.resolve(
          new Response(JSON.stringify({ leaderboard: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (init?.method === 'POST') {
        return new Promise((resolve) => {
          resolvePost = resolve;
        });
      }
      return Promise.resolve(new Response('{}', { status: 200 }));
    });
    globalThis.fetch = fetchMock;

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

    const btn = await screen.findByRole('button', { name: /0-5/i });
    fireEvent.click(btn);
    fireEvent.click(btn);
    const postCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(postCalls).toHaveLength(1);

    resolvePost(
      new Response(JSON.stringify({ status: 'accepted' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/pick locked/i);
    });
  });

  it('makes Next pick inside OverStrip open Predict when callback is supplied', () => {
    const onOpenPredict = vi.fn();
    render(
      <OverStrip
        innings={1}
        overNumber={2}
        balls={[]}
        nextPredictableOver={{ innings: 1, over: 3 }}
        onOpenPredict={onOpenPredict}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /next pick/i }));
    expect(onOpenPredict).toHaveBeenCalledTimes(1);
  });
});
