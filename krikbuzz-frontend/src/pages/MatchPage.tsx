import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowClockwise,
  CircleNotch,
  SignOut,
  SpeakerHigh,
  SpeakerSlash,
  User,
  Vibrate,
  WifiSlash,
} from '@phosphor-icons/react';
import { groupBallsByOverNewestFirst } from '../lib/ballFormat';
import { unlockAudio } from '../lib/audioHaptics';
import { fetchLineups } from '../lib/api';
import { clearMatchEffect } from '../lib/dispatchEffect';
import { buildPlayerLookup, resolvePlayerId } from '../lib/playerLookup';
import { useLiveMatch } from '../hooks/useLiveMatch';
import { useMatchFavourites } from '../hooks/useMatchFavourites';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useAuthStore } from '../stores/useAuthStore';
import { useMatchStore } from '../stores/useMatchStore';
import { useMotionStore } from '../stores/useMotionStore';
import type { BallView, MatchSummary, MatchTab, MatchView } from '../types/match';
import { Scoreboard } from '../components/Scoreboard';
import { MatchSwitcher } from '../components/MatchSwitcher';
import { BallFeed } from '../components/BallFeed';
import { NextBatterCard } from '../components/NextBatterCard';
import { BottomNav } from '../components/BottomNav';
import { CheerButton } from '../components/CheerButton';
import { EffectErrorBoundary } from '../components/EffectErrorBoundary';
import { PredictTab } from '../components/tabs/PredictTab';
import { ChatTab } from '../components/tabs/ChatTab';
import { AskTab } from '../components/tabs/AskTab';
import type { StatsView } from '../components/tabs/StatsTab';
import { SignOutDialog } from '../components/SignOutDialog';
import { formatLastUpdated } from '../lib/scorecardCache';

// Lazy-load GSAP motion overlays, Stats tab, and Player card bottom sheet
const LazyMatchEffects = lazy(() => import('../components/effects/MatchEffects'));
const LazyStatsTab = lazy(() => import('../components/tabs/StatsTab'));
const LazyPlayerCardSheet = lazy(() => import('../components/PlayerCardSheet'));

// Lazy-load dev-only effects trigger panel (stripped from production builds)
const LazyDevPanel = import.meta.env.DEV
  ? lazy(() => import('../components/dev/EffectsDevPanel'))
  : null;

const VALID_TABS: MatchTab[] = ['feed', 'predict', 'chat', 'ask', 'stats'];
const VALID_STATS_VIEWS: StatsView[] = ['scorecard', 'lineups', 'charts', 'favourites'];

function parseTab(raw: string | null): MatchTab {
  if (raw && VALID_TABS.includes(raw as MatchTab)) return raw as MatchTab;
  return 'feed';
}

function parseStatsView(raw: string | null): StatsView {
  if (raw && VALID_STATS_VIEWS.includes(raw as StatsView)) return raw as StatsView;
  return 'scorecard';
}

export function MatchPage() {
  const { id = 'demo' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<MatchTab>(() => parseTab(searchParams.get('tab')));
  const [statsView, setStatsView] = useState<StatsView>(() => parseStatsView(searchParams.get('view')));
  const [showCompactOverlay, setShowCompactOverlay] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const scoreboardSentinelRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useReducedMotion();

  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      setActiveTab(parseTab(tabParam));
    }
    const viewParam = searchParams.get('view');
    if (viewParam) {
      setStatsView(parseStatsView(viewParam));
    }
  }, [searchParams]);

  // Reset scroll & overlay state when switching between matches
  useEffect(() => {
    setShowCompactOverlay(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [id]);

  const handleSelectTab = (tab: MatchTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
    const next = new URLSearchParams(searchParams);
    if (tab === 'feed') next.delete('tab');
    else next.set('tab', tab);
    if (tab !== 'stats') next.delete('view');
    setSearchParams(next, { replace: true });
  };

  const handleStatsViewChange = useCallback(
    (view: StatsView) => {
      setStatsView(view);
      const next = new URLSearchParams(searchParams);
      next.set('tab', 'stats');
      if (view === 'scorecard') next.delete('view');
      else next.set('view', view);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // Dev-only edge-case stress fixture (?fixture=stress). Completely absent in production builds.
  const useStressFixture =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('fixture') === 'stress';

  const [devFixture, setDevFixture] = useState<{
    match: MatchView;
    balls: BallView[];
    summary: MatchSummary | null;
  } | null>(null);

  useEffect(() => {
    if (!useStressFixture || !import.meta.env.DEV) {
      setDevFixture(null);
      return;
    }
    let active = true;
    void import('../fixtures/demoMatch').then((mod) => {
      if (!active) return;
      setDevFixture({
        match: mod.STRESS_TEST_MATCH,
        balls: mod.STRESS_TEST_BALLS,
        summary: null,
      });
    });
    return () => {
      active = false;
    };
  }, [useStressFixture]);

  const { retry, refreshMatch } = useLiveMatch(id, !useStressFixture);
  const favourites = useMatchFavourites(id);

  // Shared lineups cache (also populates compact scoreboard team codes + player name->id map)
  const lineupsQuery = useQuery({
    queryKey: ['lineups', id],
    queryFn: ({ signal }) => fetchLineups(id, signal),
    enabled: !useStressFixture,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
  });

  const playerLookup = useMemo(
    () => buildPlayerLookup(lineupsQuery.data),
    [lineupsQuery.data]
  );

  const matchTeamCodes = useMemo(() => {
    const map: Record<string, string> = {};
    for (const team of lineupsQuery.data?.teams ?? []) {
      if (team.name && team.code) {
        map[team.name] = team.code;
      }
    }
    return map;
  }, [lineupsQuery.data]);

  const rawPlayerParam = searchParams.get('player');
  const selectedPlayerId = useMemo(() => {
    if (!rawPlayerParam) return null;
    const parsed = Number.parseInt(rawPlayerParam, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [rawPlayerParam]);

  const openPlayer = useCallback(
    (playerId: number) => {
      const next = new URLSearchParams(searchParams);
      next.set('player', String(playerId));
      setSearchParams(next, { replace: false });
    },
    [searchParams, setSearchParams]
  );

  const closePlayer = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('player');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleSeeRanking = useCallback(() => {
    setActiveTab('stats');
    setStatsView('favourites');
    window.scrollTo({ top: 0, behavior: 'auto' });
    const next = new URLSearchParams(searchParams);
    next.delete('player');
    next.set('tab', 'stats');
    next.set('view', 'favourites');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const handlePlayerNameClick = useCallback(
    (name: string) => {
      const pid = resolvePlayerId(name, playerLookup);
      if (pid) openPlayer(pid);
    },
    [playerLookup, openPlayer]
  );

  const liveMatch = useMatchStore((s) => s.match);
  const liveBalls = useMatchStore((s) => s.balls);
  const liveSummary = useMatchStore((s) => s.summary);
  const connectionState = useMatchStore((s) => s.connectionState);
  const isCachedSnapshot = useMatchStore((s) => s.isCachedSnapshot);
  const lastUpdatedAt = useMatchStore((s) => s.lastUpdatedAt);
  const slowWake = useMatchStore((s) => s.slowWake);
  const isLoading = useMatchStore((s) => s.isLoading);
  const error = useMatchStore((s) => s.error);

  const activeEffect = useMotionStore((s) => s.activeEffect);
  const announcement = useMotionStore((s) => s.announcement);
  const soundEnabled = useMotionStore((s) => s.soundEnabled);
  const vibrationEnabled = useMotionStore((s) => s.vibrationEnabled);
  const toggleSound = useMotionStore((s) => s.toggleSound);
  const toggleVibration = useMotionStore((s) => s.toggleVibration);

  const match = useStressFixture ? devFixture?.match ?? null : liveMatch;
  const balls = useStressFixture ? devFixture?.balls ?? [] : liveBalls;
  const summary = useStressFixture ? devFixture?.summary ?? null : liveSummary;
  const effectiveConn = useStressFixture ? 'preview' : connectionState;

  useEffect(() => {
    if (activeTab !== 'feed' || !match) {
      setShowCompactOverlay(false);
      return;
    }
    const sentinel = scoreboardSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') {
      setShowCompactOverlay(false);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowCompactOverlay(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab, match !== null]);

  const currentOverBalls = useMemo(() => {
    if (!match) return [];
    const groups = groupBallsByOverNewestFirst(balls);
    return (
      groups.find((g) => g.innings === match.innings && g.over === match.over)?.balls ?? []
    );
  }, [balls, match]);

  const handleToggleSound = () => {
    if (!soundEnabled) {
      unlockAudio();
    }
    toggleSound();
  };

  const loginHref = `/login?next=${encodeURIComponent(
    `${`/match/${id}`}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`
  )}`;

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Screen-reader live announcement for fours, sixes, wickets, and prediction wins */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Compact brand header */}
      <div className="border-b border-line/80 bg-pitch px-4 py-1.5">
        <div className="mx-auto flex w-full max-w-[768px] items-center justify-between gap-2">
          <Link
            to="/"
            className="font-display text-[19px] leading-none font-black tracking-wide text-chalk uppercase"
          >
            Krikbuzz <span className="text-signal">Live</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className={[
                'pressable inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-sm border px-2 font-mono text-[10px] font-semibold uppercase',
                soundEnabled
                  ? 'border-signal bg-signal/15 text-signal'
                  : 'border-line bg-surface text-muted',
              ].join(' ')}
            >
              {soundEnabled ? (
                <SpeakerHigh size={14} weight="bold" aria-hidden="true" />
              ) : (
                <SpeakerSlash size={14} weight="bold" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleVibration}
              aria-pressed={vibrationEnabled}
              aria-label={vibrationEnabled ? 'Disable vibration' : 'Enable vibration'}
              className={[
                'pressable inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-sm border px-2 font-mono text-[10px] font-semibold uppercase',
                vibrationEnabled
                  ? 'border-signal bg-signal/15 text-signal'
                  : 'border-line bg-surface text-muted',
              ].join(' ')}
            >
              <Vibrate size={14} weight="bold" aria-hidden="true" />
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => setConfirmSignOut(true)}
                aria-label={`Sign out ${user.name}`}
                className="pressable inline-flex min-h-[44px] items-center gap-1 rounded-sm border border-line bg-surface px-2.5 font-mono text-[10px] font-semibold text-chalk"
              >
                <span className="max-w-[68px] truncate">{user.name}</span>
                <SignOut size={12} weight="bold" className="shrink-0 text-muted" aria-hidden="true" />
              </button>
            ) : (
              <Link
                to={loginHref}
                className="pressable inline-flex min-h-[44px] items-center gap-1 rounded-sm border border-line-strong bg-surface px-2.5 font-mono text-[10px] font-semibold text-chalk uppercase"
              >
                <User size={12} weight="bold" aria-hidden="true" />
                Sign in
              </Link>
            )}
          </div>
        </div>
      </div>

      {!useStressFixture && <MatchSwitcher currentMatchId={id} />}

      {LazyDevPanel && (
        <EffectErrorBoundary>
          <Suspense fallback={null}>
            <LazyDevPanel />
          </Suspense>
        </EffectErrorBoundary>
      )}

      {useStressFixture && (
        <div className="border-b border-info/40 bg-info/10 px-4 py-1.5">
          <p className="mx-auto w-full max-w-[768px] font-mono text-[10px] text-info">
            Dev-only edge-case fixture: wide + no-ball + wicket + six + long names.
          </p>
        </div>
      )}

      {!useStressFixture && (connectionState === 'offline' || isCachedSnapshot) && match && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-wicket/50 bg-wicket/15 px-4 py-2"
        >
          <div className="mx-auto flex w-full max-w-[768px] items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-medium text-chalk">
              <WifiSlash size={13} weight="bold" className="shrink-0 text-wicket" aria-hidden="true" />
              <span className="truncate">
                {isCachedSnapshot
                  ? `Cached · last updated ${formatLastUpdated(lastUpdatedAt)}`
                  : `Offline · last updated ${formatLastUpdated(lastUpdatedAt)}`}
              </span>
            </span>
            <button
              type="button"
              onClick={retry}
              className="pressable inline-flex min-h-[44px] shrink-0 items-center px-1 font-mono text-[11px] font-semibold text-signal underline"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {match ? (
        activeTab === 'feed' ? (
          <>
            <Scoreboard
              match={match}
              currentOverBalls={currentOverBalls}
              connectionState={effectiveConn}
              collapsed={false}
              mode="flow"
              isCached={isCachedSnapshot}
              teamCodes={matchTeamCodes}
              onOpenPredict={() => handleSelectTab('predict')}
              {...(playerLookup.size > 0 ? { onPlayerClick: handlePlayerNameClick } : {})}
            />
            <div ref={scoreboardSentinelRef} className="h-0 w-full" aria-hidden="true" />
            <Scoreboard
              match={match}
              currentOverBalls={currentOverBalls}
              connectionState={effectiveConn}
              collapsed
              mode="fixed-overlay"
              overlayVisible={showCompactOverlay}
              isCached={isCachedSnapshot}
              teamCodes={matchTeamCodes}
            />
          </>
        ) : (
          <Scoreboard
            match={match}
            currentOverBalls={currentOverBalls}
            connectionState={effectiveConn}
            collapsed
            mode="sticky"
            isCached={isCachedSnapshot}
            teamCodes={matchTeamCodes}
          />
        )
      ) : (
        <div className="mx-auto w-full max-w-[768px] px-4 py-8">
          {error ? (
            <div role="alert" className="border border-wicket/60 bg-surface p-5">
              <p className="font-mono text-[11px] font-semibold tracking-wider text-wicket uppercase">
                Connection issue
              </p>
              <h1 className="mt-1 font-display text-[32px] leading-none font-extrabold text-chalk uppercase">
                Unable to load match
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{error}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={retry}
                  className="pressable inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase"
                >
                  <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
                  Retry now
                </button>
                <Link
                  to="/"
                  className="pressable inline-flex min-h-[44px] items-center rounded-sm border border-line-strong bg-surface-raised px-4 font-mono text-[12px] font-semibold text-chalk uppercase"
                >
                  Back to hub
                </Link>
              </div>
            </div>
          ) : (
            <LoadingScoreboard slowWake={slowWake} isLoading={isLoading} onRetry={retry} />
          )}
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'feed' && match && (
          <>
            <div className="mx-auto flex w-full max-w-[768px] items-center justify-between gap-2 px-4 pt-3">
              <span className="whitespace-nowrap font-mono text-[10px] tracking-wider text-muted uppercase">
                Newest first
              </span>
              <CheerButton />
            </div>
            <NextBatterCard
              matchId={id}
              match={match}
              lineups={lineupsQuery.data}
              playerLookup={playerLookup}
              enabled={!useStressFixture}
              onSelectPlayer={openPlayer}
            />
            <BallFeed
              key={id}
              balls={balls}
              summary={summary}
              playerLookup={playerLookup}
              onSelectPlayer={openPlayer}
            />
          </>
        )}

        {activeTab === 'predict' && match && (
          <PredictTab
            key={id}
            matchId={id}
            match={match}
            currentOverBalls={currentOverBalls}
            onRefetchMatch={refreshMatch}
          />
        )}

        {activeTab === 'chat' && <ChatTab key={id} matchId={id} />}

        {activeTab === 'ask' && <AskTab key={id} matchId={id} />}

        {activeTab === 'stats' && match && (
          <Suspense
            fallback={
              <div className="mx-auto w-full max-w-[768px] px-4 py-8 font-mono text-[12px] text-muted">
                Loading innings stats...
              </div>
            }
          >
            <LazyStatsTab
              key={id}
              matchId={id}
              balls={balls}
              summary={summary}
              innings={match.innings}
              playerLookup={playerLookup}
              teamCodes={matchTeamCodes}
              myPlayerId={favourites.myPlayerId}
              onSelectPlayer={openPlayer}
              view={statsView}
              onViewChange={handleStatsViewChange}
              favourites={{
                rows: favourites.rows,
                myPlayerId: favourites.myPlayerId,
                loading: favourites.loadingList,
                error: favourites.listError,
                onRetry: favourites.reloadList,
              }}
            />
          </Suspense>
        )}
      </main>

      {/* Lazy-loaded accessible bottom-sheet player card */}
      {selectedPlayerId !== null && (
        <Suspense fallback={null}>
          <LazyPlayerCardSheet
            matchId={id}
            playerId={selectedPlayerId}
            myPlayerId={favourites.myPlayerId}
            votingPlayerId={favourites.votingPlayerId}
            voteError={favourites.voteError}
            voteOk={favourites.voteOk}
            onVote={favourites.voteForPlayer}
            onSeeRanking={handleSeeRanking}
            onClose={closePlayer}
          />
        </Suspense>
      )}

      {/* Lazy-loaded, non-blocking, error-isolated GSAP motion overlay */}
      {activeEffect && (
        <EffectErrorBoundary>
          <Suspense fallback={null}>
            <LazyMatchEffects
              effect={activeEffect}
              reducedMotion={reducedMotion}
              onComplete={clearMatchEffect}
            />
          </Suspense>
        </EffectErrorBoundary>
      )}

      <BottomNav activeTab={activeTab} onSelect={handleSelectTab} />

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

function LoadingScoreboard({
  slowWake,
  isLoading,
  onRetry,
}: {
  slowWake: boolean;
  isLoading: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col gap-4 border border-line bg-surface p-5" aria-busy={isLoading}>
      <div className="flex items-center justify-between gap-2">
        <div className="h-3 w-28 animate-pulse rounded-sm bg-surface-raised" />
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-info">
          <CircleNotch size={12} weight="bold" className="animate-spin" aria-hidden="true" />
          {slowWake ? 'Warming up the stadium' : 'Connecting'}
        </span>
      </div>

      <div className="h-14 w-36 animate-pulse rounded-sm bg-surface-raised" />

      <div className="grid grid-cols-6 gap-1.5 pt-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="h-11 animate-pulse rounded-sm border border-line bg-pitch/60"
          />
        ))}
      </div>

      {slowWake && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="text-[13px] text-muted">
            Warming up the stadium. The backend may be waking from sleep.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-line-strong bg-surface-raised px-3 font-mono text-[11px] font-semibold text-chalk uppercase"
          >
            <ArrowClockwise size={13} weight="bold" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
