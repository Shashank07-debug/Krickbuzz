import { Suspense, lazy, useMemo, useState } from 'react';
import { computeInningsStats, type OverBarDatum, type RunWormPoint } from '../../lib/statsLogic';
import type { PlayerLookupMap } from '../../lib/playerLookup';
import type { FavouriteRow } from '../../types/live';
import type { BallView, MatchSummary } from '../../types/match';
import { FanFavouriteSection } from '../FanFavouriteSection';

const LazyScorecardPanel = lazy(() => import('../stats/ScorecardPanel'));
const LazyLineupsPanel = lazy(() => import('../stats/LineupsPanel'));

export type StatsView = 'scorecard' | 'lineups' | 'charts' | 'favourites';

interface FavouritesPanelState {
  rows: FavouriteRow[];
  myPlayerId: number | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

interface StatsTabProps {
  matchId: string;
  balls: BallView[];
  summary: MatchSummary | null;
  innings: number;
  playerLookup?: PlayerLookupMap;
  teamCodes?: Record<string, string>;
  myPlayerId?: number | null;
  onSelectPlayer?: (playerId: number) => void;
  view?: StatsView;
  onViewChange?: (view: StatsView) => void;
  favourites?: FavouritesPanelState;
}

const SUB_TABS: { id: StatsView; label: string }[] = [
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'lineups', label: 'Lineups' },
  { id: 'charts', label: 'Charts' },
  { id: 'favourites', label: 'Favourites' },
];

export default function StatsTab({
  matchId,
  balls,
  summary,
  innings,
  playerLookup,
  teamCodes,
  myPlayerId = null,
  onSelectPlayer,
  view: controlledView,
  onViewChange,
  favourites,
}: StatsTabProps) {
  const [internalView, setInternalView] = useState<StatsView>('scorecard');
  const view = controlledView ?? internalView;
  const setView = (next: StatsView) => {
    setInternalView(next);
    onViewChange?.(next);
  };
  const stats = useMemo(() => computeInningsStats(balls), [balls]);

  return (
    <div className="mx-auto flex w-full max-w-[768px] flex-col gap-4 px-4 pt-4 pb-28">
      <div
        role="tablist"
        aria-label="Stats views"
        className="grid grid-cols-4 gap-1 rounded-sm border border-line bg-surface p-1"
      >
        {SUB_TABS.map((tab) => {
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setView(tab.id)}
              className={[
                'pressable inline-flex min-h-[44px] items-center justify-center rounded-sm px-1 font-sans text-[11px] font-semibold whitespace-nowrap uppercase transition-colors',
                active
                  ? 'bg-signal text-pitch'
                  : 'text-muted hover:text-chalk',
              ].join(' ')}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {view === 'scorecard' && (
        <Suspense
          fallback={
            <div className="border border-line bg-surface p-4 font-mono text-[12px] text-muted">
              Loading scorecard...
            </div>
          }
        >
          <LazyScorecardPanel
            matchId={matchId}
            {...(playerLookup ? { playerLookup } : {})}
            {...(teamCodes ? { teamCodes } : {})}
            {...(onSelectPlayer ? { onSelectPlayer } : {})}
          />
        </Suspense>
      )}

      {view === 'lineups' && (
        <Suspense
          fallback={
            <div className="border border-line bg-surface p-4 font-mono text-[12px] text-muted">
              Loading lineups...
            </div>
          }
        >
          <LazyLineupsPanel
            matchId={matchId}
            myPlayerId={myPlayerId}
            {...(onSelectPlayer ? { onSelectPlayer } : {})}
          />
        </Suspense>
      )}

      {view === 'favourites' && favourites && (
        <FanFavouriteSection
          rows={favourites.rows}
          myPlayerId={favourites.myPlayerId}
          loading={favourites.loading}
          error={favourites.error}
          teamCodes={teamCodes ?? {}}
          onSelectPlayer={onSelectPlayer ?? (() => {})}
          onRetry={favourites.onRetry}
        />
      )}

      {view === 'charts' && (
        !stats ? (
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-[32px] leading-none font-black text-chalk uppercase">
              Innings stats
            </h2>
            <div className="border border-line bg-surface p-5">
              <p className="text-[14px] text-muted">
                Waiting for deliveries in Innings {innings}. Charts and figures will appear as soon as balls are loaded.
              </p>
            </div>
            <SummaryCard summary={summary} currentInnings={innings} />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
      {/* Header with honest complete vs partial label */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-[32px] leading-none font-black text-chalk uppercase">
            Innings {stats.innings} stats
          </h2>
          <p className="mt-1 font-mono text-[11px] text-muted tnum">
            {stats.isCompleteInnings
              ? `Complete innings slice · ${stats.ballsLoaded} balls loaded`
              : `Partial slice · ${stats.ballsLoaded} balls loaded (earlier deliveries missing)`}
          </p>
        </div>
        <span
          className={[
            'shrink-0 rounded-sm border px-2 py-1 font-mono text-[10px] font-semibold uppercase',
            stats.isCompleteInnings
              ? 'border-signal/60 bg-signal/15 text-signal'
              : 'border-six/60 bg-six/15 text-six',
          ].join(' ')}
        >
          {stats.isCompleteInnings ? 'Complete' : 'Partial data'}
        </span>
      </div>

      {/* Inline key strip (asymmetric hairline layout, no three equal cards) */}
      <div className="grid grid-cols-4 divide-x divide-line border border-line bg-surface py-3 text-center">
        <div>
          <span className="block font-display text-[26px] leading-none font-black text-signal tnum">
            {stats.fours}
          </span>
          <span className="mt-1 block font-mono text-[10px] text-muted uppercase">4s</span>
        </div>
        <div>
          <span className="block font-display text-[26px] leading-none font-black text-six tnum">
            {stats.sixes}
          </span>
          <span className="mt-1 block font-mono text-[10px] text-muted uppercase">6s</span>
        </div>
        <div>
          <span className="block font-display text-[26px] leading-none font-black text-info tnum">
            {stats.extras}
          </span>
          <span className="mt-1 block font-mono text-[10px] text-muted uppercase">Extras</span>
        </div>
        <div>
          <span className="block font-display text-[26px] leading-none font-black text-wicket tnum">
            {stats.totalWickets}
          </span>
          <span className="mt-1 block font-mono text-[10px] text-muted uppercase">Wkts</span>
        </div>
      </div>

      {/* Partnership & Last Wicket */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Partnership and last wicket">
        <div className="border border-line bg-surface p-4">
          <p className="font-mono text-[10px] font-semibold tracking-wider text-signal uppercase">
            Current partnership
            {stats.partnership?.partial ? ' · partial' : ''}
          </p>
          {stats.partnership ? (
            <>
              <div className="mt-1 flex items-baseline gap-2 tnum">
                <span className="font-display text-[40px] leading-none font-black text-chalk">
                  {stats.partnership.runs}
                </span>
                <span className="font-mono text-[12px] text-muted">
                  runs ({stats.partnership.balls} legal {stats.partnership.balls === 1 ? 'ball' : 'balls'})
                </span>
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-chalk/85">
                {stats.partnership.batters.join(' · ')}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[13px] text-muted">No stand recorded yet.</p>
          )}
        </div>

        <div className="border border-line bg-surface p-4">
          <p className="font-mono text-[10px] font-semibold tracking-wider text-wicket uppercase">
            Last wicket
          </p>
          {stats.lastWicket ? (
            <>
              <p className="mt-1 truncate text-[16px] font-bold text-chalk">
                {stats.lastWicket.dismissed}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-muted tnum">
                {stats.lastWicket.wicketType
                  ? stats.lastWicket.wicketType.replace('_', ' ')
                  : 'OUT'}{' '}
                · b. {stats.lastWicket.bowler}
              </p>
              <p className="mt-1 font-mono text-[11px] text-chalk/85 tnum">
                {stats.lastWicket.scoreAtFall} at {stats.lastWicket.overLabel} ov
              </p>
            </>
          ) : (
            <p className="mt-2 text-[13px] text-muted">
              No wicket fallen in the loaded balls.
            </p>
          )}
        </div>
      </section>

      {/* Hand-built SVG Run Worm */}
      <section className="border border-line bg-surface p-4" aria-label="Run worm chart">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Run worm
          </h3>
          <span className="font-mono text-[10px] text-muted">
            Cumulative runs · W = wicket
          </span>
        </div>
        <RunWormChart points={stats.wormPoints} />
      </section>

      {/* Hand-built SVG Runs-per-over Bars */}
      <section className="border border-line bg-surface p-4" aria-label="Runs per over chart">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Runs per over
          </h3>
          <span className="font-mono text-[10px] text-muted">
            Includes extras · W = wicket
          </span>
        </div>
        <OverBarsChart bars={stats.overBars} />
      </section>

      {/* Batters table */}
      <section className="border border-line bg-surface" aria-label="Batter figures">
        <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-2.5">
          <h3 className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Batters
          </h3>
          {!stats.isCompleteInnings && (
            <span className="font-mono text-[10px] text-six uppercase">Partial</span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-[12px] tnum">
            <thead className="border-b border-line text-[10px] text-muted uppercase">
              <tr>
                <th className="px-4 py-2 font-medium">Batter</th>
                <th className="px-2 py-2 text-right font-medium">R</th>
                <th className="px-2 py-2 text-right font-medium">B</th>
                <th className="px-2 py-2 text-right font-medium">4s</th>
                <th className="px-2 py-2 text-right font-medium">6s</th>
                <th className="px-4 py-2 text-right font-medium">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {stats.batters.map((bat) => (
                <tr key={bat.name}>
                  <td title={bat.name} className="max-w-[140px] truncate px-4 py-2.5 font-sans text-[13px] font-medium text-chalk">
                    {bat.name}
                    {!bat.out && (
                      <span className="ml-1 font-mono text-[10px] text-signal">*</span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-right font-bold text-chalk">{bat.runs}</td>
                  <td className="px-2 py-2.5 text-right text-muted">{bat.balls}</td>
                  <td className="px-2 py-2.5 text-right text-muted">{bat.fours}</td>
                  <td className="px-2 py-2.5 text-right text-muted">{bat.sixes}</td>
                  <td className="px-4 py-2.5 text-right text-muted">
                    {bat.strikeRate.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bowlers table */}
      <section className="border border-line bg-surface" aria-label="Bowler figures">
        <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-2.5">
          <h3 className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Bowlers
          </h3>
          {!stats.isCompleteInnings && (
            <span className="font-mono text-[10px] text-six uppercase">Partial</span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-[12px] tnum">
            <thead className="border-b border-line text-[10px] text-muted uppercase">
              <tr>
                <th className="px-4 py-2 font-medium">Bowler</th>
                <th className="px-2 py-2 text-right font-medium">O</th>
                <th className="px-2 py-2 text-right font-medium">R</th>
                <th className="px-2 py-2 text-right font-medium">W</th>
                <th className="px-4 py-2 text-right font-medium">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {stats.bowlers.map((bowl) => (
                <tr key={bowl.name}>
                  <td title={bowl.name} className="max-w-[150px] truncate px-4 py-2.5 font-sans text-[13px] font-medium text-chalk">
                    {bowl.name}
                  </td>
                  <td className="px-2 py-2.5 text-right text-muted">{bowl.overs}</td>
                  <td className="px-2 py-2.5 text-right text-muted">{bowl.runsConceded}</td>
                  <td className="px-2 py-2.5 text-right font-bold text-chalk">
                    {bowl.wickets}
                  </td>
                  <td className="px-4 py-2.5 text-right text-muted">
                    {bowl.economy.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <SummaryCard summary={summary} currentInnings={stats.innings} />
          </div>
        )
      )}
    </div>
  );
}

function SummaryCard({
  summary,
  currentInnings,
}: {
  summary: MatchSummary | null;
  currentInnings: number;
}) {
  return (
    <section className="border border-line bg-surface p-4" aria-label="Innings summary">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
          {summary ? `Innings ${summary.innings} summary` : 'Innings summary'}
        </h3>
        {summary && summary.innings !== currentInnings && (
          <span className="font-mono text-[10px] text-muted uppercase">
            Previous innings
          </span>
        )}
      </div>

      {!summary ? (
        <p className="mt-2 text-[13px] text-muted">
          Not ready yet. The summary appears here when an innings completes.
        </p>
      ) : (
        <>
          <p className="mt-2 text-[14px] leading-relaxed text-chalk/90">
            {summary.summary}
          </p>
          {summary.highlights.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1 border-t border-line pt-2.5 font-mono text-[11px] text-muted">
              {summary.highlights.map((line, idx) => (
                <li key={`${idx}-${line}`} className="tnum">
                  {line}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function RunWormChart({ points }: { points: RunWormPoint[] }) {
  if (points.length === 0) {
    return <p className="py-4 text-[13px] text-muted">Not enough data yet.</p>;
  }

  const width = 320;
  const height = 148;
  const padL = 30;
  const padR = 12;
  const padT = 16;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxRuns = Math.max(10, ...points.map((p) => p.runs));
  const yMax = Math.ceil(maxRuns / 10) * 10;
  const denom = Math.max(1, points.length - 1);

  const coords = points.map((p, idx) => ({
    ...p,
    x: padL + (points.length === 1 ? innerW / 2 : (idx / denom) * innerW),
    y: padT + innerH - (p.runs / yMax) * innerH,
  }));

  const pathD = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');

  const areaD = `${pathD} L${coords[coords.length - 1]!.x.toFixed(1)},${(padT + innerH).toFixed(1)} L${coords[0]!.x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`;

  const yTicks = [0, Math.round(yMax / 2), yMax];
  const wicketPoints = coords.filter((c) => c.isWicket);
  const firstLabel = points[0]?.label ?? '';
  const lastLabel = points[points.length - 1]?.label ?? '';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Run worm progressing from ${points[0]?.runs ?? 0} to ${points[points.length - 1]?.runs ?? 0} runs with ${wicketPoints.length} wickets`}
      className="h-auto w-full"
    >
      {yTicks.map((tick) => {
        const y = padT + innerH - (tick / yMax) * innerH;
        return (
          <g key={tick}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="#23362B"
              strokeWidth="1"
              strokeDasharray={tick === 0 ? undefined : '2 3'}
            />
            <text
              x={padL - 5}
              y={y + 3}
              textAnchor="end"
              fill="#9DB0A3"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              {tick}
            </text>
          </g>
        );
      })}

      {points.length > 1 && (
        <path d={areaD} fill="#D7FF3E" fillOpacity="0.09" />
      )}
      {points.length > 1 && (
        <path
          d={pathD}
          fill="none"
          stroke="#D7FF3E"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}

      {coords.length > 0 && (
        <circle
          cx={coords[coords.length - 1]!.x}
          cy={coords[coords.length - 1]!.y}
          r="3.2"
          fill="#D7FF3E"
        />
      )}

      {wicketPoints.map((w) => (
        <g key={w.seq}>
          <circle cx={w.x} cy={w.y} r="5.5" fill="#FF453A" stroke="#07100C" strokeWidth="1.5" />
          <text
            x={w.x}
            y={w.y + 3}
            textAnchor="middle"
            fill="#07100C"
            fontSize="7"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            W
          </text>
        </g>
      ))}

      <text
        x={padL}
        y={height - 6}
        textAnchor="start"
        fill="#9DB0A3"
        fontSize="9"
        fontFamily="JetBrains Mono, monospace"
      >
        {firstLabel} ov
      </text>
      <text
        x={width - padR}
        y={height - 6}
        textAnchor="end"
        fill="#9DB0A3"
        fontSize="9"
        fontFamily="JetBrains Mono, monospace"
      >
        {lastLabel} ov
      </text>
    </svg>
  );
}

function OverBarsChart({ bars }: { bars: OverBarDatum[] }) {
  if (bars.length === 0) {
    return <p className="py-4 text-[13px] text-muted">No overs recorded yet.</p>;
  }

  const width = 320;
  const height = 148;
  const padL = 28;
  const padR = 12;
  const padT = 22;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxRuns = Math.max(6, ...bars.map((b) => b.runs));
  const yMax = Math.ceil(maxRuns / 4) * 4;
  const slotW = innerW / Math.max(1, bars.length);
  const barW = Math.min(36, Math.max(14, slotW * 0.58));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Runs per over bar chart: ${bars.map((b) => `Over ${b.over}: ${b.runs} runs${b.wickets ? `, ${b.wickets} wicket` : ''}`).join(', ')}`}
      className="h-auto w-full"
    >
      {[0, Math.round(yMax / 2), yMax].map((tick) => {
        const y = padT + innerH - (tick / yMax) * innerH;
        return (
          <g key={tick}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="#23362B"
              strokeWidth="1"
              strokeDasharray={tick === 0 ? undefined : '2 3'}
            />
            <text
              x={padL - 5}
              y={y + 3}
              textAnchor="end"
              fill="#9DB0A3"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              {tick}
            </text>
          </g>
        );
      })}

      {bars.map((bar, idx) => {
        const cx = padL + slotW * idx + slotW / 2;
        const h = Math.max(2, (bar.runs / yMax) * innerH);
        const y = padT + innerH - h;
        const fill =
          bar.runs >= 11 ? '#FFB020' : bar.runs >= 6 ? '#D7FF3E' : '#46C8FF';

        return (
          <g key={bar.over}>
            <rect
              x={cx - barW / 2}
              y={y}
              width={barW}
              height={h}
              rx="2"
              fill={fill}
            />
            <text
              x={cx}
              y={y - 4}
              textAnchor="middle"
              fill="#F4F7F2"
              fontSize="9"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {bar.runs}
            </text>
            {bar.wickets > 0 && (
              <g>
                <circle
                  cx={cx + barW / 2}
                  cy={y + 2}
                  r="6"
                  fill="#FF453A"
                  stroke="#07100C"
                  strokeWidth="1.2"
                />
                <text
                  x={cx + barW / 2}
                  y={y + 4.5}
                  textAnchor="middle"
                  fill="#07100C"
                  fontSize="7"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {bar.wickets > 1 ? `${bar.wickets}W` : 'W'}
                </text>
              </g>
            )}
            <text
              x={cx}
              y={height - 6}
              textAnchor="middle"
              fill="#9DB0A3"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              Ov {bar.over}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
