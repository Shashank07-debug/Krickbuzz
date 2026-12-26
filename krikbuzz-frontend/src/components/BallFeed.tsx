import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp } from '@phosphor-icons/react';
import type { BallView, MatchSummary } from '../types/match';
import { resolvePlayerId, type PlayerLookupMap } from '../lib/playerLookup';
import {
  ballOverLabel,
  getBallBadge,
  groupBallsByOverNewestFirst,
  type BallTone,
} from '../lib/ballFormat';

interface BallFeedProps {
  balls: BallView[];
  summary: MatchSummary | null;
  playerLookup?: PlayerLookupMap;
  onSelectPlayer?: (playerId: number) => void;
}

const CHIP_TONE_CLASSES: Record<BallTone, string> = {
  dot: 'bg-surface border border-line text-muted',
  run: 'bg-surface-raised border border-line-strong text-chalk',
  four: 'bg-signal text-pitch font-bold',
  six: 'bg-six text-pitch font-bold',
  wicket: 'bg-wicket text-pitch font-bold',
  extra: 'bg-info/15 border border-dashed border-info text-info font-semibold',
};

export const MAX_RENDERED_BALLS = 150;
export const NEW_BALLS_SCROLL_THRESHOLD = 140;

interface FrozenSnapshot {
  balls: BallView[];
  summary: MatchSummary | null;
}

export function BallFeed({
  balls,
  summary,
  playerLookup,
  onSelectPlayer,
}: BallFeedProps) {
  const latestBallsRef = useRef<BallView[]>(balls);
  const latestSummaryRef = useRef<MatchSummary | null>(summary);
  latestBallsRef.current = balls;
  latestSummaryRef.current = summary;

  const [frozen, setFrozen] = useState<FrozenSnapshot | null>(null);
  const scrolledAwayRef = useRef(false);

  // Flip frozen snapshot strictly when crossing the scroll threshold (zero per-pixel re-renders)
  useEffect(() => {
    const syncScrollState = () => {
      const away = window.scrollY > NEW_BALLS_SCROLL_THRESHOLD;
      if (away === scrolledAwayRef.current) return;
      scrolledAwayRef.current = away;

      if (away) {
        // Freeze the exact visible balls and commentary snapshot so neither prepends
        // nor async commentary replacements can move the reading position (incl. iOS Safari).
        setFrozen({
          balls: latestBallsRef.current.slice(-MAX_RENDERED_BALLS),
          summary: latestSummaryRef.current,
        });
      } else {
        setFrozen(null);
      }
    };

    syncScrollState();
    window.addEventListener('scroll', syncScrollState, { passive: true });
    return () => window.removeEventListener('scroll', syncScrollState);
  }, []);

  // Reset frozen snapshot cleanly on simulator restart (seq going backwards) or empty match reset
  useEffect(() => {
    if (!frozen) return;
    if (balls.length === 0) {
      setFrozen(null);
      return;
    }
    const frozenMaxSeq = frozen.balls[frozen.balls.length - 1]?.seq ?? 0;
    const liveMaxSeq = balls[balls.length - 1]?.seq ?? 0;
    if (liveMaxSeq < frozenMaxSeq) {
      setFrozen(null);
    }
  }, [balls, frozen]);

  const pendingNewCount = useMemo(() => {
    if (!frozen) return 0;
    const frozenMaxSeq = frozen.balls[frozen.balls.length - 1]?.seq ?? 0;
    if (frozenMaxSeq <= 0) return balls.length;
    return balls.reduce((acc, b) => (b.seq > frozenMaxSeq ? acc + 1 : acc), 0);
  }, [balls, frozen]);

  const displayBalls = useMemo(
    () => (frozen ? frozen.balls : balls.slice(-MAX_RENDERED_BALLS)),
    [balls, frozen]
  );
  const displaySummary = frozen ? frozen.summary : summary;
  const overGroups = useMemo(() => groupBallsByOverNewestFirst(displayBalls), [displayBalls]);

  const applyNewBallsAndJumpToTop = () => {
    scrolledAwayRef.current = false;
    setFrozen(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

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
    <div className="relative mx-auto w-full max-w-[768px] px-4 pt-3 pb-28">
      {pendingNewCount > 0 && (
        <div className="pointer-events-none fixed right-0 bottom-[calc(76px+env(safe-area-inset-bottom))] left-0 z-30 flex justify-center px-4">
          <button
            type="button"
            onClick={applyNewBallsAndJumpToTop}
            aria-live="polite"
            className="pressable pointer-events-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-signal bg-pitch/95 px-4 font-mono text-[12px] font-bold text-signal shadow-lg shadow-pitch/80"
          >
            <ArrowUp size={14} weight="bold" aria-hidden="true" />
            <span>
              {pendingNewCount} new {pendingNewCount === 1 ? 'ball' : 'balls'}
            </span>
          </button>
        </div>
      )}

      <section
        aria-label="Ball-by-ball commentary"
        aria-busy="false"
        style={{ overflowAnchor: 'auto' }}
      >
        {overGroups.map((group) => {
          const firstSeq = group.balls[0]?.seq ?? 0;
          const headerKey = `hdr-${group.innings}-${group.over}-${firstSeq}`;
          return (
            <div key={headerKey}>
              <div className="kb-feed-over-header pt-3">
                <div className="flex items-center justify-between gap-2 border-y border-line bg-surface px-3 py-2">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <h2 className="shrink-0 font-display text-[22px] leading-none font-extrabold tracking-tight text-chalk uppercase">
                      Over {group.over}
                    </h2>
                    <span className="shrink-0 font-mono text-[10px] font-medium text-muted uppercase">
                      Inn {group.innings}
                    </span>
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
              </div>

              {[...group.balls].reverse().map((ball) => {
                const badge = getBallBadge(ball);
                const isBoundaryOrWicket =
                  ball.wicket || ball.runsBat === 4 || ball.runsBat === 6;

                return (
                  <article
                    key={`ball-${ball.seq}`}
                    data-seq={ball.seq}
                    className={[
                      'kb-feed-item flex items-start gap-3 border-b border-line px-1 py-3',
                      ball.wicket ? 'bg-wicket/8' : '',
                    ].join(' ')}
                  >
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

                    <div className="min-w-0 flex-1">
                      <p
                        className={[
                          'text-[14px] leading-snug wrap-anywhere',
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
                          {(() => {
                            const batId = resolvePlayerId(ball.batter, playerLookup);
                            const bowlId = resolvePlayerId(ball.bowler, playerLookup);
                            if (!onSelectPlayer || (!batId && !bowlId)) {
                              return `${ball.batter} · ${ball.bowler}`;
                            }
                            return (
                              <>
                                {batId ? (
                                  <button
                                    type="button"
                                    onClick={() => onSelectPlayer(batId)}
                                    className="text-left underline decoration-line-strong underline-offset-2 hover:text-chalk"
                                  >
                                    {ball.batter}
                                  </button>
                                ) : (
                                  ball.batter
                                )}
                                {' · '}
                                {bowlId ? (
                                  <button
                                    type="button"
                                    onClick={() => onSelectPlayer(bowlId)}
                                    className="text-left underline decoration-line-strong underline-offset-2 hover:text-chalk"
                                  >
                                    {ball.bowler}
                                  </button>
                                ) : (
                                  ball.bowler
                                )}
                              </>
                            );
                          })()}
                        </span>
                        <span className="shrink-0 text-right text-chalk/80 tnum">
                          {ball.score.runs}/{ball.score.wickets}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          );
        })}

        {displaySummary && (
          <div className="kb-feed-summary pt-4">
            <aside
              aria-label={`Innings ${displaySummary.innings} summary`}
              className="border border-line bg-surface p-4"
            >
              <p className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
                Last completed innings · Inn {displaySummary.innings}
              </p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-chalk/90">
                {displaySummary.summary}
              </p>
              <ul className="mt-2.5 flex flex-col gap-1 border-t border-line pt-2.5 font-mono text-[11px] text-muted">
                {displaySummary.highlights.map((item, idx) => (
                  <li key={`${idx}-${item}`} className="tnum">
                    {item}
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        )}
      </section>
    </div>
  );
}
