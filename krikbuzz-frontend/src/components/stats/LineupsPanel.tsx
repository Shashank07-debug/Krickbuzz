import { useQuery } from '@tanstack/react-query';
import { ArrowClockwise, CircleNotch, Heart } from '@phosphor-icons/react';
import { fetchLineups } from '../../lib/api';
import { getTeamAccent } from '../../lib/teamColors';
import type { PlayerRole } from '../../types/match';

interface LineupsPanelProps {
  matchId: string;
  myPlayerId?: number | null;
  onSelectPlayer?: (playerId: number) => void;
}

const ROLE_LABELS: Record<PlayerRole, string> = {
  BATTER: 'Batter',
  BOWLER: 'Bowler',
  ALL_ROUNDER: 'All-rounder',
  WICKET_KEEPER: 'WK',
};

export default function LineupsPanel({
  matchId,
  myPlayerId = null,
  onSelectPlayer,
}: LineupsPanelProps) {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['lineups', matchId],
    queryFn: ({ signal }) => fetchLineups(matchId, signal),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
  });

  if (isPending && !data) {
    return (
      <section className="flex flex-col gap-3 border border-line bg-surface p-4" aria-busy="true">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-info">
          <CircleNotch size={12} weight="bold" className="animate-spin" aria-hidden="true" />
          Loading playing XIs
        </span>
        <div className="h-10 animate-pulse rounded-sm bg-pitch/60" />
        <div className="h-10 animate-pulse rounded-sm bg-pitch/60" />
        <div className="h-10 animate-pulse rounded-sm bg-pitch/60" />
      </section>
    );
  }

  if (error && !data) {
    return (
      <section role="alert" className="border border-wicket/60 bg-surface p-5">
        <p className="font-mono text-[11px] font-semibold tracking-wider text-wicket uppercase">
          Lineups unavailable
        </p>
        <p className="mt-1.5 text-[14px] text-muted">
          {error instanceof Error ? error.message : 'Could not load lineups.'}
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="pressable mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-signal px-4 font-mono text-[12px] font-bold text-pitch uppercase"
        >
          <ArrowClockwise size={14} weight="bold" aria-hidden="true" />
          Retry
        </button>
      </section>
    );
  }

  const teams = data?.teams ?? [];
  if (teams.length === 0) {
    return (
      <section className="border border-line bg-surface p-5">
        <p className="text-[14px] text-muted">No lineup data available for this match.</p>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {teams.map((team) => {
        const sorted = [...team.players].sort((a, b) => a.battingOrder - b.battingOrder);
        const accent = getTeamAccent(team.code);
        return (
          <section
            key={team.code || team.name}
            aria-label={`${team.name} playing XI`}
            style={{ borderTopColor: accent.accent }}
            className="border border-t-[2px] border-line bg-surface"
          >
            <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold uppercase"
                  style={{
                    color: accent.accent,
                    backgroundColor: accent.tint,
                    borderColor: accent.border,
                  }}
                >
                  {team.code}
                </span>
                <h3 className="truncate text-[14px] font-bold text-chalk">
                  {team.name}
                </h3>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-muted uppercase tnum">
                {sorted.length} players
              </span>
            </header>

            <ol className="divide-y divide-line">
              {sorted.map((player) => {
                const isMine = myPlayerId !== null && myPlayerId === player.id;
                return (
                  <li key={player.id}>
                    {onSelectPlayer ? (
                      <button
                        type="button"
                        onClick={() => onSelectPlayer(player.id)}
                        className={[
                          'pressable flex min-h-[44px] w-full items-center justify-between gap-2 px-4 py-2 text-left transition-colors hover:bg-pitch/60',
                          isMine ? 'border-l-2 border-signal bg-signal/10' : '',
                        ].join(' ')}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="w-5 shrink-0 font-mono text-[11px] font-semibold text-muted tnum">
                            {player.battingOrder}
                          </span>
                          <span className="truncate text-[13px] font-medium text-chalk">
                            {player.name}
                          </span>
                          {isMine && (
                            <Heart
                              size={12}
                              weight="fill"
                              className="shrink-0 text-signal"
                              aria-label="Your fan favourite"
                            />
                          )}
                        </div>
                        <span className="shrink-0 rounded-sm border border-line bg-pitch px-2 py-0.5 font-mono text-[10px] text-muted uppercase">
                          {ROLE_LABELS[player.role] ?? player.role}
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="w-5 shrink-0 font-mono text-[11px] font-semibold text-muted tnum">
                            {player.battingOrder}
                          </span>
                          <span className="truncate text-[13px] font-medium text-chalk">
                            {player.name}
                          </span>
                        </div>
                        <span className="shrink-0 rounded-sm border border-line bg-pitch px-2 py-0.5 font-mono text-[10px] text-muted uppercase">
                          {ROLE_LABELS[player.role] ?? player.role}
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
