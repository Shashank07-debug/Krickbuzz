import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp } from '@phosphor-icons/react';
import type { BallView, MatchSummary } from '../types/match';
import {
  ballOverLabel,
  getBallBadge,
  groupBallsByOverNewestFirst,
  type BallTone,
  type OverGroup,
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

type FeedRow =
  | { kind: 'over-header'; key: string; group: OverGroup; estHeight: number }
  | { kind: 'ball'; key: string; ball: BallView; estHeight: number }
  | { kind: 'summary'; key: string; summary: MatchSummary; estHeight: number };

const OVERSCAN_PX = 420;
const NEW_BALLS_SCROLL_THRESHOLD = 140;

export function BallFeed({ balls, summary }: BallFeedProps) {
  const overGroups = useMemo(() => groupBallsByOverNewestFirst(balls), [balls]);
  const rows = useMemo<FeedRow[]>(() => {
    const out: FeedRow[] = [];
    for (const group of overGroups) {
      const firstSeq = group.balls[0]?.seq ?? 0;
      out.push({
        kind: 'over-header',
        key: `hdr-${group.innings}-${group.over}-${firstSeq}`,
        group,
        estHeight: 46,
      });
      for (let i = group.balls.length - 1; i >= 0; i--) {
        const ball = group.balls[i];
        if (!ball) continue;
        out.push({
          kind: 'ball',
          key: `ball-${ball.seq}`,
          ball,
          estHeight: ball.wicket ? 116 : 86,
        });
      }
    }
    if (summary) {
      out.push({
        kind: 'summary',
        key: `summary-${summary.innings}`,
        summary,
        estHeight: 168,
      });
    }
    return out;
  }, [overGroups, summary]);

  // "New balls" pill tracking when fan scrolls down into earlier overs
  const [scrolledAway, setScrolledAway] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const lastSeenMaxSeqRef = useRef<number>(balls[balls.length - 1]?.seq ?? 0);

  useEffect(() => {
    const newestSeq = balls[balls.length - 1]?.seq ?? 0;
    const prevMax = lastSeenMaxSeqRef.current;

    if (newestSeq < prevMax) {
      // Simulator restart — reset unread counter
      lastSeenMaxSeqRef.current = newestSeq;
      setUnreadCount(0);
      return;
    }

    if (newestSeq > prevMax) {
      const added = balls.reduce((acc, b) => (b.seq > prevMax ? acc + 1 : acc), 0);
      lastSeenMaxSeqRef.current = newestSeq;
      if (scrolledAway && prevMax > 0) {
        setUnreadCount((c) => c + added);
      }
    }
  }, [balls, scrolledAway]);

  // Window-scroll virtualisation with ResizeObserver height cache
  const containerRef = useRef<HTMLDivElement | null>(null);
  const heightsRef = useRef<Map<string, number>>(new Map());
  const [version, setVersion] = useState(0);
  const [viewport, setViewport] = useState<{ scrollY: number; height: number; top: number }>({
    scrollY: 0,
    height: typeof window === 'undefined' ? 844 : window.innerHeight,
    top: 0,
  });

  const updateViewport = useCallback(() => {
    const el = containerRef.current;
    const scrollY = window.scrollY;
    const top = el ? el.getBoundingClientRect().top + scrollY : 0;
    setViewport({ scrollY, height: window.innerHeight, top });
    const away = scrollY > NEW_BALLS_SCROLL_THRESHOLD;
    setScrolledAway(away);
    if (!away) {
      setUnreadCount(0);
    }
  }, []);

  useEffect(() => {
    updateViewport();
    window.addEventListener('scroll', updateViewport, { passive: true });
    window.addEventListener('resize', updateViewport, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [updateViewport]);

  const measureRef = useCallback((key: string, node: HTMLElement | null) => {
    if (!node) return;
    const rectHeight = Math.ceil(node.getBoundingClientRect().height);
    if (rectHeight > 0 && heightsRef.current.get(key) !== rectHeight) {
      heightsRef.current.set(key, rectHeight);
      setVersion((v) => v + 1);
    }
  }, []);

  const layout = useMemo(() => {
    void version;
    const offsets: number[] = [];
    const sizes: number[] = [];
    let cursor = 0;
    for (const row of rows) {
      offsets.push(cursor);
      const h = heightsRef.current.get(row.key) ?? row.estHeight;
      sizes.push(h);
      cursor += h;
    }
    return { offsets, sizes, totalHeight: cursor };
  }, [rows, version]);

  const relTop = Math.max(0, viewport.scrollY - viewport.top - OVERSCAN_PX);
  const relBottom = viewport.scrollY - viewport.top + viewport.height + OVERSCAN_PX;

  let startIdx = 0;
  while (
    startIdx < rows.length &&
    (layout.offsets[startIdx] ?? 0) + (layout.sizes[startIdx] ?? 0) < relTop
  ) {
    startIdx++;
  }
  let endIdx = startIdx;
  while (endIdx < rows.length && (layout.offsets[endIdx] ?? 0) <= relBottom) {
    endIdx++;
  }

  const topPad = layout.offsets[startIdx] ?? 0;
  const lastEndOffset =
    endIdx < rows.length ? (layout.offsets[endIdx] ?? layout.totalHeight) : layout.totalHeight;
  const bottomPad = Math.max(0, layout.totalHeight - lastEndOffset);
  const visibleRows = rows.slice(startIdx, endIdx);

  const jumpToLive = () => {
    setUnreadCount(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    <div ref={containerRef} className="relative mx-auto w-full max-w-[768px] px-4 pt-3 pb-28">
      {unreadCount > 0 && (
        <div className="pointer-events-none fixed right-0 bottom-[76px] left-0 z-30 flex justify-center px-4">
          <button
            type="button"
            onClick={jumpToLive}
            aria-live="polite"
            className="pressable pointer-events-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-signal bg-pitch/95 px-4 font-mono text-[12px] font-bold text-signal shadow-lg shadow-pitch/80"
          >
            <ArrowUp size={14} weight="bold" aria-hidden="true" />
            <span>
              {unreadCount} new {unreadCount === 1 ? 'ball' : 'balls'}
            </span>
          </button>
        </div>
      )}

      <div style={{ height: topPad }} aria-hidden="true" />

      <section aria-label="Ball-by-ball commentary" aria-busy="false">
        {visibleRows.map((row) => {
          if (row.kind === 'over-header') {
            const { group } = row;
            return (
              <div
                key={row.key}
                ref={(el) => measureRef(row.key, el)}
                className="pt-3"
              >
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
            );
          }

          if (row.kind === 'summary') {
            const { summary: s } = row;
            return (
              <div
                key={row.key}
                ref={(el) => measureRef(row.key, el)}
                className="pt-4"
              >
                <aside
                  aria-label={`Innings ${s.innings} summary`}
                  className="border border-line bg-surface p-4"
                >
                  <p className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
                    Last completed innings · Inn {s.innings}
                  </p>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-chalk/90">
                    {s.summary}
                  </p>
                  <ul className="mt-2.5 flex flex-col gap-1 border-t border-line pt-2.5 font-mono text-[11px] text-muted">
                    {s.highlights.map((item, idx) => (
                      <li key={`${idx}-${item}`} className="tnum">
                        {item}
                      </li>
                    ))}
                  </ul>
                </aside>
              </div>
            );
          }

          const { ball } = row;
          const badge = getBallBadge(ball);
          const isBoundaryOrWicket =
            ball.wicket || ball.runsBat === 4 || ball.runsBat === 6;

          return (
            <article
              key={row.key}
              ref={(el) => measureRef(row.key, el)}
              data-seq={ball.seq}
              className={[
                'flex items-start gap-3 border-b border-line px-1 py-3',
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
                    {ball.batter} · {ball.bowler}
                  </span>
                  <span className="shrink-0 text-right text-chalk/80 tnum">
                    {ball.score.runs}/{ball.score.wickets}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <div style={{ height: bottomPad }} aria-hidden="true" />
    </div>
  );
}
