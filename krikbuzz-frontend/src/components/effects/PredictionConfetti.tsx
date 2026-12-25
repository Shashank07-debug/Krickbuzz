import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

export interface PredictionConfettiProps {
  effectId: number;
  points: number;
  reducedMotion: boolean;
  onComplete: () => void;
}

const CONFETTI_SPECS = [
  { x: -120, y: -150, rot: -210, color: '#D7FF3E', w: 10, h: 6 },
  { x: -85, y: -185, rot: 140, color: '#FFB020', w: 8, h: 8 },
  { x: -50, y: -140, rot: -165, color: '#F4F7F2', w: 12, h: 5 },
  { x: -20, y: -195, rot: 190, color: '#46C8FF', w: 9, h: 6 },
  { x: 18, y: -175, rot: -120, color: '#D7FF3E', w: 11, h: 5 },
  { x: 52, y: -200, rot: 220, color: '#FFB020', w: 8, h: 8 },
  { x: 88, y: -155, rot: -180, color: '#F4F7F2', w: 10, h: 6 },
  { x: 125, y: -165, rot: 155, color: '#D7FF3E', w: 9, h: 6 },
  { x: -102, y: -110, rot: 260, color: '#46C8FF', w: 7, h: 7 },
  { x: -38, y: -120, rot: -240, color: '#FFB020', w: 10, h: 5 },
  { x: 35, y: -115, rot: 205, color: '#D7FF3E', w: 8, h: 8 },
  { x: 104, y: -118, rot: -195, color: '#F4F7F2', w: 11, h: 5 },
  { x: -65, y: -160, rot: 310, color: '#D7FF3E', w: 7, h: 7 },
  { x: 68, y: -138, rot: -280, color: '#46C8FF', w: 9, h: 5 },
] as const;

export function PredictionConfetti({
  effectId,
  points,
  reducedMotion,
  onComplete,
}: PredictionConfettiProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const countRef = useRef<HTMLSpanElement | null>(null);

  useGSAP(
    () => {
      const counter = { value: 0 };
      const tl = gsap.timeline({
        onComplete,
      });

      if (reducedMotion) {
        if (countRef.current) countRef.current.textContent = `+${points}`;
        tl.fromTo(
          '.kb-win-card',
          { opacity: 0 },
          { opacity: 1, duration: 0.25, ease: 'power2.out' }
        ).to('.kb-win-card', { opacity: 0, duration: 0.3, ease: 'power2.in' }, 1.15);
        return () => {
          tl.kill();
        };
      }

      tl.fromTo(
        '.kb-win-card',
        { opacity: 0, scale: 0.9, y: 18 },
        { opacity: 1, scale: 1, y: 0, duration: 0.26, ease: 'back.out(1.6)' },
        0
      );

      // Direct DOM count-up — zero React state updates per frame
      tl.to(
        counter,
        {
          value: points,
          duration: 0.55,
          ease: 'power2.out',
          onUpdate: () => {
            if (countRef.current) {
              countRef.current.textContent = `+${Math.round(counter.value)}`;
            }
          },
        },
        0.08
      );

      CONFETTI_SPECS.forEach((spec, idx) => {
        tl.fromTo(
          `.kb-confetti-${idx}`,
          { opacity: 1, x: 0, y: 0, rotation: 0, scale: 0.9 },
          {
            opacity: 0,
            x: spec.x,
            y: spec.y,
            rotation: spec.rot,
            scale: 1,
            duration: 1.05,
            ease: 'power3.out',
          },
          0.02 + (idx % 4) * 0.025
        );
      });

      tl.to(
        '.kb-win-card',
        { opacity: 0, y: -12, scale: 0.96, duration: 0.28, ease: 'power2.in' },
        1.28
      );

      return () => {
        tl.kill();
      };
    },
    { scope: rootRef, dependencies: [effectId, points, reducedMotion], revertOnUpdate: true }
  );

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
    >
      <div className="relative flex items-center justify-center">
        {!reducedMotion &&
          CONFETTI_SPECS.map((spec, idx) => (
            <span
              key={idx}
              className={`kb-confetti-${idx} pointer-events-none absolute rounded-[1px] will-change-transform`}
              style={{
                width: `${spec.w}px`,
                height: `${spec.h}px`,
                backgroundColor: spec.color,
              }}
            />
          ))}

        <div className="kb-win-card relative z-10 flex flex-col items-center rounded-sm border-2 border-signal bg-pitch px-6 py-4 text-center shadow-xl">
          <span className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
            Prediction won
          </span>
          <span
            ref={countRef}
            className="font-display text-[56px] leading-none font-black text-chalk tnum"
          >
            +0
          </span>
          <span className="mt-0.5 font-mono text-[10px] tracking-wider text-muted uppercase">
            Points
          </span>
        </div>
      </div>
    </div>
  );
}
