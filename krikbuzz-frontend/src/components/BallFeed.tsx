import type { BallView, MatchSummary } from '../types/match';
import {
  ballOverLabel,
  getBallBadge,
  groupBallsByOverNewestFirst,
  type BallTone,
} from '../lib/ballFormat';

interface BallFeedProps {
  balls: BallView[];
  summary: MatchSummary | null;
}

const CHIP_TONE_CLASSES: Record<BallTone, string> = {
  dot: 'bg-surface border border-line text-muted',
  run: 'bg-surface-raised border border-line-strong text-chalk',
  four: 'bg-signal text-pitch font-bold',
  six: 'bg-six text-pitch font-bold',
  wicket: 'bg-wicket text-pitch font-bold',
  extra: 'bg-info/15 border border-dashed border-info text-info font-semibold',
};

export function BallFeed({ balls, summary }: BallFeedProps) {
  const overGroups = groupBallsByOverNewestFirst(balls);

  if (overGroups.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[768px] px-4 py-10 text-center">
        <p className="font-display text-2xl font-bold text-chalk">No deliveries yet</p>
        <p className="mt-1 text-sm text-muted">
          The next legal ball or extra will appear here as soon as it is bowled.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[768px] flex-col gap-5 px-4 pt-4 pb-28">
      {overGroups.map((group) => {
        const newestFirst = [...group.balls].reverse();
        return (
          <section
            key={`inn-${group.innings}-over-${group.over}-${group.balls[0]?.seq ?? 0}`}
            aria-label={`Innings ${group.innings}, Over ${group.over}`}
          >
            {/* Broadcast over header band */}
            <div className="flex items-center justify-between gap-2 border-y border-line bg-surface px-3 py-2">
              <div className="flex min-w-0 items-baseline gap-2">
                <h2 className="shrink-0 font-display text-[22px] leading-none font-extrabold tracking-tight text-chalk uppercase">
                  Over {group.over}
                </h2>
                <span className="min-w-0 truncate text-[12px] text-muted">
                  {group.bowler}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] font-semibold tnum">
                <span className="text-signal">
                  {group.runs} {group.runs === 1 ? 'run' : 'runs'}
                </span>
                {group.wickets > 0 && (
                  <span className="rounded-sm bg-wicket px-1.5 py-0.5 text-[10px] font-bold text-pitch">
                    {group.wickets} WKT
                  </span>
                )}
              </div>
            </div>

            {/* Deliveries (newest first) */}
            <ol className="divide-y divide-line border-b border-line">
              {newestFirst.map((ball) => {
                const badge = getBallBadge(ball);
                const isBoundaryOrWicket =
                  ball.wicket || ball.runsBat === 4 || ball.runsBat === 6;

                return (
                  <li
                    key={ball.seq}
                    className={[
                      'flex items-start gap-3 px-1 py-3',
                      ball.wicket ? 'bg-wicket/8' : '',
                    ].join(' ')}
                  >
                    {/* Fixed-width ball marker + over.ball */}
                    <div className="flex w-12 shrink-0 flex-col items-center gap-1 pt-0.5">
                      <span
                        className={[
                          'inline-flex h-8 min-w-8 items-center justify-center rounded-sm px-1.5 font-mono text-[12px] tnum',
                          badge.label.length > 2 ? 'rounded-[8px] text-[10px]' : '',
                          CHIP_TONE_CLASSES[badge.tone],
                        ].join(' ')}
                        aria-label={badge.ariaLabel}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono text-[10px] text-muted tnum">
                        {ballOverLabel(ball)}
                      </span>
                    </div>

                    {/* Commentary + matchup — wrapped cleanly for long player names */}
                    <div className="min-w-0 flex-1">
                      <p
                        className={[
                          'text-[14px] leading-snug break-words',
                          isBoundaryOrWicket
                            ? 'font-semibold text-chalk'
                            : 'font-normal text-chalk/90',
                        ].join(' ')}
                      >
                        {ball.commentary ??
                          `${ball.bowler} to ${ball.batter} — awaiting commentary`}
                      </p>

                      {ball.wicket && ball.dismissed && (
                        <p className="mt-1 font-mono text-[11px] leading-snug break-words">
                          <span className="font-semibold text-wicket">OUT</span>
                          <span className="mx-1.5 text-line-strong">·</span>
                          <span className="font-semibold text-chalk">{ball.dismissed}</span>
                          {ball.wicketType && (
                            <span className="ml-1.5 text-muted uppercase">
                              ({ball.wicketType.replace('_', ' ')})
                            </span>
                          )}
                        </p>
                      )}

                      <div className="mt-1 flex items-baseline justify-between gap-3 font-mono text-[11px] text-muted">
                        <span className="min-w-0 break-words">
                          {ball.batter} · {ball.bowler}
                        </span>
                        <span className="shrink-0 text-right text-chalk/80 tnum">
                          {ball.score.runs}/{ball.score.wickets}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}

      {/* Honest summary reference from real /summary response when available */}
      {summary && (
        <aside
          aria-label={`Innings ${summary.innings} summary`}
          className="border border-line bg-surface p-4"
        >
          <p className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
            Last completed innings · Inn {summary.innings}
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-chalk/90">{summary.summary}</p>
          <ul className="mt-2.5 flex flex-col gap-1 border-t border-line pt-2.5 font-mono text-[11px] text-muted">
            {summary.highlights.map((item) => (
              <li key={item} className="tnum">
                {item}
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
