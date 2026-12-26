import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CircleNotch,
  Pause,
  Play,
  ShieldWarning,
} from '@phosphor-icons/react';
import {
  ApiError,
  fetchMatch,
  fetchMatches,
  postSimulate,
  type SimEventType,
  type SimulateRequest,
} from '../lib/api';
import { useAuthStore } from '../stores/useAuthStore';
import type { MatchView } from '../types/match';

const INJECT_EVENTS: { id: SimEventType; label: string; className: string }[] = [
  { id: 'WICKET', label: 'Wicket', className: 'bg-wicket text-pitch' },
  { id: 'FOUR', label: 'Four', className: 'bg-signal text-pitch' },
  { id: 'SIX', label: 'Six', className: 'bg-six text-pitch' },
  { id: 'WIDE', label: 'Wide', className: 'border border-info bg-info/15 text-info' },
  { id: 'NO_BALL', label: 'No ball', className: 'border border-info bg-info/15 text-info' },
  { id: 'DOT', label: 'Dot', className: 'border border-line-strong bg-surface text-chalk' },
];

export default function AdminPage() {
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const verifySession = useAuthStore((s) => s.verifySession);

  const [searchParams, setSearchParams] = useSearchParams();
  const initialMatchParam = searchParams.get('match');
  const [selectedMatchId, setSelectedMatchId] = useState<string>(initialMatchParam || 'demo');
  const [matches, setMatches] = useState<MatchView[]>([]);
  const [match, setMatch] = useState<MatchView | null>(null);
  const [loadingMatch, setLoadingMatch] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const followUpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const selectedIdRef = useRef(selectedMatchId);
  selectedIdRef.current = selectedMatchId;

  const isAdmin = user?.role === 'ADMIN' && Boolean(token);

  const clearFollowUp = () => {
    if (followUpTimerRef.current !== null) {
      clearTimeout(followUpTimerRef.current);
      followUpTimerRef.current = null;
    }
  };

  const loadMatches = useCallback(async () => {
    try {
      const list = await fetchMatches();
      setMatches(list);
      if (list.length > 0 && !list.some((m) => m.id === selectedIdRef.current)) {
        const firstId = list[0]!.id;
        setSelectedMatchId(firstId);
      }
    } catch {
      // Non-fatal; individual match fetch shows errors
    }
  }, []);

  const loadMatch = useCallback(async (targetId: string) => {
    setLoadingMatch(true);
    try {
      const m = await fetchMatch(targetId);
      if (selectedIdRef.current !== targetId) return;
      setMatch(m);
      setMatches((prev) =>
        prev.some((x) => x.id === m.id) ? prev.map((x) => (x.id === m.id ? m : x)) : prev
      );
    } catch (err) {
      if (selectedIdRef.current !== targetId) return;
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not fetch match status.',
      });
    } finally {
      if (selectedIdRef.current === targetId) {
        setLoadingMatch(false);
      }
    }
  }, []);

  useEffect(() => {
    if (token) {
      void verifySession();
    }
  }, [token, verifySession]);

  useEffect(() => {
    if (!isAdmin) return;
    void loadMatches();
  }, [isAdmin, loadMatches]);

  useEffect(() => {
    if (!isAdmin) return;
    clearFollowUp();
    setMatch(null);
    setFeedback(null);
    void loadMatch(selectedMatchId);
    return () => clearFollowUp();
  }, [isAdmin, selectedMatchId, loadMatch]);

  const handleSelectMatch = (nextId: string) => {
    if (nextId === selectedMatchId || inFlightRef.current) return;
    clearFollowUp();
    setFeedback(null);
    setSelectedMatchId(nextId);
    setSearchParams({ match: nextId }, { replace: true });
  };

  const sendCommand = async (key: string, req: SimulateRequest, label: string) => {
    if (!token || inFlightRef.current) return;
    const targetId = selectedMatchId;
    inFlightRef.current = true;
    setBusyKey(key);
    setFeedback(null);

    try {
      const res = await postSimulate(targetId, req, token);
      if (selectedIdRef.current !== targetId) return;
      const isStatusToggle = req.type === 'START' || req.type === 'PAUSE';
      setFeedback({
        tone: 'ok',
        text: isStatusToggle
          ? `[${targetId}] ${label}: ${res.status}. Refreshing match status...`
          : `[${targetId}] ${label}: ${res.status}.`,
      });

      if (isStatusToggle) {
        // Backend has no WS status event and applies queued commands on its 2s tick
        void loadMatch(targetId);
        clearFollowUp();
        followUpTimerRef.current = setTimeout(() => {
          void loadMatch(targetId);
        }, 2300);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          logout('Your session expired. Sign in with an admin account.');
          return;
        }
        if (err.status === 403) {
          setFeedback({
            tone: 'error',
            text: 'Forbidden (403). Your account does not have admin permission.',
          });
          return;
        }
        setFeedback({ tone: 'error', text: err.message });
      } else {
        setFeedback({ tone: 'error', text: 'Network error. Command was not sent.' });
      }
    } finally {
      inFlightRef.current = false;
      setBusyKey(null);
    }
  };

  if (!token || !user) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center px-4 py-10">
        <p className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
          Krikbuzz Live · Admin
        </p>
        <h1 className="mt-1 font-display text-[48px] leading-none font-black text-chalk uppercase">
          Sign in required
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-muted">
          Simulator controls are restricted to admin accounts. Watching the match stays public.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            to="/login?next=%2Fadmin"
            className="pressable inline-flex min-h-[44px] items-center rounded-sm bg-signal px-4 font-mono text-[12px] font-bold text-pitch uppercase"
          >
            Sign in
          </Link>
          <Link
            to="/"
            className="pressable inline-flex min-h-[44px] items-center rounded-sm border border-line-strong bg-surface px-4 font-mono text-[12px] font-semibold text-chalk uppercase"
          >
            Back to hub
          </Link>
        </div>
      </main>
    );
  }

  if (user.role !== 'ADMIN') {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center px-4 py-10">
        <div className="border border-wicket/60 bg-surface p-5">
          <div className="flex items-center gap-2 text-wicket">
            <ShieldWarning size={20} weight="bold" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold tracking-wider uppercase">
              Access denied (403)
            </span>
          </div>
          <h1 className="mt-2 font-display text-[40px] leading-none font-black text-chalk uppercase">
            Admin only
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted">
            Signed in as <span className="text-chalk">{user.name}</span> ({user.role}). Only ADMIN accounts can control the simulator.
          </p>
          <Link
            to="/"
            className="pressable mt-5 inline-flex min-h-[44px] items-center rounded-sm bg-signal px-4 font-mono text-[12px] font-bold text-pitch uppercase"
          >
            Back to hub
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-5 px-4 py-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-[11px] font-semibold text-muted uppercase hover:text-chalk"
          >
            <ArrowLeft size={14} weight="bold" aria-hidden="true" />
            Hub
          </Link>
          <Link
            to={`/match/${encodeURIComponent(selectedMatchId)}`}
            className="inline-flex min-h-[44px] items-center font-mono text-[11px] font-semibold text-signal uppercase hover:underline"
          >
            Open {selectedMatchId}
          </Link>
        </div>
        <span className="font-mono text-[10px] font-semibold tracking-wider text-signal uppercase">
          Admin · {user.name}
        </span>
      </div>

      <div>
        <h1 className="font-display text-[44px] leading-none font-black text-chalk uppercase">
          Match control
        </h1>
        <p className="mt-1 font-mono text-[11px] text-muted">
          Controlling: <span className="font-semibold text-chalk">{selectedMatchId}</span>
          {match ? ` · ${match.teamA} vs ${match.teamB}` : ''}
        </p>
      </div>

      {/* Match selector */}
      <section className="flex flex-col gap-2 border border-line bg-surface p-4" aria-label="Select match to control">
        <label
          htmlFor="admin-match-select"
          className="font-mono text-[10px] font-semibold tracking-wider text-muted uppercase"
        >
          Target match
        </label>
        <select
          id="admin-match-select"
          value={selectedMatchId}
          disabled={busyKey !== null}
          onChange={(e) => handleSelectMatch(e.target.value)}
          className="min-h-[46px] w-full rounded-sm border border-line-strong bg-pitch px-3 font-mono text-[13px] text-chalk"
        >
          {matches.length > 0 ? (
            matches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} — {m.teamA} vs {m.teamB} ({m.status})
              </option>
            ))
          ) : (
            <option value={selectedMatchId}>{selectedMatchId}</option>
          )}
        </select>
      </section>

      {/* Live status readout */}
      <section className="flex items-center justify-between gap-3 border border-line bg-surface p-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] tracking-wider text-muted uppercase">
            Current status · {selectedMatchId}
          </p>
          {match ? (
            <p className="mt-0.5 font-display text-[32px] leading-none font-black text-chalk uppercase tnum">
              {match.status} · {match.score.runs}/{match.score.wickets} ({match.score.overs})
            </p>
          ) : (
            <p className="mt-1 text-[13px] text-muted">
              {loadingMatch ? 'Loading match status...' : 'Status unavailable'}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void loadMatch(selectedMatchId)}
          disabled={loadingMatch}
          className="pressable inline-flex min-h-[44px] shrink-0 items-center rounded-sm border border-line-strong bg-pitch px-3 font-mono text-[11px] font-semibold text-chalk uppercase disabled:opacity-50"
        >
          {loadingMatch ? (
            <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
          ) : (
            'Refresh'
          )}
        </button>
      </section>

      {/* Start / Pause */}
      <section className="grid grid-cols-2 gap-3" aria-label="Simulator playback">
        <button
          type="button"
          disabled={busyKey !== null}
          onClick={() => void sendCommand('START', { type: 'START' }, 'Start')}
          className="pressable inline-flex min-h-[52px] items-center justify-center gap-2 rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase disabled:opacity-55"
        >
          {busyKey === 'START' ? (
            <CircleNotch size={16} weight="bold" className="animate-spin" aria-hidden="true" />
          ) : (
            <Play size={16} weight="fill" aria-hidden="true" />
          )}
          Start
        </button>
        <button
          type="button"
          disabled={busyKey !== null}
          onClick={() => void sendCommand('PAUSE', { type: 'PAUSE' }, 'Pause')}
          className="pressable inline-flex min-h-[52px] items-center justify-center gap-2 rounded-sm border border-six/70 bg-six/15 px-4 font-mono text-[12px] font-bold tracking-wider text-six uppercase disabled:opacity-55"
        >
          {busyKey === 'PAUSE' ? (
            <CircleNotch size={16} weight="bold" className="animate-spin" aria-hidden="true" />
          ) : (
            <Pause size={16} weight="fill" aria-hidden="true" />
          )}
          Pause
        </button>
      </section>

      {/* Inject event */}
      <section className="border border-line bg-surface p-4" aria-label="Inject delivery event">
        <h2 className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
          Inject next delivery · {selectedMatchId}
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {INJECT_EVENTS.map((ev) => (
            <button
              key={ev.id}
              type="button"
              disabled={busyKey !== null}
              onClick={() =>
                void sendCommand(
                  ev.id,
                  { type: 'INJECT_EVENT', event: ev.id },
                  ev.label
                )
              }
              className={`pressable inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-sm px-3 font-mono text-[12px] font-bold tracking-wider uppercase disabled:opacity-55 ${ev.className}`}
            >
              {busyKey === ev.id && (
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
              )}
              {ev.label}
            </button>
          ))}
        </div>
      </section>

      {feedback && (
        <p
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={[
            'rounded-sm border px-3 py-2.5 font-mono text-[12px]',
            feedback.tone === 'ok'
              ? 'border-signal/60 bg-signal/10 text-signal'
              : 'border-wicket/60 bg-wicket/10 text-wicket',
          ].join(' ')}
        >
          {feedback.text}
        </p>
      )}
    </main>
  );
}
