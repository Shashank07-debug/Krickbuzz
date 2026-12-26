import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowClockwise, CaretDown, CaretUp } from '@phosphor-icons/react';
import { useMatchScorecard } from '../hooks/useMatchScorecard';
import { resolvePlayerId, type PlayerLookupMap } from '../lib/playerLookup';
import { useMatchStore } from '../stores/useMatchStore';
import type { LineupsResponse, MatchView, ScorecardResponse } from '../types/match';
import { NEW_BALLS_SCROLL_THRESHOLD } from './BallFeed';

interface NextBatterCardProps {
  matchId: string;
  match: MatchView;
  lineups?: LineupsResponse | undefined;
  playerLookup?: PlayerLookupMap | undefined;
  enabled?: boolean;
  onSelectPlayer?: ((playerId: number) => void) | undefined;
}

export interface YetToBatSnapshot {
  nextBatter: string | null;
  remaining: string[];
  source: 'scorecard' | 'lineups' | 'none';
  loading: boolean;
  error: boolean;
}

function normalizeName(name: string | null | undefined): string {
  return (name ?? '').trim().toLowerCase();
}

export function computeYetToBatSnapshot({
  match,
  scorecard,
  lineups,
  loading,
  error,
}: {
  match: MatchView;
  scorecard: ScorecardResponse | null;
  lineups?: LineupsResponse | undefined;
  loading: boolean;
  error: string | null;
}): YetToBatSnapshot {
  const activeNames = new Set(
    [normalizeName(match.batters.striker), normalizeName(match.batters.nonStriker)].filter(
      Boolean
    )
  );

  const currentInningsCard = scorecard?.innings.find((item) => item.innings === match.innings);
  if (currentInningsCard) {
    const filtered = currentInningsCard.yetToBat.filter((name) => {
      const norm = normalizeName(name);
      return norm.length > 0 && !activeNames.has(norm);
    });
    return {
      nextBatter: filtered[0] ?? null,
      remaining: filtered.slice(1),
      source: 'scorecard',
      loading: false,
      error: false,
    };
  }

  // Before the first ball (or before the new innings appears in /scorecard),
  // use the batting XI from lineups after the two openers.
  const battingTeamName = normalizeName(match.innings === 1 ? match.teamA : match.teamB);
  const battingTeam = lineups?.teams.find(
    (team) => normalizeName(team.name) === battingTeamName
  );
  if (battingTeam && battingTeam.players.length > 0) {
    const sorted = [...battingTeam.players].sort((a, b) => a.battingOrder - b.battingOrder);
    const beforeFirstBall =
      match.score.overs === '0.0' && match.score.runs === 0 && match.score.wickets === 0;
    const base = beforeFirstBall ? sorted.slice(2) : sorted;
    const filtered = base
      .map((p) => p.name)
      .filter((name) => {
        const norm = normalizeName(name);
        return norm.length > 0 && !activeNames.has(norm);
      });
    return {
      nextBatter: filtered[0] ?? null,
      remaining: filtered.slice(1),
      source: 'lineups',
      loading: false,
      error: false,
    };
  }

  return {
    nextBatter: null,
    remaining: [],
    source: 'none',
    loading,
    error: Boolean(error),
  };
}

export function NextBatterCard({
  matchId,
  match,
  lineups,
  playerLookup,
  enabled = true,
  onSelectPlayer,
}: NextBatterCardProps) {
  const latestSeq = useMatchStore((s) => s.maxSeenSeq);
  const loopResetCount = useMatchStore((s) => s.loopResetCount);
  const connectionState = useMatchStore((s) => s.connectionState);

  const { data, loading, error, refetch } = useMatchScorecard({
    matchId,
    latestSeq,
    innings: match.innings,
    wickets: match.score.wickets,
    loopResetCount,
    connectionState,
    enabled,
  });

  const liveSnapshot = useMemo(
    () =>
      computeYetToBatSnapshot({
        match,
        scorecard: data,
        lineups,
        loading,
        error,
      }),
    [match, data, lineups, loading, error]
  );

  const latestSnapshotRef = useRef<YetToBatSnapshot>(liveSnapshot);
  latestSnapshotRef.current = liveSnapshot;

  const [frozenSnapshot, setFrozenSnapshot] = useState<YetToBatSnapshot | null>(null);
  const [expanded, setExpanded] = useState(false);
  const scrolledAwayRef = useRef(false);

  // Reset expand state and frozen snapshot on match switch, innings change, or loop reset
  useEffect(() => {
    setExpanded(false);
    setFrozenSnapshot(null);
  }, [matchId, match.innings, loopResetCount]);

  // Freeze content while user is scrolled down so updates never change height above BallFeed
  useEffect(() => {
    const syncScrollState = () => {
      const away = window.scrollY > NEW_BALLS_SCROLL_THRESHOLD;
      if (away === scrolledAwayRef.current) return;
      scrolledAwayRef.current = away;
      setFrozenSnapshot(away ? latestSnapshotRef.current : null);
    };

    syncScrollState();
    window.addEventListener('scroll', syncScrollState, { passive: true });
    return () => window.removeEventListener('scroll', syncScrollState);
  }, []);

  const display = frozenSnapshot ?? liveSnapshot;
  const nextBatterId = display.nextBatter
    ? resolvePlayerId(display.nextBatter, playerLookup)
    : null;

  return (
    <div className="mx-auto w-full max-w-[768px] px-4 pt-2.5">
      <section
        aria-label="Next batter and yet to bat"
        className="border border-line bg-surface px-3 py-1"
      >
        {/* Next batter row */}
        <div className="flex min-h-[44px] items-center justify-between gap-2">
          <span className="shrink-0 font-mono text-[10px] font-semibold tracking-wider text-muted uppercase">
            Next batter
          </span>

          {display.nextBatter ? (
            onSelectPlayer && nextBatterId ? (
              <button
                type="button"
                onClick={() => onSelectPlayer(nextBatterId)}
                title={display.nextBatter}
                className="pressable inline-flex min-h-[44px] min-w-0 items-center justify-end text-right text-[13px] font-semibold text-signal underline decoration-signal/50 underline-offset-2 hover:decoration-signal"
              >
                <span className="truncate">{display.nextBatter}</span>
              </button>
            ) : (
              <span
                title={display.nextBatter}
                className="min-w-0 truncate text-right text-[13px] font-semibold text-chalk"
              >
                {display.nextBatter}
              </span>
            )
          ) : display.source === 'none' && display.loading ? (
            <span className="font-mono text-[11px] text-muted">Loading...</span>
          ) : display.source === 'none' && display.error ? (
            <button
              type="button"
              onClick={refetch}
              className="pressable inline-flex min-h-[44px] shrink-0 items-center gap-1 font-mono text-[11px] text-muted hover:text-chalk"
            >
              <ArrowClockwise size={12} weight="bold" aria-hidden="true" />
              Unavailable · Retry
            </button>
          ) : (
            <span className="font-mono text-[11px] font-medium text-muted">
              No batters left
            </span>
          )}
        </div>

        {/* Yet to bat row (remaining names, collapsed to one line with expand button) */}
        {display.remaining.length > 0 && (
          <div className="border-t border-line/70">
            <div className="flex min-h-[44px] items-center gap-2">
              <span className="shrink-0 font-mono text-[10px] font-semibold tracking-wider text-muted uppercase">
                Yet to bat
              </span>
              <span
                title={display.remaining.join(', ')}
                className="min-w-0 flex-1 truncate text-[12px] text-chalk/85"
              >
                {expanded
                  ? `${display.remaining.length} more`
                  : display.remaining.join(', ')}
              </span>
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                aria-label={expanded ? 'Collapse yet to bat list' : 'Expand yet to bat list'}
                className="pressable inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-sm text-muted hover:text-chalk"
              >
                {expanded ? (
                  <CaretUp size={15} weight="bold" aria-hidden="true" />
                ) : (
                  <CaretDown size={15} weight="bold" aria-hidden="true" />
                )}
              </button>
            </div>

            {expanded && (
              <div className="flex flex-wrap gap-1.5 pb-2.5">
                {display.remaining.map((name) => {
                  const pid = resolvePlayerId(name, playerLookup);
                  return onSelectPlayer && pid ? (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onSelectPlayer(pid)}
                      className="pressable inline-flex min-h-[44px] items-center rounded-sm border border-line bg-pitch/60 px-3 text-[12px] font-medium text-chalk hover:border-signal/60"
                    >
                      {name}
                    </button>
                  ) : (
                    <span
                      key={name}
                      className="inline-flex min-h-[44px] items-center rounded-sm border border-line bg-pitch/40 px-3 text-[12px] text-muted"
                    >
                      {name}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
