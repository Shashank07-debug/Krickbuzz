import { useEffect, useRef, useState } from 'react';
import { HandsClapping } from '@phosphor-icons/react';
import { triggerDirectMatchEffect } from '../lib/dispatchEffect';
import { unlockAudio } from '../lib/audioHaptics';
import { useMotionStore } from '../stores/useMotionStore';

const HOLD_MS = 450;

/**
 * Hold-to-cheer button clearly labelled local only.
 * Never calls the backend API.
 */
export function CheerButton() {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cheerCountLocal = useMotionStore((s) => s.cheerCountLocal);

  const clearHold = () => {
    setHolding(false);
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearHold, []);

  const handlePointerDown = () => {
    if (useMotionStore.getState().soundEnabled) {
      unlockAudio();
    }
    clearHold();
    setHolding(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      useMotionStore.getState().incrementLocalCheer();
      triggerDirectMatchEffect('cheer', 'live');
    }, HOLD_MS);
  };

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerUp={clearHold}
      onPointerLeave={clearHold}
      onPointerCancel={clearHold}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          useMotionStore.getState().incrementLocalCheer();
          triggerDirectMatchEffect('cheer', 'live');
        }
      }}
      aria-label="Hold to cheer (local only)"
      className="pressable relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 overflow-hidden rounded-sm border border-line-strong bg-surface px-3 whitespace-nowrap font-mono text-[11px] font-semibold text-chalk"
    >
      <span
        aria-hidden="true"
        className={[
          'pointer-events-none absolute inset-0 origin-left bg-signal/25',
          holding ? 'kb-cheer-fill' : 'scale-x-0 opacity-0',
        ].join(' ')}
      />
      <HandsClapping size={15} weight="bold" className="relative shrink-0 text-signal" aria-hidden="true" />
      <span className="relative">Cheer</span>
      <span className="relative text-[10px] font-normal text-muted">(local only)</span>
      {cheerCountLocal > 0 && (
        <span className="relative ml-0.5 rounded-sm bg-surface-raised px-1 text-[10px] text-signal tnum">
          {cheerCountLocal}
        </span>
      )}
    </button>
  );
}
