import { Link } from 'react-router-dom';
import { SquaresFour } from '@phosphor-icons/react';
import { resolveTeamCode, useMatchesHub, useTeamCodes } from '../hooks/useMatchesHub';
import { getTeamAccent } from '../lib/teamColors';

interface MatchSwitcherProps {
  currentMatchId: string;
}

export function MatchSwitcher({ currentMatchId }: MatchSwitcherProps) {
  const { matches } = useMatchesHub(true);
  const teamCodes = useTeamCodes(matches);

  return (
    <nav
      aria-label="Quick match switcher"
      className="min-h-[53px] border-b border-line/70 bg-surface/80"
    >
      <div className="no-scrollbar mx-auto flex w-full max-w-[768px] items-center gap-1.5 overflow-x-auto px-4 py-1">
        <Link
          to="/"
          className="pressable inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-sm border border-line-strong bg-pitch px-2.5 font-mono text-[10px] font-semibold text-chalk uppercase"
        >
          <SquaresFour size={13} weight="bold" aria-hidden="true" />
          Hub
        </Link>

        {matches.map((m) => {
          const active = m.id === currentMatchId;
          const codeA = resolveTeamCode(m.teamA, teamCodes);
          const codeB = resolveTeamCode(m.teamB, teamCodes);
          const battingCode = m.innings === 1 ? codeA : codeB;
          const accent = getTeamAccent(battingCode);
          const live = m.status === 'LIVE';
          return (
            <Link
              key={m.id}
              to={`/match/${encodeURIComponent(m.id)}`}
              aria-current={active ? 'page' : undefined}
              style={{ borderLeftColor: active ? undefined : accent.accent }}
              className={[
                'pressable inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-sm border border-l-[3px] px-2.5 font-mono text-[10px] font-semibold whitespace-nowrap uppercase',
                active
                  ? 'border-signal bg-signal/15 text-signal'
                  : 'border-line bg-pitch/70 text-muted hover:border-line-strong hover:text-chalk',
              ].join(' ')}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${live ? 'bg-signal' : 'bg-six'}`}
              />
              <span>
                {codeA} v {codeB}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
