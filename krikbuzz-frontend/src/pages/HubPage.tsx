import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowClockwise,
  Broadcast,
  CircleNotch,
  Pause,
  SignOut,
  Sliders,
  User,
  WifiSlash,
} from '@phosphor-icons/react';
import { resolveTeamCode, useMatchesHub, useTeamCodes } from '../hooks/useMatchesHub';
import { formatLastUpdated } from '../lib/scorecardCache';
import { getTeamAccent } from '../lib/teamColors';
import { useAuthStore } from '../stores/useAuthStore';
import { SignOutDialog } from '../components/SignOutDialog';
import type { MatchView } from '../types/match';

export function HubPage() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const {
    matches,
    isLoading,
    error,
    isOffline,
    isCached,
    slowWake,
    lastUpdatedAt,
    refetch,
  } = useMatchesHub(true);
  const teamCodes = useTeamCodes(matches);

  const featured = matches.find((m) => m.id === 'demo') ?? matches[0] ?? null;
  const others = featured ? matches.filter((m) => m.id !== featured.id) : [];

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Compact top bar */}
      <header className="border-b border-line/80 bg-pitch px-4 py-2">
        <div className="mx-auto flex w-full max-w-[768px] items-center justify-between gap-2">
          <Link
            to="/"
            className="font-display text-[22px] leading-none font-black tracking-wide text-chalk uppercase"
          >
            Krikbuzz <span className="text-signal">Live</span>
          </Link>
          <div className="flex items-center gap-1.5">
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin"
                className="pressable inline-flex min-h-[44px] items-center gap-1 rounded-sm border border-line-strong bg-surface px-2.5 font-mono text-[10px] font-semibold text-signal uppercase"
              >
                <Sliders size={13} weight="bold" aria-hidden="true" />
                Admin
              </Link>
            )}
            {user ? (
              <button
                type="button"
                onClick={() => setConfirmSignOut(true)}
                aria-label={`Sign out ${user.name}`}
                className="pressable inline-flex min-h-[44px] items-center gap-1 rounded-sm border border-line bg-surface px-2.5 font-mono text-[10px] font-semibold text-chalk"
              >
                <span className="max-w-[72px] truncate">{user.name}</span>
                <SignOut size={12} weight="bold" className="shrink-0 text-muted" aria-hidden="true" />
              </button>
            ) : (
              <Link
                to="/login?next=%2F"
                className="pressable inline-flex min-h-[44px] items-center gap-1 rounded-sm border border-line-strong bg-surface px-2.5 font-mono text-[10px] font-semibold text-chalk uppercase"
              >
                <User size={12} weight="bold" aria-hidden="true" />
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      {(isOffline || isCached) && matches.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-wicket/50 bg-wicket/15 px-4 py-2"
        >
          <div className="mx-auto flex w-full max-w-[768px] items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-medium text-chalk">
              <WifiSlash size={13} weight="bold" className="shrink-0 text-wicket" aria-hidden="true" />
              <span className="truncate">
                {isCached
                  ? `Cached · last updated ${formatLastUpdated(lastUpdatedAt)}`
                  : `Offline · last updated ${formatLastUpdated(lastUpdatedAt)}`}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void refetch()}
              className="pressable inline-flex min-h-[44px] shrink-0 items-center font-mono text-[11px] font-semibold text-signal underline"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto flex w-full max-w-[768px] flex-1 flex-col gap-5 px-4 pt-5 pb-12">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold tracking-wider text-signal uppercase">
              Match hub
            </p>
            <h1 className="mt-0.5 font-display text-[44px] leading-[0.9] font-black text-chalk uppercase">
              Live matches
            </h1>
          </div>
          {matches.length > 0 && (
            <span className="shrink-0 pb-1 font-mono text-[11px] text-muted tnum">
              {matches.filter((m) => m.status === 'LIVE').length}/{matches.length} live
            </span>
          )}
        </div>

        {isLoading && (
          <div className="flex flex-col gap-3" aria-busy="true">
            <div className="border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="h-3 w-24 animate-pulse rounded-sm bg-surface-raised" />
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-info">
                  <CircleNotch size={12} weight="bold" className="animate-spin" aria-hidden="true" />
                  {slowWake ? 'Warming up the stadium' : 'Loading matches'}
                </span>
              </div>
              <div className="mt-4 h-12 w-40 animate-pulse rounded-sm bg-surface-raised" />
              {slowWake && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <p className="text-[13px] text-muted">
                    Warming up the stadium. The backend may be waking from sleep.
                  </p>
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-line-strong bg-surface-raised px-3 font-mono text-[11px] font-semibold text-chalk uppercase"
                  >
                    <ArrowClockwise size={13} weight="bold" aria-hidden="true" />
                    Retry
                  </button>
                </div>
              )}
            </div>
            <div className="h-24 animate-pulse border border-line bg-surface/70" />
            <div className="h-24 animate-pulse border border-line bg-surface/70" />
          </div>
        )}

        {!isLoading && error && matches.length === 0 && (
          <div role="alert" className="border border-wicket/60 bg-surface p-5">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-wicket uppercase">
              {isOffline ? 'Offline' : 'Connection issue'}
            </p>
            <h2 className="mt-1 font-display text-[32px] leading-none font-extrabold text-chalk uppercase">
              Unable to load matches
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">{error}</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="pressable mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase"
            >
              <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
              Retry now
            </button>
          </div>
        )}

        {!isLoading && !error && matches.length === 0 && (
          <div className="border border-line bg-surface p-6 text-center">
            <p className="font-display text-[28px] leading-none font-bold text-chalk uppercase">
              No matches scheduled
            </p>
            <p className="mt-2 text-[14px] text-muted">
              Check back shortly once the simulator starts.
            </p>
          </div>
        )}

        {featured && (
          <section aria-label="Featured match">
            <MatchCard
              match={featured}
              codeA={resolveTeamCode(featured.teamA, teamCodes)}
              codeB={resolveTeamCode(featured.teamB, teamCodes)}
              featured
              isCached={isCached || isOffline}
            />
          </section>
        )}

        {others.length > 0 && (
          <section aria-label="All other matches" className="flex flex-col gap-3">
            <h2 className="font-mono text-[11px] font-semibold tracking-wider text-muted uppercase">
              More matches
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {others.map((m) => (
                <MatchCard
                  key={m.id}
                  match={m}
                  codeA={resolveTeamCode(m.teamA, teamCodes)}
                  codeB={resolveTeamCode(m.teamB, teamCodes)}
                  featured={false}
                  isCached={isCached || isOffline}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      <SignOutDialog
        open={confirmSignOut}
        userName={user?.name ?? null}
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => {
          setConfirmSignOut(false);
          logout();
        }}
      />
    </div>
  );
}

function MatchCard({
  match,
  codeA,
  codeB,
  featured,
  isCached,
}: {
  match: MatchView;
  codeA: string;
  codeB: string;
  featured: boolean;
  isCached: boolean;
}) {
  const battingTeam = match.innings === 1 ? match.teamA : match.teamB;
  const bowlingTeam = match.innings === 1 ? match.teamB : match.teamA;
  const battingCode = match.innings === 1 ? codeA : codeB;
  const bowlingCode = match.innings === 1 ? codeB : codeA;
  const isPaused = match.status === 'PAUSED';
  const accentA = getTeamAccent(codeA);
  const accentB = getTeamAccent(codeB);
  const battingAccent = match.innings === 1 ? accentA : accentB;

  return (
    <Link
      to={`/match/${encodeURIComponent(match.id)}`}
      style={{
        borderLeftColor: battingAccent.accent,
      }}
      className={[
        'pressable group block min-h-[44px] border border-l-[3px] bg-surface transition-colors hover:border-signal/70',
        featured ? 'border-signal/60 p-5' : 'border-line p-4',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-semibold uppercase">
          <span
            className="rounded-sm border px-1.5 py-0.5 text-[10px] leading-none font-bold"
            style={{
              color: accentA.accent,
              backgroundColor: accentA.tint,
              borderColor: accentA.border,
            }}
          >
            {codeA}
          </span>
          <span className="text-muted">v</span>
          <span
            className="rounded-sm border px-1.5 py-0.5 text-[10px] leading-none font-bold"
            style={{
              color: accentB.accent,
              backgroundColor: accentB.tint,
              borderColor: accentB.border,
            }}
          >
            {codeB}
          </span>
          {featured && (
            <span className="ml-0.5 shrink-0 rounded-sm border border-signal/50 bg-signal/10 px-1.5 py-0.5 text-[10px] leading-none text-signal">
              Featured
            </span>
          )}
        </div>
        {isCached ? (
          <span className="inline-flex shrink-0 items-center rounded-sm border border-line-strong bg-pitch px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted uppercase">
            Cached
          </span>
        ) : isPaused ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-six/60 bg-six/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-six uppercase">
            <Pause size={10} weight="fill" aria-hidden="true" />
            Paused
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-signal px-1.5 py-0.5 font-mono text-[10px] font-bold text-pitch uppercase">
            <Broadcast size={10} weight="bold" aria-hidden="true" />
            Live
          </span>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium text-muted">
            <span
              className="font-mono text-[11px] font-bold"
              style={{ color: battingAccent.accent }}
            >
              {battingCode}
            </span>{' '}
            {battingTeam}
          </p>
          <p className="mt-0.5 truncate text-[12px] text-muted/85">
            vs <span className="font-mono text-[10px] font-semibold text-chalk/85">{bowlingCode}</span>{' '}
            {bowlingTeam}
          </p>
        </div>

        <div className="shrink-0 text-right tnum">
          <p
            className={[
              'font-display leading-none font-black text-chalk',
              featured ? 'text-[48px]' : 'text-[36px]',
            ].join(' ')}
          >
            {match.score.runs}
            <span className="text-muted/70">/</span>
            {match.score.wickets}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            {match.score.overs} ov · RR {match.score.runRate.toFixed(1)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 font-mono text-[11px]">
        <span className="min-w-0 truncate text-muted">
          Inn {match.innings} · Over {Math.max(1, match.over)}
          {match.lastSeq === 0 ? ' · Not started' : ''}
        </span>
        <span className="shrink-0 font-semibold text-signal uppercase group-hover:underline">
          Open match
        </span>
      </div>
    </Link>
  );
}
