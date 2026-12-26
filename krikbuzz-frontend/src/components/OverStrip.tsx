import type { BallView, OverRef } from '../types/match';
import { ballRunsTotal, getBallBadge, type BallTone } from '../lib/ballFormat';

interface OverStripProps {
  innings: number;
  overNumber: number;
  balls: BallView[];
  nextPredictableOver: OverRef;
  compact?: boolean;
  animateSeq?: number | null;
  onOpenPredict?: () => void;
}

const SLOT_TONE_CLASSES: Record<BallTone, string> = {
  dot: 'bg-surface border border-line text-muted',
  run: 'bg-surface-raised border border-line-strong text-chalk',
  four: 'bg-signal border border-signal text-pitch',
  six: 'bg-six border border-six text-pitch',
  wicket: 'bg-wicket border border-wicket text-pitch',
  extra: 'bg-info/15 border border-dashed border-info text-info',
};

const LEGAL_BALLS_PER_OVER = 6;

export function OverStrip({
  innings,
  overNumber,
  balls,
  nextPredictableOver,
  compact = false,
  animateSeq = null,
  onOpenPredict,
}: OverStripProps) {
  const overTotal = balls.reduce((sum, b) => sum + ballRunsTotal(b), 0);
  const legalCount = balls.filter((b) => b.legal).length;
  const remainingLegal = Math.max(0, LEGAL_BALLS_PER_OVER - legalCount);
  const emptySlots = Array.from({ length: remainingLegal }, (_, i) => legalCount + i + 1);
  const hasExtras = balls.some((b) => !b.legal);

  return (
    <section
      aria-label={`Over ${overNumber} ball strip`}
      className="w-full"
    >
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Over {overNumber}
          </span>
          <span className="font-mono text-[11px] text-muted tnum">
            Inn {innings} · {overTotal} {overTotal === 1 ? 'run' : 'runs'}
          </span>
        </div>
        {!compact && (
          <span className="shrink-0 font-mono text-[11px] text-muted tnum">
            {hasExtras ? `${balls.length} balls (${legalCount} legal)` : `${legalCount}/6 legal`}
          </span>
        )}
      </div>

      {/* Signature OVER STRIP: 6 legal slots + extra slots inserted for wides/no-balls */}
      <div
        className="no-scrollbar flex items-stretch gap-1.5 overflow-x-auto pb-0.5"
        role="list"
      >
        {balls.map((ball) => {
          const badge = getBallBadge(ball);
          const isExtra = !ball.legal;
          const isFreshLive = animateSeq !== null && ball.seq === animateSeq;
          return (
            <div
              key={ball.seq}
              role="listitem"
              aria-label={badge.ariaLabel}
              className={[
                'flex shrink-0 flex-col items-center justify-center rounded-sm tnum',
                compact ? 'h-9 min-w-9 px-1.5' : 'h-11 min-w-11 px-2',
                isExtra ? 'min-w-12 rounded-[10px]' : 'flex-1 basis-0',
                isFreshLive ? 'kb-slot-slam' : '',
                SLOT_TONE_CLASSES[badge.tone],
              ].join(' ')}
            >
              <span
                className={[
                  'leading-none font-bold',
                  badge.label.length > 2
                    ? 'font-mono text-[12px] tracking-tight'
                    : compact
                      ? 'font-display text-[20px]'
                      : 'font-display text-[24px]',
                ].join(' ')}
              >
                {badge.label}
              </span>
              {!compact && badge.sublabel && (
                <span className="mt-0.5 font-mono text-[10px] leading-none font-medium tracking-wide uppercase opacity-95">
                  {badge.sublabel}
                </span>
              )}
            </div>
          );
        })}

        {emptySlots.map((slotNumber) => (
          <div
            key={`empty-${slotNumber}`}
            role="listitem"
            aria-label={`Upcoming legal ball ${slotNumber}`}
            className={[
              'flex flex-1 basis-0 shrink-0 items-center justify-center rounded-sm border border-dashed border-line-strong/70 bg-pitch/40 text-muted/45 tnum',
              compact ? 'h-9 min-w-9' : 'h-11 min-w-10',
            ].join(' ')}
          >
            <span className="font-mono text-[11px]">{slotNumber}</span>
          </div>
        ))}
      </div>

      {!compact && (
        <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[11px] text-muted">
          {onOpenPredict ? (
            <button
              type="button"
              onClick={onOpenPredict}
              className="pressable inline-flex min-h-[44px] -my-2.5 min-w-0 items-center gap-1 text-left transition-colors hover:text-chalk"
            >
              <span className="truncate">
                Next pick:{' '}
                <span className="font-semibold text-signal underline decoration-signal/50 underline-offset-2">
                  Inn {nextPredictableOver.innings} · Over {nextPredictableOver.over}
                </span>
              </span>
            </button>
          ) : (
            <span className="min-w-0 truncate">
              Next pick:{' '}
              <span className="text-chalk">
                Inn {nextPredictableOver.innings} · Over {nextPredictableOver.over}
              </span>
            </span>
          )}
          <span className="shrink-0 tnum">
            {remainingLegal > 0
              ? `${remainingLegal} ${remainingLegal === 1 ? 'ball' : 'balls'} left`
              : 'Over complete'}
          </span>
        </div>
      )}
    </section>
  );
}
