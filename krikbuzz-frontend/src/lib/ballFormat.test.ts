import { describe, expect, it } from 'vitest';
import {
  getBallBadge,
  getTeamInitials,
  groupBallsByOverNewestFirst,
} from './ballFormat';
import { REAL_DEMO_BALLS, STRESS_TEST_BALLS } from '../fixtures/demoMatch';

describe('ballFormat', () => {
  it('labels wides, no-balls, fours, sixes, wickets, and dots distinctly', () => {
    const wide = STRESS_TEST_BALLS.find((b) => b.extraType === 'WIDE');
    const noBall = STRESS_TEST_BALLS.find((b) => b.extraType === 'NO_BALL');
    const four = STRESS_TEST_BALLS.find((b) => b.runsBat === 4);
    const six = STRESS_TEST_BALLS.find((b) => b.runsBat === 6);
    const wicket = STRESS_TEST_BALLS.find((b) => b.wicket);
    const dot = REAL_DEMO_BALLS.find((b) => b.legal && b.runsBat === 0 && b.extras === 0);

    expect(wide && getBallBadge(wide)).toMatchObject({ label: 'WD', tone: 'extra' });
    expect(noBall && getBallBadge(noBall)).toMatchObject({ label: '2NB', tone: 'extra' });
    expect(four && getBallBadge(four)).toMatchObject({ label: '4', tone: 'four' });
    expect(six && getBallBadge(six)).toMatchObject({ label: '6', tone: 'six' });
    expect(wicket && getBallBadge(wicket)).toMatchObject({ label: 'W', tone: 'wicket' });
    expect(dot && getBallBadge(dot)).toMatchObject({ label: '•', tone: 'dot' });
  });

  it('groups deliveries by over newest first with accurate run totals including extras', () => {
    const groups = groupBallsByOverNewestFirst(REAL_DEMO_BALLS);
    expect(groups).toHaveLength(3);
    expect(groups[0]?.over).toBe(3);
    expect(groups[0]?.runs).toBe(5);
    expect(groups[1]?.over).toBe(2);
    expect(groups[1]?.runs).toBe(8);
    expect(groups[2]?.over).toBe(1);
    expect(groups[2]?.runs).toBe(2); // 1 run + 1 wide
  });

  it('extracts team initials cleanly', () => {
    expect(getTeamInitials('Bengaluru Blasters')).toBe('BB');
    expect(getTeamInitials('Chennai Chargers')).toBe('CC');
  });
});
