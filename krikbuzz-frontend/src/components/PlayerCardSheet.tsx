import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowClockwise, CircleNotch, Heart, X } from '@phosphor-icons/react';
import { ApiError, fetchPlayerCard } from '../lib/api';
import { getTeamAccent } from '../lib/teamColors';
import { useAuthStore } from '../stores/useAuthStore';
import { useFavouriteStore } from '../stores/useFavouriteStore';
import type { PlayerCardResponse, PlayerRole } from '../types/match';

interface PlayerCardSheetProps {
  matchId: string;
  playerId: number;
  myPlayerId: number | null;
  votingPlayerId: number | null;
  voteError: string | null;
  voteOk: string | null;
  onVote: (playerId: number, playerName?: string) => Promise<boolean>;
  onSeeRanking?: () => void;
  onClose: () => void;
}

const ROLE_LABELS: Record<PlayerRole, string> = {
  BATTER: 'Batter',
  BOWLER: 'Bowler',
  ALL_ROUNDER: 'All-rounder',
  WICKET_KEEPER: 'Wicket-keeper',
};

const SWIPE_DISMISS_PX = 76;

export default function PlayerCardSheet({
  matchId,
  playerId,
  myPlayerId,
  votingPlayerId,
  voteError,
  voteOk,
  onVote,
  onSeeRanking,
  onClose,
}: PlayerCardSheetProps) {
  const location = useLocation();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const liveFavRow = useFavouriteStore((s) =>
    s.matchId === matchId ? s.rows.find((r) => r.playerId === playerId) : undefined
  );

  const [card, setCard] = useState<PlayerCardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [dragY, setDragY] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragDeltaRef = useRef(0);
  const activePlayerRef = useRef(playerId);
  activePlayerRef.current = playerId;

  // Fetch player card data
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setCard(null);

    void fetchPlayerCard(playerId, controller.signal)
      .then((res) => {
        if (controller.signal.aborted || activePlayerRef.current !== playerId) return;
        setCard(res);
      })
      .catch((err) => {
        if (controller.signal.aborted || activePlayerRef.current !== playerId) return;
        if (err instanceof ApiError && err.status === 404) {
          setError('Player not found.');
        } else {
          setError(err instanceof Error ? err.message : 'Could not load player card.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && activePlayerRef.current === playerId) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [playerId, reloadTick]);

  // Accessible focus management: save previous focus, move focus inside, trap Tab, handle Escape, restore focus
  useEffect(() => {
    prevFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const container = dialogRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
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
  }, [onClose]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    dragDeltaRef.current = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = Math.max(0, e.clientY - dragStartYRef.current);
    dragDeltaRef.current = delta;
    setDragY(delta);
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const finalDrag = Math.max(dragDeltaRef.current, e.clientY - dragStartYRef.current);
    dragStartYRef.current = null;
    dragDeltaRef.current = 0;
    setDragY(0);
    if (finalDrag >= SWIPE_DISMISS_PX) {
      onClose();
    }
  };

  const loginReturnUrl = `/login?next=${encodeURIComponent(
    `${location.pathname}${location.search}`
  )}`;

  const isMyPick = myPlayerId !== null && myPlayerId === playerId;
  const isVotingThis = votingPlayerId === playerId;
  const displayedVotes = liveFavRow ? liveFavRow.votes : card?.favouriteVotes ?? 0;
  const teamAccent = getTeamAccent(card?.teamCode);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-pitch/80 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-sheet-title"
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))',
          borderTopColor: card ? teamAccent.accent : undefined,
        }}
        className={[
          'max-h-[90dvh] w-full max-w-[520px] overflow-y-auto overscroll-contain rounded-t-md border border-t-[3px] border-b-0 border-line-strong bg-surface px-4 pt-2 shadow-2xl',
          dragY === 0 ? 'transition-transform duration-200 ease-out' : '',
        ].join(' ')}
      >
        {/* Drag handle for swipe-down dismiss */}
        <div
          data-testid="sheet-drag-handle"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="flex cursor-grab touch-none justify-center py-2"
        >
          <span className="h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {card ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="rounded-sm border px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold uppercase"
                    style={{
                      color: teamAccent.accent,
                      backgroundColor: teamAccent.tint,
                      borderColor: teamAccent.border,
                    }}
                  >
                    {card.teamCode}
                  </span>
                  <span className="font-mono text-[10px] text-muted uppercase">
                    {ROLE_LABELS[card.role] ?? card.role}
                  </span>
                </div>
                <h2
                  id="player-sheet-title"
                  className="mt-1 line-clamp-2 break-words font-display text-[34px] leading-[0.95] font-black text-chalk uppercase"
                >
                  {card.name}
                </h2>
                <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                  {card.team}
                </p>
              </>
            ) : (
              <h2
                id="player-sheet-title"
                className="font-display text-[28px] leading-none font-bold text-chalk uppercase"
              >
                Player card
              </h2>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close player card"
            className="pressable inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-sm border border-line-strong bg-pitch text-chalk"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="mt-4">
          {loading ? (
            <div className="flex flex-col gap-3 py-4" aria-busy="true">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] text-info">
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
                Loading player stats
              </span>
              <div className="h-16 animate-pulse rounded-sm bg-pitch/60" />
              <div className="h-16 animate-pulse rounded-sm bg-pitch/60" />
            </div>
          ) : error ? (
            <div role="alert" className="border border-wicket/60 bg-pitch/60 p-4">
              <p className="text-[14px] text-wicket">{error}</p>
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="pressable mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-sm bg-signal px-3.5 font-mono text-[11px] font-bold text-pitch uppercase"
              >
                <ArrowClockwise size={14} weight="bold" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : card ? (
            <div className="flex flex-col gap-3.5">
              {/* Honest data provenance badge */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-line bg-pitch/60 px-3 py-2">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-info uppercase">
                  Simulated match stats
                </span>
                <span className="font-mono text-[10px] text-muted">
                  All stored simulated balls
                </span>
              </div>

              {/* Batting */}
              <section aria-label="Batting figures" className="border border-line bg-pitch/50 p-3">
                <h3 className="font-mono text-[10px] font-semibold tracking-wider text-muted uppercase">
                  Batting
                </h3>
                <div className="mt-2 grid grid-cols-3 gap-y-2.5 text-center font-mono tnum">
                  <StatCell label="Runs" value={card.batting.runs} accent="text-chalk" />
                  <StatCell label="Balls" value={card.batting.balls} />
                  <StatCell label="SR" value={card.batting.strikeRate.toFixed(1)} accent="text-signal" />
                  <StatCell label="4s" value={card.batting.fours} />
                  <StatCell label="6s" value={card.batting.sixes} />
                  <StatCell label="Outs" value={card.batting.dismissals} />
                </div>
              </section>

              {/* Bowling */}
              <section aria-label="Bowling figures" className="border border-line bg-pitch/50 p-3">
                <h3 className="font-mono text-[10px] font-semibold tracking-wider text-muted uppercase">
                  Bowling
                </h3>
                <div className="mt-2 grid grid-cols-4 gap-2 text-center font-mono tnum">
                  <StatCell label="Overs" value={card.bowling.overs} />
                  <StatCell label="Runs" value={card.bowling.runs} />
                  <StatCell label="Wkts" value={card.bowling.wickets} accent="text-wicket" />
                  <StatCell label="Econ" value={card.bowling.economy.toFixed(2)} />
                </div>
              </section>

              {/* Fan favourite voting */}
              <section className="flex flex-col gap-2.5 border-t border-line pt-3">
                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="text-muted uppercase">Fan favourite votes</span>
                  <span className="font-bold text-chalk tnum">
                    {displayedVotes} {displayedVotes === 1 ? 'vote' : 'votes'}
                  </span>
                </div>

                {!token || !user ? (
                  <Link
                    to={loginReturnUrl}
                    className="pressable inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase"
                  >
                    <Heart size={16} weight="bold" aria-hidden="true" />
                    Sign in to vote
                  </Link>
                ) : isMyPick ? (
                  <div
                    role="status"
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-sm border border-signal bg-signal/15 px-4 font-mono text-[12px] font-bold tracking-wider text-signal uppercase"
                  >
                    <Heart size={16} weight="fill" aria-hidden="true" />
                    Your fan favourite
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={votingPlayerId !== null || !card.inXi}
                    onClick={() => void onVote(card.id, card.name)}
                    className="pressable inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase disabled:opacity-55"
                  >
                    {isVotingThis ? (
                      <CircleNotch size={16} weight="bold" className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Heart size={16} weight="bold" aria-hidden="true" />
                    )}
                    {myPlayerId !== null ? 'Switch fan favourite' : 'Vote fan favourite'}
                  </button>
                )}

                {voteError && (
                  <p role="alert" className="text-[12px] font-medium text-wicket">
                    {voteError}
                  </p>
                )}
                {voteOk && (
                  <p role="status" className="text-[12px] font-medium text-signal">
                    {voteOk}
                  </p>
                )}

                {(isMyPick || voteOk) && onSeeRanking && (
                  <button
                    type="button"
                    onClick={onSeeRanking}
                    className="pressable inline-flex min-h-[44px] w-full items-center justify-center rounded-sm border border-line-strong bg-pitch px-4 font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase hover:border-signal/70 hover:text-signal"
                  >
                    See ranking
                  </button>
                )}
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function StatCell({
  label,
  value,
  accent = 'text-chalk',
}: {
  label: string;
  value: string | number;
  accent?: string;
}) {
  return (
    <div>
      <span className={`block font-display text-[26px] leading-none font-black ${accent}`}>
        {value}
      </span>
      <span className="mt-1 block text-[10px] text-muted uppercase">{label}</span>
    </div>
  );
}
