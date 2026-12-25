import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-3 bottom-[calc(76px+env(safe-area-inset-bottom))] left-3 z-50 mx-auto flex max-w-[460px] flex-wrap items-center justify-between gap-2 rounded-sm border border-signal bg-pitch px-3.5 py-2.5 shadow-lg"
    >
      <p className="font-mono text-[11px] font-medium text-chalk">
        A new version of KRIKBUZZ LIVE is ready.
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          className="pressable inline-flex min-h-[44px] items-center rounded-sm border border-line-strong px-3 font-mono text-[11px] text-muted uppercase"
        >
          Later
        </button>
        <button
          type="button"
          onClick={() => void updateServiceWorker(true)}
          className="pressable inline-flex min-h-[44px] items-center rounded-sm bg-signal px-3 font-mono text-[11px] font-bold text-pitch uppercase"
        >
          Update
        </button>
      </div>
    </div>
  );
}
