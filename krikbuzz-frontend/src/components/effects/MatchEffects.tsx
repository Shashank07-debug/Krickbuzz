import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import type { ActiveEffect } from '../../lib/effectController';
import { PredictionConfetti } from './PredictionConfetti';

gsap.registerPlugin(useGSAP);

interface MatchEffectsProps {
  effect: ActiveEffect;
  reducedMotion: boolean;
  onComplete: (id: number) => void;
}

export default function MatchEffects({
  effect,
  reducedMotion,
  onComplete,
}: MatchEffectsProps) {
  if (effect.kind === 'prediction_win') {
    return (
      <PredictionConfetti
        effectId={effect.id}
        points={effect.payload.points ?? 10}
        reducedMotion={reducedMotion}
        onComplete={() => onComplete(effect.id)}
      />
    );
  }

  return (
    <LiveEventOverlay
      key={effect.id}
      effect={effect}
      reducedMotion={reducedMotion}
      onComplete={() => onComplete(effect.id)}
    />
  );
}

function LiveEventOverlay({
  effect,
  reducedMotion,
  onComplete,
}: {
  effect: ActiveEffect;
  reducedMotion: boolean;
  onComplete: () => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      const tl = gsap.timeline({ onComplete });

      if (reducedMotion) {
        tl.fromTo(
          '.kb-fx-fade',
          { opacity: 0 },
          { opacity: 1, duration: 0.2, ease: 'power2.out' }
        ).to(
          '.kb-fx-fade',
          { opacity: 0, duration: 0.22, ease: 'power2.in' },
          Math.max(0.25, effect.durationMs / 1000 - 0.25)
        );
        return () => {
          tl.kill();
        };
      }

      if (effect.kind === 'four') {
        // 700ms signal wipe + "FOUR"
        tl.fromTo(
          '.kb-four-wipe',
          { xPercent: -110, opacity: 0.96 },
          { xPercent: 110, duration: 0.62, ease: 'power3.inOut' },
          0
        )
          .fromTo(
            '.kb-four-stamp',
            { opacity: 0, scale: 0.9, x: -24 },
            { opacity: 1, scale: 1, x: 0, duration: 0.2, ease: 'power3.out' },
            0.12
          )
          .to(
            '.kb-four-stamp',
            { opacity: 0, x: 28, duration: 0.22, ease: 'power2.in' },
            0.46
          );
      } else if (effect.kind === 'six') {
        // 1100ms overshoot number + amber burst
        tl.fromTo(
          '.kb-six-flash',
          { opacity: 0 },
          { opacity: 0.22, duration: 0.14, ease: 'power2.out' },
          0
        )
          .to('.kb-six-flash', { opacity: 0, duration: 0.45, ease: 'power2.out' }, 0.14)
          .fromTo(
            '.kb-six-rays',
            { opacity: 0, scale: 0.6, rotation: -12 },
            { opacity: 0.9, scale: 1.2, rotation: 24, duration: 0.72, ease: 'power2.out' },
            0.04
          )
          .to('.kb-six-rays', { opacity: 0, scale: 1.35, duration: 0.3, ease: 'power2.in' }, 0.74)
          .fromTo(
            '.kb-six-stamp',
            { opacity: 0, scale: 0.86, y: 20 },
            { opacity: 1, scale: 1.08, y: 0, duration: 0.26, ease: 'back.out(2.2)' },
            0.06
          )
          .to('.kb-six-stamp', { scale: 1, duration: 0.2, ease: 'power2.out' }, 0.32)
          .to(
            '.kb-six-stamp',
            { opacity: 0, y: -18, scale: 0.96, duration: 0.26, ease: 'power2.in' },
            0.82
          );
      } else if (effect.kind === 'wicket') {
        // 1400ms red slam + SVG stumps breaking
        tl.fromTo(
          '.kb-wkt-flash',
          { opacity: 0 },
          { opacity: 0.24, duration: 0.1, ease: 'power3.out' },
          0
        )
          .to('.kb-wkt-flash', { opacity: 0, duration: 0.36, ease: 'power2.out' }, 0.1)
          .fromTo(
            '.kb-wkt-banner',
            { opacity: 0, scale: 1.12, y: -14 },
            { opacity: 1, scale: 1, y: 0, duration: 0.2, ease: 'power4.out' },
            0.04
          )
          // Break stumps via transform + opacity only (stay clear of WICKET text)
          .to('.kb-stump-left', { x: -24, y: -6, rotation: -38, opacity: 0.9, duration: 0.42, ease: 'power3.out' }, 0.08)
          .to('.kb-stump-mid', { x: 4, y: -16, rotation: 18, opacity: 0.85, duration: 0.46, ease: 'power3.out' }, 0.08)
          .to('.kb-stump-right', { x: 26, y: -4, rotation: 42, opacity: 0.9, duration: 0.42, ease: 'power3.out' }, 0.08)
          .to('.kb-bail-left', { x: -34, y: -30, rotation: -120, opacity: 0, duration: 0.65, ease: 'power2.out' }, 0.08)
          .to('.kb-bail-right', { x: 38, y: -26, rotation: 140, opacity: 0, duration: 0.65, ease: 'power2.out' }, 0.08)
          .to(
            '.kb-wkt-banner',
            { opacity: 0, y: 12, scale: 0.96, duration: 0.28, ease: 'power2.in' },
            1.1
          );
      } else if (effect.kind === 'over_end') {
        // Non-blocking over summary under 2s (1800ms)
        tl.fromTo(
          '.kb-over-card',
          { opacity: 0, y: -24, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 0.26, ease: 'power3.out' },
          0
        ).to(
          '.kb-over-card',
          { opacity: 0, y: -16, duration: 0.28, ease: 'power2.in' },
          1.48
        );
      } else if (effect.kind === 'cheer') {
        // Local-only cheer burst
        CHEER_PARTICLES.forEach((p, idx) => {
          tl.fromTo(
            `.kb-cheer-p-${idx}`,
            { opacity: 1, x: 0, y: 0, scale: 0.8 },
            {
              opacity: 0,
              x: p.x,
              y: p.y,
              scale: 1.05,
              duration: 0.58,
              ease: 'power3.out',
            },
            idx * 0.015
          );
        });
      }

      return () => {
        tl.kill();
      };
    },
    { scope: rootRef, dependencies: [effect.id, reducedMotion], revertOnUpdate: true }
  );

  if (effect.kind === 'four') {
    return (
      <div
        ref={rootRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      >
        {!reducedMotion && (
          <div className="kb-four-wipe pointer-events-none absolute inset-x-0 h-32 -skew-y-3 bg-signal will-change-transform" />
        )}
        <div
          className={[
            'kb-fx-fade kb-four-stamp relative z-10 flex flex-col items-center rounded-sm border-2 border-signal bg-pitch px-6 py-3 will-change-transform',
          ].join(' ')}
        >
          <span className="font-display text-[72px] leading-[0.86] font-black tracking-tight text-signal uppercase">
            Four
          </span>
          {effect.payload.batter && (
            <span className="mt-1 font-mono text-[11px] font-semibold tracking-wide text-chalk uppercase">
              {effect.payload.batter}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (effect.kind === 'six') {
    return (
      <div
        ref={rootRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      >
        {!reducedMotion && (
          <>
            <div className="kb-six-flash pointer-events-none absolute inset-0 bg-six opacity-0" />
            <svg
              viewBox="0 0 240 240"
              className="kb-six-rays pointer-events-none absolute h-[280px] w-[280px] opacity-0 will-change-transform"
            >
              {Array.from({ length: 12 }, (_, i) => {
                const angle = i * 30;
                return (
                  <polygon
                    key={i}
                    points="120,10 127,92 113,92"
                    fill="#FFB020"
                    opacity={i % 2 === 0 ? 0.5 : 0.28}
                    transform={`rotate(${angle} 120 120)`}
                  />
                );
              })}
            </svg>
          </>
        )}
        <div className="kb-fx-fade kb-six-stamp relative z-10 flex flex-col items-center rounded-sm border-2 border-six bg-pitch px-7 py-4 will-change-transform">
          <span className="font-display text-[88px] leading-[0.82] font-black text-six">
            6
          </span>
          <span className="font-display text-[32px] leading-none font-extrabold tracking-wide text-chalk uppercase">
            Six
          </span>
          {effect.payload.batter && (
            <span className="mt-1 font-mono text-[11px] font-medium text-muted uppercase">
              {effect.payload.batter}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (effect.kind === 'wicket') {
    return (
      <div
        ref={rootRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      >
        {!reducedMotion && (
          <div className="kb-wkt-flash pointer-events-none absolute inset-0 bg-wicket opacity-0" />
        )}
        <div className="kb-fx-fade kb-wkt-banner relative z-10 flex w-[calc(100%-32px)] max-w-[340px] flex-col items-center rounded-sm border-2 border-wicket bg-pitch px-5 py-4 text-center will-change-transform">
          {/* Custom SVG stumps breaking on impact */}
          <svg
            viewBox="0 0 120 72"
            className="mb-3 h-[64px] w-[108px] overflow-visible"
          >
            <rect
              className="kb-stump-left"
              x="36"
              y="18"
              width="7"
              height="48"
              rx="2"
              fill="#F4F7F2"
              style={{ transformOrigin: '39.5px 64px' }}
            />
            <rect
              className="kb-stump-mid"
              x="56.5"
              y="18"
              width="7"
              height="48"
              rx="2"
              fill="#FF453A"
              style={{ transformOrigin: '60px 64px' }}
            />
            <rect
              className="kb-stump-right"
              x="77"
              y="18"
              width="7"
              height="48"
              rx="2"
              fill="#F4F7F2"
              style={{ transformOrigin: '80.5px 64px' }}
            />
            <rect
              className="kb-bail-left"
              x="35"
              y="12"
              width="23"
              height="5"
              rx="2"
              fill="#FFB020"
              style={{ transformOrigin: '46px 14.5px' }}
            />
            <rect
              className="kb-bail-right"
              x="62"
              y="12"
              width="23"
              height="5"
              rx="2"
              fill="#FFB020"
              style={{ transformOrigin: '73px 14.5px' }}
            />
            <line x1="20" y1="67" x2="100" y2="67" stroke="#23362B" strokeWidth="2" />
          </svg>

          <span className="font-display text-[64px] leading-[0.86] font-black tracking-tight text-wicket uppercase">
            Wicket
          </span>
          {(effect.payload.dismissed || effect.payload.batter) && (
            <span className="mt-1 max-w-full truncate font-mono text-[12px] font-semibold text-chalk">
              {effect.payload.dismissed ?? effect.payload.batter}
            </span>
          )}
          {effect.payload.wicketType && (
            <span className="mt-0.5 font-mono text-[10px] font-semibold tracking-wider text-muted uppercase">
              {effect.payload.wicketType.replace('_', ' ')}
              {effect.payload.bowler ? ` · b. ${effect.payload.bowler}` : ''}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (effect.kind === 'over_end') {
    return (
      <div
        ref={rootRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-3 right-0 left-0 z-50 flex justify-center px-4"
      >
        <div className="kb-fx-fade kb-over-card relative z-10 flex w-full max-w-[360px] items-center justify-between gap-3 rounded-sm border border-signal bg-pitch px-4 py-2.5 shadow-lg will-change-transform">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-signal uppercase">
              End of over {effect.payload.overNumber ?? ''}
            </p>
            {effect.payload.bowler && (
              <p className="truncate font-mono text-[11px] text-muted">
                {effect.payload.bowler}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-baseline gap-2 tnum">
            <span className="font-display text-[28px] leading-none font-extrabold text-chalk">
              {effect.payload.overRuns ?? 0}
            </span>
            <span className="font-mono text-[10px] text-muted uppercase">
              runs
              {(effect.payload.overWickets ?? 0) > 0
                ? ` · ${effect.payload.overWickets} wkt`
                : ''}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Cheer burst (local only)
  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center overflow-hidden pb-24"
    >
      <div className="kb-fx-fade relative flex items-center justify-center">
        {!reducedMotion &&
          CHEER_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className={`kb-cheer-p-${idx} pointer-events-none absolute rounded-full will-change-transform`}
              style={{
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: p.color,
              }}
            />
          ))}
        <span className="relative z-10 rounded-sm border border-signal bg-pitch px-3 py-1 font-mono text-[11px] font-bold tracking-wider text-signal uppercase">
          Cheer sent (local)
        </span>
      </div>
    </div>
  );
}

const CHEER_PARTICLES = [
  { x: -64, y: -90, size: 7, color: '#D7FF3E' },
  { x: -42, y: -120, size: 9, color: '#FFB020' },
  { x: -18, y: -135, size: 6, color: '#F4F7F2' },
  { x: 14, y: -130, size: 8, color: '#D7FF3E' },
  { x: 44, y: -115, size: 7, color: '#FFB020' },
  { x: 68, y: -88, size: 6, color: '#46C8FF' },
  { x: -28, y: -84, size: 5, color: '#D7FF3E' },
  { x: 30, y: -82, size: 5, color: '#F4F7F2' },
] as const;
