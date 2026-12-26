import { useEffect, useState } from 'react';
import { Broadcast, CaretRight, CircleNotch, Pause, WifiSlash } from '@phosphor-icons/react';
import type { BallView, ConnectionState, MatchView } from '../types/match';
import { getTeamInitials } from '../lib/ballFormat';
import { getTeamAccent } from '../lib/teamColors';
import { useMotionStore } from '../stores/useMotionStore';
import { OverStrip } from './OverStrip';
import { ScoreDigitRoll } from './ScoreDigitRoll';

export type ScoreboardMode = 'flow' | 'sticky' | 'fixed-overlay';

interface ScoreboardProps {
  match: MatchView;
  currentOverBalls: BallView[];
  connectionState: ConnectionState;
  collapsed: boolean;
  mode?: ScoreboardMode;
  overlayVisible?: boolean;
  isCached?: boolean;
  teamCodes?: Record<string, string>;
  onOpenPredict?: () => void;
  onPlayerClick?: (name: string) => void;
}

const CONNECTION_META: Record<
  ConnectionState,
  { label: string; dotClass: string; textClass: string }
> = {
  live: { label: 'Live feed', dotClass: 'bg-signal', textClass: 'text-signal' },
  connecting: { label: 'Connecting', dotClass: 'bg-info', textClass: 'text-info' },
  reconnecting: { label: 'Reconnecting', dotClass: 'bg-six', textClass: 'text-six' },
  offline: { label: 'Offline', dotClass: 'bg-wicket', textClass: 'text-wicket' },
  preview: { label: 'Fixture', dotClass: 'bg-info', textClass: 'text-info' },
};

export function Scoreboard({
  match,
  currentOverBalls,
  connectionState,
  collapsed,
  mode = 'sticky',
  overlayVisible = true,
  isCached = false,
  teamCodes,
  onOpenPredict,
  onPlayerClick,
}: ScoreboardProps) {
  const battingTeam = match.innings === 1 ? match.teamA : match.teamB;
  const bowlingTeam = match.innings === 1 ? match.teamB : match.teamA;
  const battingCode = teamCodes?.[battingTeam] ?? getTeamInitials(battingTeam);
  const bowlingCode = teamCodes?.[bowlingTeam] ?? getTeamInitials(bowlingTeam);
  const battingAccent = getTeamAccent(battingCode);
  const conn = CONNECTION_META[connectionState];
  const isPaused = match.status === 'PAUSED';
  const showAsCached = isCached || connectionState === 'offline';
  const lastLiveSlotSeq = useMotionStore((s) => s.lastLiveSlotSeq);
  const scoreboardShakeTick = useMotionStore((s) => s.scoreboardShakeTick);
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (scoreboardShakeTick === 0) return;
    setShaking(false);
    const raf = requestAnimationFrame(() => setShaking(true));
    return () => cancelAnimationFrame(raf);
  }, [scoreboardShakeTick]);

  const isFixedOverlay = mode === 'fixed-overlay';
  const Wrapper = isFixedOverlay ? 'div' : 'header';
  const positionClasses = isFixedOverlay
    ? 'crease-rule kb-compact-overlay bg-pitch/95 backdrop-blur-sm'
    : mode === 'flow'
      ? 'crease-rule bg-pitch/95 pt-3 pb-3'
      : `crease-rule sticky top-0 z-30 bg-pitch/95 backdrop-blur-sm ${collapsed ? 'pt-2 pb-2.5' : 'pt-3 pb-3'}`;

  return (
    <Wrapper
      data-visible={isFixedOverlay ? (overlayVisible ? 'true' : 'false') : undefined}
      aria-hidden={isFixedOverlay && !overlayVisible ? true : undefined}
      onAnimationEnd={(e) => {
        if (e.animationName === 'kb-scoreboard-shake') {
          setShaking(false);
        }
      }}
      className={[
        positionClasses,
        shaking ? 'kb-scoreboard-shake' : '',
      ].join(' ')}
    >
      <div className="mx-auto w-full max-w-[768px] px-4">
        {collapsed ? (
          /* Compact pinned strip when user scrolls down the ball feed */
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className="shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold uppercase"
                  style={{
                    color: battingAccent.accent,
                    backgroundColor: battingAccent.tint,
                    borderColor: battingAccent.border,
                  }}
                >
                  {battingCode}
                </span>
                <span className="shrink-0 whitespace-nowrap font-display text-[28px] leading-none font-extrabold tracking-tight text-chalk tnum">
                  <ScoreDigitRoll value={match.score.runs} />/<ScoreDigitRoll value={match.score.wickets} />
                </span>
                <span className="truncate font-mono text-[11px] text-muted tnum">
                  ({match.score.overs}) · {match.score.runRate.toFixed(1)}
                </span>
              </div>
              <StatusBadge
                isPaused={isPaused}
                isCached={showAsCached}
                conn={conn}
                connectionState={connectionState}
              />
            </div>
            <OverStrip
              innings={match.innings}
              overNumber={match.over}
              balls={currentOverBalls}
              nextPredictableOver={match.nextPredictableOver}
              compact
              animateSeq={lastLiveSlotSeq}
            />
          </div>
        ) : (
          /* Full floodlit broadcast scoreboard */
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`inline-block h-2 w-2 shrink-0 rounded-full ${showAsCached ? 'bg-muted' : 'bg-signal'}`}
                  aria-hidden="true"
                />
                <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
                  Inn {match.innings}
                </span>
                <span className="shrink-0 text-line-strong" aria-hidden="true">
                  /
                </span>
                <span className="min-w-0 truncate text-[12px] text-muted">
                  vs{' '}
                  <span className="font-mono text-[10px] font-semibold text-chalk/85">
                    {bowlingCode}
                  </span>{' '}
                  {bowlingTeam}
                </span>
              </div>
              <StatusBadge
                isPaused={isPaused}
                isCached={showAsCached}
                conn={conn}
                connectionState={connectionState}
              />
            </div>

            <div className="mt-1.5 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold uppercase"
                    style={{
                      color: battingAccent.accent,
                      backgroundColor: battingAccent.tint,
                      borderColor: battingAccent.border,
                    }}
                  >
                    {battingCode}
                  </span>
                  <p className="truncate text-[13px] font-semibold tracking-wide text-muted uppercase">
                    {battingTeam}
                  </p>
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <h1 className="font-display text-[68px] leading-[0.84] font-black tracking-tight text-chalk tnum">
                    <ScoreDigitRoll value={match.score.runs} />
                    <span className="text-muted/70">/</span>
                    <ScoreDigitRoll value={match.score.wickets} />
                  </h1>
                  <div className="flex flex-col justify-end pb-1">
                    <span className="font-mono text-[15px] leading-tight font-semibold text-chalk tnum">
                      {match.score.overs}
                    </span>
                    <span className="font-mono text-[10px] leading-tight tracking-wider text-muted uppercase">
                      Overs
                    </span>
                  </div>
                </div>
              </div>

              <div className="shrink-0 pb-1 text-right">
                <p className="font-mono text-[10px] tracking-wider text-muted uppercase">
                  Run rate
                </p>
                <p className="font-display text-[36px] leading-[0.9] font-extrabold text-signal tnum">
                  <ScoreDigitRoll value={match.score.runRate.toFixed(2)} />
                </p>
              </div>
            </div>

            {/* Active crease: striker, non-striker, bowler — safe for long names */}
            <div className="mt-3 grid grid-cols-1 gap-1.5 border-t border-line pt-2.5 sm:grid-cols-2 sm:gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex min-w-0 items-center gap-1.5 text-[13px]">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-signal text-pitch">
                    <CaretRight size={11} weight="bold" aria-hidden="true" />
                  </span>
                  <span className="sr-only">Striker:</span>
                  {onPlayerClick ? (
                    <button
                      type="button"
                      onClick={() => onPlayerClick(match.batters.striker)}
                      className="min-w-0 truncate text-left font-semibold text-chalk underline decoration-line-strong underline-offset-2 hover:decoration-signal"
                    >
                      {match.batters.striker}
                    </button>
                  ) : (
                    <span className="min-w-0 truncate font-semibold text-chalk">
                      {match.batters.striker}
                    </span>
                  )}
                  <span className="shrink-0 font-mono text-[10px] font-semibold tracking-wider text-signal uppercase">
                    Bat*
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted">
                  <span className="inline-block w-4 shrink-0" aria-hidden="true" />
                  <span className="sr-only">Non-striker:</span>
                  {onPlayerClick ? (
                    <button
                      type="button"
                      onClick={() => onPlayerClick(match.batters.nonStriker)}
                      className="min-w-0 truncate text-left text-muted underline decoration-line/80 underline-offset-2 hover:text-chalk"
                    >
                      {match.batters.nonStriker}
                    </button>
                  ) : (
                    <span className="min-w-0 truncate">{match.batters.nonStriker}</span>
                  )}
                </div>
              </div>

              <div className="flex min-w-0 items-center justify-between gap-2 border-t border-line/70 pt-1.5 sm:justify-end sm:border-t-0 sm:pt-0">
                <span className="shrink-0 font-mono text-[10px] tracking-wider text-muted uppercase">
                  Bowling
                </span>
                {onPlayerClick ? (
                  <button
                    type="button"
                    onClick={() => onPlayerClick(match.bowler)}
                    className="min-w-0 truncate text-right text-[13px] font-medium text-chalk underline decoration-line-strong underline-offset-2 hover:decoration-signal"
                  >
                    {match.bowler}
                  </button>
                ) : (
                  <span className="min-w-0 truncate text-[13px] font-medium text-chalk">
                    {match.bowler}
                  </span>
                )}
              </div>
            </div>

            {/* Signature OVER STRIP */}
            <div className="mt-3 border-t border-line pt-2.5">
              <OverStrip
                innings={match.innings}
                overNumber={match.over}
                balls={currentOverBalls}
                nextPredictableOver={match.nextPredictableOver}
                animateSeq={lastLiveSlotSeq}
                {...(onOpenPredict ? { onOpenPredict } : {})}
              />
            </div>
          </>
        )}
      </div>
    </Wrapper>
  );
}

function StatusBadge({
  isPaused,
  isCached,
  conn,
  connectionState,
}: {
  isPaused: boolean;
  isCached: boolean;
  conn: { label: string; dotClass: string; textClass: string };
  connectionState: ConnectionState;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {isCached ? (
        <span className="inline-flex items-center gap-1 rounded-sm border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-muted uppercase">
          Cached
        </span>
      ) : isPaused ? (
        <span className="inline-flex items-center gap-1 rounded-sm border border-six/60 bg-six/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-six uppercase">
          <Pause size={10} weight="fill" aria-hidden="true" />
          Paused
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-sm bg-signal px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-pitch uppercase">
          <Broadcast size={10} weight="bold" aria-hidden="true" />
          Live
        </span>
      )}
      <span
        className={`inline-flex items-center gap-1 rounded-sm border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium ${conn.textClass}`}
      >
        {connectionState === 'offline' ? (
          <WifiSlash size={10} weight="bold" aria-hidden="true" />
        ) : connectionState === 'connecting' || connectionState === 'reconnecting' ? (
          <CircleNotch size={10} weight="bold" className="animate-spin" aria-hidden="true" />
        ) : (
          <span className={`inline-block h-1.5 w-1.5 rounded-full ${conn.dotClass}`} aria-hidden="true" />
        )}
        {conn.label}
      </span>
    </div>
  );
}
