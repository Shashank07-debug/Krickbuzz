import { ArrowClockwise, CircleNotch, Heart } from '@phosphor-icons/react';
import { getTeamAccent } from '../lib/teamColors';
import type { FavouriteRow } from '../types/live';

interface FanFavouriteSectionProps {
  rows: FavouriteRow[];
  myPlayerId: number | null;
  loading: boolean;
  error: string | null;
  teamCodes?: Record<string, string>;
  onSelectPlayer: (playerId: number) => void;
  onRetry: () => void;
}

export function FanFavouriteSection({
  rows,
  myPlayerId,
  loading,
  error,
  teamCodes = {},
  onSelectPlayer,
  onRetry,
}: FanFavouriteSectionProps) {
  return (
    <section
      aria-label="Fan favourite ranking for this match"
      className="border border-line bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Heart size={15} weight="fill" className="shrink-0 text-signal" aria-hidden="true" />
            <h3 className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
              Fan favourite
            </h3>
          </div>
          <p className="mt-1 font-mono text-[10px] text-muted">
            This match's live ranking · tap a player to open their card
          </p>
        </div>
        {loading && (
          <CircleNotch
            size={14}
            weight="bold"
            className="mt-0.5 shrink-0 animate-spin text-muted"
            aria-label="Loading favourites"
          />
        )}
      </div>

      {loading && rows.length === 0 ? (
        <div className="mt-3 flex flex-col gap-2" aria-busy="true">
          <div className="h-11 animate-pulse rounded-sm bg-pitch/60" />
          <div className="h-11 animate-pulse rounded-sm bg-pitch/60" />
          <div className="h-11 animate-pulse rounded-sm bg-pitch/60" />
        </div>
      ) : error && rows.length === 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-[13px] text-wicket">
            {error}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-line-strong bg-pitch px-3 font-mono text-[11px] font-semibold text-chalk uppercase"
          >
            <ArrowClockwise size={13} weight="bold" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          No votes for this match yet. Tap any player in the scoreboard, feed, scorecard, or lineups to vote.
        </p>
      ) : (
        <ol className="mt-3 divide-y divide-line">
          {rows.map((row) => {
            const isMine = myPlayerId !== null && myPlayerId === row.playerId;
            const code = teamCodes[row.team];
            const accent = getTeamAccent(code);
            return (
              <li key={row.playerId}>
                <button
                  type="button"
                  onClick={() => onSelectPlayer(row.playerId)}
                  className={[
                    'pressable flex min-h-[44px] w-full items-center justify-between gap-2 px-2 py-2.5 text-left transition-colors hover:bg-pitch/60',
                    isMine ? 'border-l-2 border-signal bg-signal/10' : '',
                  ].join(' ')}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-6 shrink-0 font-mono text-[11px] font-semibold text-muted tnum">
                      #{row.rank}
                    </span>
                    <div className="min-w-0">
                      <span
                        title={row.name}
                        className="block truncate text-[13px] font-semibold text-chalk"
                      >
                        {row.name}
                      </span>
                      <span className="mt-0.5 flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-muted uppercase">
                        {code && (
                          <span
                            className="shrink-0 rounded-sm border px-1 py-0.5 leading-none font-bold"
                            style={{
                              color: accent.accent,
                              backgroundColor: accent.tint,
                              borderColor: accent.border,
                            }}
                          >
                            {code}
                          </span>
                        )}
                        <span className="truncate">
                          {row.team}
                          {isMine ? ' · Your pick' : ''}
                        </span>
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[12px] font-bold text-chalk tnum">
                    {row.votes} {row.votes === 1 ? 'vote' : 'votes'}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
