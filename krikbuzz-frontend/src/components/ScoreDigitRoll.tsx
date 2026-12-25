interface ScoreDigitRollProps {
  value: string | number;
  className?: string;
}

/**
 * Triggers a 350ms CSS transform+opacity roll whenever `value` changes.
 * Zero per-frame React state updates; respects prefers-reduced-motion in CSS.
 */
export function ScoreDigitRoll({ value, className = '' }: ScoreDigitRollProps) {
  return (
    <span className={`inline-block overflow-hidden align-bottom ${className}`}>
      <span key={String(value)} className="kb-digit-roll inline-block">
        {value}
      </span>
    </span>
  );
}
