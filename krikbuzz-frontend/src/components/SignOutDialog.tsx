import { useEffect, useRef } from 'react';
import { SignOut } from '@phosphor-icons/react';

interface SignOutDialogProps {
  open: boolean;
  userName?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function SignOutDialog({
  open,
  userName,
  onConfirm,
  onCancel,
}: SignOutDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    prevFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
        return;
      }
      if (e.key !== 'Tab') return;
      const container = dialogRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      prevFocusRef.current?.focus?.();
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-pitch/80 px-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="signout-dialog-title"
        aria-describedby="signout-dialog-desc"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        className="w-full max-w-[380px] rounded-sm border border-line-strong bg-surface p-5 shadow-2xl"
      >
        <div className="flex items-center gap-2 text-signal">
          <SignOut size={18} weight="bold" aria-hidden="true" />
          <span className="font-mono text-[10px] font-semibold tracking-wider uppercase">
            Account
          </span>
        </div>

        <h2
          id="signout-dialog-title"
          className="mt-2 font-display text-[32px] leading-none font-black text-chalk uppercase"
        >
          Sign out of Krikbuzz?
        </h2>

        <p
          id="signout-dialog-desc"
          className="mt-2 text-[14px] leading-relaxed text-muted"
        >
          {userName
            ? `You are signed in as ${userName}. You will stay on this page after signing out, and watching stays public.`
            : 'You will stay on this page after signing out, and watching stays public.'}
        </p>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="pressable inline-flex min-h-[44px] w-full items-center justify-center rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase sm:w-auto"
          >
            Stay signed in
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="pressable inline-flex min-h-[44px] w-full items-center justify-center rounded-sm border border-wicket/70 bg-wicket/15 px-4 font-mono text-[12px] font-bold tracking-wider text-wicket uppercase sm:w-auto"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
