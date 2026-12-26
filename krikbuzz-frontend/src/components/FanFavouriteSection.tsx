import { ArrowClockwise, CircleNotch, Heart } from '@phosphor-icons/react';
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
      aria-label="Fan favourite ranking"
      className="border border-line bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Heart size={15} weight="fill" className="text-signal" aria-hidden="true" />
          <h3 className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Fan favourite
          </h3>
        </div>
        {loading && (
          <CircleNotch size={13} weight="bold" className="animate-spin text-muted" aria-hidden="true" />
        )}
      </div>

      {error && rows.length === 0 ? (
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
        <p className="mt-2.5 text-[13px] text-muted">
          No votes yet. Tap any player in the scoreboard, feed, scorecard, or lineups to vote.
        </p>
      ) : (
        <ol className="mt-3 divide-y divide-line">
          {rows.slice(0, 5).map((row) => {
            const isMine = myPlayerId !== null && myPlayerId === row.playerId;
            const code = teamCodes[row.team];
            return (
              <li key={row.playerId}>
                <button
                  type="button"
                  onClick={() => onSelectPlayer(row.playerId)}
                  className={[
                    'pressable flex min-h-[44px] w-full items-center justify-between gap-2 px-2 py-2 text-left transition-colors hover:bg-pitch/60',
                    isMine ? 'border-l-2 border-signal bg-signal/10' : '',
                  ].join(' ')}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-6 shrink-0 font-mono text-[11px] font-semibold text-muted tnum">
                      #{row.rank}
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-chalk">
                        {row.name}
                      </span>
                      <span className="block truncate font-mono text-[10px] text-muted uppercase">
                        {code ? `${code} · ` : ''}
                        {row.team}
                        {isMine ? ' · Your pick' : ''}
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
