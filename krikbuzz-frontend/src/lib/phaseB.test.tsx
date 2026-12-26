import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LineupsResponse, MatchView, ScorecardResponse } from '../types/match';
import * as apiModule from './api';
import { SCORECARD_THROTTLE_MS, useMatchScorecard } from '../hooks/useMatchScorecard';
import { useMatchStore } from '../stores/useMatchStore';
import ScorecardPanel from '../components/stats/ScorecardPanel';
import LineupsPanel from '../components/stats/LineupsPanel';
import { Scoreboard } from '../components/Scoreboard';

function makeScorecard(total: number, inningsCount: 1 | 2 = 1): ScorecardResponse {
  const inn1 = {
    innings: 1,
    battingTeam: 'Royal Challengers Bengaluru',
    bowlingTeam: 'Chennai Super Kings',
    card: {
      batting: [
        { name: 'Phil Salt', runs: 5, balls: 3, fours: 1, sixes: 0, strikeRate: 166.67, out: false, howOut: null },
        { name: 'Virat Kohli', runs: total - 6, balls: 8, fours: 0, sixes: 2, strikeRate: 187.5, out: true, howOut: 'caught b Shivam Dube' },
      ],
      bowling: [
        { name: 'Shivam Dube', overs: '1.0', maidens: 0, runs: 11, wickets: 1, economy: 11.0 },
      ],
      total,
      wickets: 1,
      overs: '2.0',
      extras: 1,
    },
    yetToBat: ['Rajat Patidar', 'Tim David'],
  };

  if (inningsCount === 1) {
    return { innings: [inn1] };
  }

  return {
    innings: [
      inn1,
      {
        innings: 2,
        battingTeam: 'Chennai Super Kings',
        bowlingTeam: 'Royal Challengers Bengaluru',
        card: {
          batting: [
            { name: 'Rachin Ravindra', runs: 8, balls: 4, fours: 2, sixes: 0, strikeRate: 200, out: false, howOut: null },
          ],
          bowling: [
            { name: 'Josh Hazlewood', overs: '1.0', maidens: 0, runs: 8, wickets: 0, economy: 8.0 },
          ],
          total: 8,
          wickets: 0,
          overs: '1.0',
          extras: 0,
        },
        yetToBat: ['Ruturaj Gaikwad'],
      },
    ],
  };
}

function makeLineups(): LineupsResponse {
  return {
    teams: [
      {
        name: 'Royal Challengers Bengaluru',
        code: 'RCB',
        players: [
          { id: 209, name: 'Devdutt Padikkal', role: 'BATTER', battingOrder: 3 },
          { id: 207, name: 'Phil Salt', role: 'WICKET_KEEPER', battingOrder: 1 },
          { id: 208, name: 'Virat Kohli', role: 'BATTER', battingOrder: 2 },
        ],
      },
      {
        name: 'Chennai Super Kings',
        code: 'CSK',
        players: [
          { id: 23, name: 'Rachin Ravindra', role: 'ALL_ROUNDER', battingOrder: 1 },
          { id: 33, name: 'Matheesha Pathirana', role: 'BOWLER', battingOrder: 2 },
        ],
      },
    ],
  };
}

function renderWithQuery(node: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

describe('useMatchScorecard throttling, reset, and stale rejection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('throttles ball refreshes to at most once every 6s with one trailing fetch', async () => {
    const spy = vi.spyOn(apiModule, 'fetchScorecard').mockResolvedValue(makeScorecard(22));

    const { rerender } = renderHook(
      (props: { latestSeq: number; innings: number; loopResetCount: number; connectionState: 'live' | 'reconnecting' }) =>
        useMatchScorecard({
          matchId: 'demo',
          latestSeq: props.latestSeq,
          innings: props.innings,
          loopResetCount: props.loopResetCount,
          connectionState: props.connectionState,
        }),
      {
        initialProps: {
          latestSeq: 10,
          innings: 1,
          loopResetCount: 0,
          connectionState: 'live' as 'live' | 'reconnecting',
        },
      }
    );

    expect(spy).toHaveBeenCalledTimes(1);

    // Three balls arrive within 2 seconds -> must NOT trigger immediate refetches
    rerender({ latestSeq: 11, innings: 1, loopResetCount: 0, connectionState: 'live' });
    rerender({ latestSeq: 12, innings: 1, loopResetCount: 0, connectionState: 'live' });
    rerender({ latestSeq: 13, innings: 1, loopResetCount: 0, connectionState: 'live' });
    expect(spy).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(SCORECARD_THROTTLE_MS - 100);
    });
    expect(spy).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('refetches immediately on innings change, loop reset, and reconnect', async () => {
    const spy = vi.spyOn(apiModule, 'fetchScorecard').mockResolvedValue(makeScorecard(22));

    const { rerender, result } = renderHook(
      (props: { latestSeq: number; innings: number; loopResetCount: number; connectionState: 'live' | 'reconnecting' }) =>
        useMatchScorecard({
          matchId: 'demo',
          latestSeq: props.latestSeq,
          innings: props.innings,
          loopResetCount: props.loopResetCount,
          connectionState: props.connectionState,
        }),
      {
        initialProps: {
          latestSeq: 10,
          innings: 1,
          loopResetCount: 0,
          connectionState: 'live' as 'live' | 'reconnecting',
        },
      }
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(result.current.data).not.toBeNull();

    // Innings change bypasses 6s throttle
    await act(async () => {
      rerender({ latestSeq: 11, innings: 2, loopResetCount: 0, connectionState: 'live' });
      await Promise.resolve();
    });
    expect(spy).toHaveBeenCalledTimes(2);

    // Loop reset clears stale data and refetches immediately
    await act(async () => {
      rerender({ latestSeq: 12, innings: 1, loopResetCount: 1, connectionState: 'live' });
      await Promise.resolve();
    });
    expect(spy).toHaveBeenCalledTimes(3);

    // Reconnect from reconnecting -> live bypasses throttle
    await act(async () => {
      rerender({ latestSeq: 12, innings: 1, loopResetCount: 1, connectionState: 'reconnecting' });
    });
    await act(async () => {
      rerender({ latestSeq: 12, innings: 1, loopResetCount: 1, connectionState: 'live' });
      await Promise.resolve();
    });
    expect(spy).toHaveBeenCalledTimes(4);
  });

  it('ignores stale responses after switching away from a match', async () => {
    let resolveDemo!: (val: ScorecardResponse) => void;
    let resolveM2!: (val: ScorecardResponse) => void;
    vi.spyOn(apiModule, 'fetchScorecard').mockImplementation((id) => {
      if (id === 'demo') {
        return new Promise((res) => {
          resolveDemo = res;
        });
      }
      return new Promise((res) => {
        resolveM2 = res;
      });
    });

    const { rerender, result } = renderHook(
      ({ matchId }: { matchId: string }) =>
        useMatchScorecard({
          matchId,
          latestSeq: 10,
          innings: 1,
          loopResetCount: 0,
          connectionState: 'live',
        }),
      { initialProps: { matchId: 'demo' } }
    );

    rerender({ matchId: 'm2' });

    await act(async () => {
      resolveM2(makeScorecard(30));
      await Promise.resolve();
    });
    expect(result.current.data?.innings[0]?.card.total).toBe(30);

    // Late response from old match 'demo' must be ignored
    await act(async () => {
      resolveDemo(makeScorecard(99));
      await Promise.resolve();
    });
    expect(result.current.data?.innings[0]?.card.total).toBe(30);
  });
});

describe('ScorecardPanel, LineupsPanel, and Scoreboard truncation fix', () => {
  beforeEach(() => {
    useMatchStore.getState().resetForMatch('demo');
    vi.restoreAllMocks();
  });

  it('renders empty state before first ball', async () => {
    vi.spyOn(apiModule, 'fetchScorecard').mockResolvedValue({ innings: [] });
    render(<ScorecardPanel matchId="demo" />);
    expect(await screen.findByText(/no deliveries yet/i)).toBeInTheDocument();
  });

  it('renders error state with working Retry button', async () => {
    const spy = vi
      .spyOn(apiModule, 'fetchScorecard')
      .mockRejectedValueOnce(new Error('Backend down'))
      .mockResolvedValueOnce(makeScorecard(22));

    render(<ScorecardPanel matchId="demo" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Backend down');

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Virat Kohli')).toBeInTheDocument();
    });
  });

  it('renders batting (with howOut), bowling, extras, total, yet to bat, and switches innings tabs', async () => {
    vi.spyOn(apiModule, 'fetchScorecard').mockResolvedValue(makeScorecard(22, 2));
    render(<ScorecardPanel matchId="demo" />);

    // Defaults to latest innings (Inn 2)
    expect(await screen.findByText('Rachin Ravindra')).toBeInTheDocument();
    expect(screen.getByText('Josh Hazlewood')).toBeInTheDocument();
    expect(screen.getByText(/ruturaj gaikwad/i)).toBeInTheDocument();

    // Switch to Inn 1
    fireEvent.click(screen.getByRole('tab', { name: /inn 1/i }));
    expect(screen.getByText('Virat Kohli')).toBeInTheDocument();
    expect(screen.getByText('caught b Shivam Dube')).toBeInTheDocument();
    expect(screen.getByText('not out')).toBeInTheDocument();
    expect(screen.getByText('Shivam Dube')).toBeInTheDocument();
    expect(screen.getByText(/rajat patidar, tim david/i)).toBeInTheDocument();
    expect(screen.getByText('22/1 (2.0 ov)')).toBeInTheDocument();
  });

  it('renders both playing XIs in batting order with team codes and role labels', async () => {
    vi.spyOn(apiModule, 'fetchLineups').mockResolvedValue(makeLineups());
    renderWithQuery(<LineupsPanel matchId="demo" />);

    expect(await screen.findByText('RCB')).toBeInTheDocument();
    expect(screen.getByText('CSK')).toBeInTheDocument();

    const rcbSection = screen.getByRole('region', { name: /royal challengers bengaluru playing xi/i });
    const items = rcbSection.querySelectorAll('li');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Phil Salt');
    expect(items[0]).toHaveTextContent('WK');
    expect(items[1]).toHaveTextContent('Virat Kohli');
    expect(items[2]).toHaveTextContent('Devdutt Padikkal');
  });

  it('renders Lineups error state with Retry', async () => {
    vi.spyOn(apiModule, 'fetchLineups')
      .mockRejectedValueOnce(new Error('Lineups failed'))
      .mockRejectedValueOnce(new Error('Lineups failed'))
      .mockResolvedValueOnce(makeLineups());

    renderWithQuery(<LineupsPanel matchId="demo" />);
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent('Lineups failed');

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('RCB')).toBeInTheDocument();
  });

  it('keeps "Inn 1" non-truncating on Scoreboard while Connecting', () => {
    const match: MatchView = {
      id: 'demo',
      teamA: 'Royal Challengers Bengaluru',
      teamB: 'Chennai Super Kings',
      status: 'LIVE',
      innings: 1,
      over: 1,
      lastSeq: 1,
      score: { runs: 0, wickets: 0, overs: '0.0', runRate: 0 },
      batters: { striker: 'Phil Salt', nonStriker: 'Virat Kohli' },
      bowler: 'Rachin Ravindra',
      nextPredictableOver: { innings: 1, over: 2 },
    };
    render(
      <Scoreboard
        match={match}
        currentOverBalls={[]}
        connectionState="connecting"
        collapsed={false}
      />
    );
    const innLabel = screen.getByText(/^Inn 1$/i);
    expect(innLabel.className).toContain('shrink-0');
    expect(innLabel.className).toContain('whitespace-nowrap');
  });
});
