import type { BallView } from '../types/match';

export type BallTone = 'dot' | 'run' | 'four' | 'six' | 'wicket' | 'extra';

export interface BallBadge {
  label: string;
  sublabel?: string;
  tone: BallTone;
  ariaLabel: string;
}

export function ballRunsTotal(ball: BallView): number {
  return ball.runsBat + ball.extras;
}

export function getBallBadge(ball: BallView): BallBadge {
  if (ball.wicket) {
    return {
      label: 'W',
      tone: 'wicket',
      ariaLabel: `Wicket, ${ball.dismissed ?? ball.batter} out ${ball.wicketType ?? ''}`.trim(),
    };
  }
  if (ball.extraType === 'WIDE') {
    const total = ball.runsBat + ball.extras;
    return {
      label: total > 1 ? `${total}WD` : 'WD',
      sublabel: 'wide',
      tone: 'extra',
      ariaLabel: `Wide, ${total} extra run${total === 1 ? '' : 's'}`,
    };
  }
  if (ball.extraType === 'NO_BALL') {
    const total = ball.runsBat + ball.extras;
    return {
      label: total > 1 ? `${total}NB` : 'NB',
      sublabel: 'no ball',
      tone: 'extra',
      ariaLabel: `No ball, ${total} run${total === 1 ? '' : 's'}`,
    };
  }
  if (ball.extraType === 'BYE') {
    const total = ball.runsBat + ball.extras;
    return {
      label: `${total}B`,
      sublabel: 'bye',
      tone: 'extra',
      ariaLabel: `${total} bye${total === 1 ? '' : 's'}`,
    };
  }
  if (ball.extraType === 'LEG_BYE') {
    const total = ball.runsBat + ball.extras;
    return {
      label: `${total}LB`,
      sublabel: 'leg bye',
      tone: 'extra',
      ariaLabel: `${total} leg bye${total === 1 ? '' : 's'}`,
    };
  }
  if (ball.runsBat === 6) {
    return { label: '6', tone: 'six', ariaLabel: 'Six runs' };
  }
  if (ball.runsBat === 4) {
    return { label: '4', tone: 'four', ariaLabel: 'Four runs' };
  }
  if (ball.runsBat === 0) {
    return { label: '•', tone: 'dot', ariaLabel: 'Dot ball, no runs' };
  }
  return {
    label: String(ball.runsBat),
    tone: 'run',
    ariaLabel: `${ball.runsBat} run${ball.runsBat === 1 ? '' : 's'}`,
  };
}

export function ballOverLabel(ball: BallView): string {
  const overPrefix = Math.max(0, ball.over - 1);
  return `${overPrefix}.${ball.ballInOver}`;
}

export interface OverGroup {
  innings: number;
  over: number;
  runs: number;
  wickets: number;
  bowler: string;
  balls: BallView[]; // chronological within the over
}

/**
 * Splits a chronologically ascending list of balls into over groups ordered newest first.
 * Detects simulator loop resets where innings/over drops or score resets.
 */
export function groupBallsByOverNewestFirst(balls: BallView[]): OverGroup[] {
  if (balls.length === 0) return [];
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);
  const groups: OverGroup[] = [];

  for (const ball of sorted) {
    const current = groups[groups.length - 1];
    const isLoopReset =
      current !== undefined &&
      (ball.innings < current.innings ||
        (ball.innings === current.innings && ball.over < current.over));

    if (
      !current ||
      isLoopReset ||
      current.innings !== ball.innings ||
      current.over !== ball.over
    ) {
      groups.push({
        innings: ball.innings,
        over: ball.over,
        runs: ballRunsTotal(ball),
        wickets: ball.wicket ? 1 : 0,
        bowler: ball.bowler,
        balls: [ball],
      });
    } else {
      current.balls.push(ball);
      current.runs += ballRunsTotal(ball);
      current.wickets += ball.wicket ? 1 : 0;
      current.bowler = ball.bowler;
    }
  }

  return groups.reverse();
}

export function getTeamInitials(teamName: string): string {
  const words = teamName.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  }
  return teamName.slice(0, 3).toUpperCase();
}
