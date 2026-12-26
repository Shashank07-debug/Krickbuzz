import { useEffect, useState } from 'react';
import { ArrowClockwise, CircleNotch } from '@phosphor-icons/react';
import { useMatchScorecard } from '../../hooks/useMatchScorecard';
import { getTeamInitials } from '../../lib/ballFormat';
import { resolvePlayerId, type PlayerLookupMap } from '../../lib/playerLookup';
import { getTeamAccent } from '../../lib/teamColors';
import { useMatchStore } from '../../stores/useMatchStore';
import type { ScorecardInnings } from '../../types/match';

interface ScorecardPanelProps {
  matchId: string;
  playerLookup?: PlayerLookupMap;
  teamCodes?: Record<string, string>;
  onSelectPlayer?: (playerId: number) => void;
}

export default function ScorecardPanel({
  matchId,
  playerLookup,
  teamCodes,
  onSelectPlayer,
}: ScorecardPanelProps) {
  const latestSeq = useMatchStore((s) => s.maxSeenSeq);
  const innings = useMatchStore((s) => s.match?.innings ?? 1);
  const loopResetCount = useMatchStore((s) => s.loopResetCount);
  const connectionState = useMatchStore((s) => s.connectionState);

  const { data, loading, error, refetch } = useMatchScorecard({
    matchId,
    latestSeq,
    innings,
    loopResetCount,
    connectionState,
    enabled: true,
  });

  const inningsList = data?.innings ?? [];
  const [selectedInnings, setSelectedInnings] = useState<number | null>(null);

  // Reset selected innings on match switch or loop reset
  useEffect(() => {
    setSelectedInnings(null);
  }, [matchId, loopResetCount]);

  // Default to the latest innings present in the scorecard response
  const activeInnings: ScorecardInnings | null =
    inningsList.find((item) => item.innings === selectedInnings) ??
    inningsList[inningsList.length - 1] ??
    null;

  if (loading && !data) {
    return (
      <section className="flex flex-col gap-3 border border-line bg-surface p-4" aria-busy="true">
        <div className="flex items-center justify-between gap-2">
          <div className="h-4 w-32 animate-pulse rounded-sm bg-surface-raised" />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-info">
            <CircleNotch size={12} weight="bold" className="animate-spin" aria-hidden="true" />
            Loading scorecard
          </span>
        </div>
        <div className="h-10 animate-pulse rounded-sm bg-pitch/60" />
        <div className="h-10 animate-pulse rounded-sm bg-pitch/60" />
        <div className="h-10 animate-pulse rounded-sm bg-pitch/60" />
      </section>
    );
  }

  if (error && !data) {
    return (
      <section role="alert" className="border border-wicket/60 bg-surface p-5">
        <p className="font-mono text-[11px] font-semibold tracking-wider text-wicket uppercase">
          Scorecard unavailable
        </p>
        <p className="mt-1.5 text-[14px] text-muted">{error}</p>
        <button
          type="button"
          onClick={refetch}
          className="pressable mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-signal px-4 font-mono text-[12px] font-bold text-pitch uppercase"
        >
          <ArrowClockwise size={14} weight="bold" aria-hidden="true" />
          Retry
        </button>
      </section>
    );
  }

  if (inningsList.length === 0 || !activeInnings) {
    return (
      <section className="border border-line bg-surface p-5" aria-label="Empty scorecard">
        <h3 className="font-display text-[26px] leading-none font-bold text-chalk uppercase">
          No deliveries yet
        </h3>
        <p className="mt-1.5 text-[14px] text-muted">
          The scorecard populates automatically after the first ball of this match cycle.
        </p>
        <button
          type="button"
          onClick={refetch}
          className="pressable mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-line-strong bg-pitch px-3 font-mono text-[11px] font-semibold text-chalk uppercase"
        >
          <ArrowClockwise size={13} weight="bold" aria-hidden="true" />
          Refresh
        </button>
      </section>
    );
  }

  const { card } = activeInnings;
  const battingCode =
    teamCodes?.[activeInnings.battingTeam] ?? getTeamInitials(activeInnings.battingTeam);
  const bowlingCode =
    teamCodes?.[activeInnings.bowlingTeam] ?? getTeamInitials(activeInnings.bowlingTeam);
  const battingAccent = getTeamAccent(battingCode);

  return (
    <div className="flex flex-col gap-4">
      {/* Innings tabs */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Scorecard innings"
          className="flex flex-wrap items-center gap-1.5"
        >
          {inningsList.map((item) => {
            const active = item.innings === activeInnings.innings;
            return (
              <button
                key={item.innings}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedInnings(item.innings)}
                className={[
                  'pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border px-3 font-mono text-[11px] font-semibold uppercase',
                  active
                    ? 'border-signal bg-signal/15 text-signal'
                    : 'border-line-strong bg-surface text-muted hover:text-chalk',
                ].join(' ')}
              >
                <span>Inn {item.innings}</span>
                <span className="tnum text-chalk">
                  {item.card.total}/{item.card.wickets}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={refetch}
          disabled={loading}
          aria-label="Refresh scorecard"
          className="pressable inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-sm border border-line-strong bg-surface text-muted hover:text-chalk disabled:opacity-50"
        >
          {loading ? (
            <CircleNotch size={15} weight="bold" className="animate-spin text-signal" aria-hidden="true" />
          ) : (
            <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Inline refresh error (keeps last good scorecard visible) */}
      {error && (
        <p role="alert" className="font-mono text-[11px] text-wicket">
          Refresh failed: {error}
        </p>
      )}

      {/* Innings total banner */}
      <section
        style={{ borderLeftColor: battingAccent.accent }}
        className="flex items-end justify-between gap-3 border border-l-[3px] border-line bg-surface p-4"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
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
            <p className="font-mono text-[10px] font-semibold tracking-wider text-muted uppercase">
              Innings {activeInnings.innings}
            </p>
          </div>
          <h3 className="mt-1 truncate text-[16px] font-bold text-chalk">
            {activeInnings.battingTeam}
          </h3>
          <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
            vs {bowlingCode} · {activeInnings.bowlingTeam}
          </p>
        </div>
        <div className="shrink-0 text-right tnum">
          <p className="font-display text-[42px] leading-[0.88] font-black text-chalk">
            {card.total}
            <span className="text-muted/70">/</span>
            {card.wickets}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            {card.overs} ov · Extras {card.extras}
          </p>
        </div>
      </section>

      {/* Batting table — designed to fit 360px with zero horizontal scroll */}
      <section className="border border-line bg-surface" aria-label="Batting scorecard">
        <div className="grid grid-cols-[minmax(0,1fr)_32px_26px_22px_22px_46px] items-center gap-1 border-b border-line px-3 py-2 font-mono text-[10px] text-muted uppercase">
          <span>Batter</span>
          <span className="text-right">R</span>
          <span className="text-right">B</span>
          <span className="text-right">4s</span>
          <span className="text-right">6s</span>
          <span className="text-right">SR</span>
        </div>

        <ul className="divide-y divide-line">
          {card.batting.map((row) => {
            const pid = resolvePlayerId(row.name, playerLookup);
            return (
              <li
                key={row.name}
                className="grid grid-cols-[minmax(0,1fr)_32px_26px_22px_22px_46px] items-start gap-1 px-3 py-2.5 text-[12px] tnum"
              >
                <div className="min-w-0 pr-1">
                  {onSelectPlayer && pid ? (
                    <button
                      type="button"
                      onClick={() => onSelectPlayer(pid)}
                      title={row.name}
                      className="max-w-full truncate text-left font-sans text-[13px] font-semibold text-chalk underline decoration-line-strong underline-offset-2 hover:decoration-signal"
                    >
                      {row.name}
                      {!row.out && (
                        <span className="ml-1 font-mono text-[10px] text-signal">*</span>
                      )}
                    </button>
                  ) : (
                    <p title={row.name} className="truncate font-sans text-[13px] font-semibold text-chalk">
                      {row.name}
                      {!row.out && (
                        <span className="ml-1 font-mono text-[10px] text-signal">*</span>
                      )}
                    </p>
                  )}
                  <p
                    className={[
                      'mt-0.5 truncate font-mono text-[10px]',
                      row.out ? 'text-muted' : 'text-signal/85',
                    ].join(' ')}
                  >
                    {row.out ? row.howOut ?? 'out' : 'not out'}
                  </p>
                </div>
                <span className="text-right font-mono font-bold text-chalk">{row.runs}</span>
                <span className="text-right font-mono text-muted">{row.balls}</span>
                <span className="text-right font-mono text-muted">{row.fours}</span>
                <span className="text-right font-mono text-muted">{row.sixes}</span>
                <span className="text-right font-mono text-muted">
                  {row.strikeRate.toFixed(1)}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-between gap-2 border-t border-line bg-pitch/50 px-3 py-2 font-mono text-[11px] tnum">
          <span className="text-muted uppercase">Extras</span>
          <span className="font-semibold text-chalk">{card.extras}</span>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2.5 font-mono text-[12px] tnum">
          <span className="font-semibold text-chalk uppercase">Total</span>
          <span className="font-bold text-signal">
            {card.total}/{card.wickets} ({card.overs} ov)
          </span>
        </div>
      </section>

      {/* Yet to bat */}
      {activeInnings.yetToBat.length > 0 && (
        <section className="border border-line bg-surface p-3.5" aria-label="Yet to bat">
          <h4 className="font-mono text-[10px] font-semibold tracking-wider text-muted uppercase">
            Yet to bat ({activeInnings.yetToBat.length})
          </h4>
          {onSelectPlayer && playerLookup && playerLookup.size > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {activeInnings.yetToBat.map((name) => {
                const pid = resolvePlayerId(name, playerLookup);
                return pid ? (
                  <button
                    key={name}
                    type="button"
                    onClick={() => onSelectPlayer(pid)}
                    className="pressable inline-flex min-h-[44px] items-center rounded-sm border border-line bg-pitch/60 px-3 text-[12px] text-chalk/90 hover:border-signal/60"
                  >
                    {name}
                  </button>
                ) : (
                  <span
                    key={name}
                    className="inline-flex min-h-[44px] items-center rounded-sm border border-line bg-pitch/40 px-3 text-[12px] text-muted"
                  >
                    {name}
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-[13px] leading-relaxed text-chalk/85">
              {activeInnings.yetToBat.join(', ')}
            </p>
          )}
        </section>
      )}

      {/* Bowling table — designed to fit 360px with zero horizontal scroll */}
      <section className="border border-line bg-surface" aria-label="Bowling scorecard">
        <div className="grid grid-cols-[minmax(0,1fr)_32px_22px_28px_24px_46px] items-center gap-1 border-b border-line px-3 py-2 font-mono text-[10px] text-muted uppercase">
          <span>Bowler</span>
          <span className="text-right">O</span>
          <span className="text-right">M</span>
          <span className="text-right">R</span>
          <span className="text-right">W</span>
          <span className="text-right">Econ</span>
        </div>

        <ul className="divide-y divide-line">
          {card.bowling.map((row) => {
            const pid = resolvePlayerId(row.name, playerLookup);
            return (
              <li
                key={row.name}
                className="grid grid-cols-[minmax(0,1fr)_32px_22px_28px_24px_46px] items-center gap-1 px-3 py-2.5 text-[12px] tnum"
              >
                {onSelectPlayer && pid ? (
                  <button
                    type="button"
                    onClick={() => onSelectPlayer(pid)}
                    title={row.name}
                    className="max-w-full truncate pr-1 text-left font-sans text-[13px] font-semibold text-chalk underline decoration-line-strong underline-offset-2 hover:decoration-signal"
                  >
                    {row.name}
                  </button>
                ) : (
                  <span title={row.name} className="truncate pr-1 font-sans text-[13px] font-semibold text-chalk">
                    {row.name}
                  </span>
                )}
                <span className="text-right font-mono text-muted">{row.overs}</span>
                <span className="text-right font-mono text-muted">{row.maidens}</span>
                <span className="text-right font-mono text-muted">{row.runs}</span>
                <span className="text-right font-mono font-bold text-chalk">
                  {row.wickets}
                </span>
                <span className="text-right font-mono text-muted">
                  {row.economy.toFixed(2)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
