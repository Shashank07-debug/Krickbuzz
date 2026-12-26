import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiModule from '../lib/api';
import { buildPlayerLookup } from '../lib/playerLookup';
import { useMatchStore } from '../stores/useMatchStore';
import type { LineupsResponse, MatchView, ScorecardResponse } from '../types/match';
import { NextBatterCard } from './NextBatterCard';

const LINEUPS_DEMO: LineupsResponse = {
  teams: [
    {
      name: 'Royal Challengers Bengaluru',
      code: 'RCB',
      players: [
        { id: 207, name: 'Phil Salt', role: 'WICKET_KEEPER', battingOrder: 1 },
        { id: 208, name: 'Virat Kohli', role: 'BATTER', battingOrder: 2 },
        { id: 209, name: 'Devdutt Padikkal', role: 'BATTER', battingOrder: 3 },
        { id: 210, name: 'Rajat Patidar', role: 'BATTER', battingOrder: 4 },
        { id: 211, name: 'Jitesh Sharma', role: 'WICKET_KEEPER', battingOrder: 5 },
      ],
    },
    {
      name: 'Chennai Super Kings',
      code: 'CSK',
      players: [
        { id: 23, name: 'Rachin Ravindra', role: 'ALL_ROUNDER', battingOrder: 1 },
        { id: 24, name: 'Ruturaj Gaikwad', role: 'BATTER', battingOrder: 2 },
        { id: 25, name: 'Rahul Tripathi', role: 'BATTER', battingOrder: 3 },
        { id: 26, name: 'Shivam Dube', role: 'ALL_ROUNDER', battingOrder: 4 },
      ],
    },
  ],
};

function makeMatch(overrides: Partial<MatchView> = {}): MatchView {
  return {
    id: 'demo',
    teamA: 'Royal Challengers Bengaluru',
    teamB: 'Chennai Super Kings',
    status: 'LIVE',
    innings: 1,
    over: 2,
    lastSeq: 20,
    score: { runs: 18, wickets: 0, overs: '1.2', runRate: 13.5 },
    batters: { striker: 'Virat Kohli', nonStriker: 'Phil Salt' },
    bowler: 'Rachin Ravindra',
    nextPredictableOver: { innings: 1, over: 3 },
    ...overrides,
  };
}

function makeScorecard(innings: number, yetToBat: string[]): ScorecardResponse {
  return {
    innings: [
      {
        innings,
        battingTeam: innings === 1 ? 'Royal Challengers Bengaluru' : 'Chennai Super Kings',
        bowlingTeam: innings === 1 ? 'Chennai Super Kings' : 'Royal Challengers Bengaluru',
        card: {
          batting: [],
          bowling: [],
          total: 18,
          wickets: 0,
          overs: '1.2',
          extras: 0,
        },
        yetToBat,
      },
    ],
  };
}

describe('NextBatterCard', () => {
  const lookup = buildPlayerLookup(LINEUPS_DEMO);

  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    useMatchStore.setState({
      matchId: 'demo',
      maxSeenSeq: 20,
      loopResetCount: 0,
      connectionState: 'live',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses batting XI after openers before the first ball and expands remaining batters', async () => {
    vi.spyOn(apiModule, 'fetchScorecard').mockResolvedValue({ innings: [] });
    const onSelectPlayer = vi.fn();

    render(
      <NextBatterCard
        matchId="demo"
        match={makeMatch({
          over: 0,
          lastSeq: 0,
          score: { runs: 0, wickets: 0, overs: '0.0', runRate: 0 },
          batters: { striker: 'Phil Salt', nonStriker: 'Virat Kohli' },
        })}
        lineups={LINEUPS_DEMO}
        playerLookup={lookup}
        onSelectPlayer={onSelectPlayer}
      />
    );

    const nextBtn = await screen.findByRole('button', { name: 'Devdutt Padikkal' });
    fireEvent.click(nextBtn);
    expect(onSelectPlayer).toHaveBeenCalledWith(209);

    // Remaining collapsed to one line
    expect(screen.getByText('Rajat Patidar, Jitesh Sharma')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rajat Patidar' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /expand yet to bat list/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Jitesh Sharma' }));
    expect(onSelectPlayer).toHaveBeenCalledWith(211);
  });

  it('filters out current striker and non-striker and refreshes immediately on wicket', async () => {
    const fetchSpy = vi
      .spyOn(apiModule, 'fetchScorecard')
      .mockResolvedValueOnce(makeScorecard(1, ['Devdutt Padikkal', 'Rajat Patidar', 'Jitesh Sharma']))
      .mockResolvedValueOnce(makeScorecard(1, ['Rajat Patidar', 'Jitesh Sharma']));

    const { rerender } = render(
      <NextBatterCard
        matchId="demo"
        match={makeMatch({ score: { runs: 18, wickets: 0, overs: '1.2', runRate: 13.5 } })}
        lineups={LINEUPS_DEMO}
        playerLookup={lookup}
        onSelectPlayer={vi.fn()}
      />
    );

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Devdutt Padikkal' })).toBeInTheDocument();

    // Wicket falls immediately (well before 6s throttle); striker updates to Devdutt Padikkal
    rerender(
      <NextBatterCard
        matchId="demo"
        match={makeMatch({
          lastSeq: 21,
          score: { runs: 18, wickets: 1, overs: '1.3', runRate: 12.0 },
          batters: { striker: 'Devdutt Padikkal', nonStriker: 'Phil Salt' },
        })}
        lineups={LINEUPS_DEMO}
        playerLookup={lookup}
        onSelectPlayer={vi.fn()}
      />
    );

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    // Even if scorecard lags, striker Devdutt Padikkal must never be listed
    expect(screen.queryByRole('button', { name: 'Devdutt Padikkal' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Rajat Patidar' })).toBeInTheDocument();
  });

  it('shows "No batters left" when scorecard yetToBat is empty', async () => {
    vi.spyOn(apiModule, 'fetchScorecard').mockResolvedValue(makeScorecard(1, []));

    render(
      <NextBatterCard
        matchId="demo"
        match={makeMatch({ score: { runs: 60, wickets: 9, overs: '4.5', runRate: 12.4 } })}
        lineups={LINEUPS_DEMO}
        playerLookup={lookup}
      />
    );

    expect(await screen.findByText('No batters left')).toBeInTheDocument();
  });

  it('resets on innings change and uses innings 2 batting XI if scorecard lags', async () => {
    const fetchSpy = vi
      .spyOn(apiModule, 'fetchScorecard')
      .mockResolvedValueOnce(makeScorecard(1, ['Devdutt Padikkal', 'Rajat Patidar', 'Jitesh Sharma']))
      .mockResolvedValueOnce({
        innings: [
          ...makeScorecard(1, ['Jitesh Sharma']).innings,
          ...makeScorecard(2, ['Rahul Tripathi', 'Shivam Dube']).innings,
        ],
      });

    const { rerender } = render(
      <NextBatterCard
        matchId="demo"
        match={makeMatch({ innings: 1 })}
        lineups={LINEUPS_DEMO}
        playerLookup={lookup}
      />
    );

    await screen.findByText('Devdutt Padikkal');
    fireEvent.click(screen.getByRole('button', { name: /expand yet to bat list/i }));
    expect(screen.getByRole('button', { name: /collapse yet to bat list/i })).toBeInTheDocument();

    // Switch to innings 2
    rerender(
      <NextBatterCard
        matchId="demo"
        match={makeMatch({
          innings: 2,
          over: 0,
          score: { runs: 0, wickets: 0, overs: '0.0', runRate: 0 },
          batters: { striker: 'Rachin Ravindra', nonStriker: 'Ruturaj Gaikwad' },
        })}
        lineups={LINEUPS_DEMO}
        playerLookup={lookup}
      />
    );

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Rahul Tripathi')).toBeInTheDocument();
    // Expand state reset cleanly
    expect(screen.getByRole('button', { name: /expand yet to bat list/i })).toBeInTheDocument();
    // Old innings 1 batters gone
    expect(screen.queryByText('Devdutt Padikkal')).toBeNull();
  });

  it('resets on match switch and freezes content while scrolled down', async () => {
    const fetchSpy = vi
      .spyOn(apiModule, 'fetchScorecard')
      .mockResolvedValueOnce(makeScorecard(1, ['Devdutt Padikkal', 'Rajat Patidar']))
      .mockResolvedValueOnce(makeScorecard(1, ['Shivam Dube', 'Rahul Tripathi']));

    const { rerender } = render(
      <NextBatterCard
        matchId="demo"
        match={makeMatch()}
        lineups={LINEUPS_DEMO}
        playerLookup={lookup}
      />
    );

    await screen.findByText('Devdutt Padikkal');

    // Scroll down past threshold to freeze card
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 300, writable: true, configurable: true });
      window.dispatchEvent(new Event('scroll'));
    });

    // Updating striker while scrolled keeps frozen card intact
    rerender(
      <NextBatterCard
        matchId="demo"
        match={makeMatch({
          batters: { striker: 'Devdutt Padikkal', nonStriker: 'Phil Salt' },
        })}
        lineups={LINEUPS_DEMO}
        playerLookup={lookup}
      />
    );
    expect(screen.getByText('Devdutt Padikkal')).toBeInTheDocument();

    // Switching matches clears frozen snapshot and fetches new match
    rerender(
      <NextBatterCard
        matchId="m2"
        match={makeMatch({
          id: 'm2',
          teamA: 'Chennai Super Kings',
          teamB: 'Royal Challengers Bengaluru',
          batters: { striker: 'Rachin Ravindra', nonStriker: 'Ruturaj Gaikwad' },
        })}
        lineups={LINEUPS_DEMO}
        playerLookup={lookup}
      />
    );

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith('m2', expect.any(AbortSignal)));
    expect(await screen.findByText('Shivam Dube')).toBeInTheDocument();
  });
});
