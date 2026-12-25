import { matchEffectController } from '../../lib/effectController';
import { applyEffectDecision, triggerDirectMatchEffect } from '../../lib/dispatchEffect';
import { useMotionStore } from '../../stores/useMotionStore';
import type { BallView } from '../../types/match';

function makePreviewBall(overrides: Partial<BallView>): BallView {
  return {
    type: 'ball',
    seq: 9999,
    innings: 1,
    over: 3,
    ballInOver: 4,
    legal: true,
    runsBat: 0,
    extras: 0,
    extraType: null,
    wicket: false,
    wicketType: null,
    dismissed: null,
    batter: 'Arjun Rao',
    nonStriker: 'Vikram Sethi',
    bowler: 'Sourav Das',
    commentary: null,
    score: { runs: 32, wickets: 1, overs: '2.4', runRate: 12 },
    ...overrides,
  };
}

/**
 * Dev-only panel to preview motion effects without calling the deployed backend.
 * Dynamically imported strictly inside `import.meta.env.DEV`.
 */
export default function EffectsDevPanel() {
  const triggerBall = (ball: BallView, overSummary?: { overRuns: number; overWickets: number }) => {
    const decision = matchEffectController.handleBall(ball, 'dev', {
      isDocumentVisible: true,
      nowMs: Date.now(),
      ...(overSummary ? { overSummary } : {}),
    });
    applyEffectDecision(decision.action, decision.effect);
  };

  return (
    <section
      aria-label="Dev effect preview controls"
      className="border-b border-info/40 bg-info/10 px-4 py-2"
    >
      <div className="mx-auto flex w-full max-w-[768px] flex-col gap-1.5">
        <span className="font-mono text-[10px] font-semibold tracking-wider text-info uppercase">
          Dev only · preview effects (no backend calls)
        </span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => triggerBall(makePreviewBall({ runsBat: 4 }))}
            className="min-h-[36px] rounded-sm bg-signal px-2.5 font-mono text-[11px] font-bold text-pitch uppercase"
          >
            Four
          </button>
          <button
            type="button"
            onClick={() => triggerBall(makePreviewBall({ runsBat: 6 }))}
            className="min-h-[36px] rounded-sm bg-six px-2.5 font-mono text-[11px] font-bold text-pitch uppercase"
          >
            Six
          </button>
          <button
            type="button"
            onClick={() =>
              triggerBall(
                makePreviewBall({
                  wicket: true,
                  wicketType: 'BOWLED',
                  dismissed: 'Arjun Rao',
                })
              )
            }
            className="min-h-[36px] rounded-sm bg-wicket px-2.5 font-mono text-[11px] font-bold text-pitch uppercase"
          >
            Wicket
          </button>
          <button
            type="button"
            onClick={() =>
              triggerBall(makePreviewBall({ ballInOver: 6, legal: true, runsBat: 1 }), {
                overRuns: 11,
                overWickets: 1,
              })
            }
            className="min-h-[36px] rounded-sm border border-line-strong bg-surface px-2.5 font-mono text-[11px] font-semibold text-chalk uppercase"
          >
            Over end
          </button>
          <button
            type="button"
            onClick={() => triggerDirectMatchEffect('prediction_win', 'dev', { points: 10 })}
            className="min-h-[36px] rounded-sm border border-signal bg-pitch px-2.5 font-mono text-[11px] font-semibold text-signal uppercase"
          >
            Win +10
          </button>
          <button
            type="button"
            onClick={() => {
              useMotionStore.getState().incrementLocalCheer();
              triggerDirectMatchEffect('cheer', 'dev');
            }}
            className="min-h-[36px] rounded-sm border border-line-strong bg-surface px-2.5 font-mono text-[11px] font-semibold text-chalk uppercase"
          >
            Cheer
          </button>
          <button
            type="button"
            onClick={() => triggerBall(makePreviewBall({ runsBat: 0, legal: true }))}
            className="min-h-[36px] rounded-sm border border-line bg-pitch px-2.5 font-mono text-[11px] text-muted uppercase"
          >
            Cut (dot)
          </button>
        </div>
      </div>
    </section>
  );
}
