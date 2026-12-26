import { MemoryRouter } from 'react-router-dom';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LineupsResponse, MatchView, PlayerCardResponse } from '../types/match';
import * as apiModule from './api';
import { ApiError } from './api';
import { buildPlayerLookup, resolvePlayerId } from './playerLookup';
import { useMatchFavourites } from '../hooks/useMatchFavourites';
import { useAuthStore } from '../stores/useAuthStore';
import { useFavouriteStore } from '../stores/useFavouriteStore';
import PlayerCardSheet from '../components/PlayerCardSheet';
import { FanFavouriteSection } from '../components/FanFavouriteSection';
import { Scoreboard } from '../components/Scoreboard';
import StatsTab from '../components/tabs/StatsTab';

function makeValidJwt(): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(
    JSON.stringify({ sub: '7', role: 'FAN', exp })
  )}.sig`;
}

function makePlayerCard(overrides: Partial<PlayerCardResponse> = {}): PlayerCardResponse {
  return {
    id: 208,
    name: 'Virat Kohli',
    team: 'Royal Challengers Bengaluru',
    teamCode: 'RCB',
    role: 'BATTER',
    inXi: true,
    statsSource: 'simulated',
    batting: {
      balls: 232,
      runs: 288,
      fours: 37,
      sixes: 6,
      dismissals: 8,
      strikeRate: 124.14,
    },
    bowling: {
      overs: '0.0',
      runs: 0,
      wickets: 0,
      economy: 0,
    },
    favouriteVotes: 3,
    ...overrides,
  };
}

describe('playerLookup', () => {
  it('maps player names from lineups case-insensitively and returns null for unknown names', () => {
    const lineups: LineupsResponse = {
      teams: [
        {
          name: 'Royal Challengers Bengaluru',
          code: 'RCB',
          players: [
            { id: 208, name: 'Virat Kohli', role: 'BATTER', battingOrder: 2 },
            { id: 207, name: 'Phil Salt', role: 'WICKET_KEEPER', battingOrder: 1 },
          ],
        },
      ],
    };
    const lookup = buildPlayerLookup(lineups);
    expect(resolvePlayerId('Virat Kohli', lookup)).toBe(208);
    expect(resolvePlayerId('  phil salt ', lookup)).toBe(207);
    expect(resolvePlayerId('Unknown Player', lookup)).toBeNull();
  });
});

describe('PlayerCardSheet', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
    useFavouriteStore.getState().resetForMatch('demo');
    vi.restoreAllMocks();
  });

  it('renders simulated stats label, zero bowling figures, Escape close, and login return link', async () => {
    vi.spyOn(apiModule, 'fetchPlayerCard').mockResolvedValue(makePlayerCard());
    const onClose = vi.fn();

    render(
      <MemoryRouter initialEntries={['/match/demo?tab=stats&player=208']}>
        <PlayerCardSheet
          matchId="demo"
          playerId={208}
          myPlayerId={null}
          votingPlayerId={null}
          voteError={null}
          voteOk={null}
          onVote={vi.fn(async () => true)}
          onClose={onClose}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText('Virat Kohli')).toBeInTheDocument();
    expect(screen.getByText(/simulated match stats/i)).toBeInTheDocument();
    expect(screen.getByText(/all stored simulated balls/i)).toBeInTheDocument();
    expect(screen.getByText('RCB')).toBeInTheDocument();
    expect(screen.getByText('288')).toBeInTheDocument();
    expect(screen.getByText('0.0')).toBeInTheDocument();
    expect(screen.getByText('3 votes')).toBeInTheDocument();

    const signInLink = screen.getByRole('link', { name: /sign in to vote/i });
    expect(signInLink.getAttribute('href')).toBe(
      '/login?next=%2Fmatch%2Fdemo%3Ftab%3Dstats%26player%3D208'
    );

    // Escape closes dialog
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('handles 404 player error and retry button', async () => {
    const spy = vi
      .spyOn(apiModule, 'fetchPlayerCard')
      .mockRejectedValueOnce(new ApiError({ status: 404, error: 'NOT_FOUND', message: 'Unknown player' }))
      .mockResolvedValueOnce(makePlayerCard());

    render(
      <MemoryRouter initialEntries={['/match/demo?player=208']}>
        <PlayerCardSheet
          matchId="demo"
          playerId={208}
          myPlayerId={null}
          votingPlayerId={null}
          voteError={null}
          voteOk={null}
          onVote={vi.fn(async () => true)}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/player not found/i);
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Virat Kohli')).toBeInTheDocument();
    });
  });

  it('shows vote, switch vote, already-picked, and See ranking states for signed-in fans', async () => {
    vi.spyOn(apiModule, 'fetchPlayerCard').mockResolvedValue(makePlayerCard());
    const onVote = vi.fn(async () => true);
    const onSeeRanking = vi.fn();
    useAuthStore.getState().setSession(makeValidJwt(), {
      id: 7,
      email: 'fan@example.com',
      name: 'Kabir',
      role: 'FAN',
    });

    const { rerender } = render(
      <MemoryRouter>
        <PlayerCardSheet
          matchId="demo"
          playerId={208}
          myPlayerId={null}
          votingPlayerId={null}
          voteError={null}
          voteOk={null}
          onVote={onVote}
          onSeeRanking={onSeeRanking}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );

    const voteBtn = await screen.findByRole('button', { name: /vote fan favourite/i });
    expect(screen.queryByRole('button', { name: /see ranking/i })).toBeNull();
    fireEvent.click(voteBtn);
    expect(onVote).toHaveBeenCalledWith(208, 'Virat Kohli');

    rerender(
      <MemoryRouter>
        <PlayerCardSheet
          matchId="demo"
          playerId={208}
          myPlayerId={207}
          votingPlayerId={null}
          voteError={null}
          voteOk={null}
          onVote={onVote}
          onSeeRanking={onSeeRanking}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('button', { name: /switch fan favourite/i })).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <PlayerCardSheet
          matchId="demo"
          playerId={208}
          myPlayerId={208}
          votingPlayerId={null}
          voteError={null}
          voteOk="Voted for Virat Kohli."
          onVote={onVote}
          onSeeRanking={onSeeRanking}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getByText(/your fan favourite/i)).toBeInTheDocument();
    const seeRankingBtn = screen.getByRole('button', { name: /see ranking/i });
    fireEvent.click(seeRankingBtn);
    expect(onSeeRanking).toHaveBeenCalledTimes(1);
  });

  it('closes on backdrop click and swipe-down gesture', async () => {
    vi.spyOn(apiModule, 'fetchPlayerCard').mockResolvedValue(makePlayerCard());
    const onClose = vi.fn();

    render(
      <MemoryRouter>
        <PlayerCardSheet
          matchId="demo"
          playerId={208}
          myPlayerId={null}
          votingPlayerId={null}
          voteError={null}
          voteOk={null}
          onVote={vi.fn(async () => true)}
          onClose={onClose}
        />
      </MemoryRouter>
    );

    await screen.findByText('Virat Kohli');

    const handle = screen.getByTestId('sheet-drag-handle');
    act(() => {
      handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientY: 100 }));
      handle.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientY: 220 }));
      handle.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientY: 220 }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('useMatchFavourites, WS updates, logout, and match switching', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().setSession(makeValidJwt(), {
      id: 7,
      email: 'fan@example.com',
      name: 'Kabir',
      role: 'FAN',
    });
    useFavouriteStore.getState().resetForMatch('demo');
    vi.restoreAllMocks();
  });

  it('handles double-tap guard, 400 error, 401 logout clearing pick, and WS updates', async () => {
    vi.spyOn(apiModule, 'fetchFavourites').mockResolvedValue([]);
    vi.spyOn(apiModule, 'fetchMyFavourite').mockResolvedValue(207);

    let resolvePost!: (val: { playerId: number; leaderboard: { rank: number; playerId: number; name: string; team: string; votes: number }[] }) => void;
    const voteSpy = vi.spyOn(apiModule, 'postFavouriteVote').mockImplementation(
      () =>
        new Promise((res) => {
          resolvePost = res;
        })
    );

    const { result } = renderHook(() => useMatchFavourites('demo'));
    await waitFor(() => expect(result.current.myPlayerId).toBe(207));

    // Double tap -> single POST
    let p1!: Promise<boolean>;
    act(() => {
      p1 = result.current.voteForPlayer(208, 'Virat Kohli');
      void result.current.voteForPlayer(208, 'Virat Kohli');
    });
    expect(voteSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePost({
        playerId: 208,
        leaderboard: [
          { rank: 1, playerId: 208, name: 'Virat Kohli', team: 'Royal Challengers Bengaluru', votes: 1 },
        ],
      });
      await p1;
    });
    expect(result.current.myPlayerId).toBe(208);

    // WS favourites update for wrong match ignored, matching match applied
    act(() => {
      useFavouriteStore.getState().ingestLiveFavourites('m2', [
        { rank: 1, playerId: 1, name: 'Leaked', team: 'MI', votes: 99 },
      ]);
    });
    expect(result.current.rows[0]?.name).toBe('Virat Kohli');

    act(() => {
      useFavouriteStore.getState().ingestLiveFavourites('demo', [
        { rank: 1, playerId: 208, name: 'Virat Kohli', team: 'Royal Challengers Bengaluru', votes: 5 },
      ]);
    });
    expect(result.current.rows[0]?.votes).toBe(5);

    // 400 error
    voteSpy.mockRejectedValueOnce(new ApiError({ status: 400, error: 'BAD_REQUEST', message: 'Not in XI' }));
    await act(async () => {
      await result.current.voteForPlayer(999, 'Bench');
    });
    expect(result.current.voteError).toMatch(/not playing in this match/i);

    // 401 logs out and clears myPlayerId
    voteSpy.mockRejectedValueOnce(new ApiError({ status: 401, error: 'UNAUTHORIZED', message: 'Expired' }));
    await act(async () => {
      await result.current.voteForPlayer(208, 'Virat Kohli');
    });
    expect(useAuthStore.getState().token).toBeNull();
    expect(useFavouriteStore.getState().myPlayerId).toBeNull();
  });

  it('ignores vote response if user switched matches mid-request', async () => {
    vi.spyOn(apiModule, 'fetchFavourites').mockResolvedValue([]);
    vi.spyOn(apiModule, 'fetchMyFavourite').mockResolvedValue(null);

    let resolveDemoVote!: (val: { playerId: number; leaderboard: { rank: number; playerId: number; name: string; team: string; votes: number }[] }) => void;
    vi.spyOn(apiModule, 'postFavouriteVote').mockImplementation(
      () =>
        new Promise((res) => {
          resolveDemoVote = res;
        })
    );

    const { result, rerender } = renderHook(({ id }: { id: string }) => useMatchFavourites(id), {
      initialProps: { id: 'demo' },
    });

    await waitFor(() => expect(result.current.loadingList).toBe(false));

    let votePromise!: Promise<boolean>;
    act(() => {
      votePromise = result.current.voteForPlayer(208, 'Virat Kohli');
    });

    act(() => {
      useFavouriteStore.getState().resetForMatch('m2');
      rerender({ id: 'm2' });
    });

    await act(async () => {
      resolveDemoVote({
        playerId: 208,
        leaderboard: [
          { rank: 1, playerId: 208, name: 'Virat Kohli', team: 'RCB', votes: 1 },
        ],
      });
      await votePromise;
    });

    expect(useFavouriteStore.getState().matchId).toBe('m2');
    expect(useFavouriteStore.getState().myPlayerId).toBeNull();
    expect(useFavouriteStore.getState().rows).toHaveLength(0);
  });

  it('renders FanFavouriteSection ranking labelled for this match and triggers player open on tap', () => {
    const onSelectPlayer = vi.fn();
    render(
      <FanFavouriteSection
        rows={[
          { rank: 1, playerId: 208, name: 'Virat Kohli', team: 'Royal Challengers Bengaluru', votes: 4 },
          { rank: 2, playerId: 207, name: 'Phil Salt', team: 'Royal Challengers Bengaluru', votes: 3 },
          { rank: 3, playerId: 23, name: 'Rachin Ravindra', team: 'Chennai Super Kings', votes: 2 },
          { rank: 4, playerId: 26, name: 'Shivam Dube', team: 'Chennai Super Kings', votes: 2 },
          { rank: 5, playerId: 27, name: 'Vijay Shankar', team: 'Chennai Super Kings', votes: 1 },
          { rank: 6, playerId: 209, name: 'Devdutt Padikkal', team: 'Royal Challengers Bengaluru', votes: 1 },
        ]}
        myPlayerId={208}
        loading={false}
        error={null}
        teamCodes={{ 'Royal Challengers Bengaluru': 'RCB', 'Chennai Super Kings': 'CSK' }}
        onSelectPlayer={onSelectPlayer}
        onRetry={vi.fn()}
      />
    );

    expect(screen.getByText(/this match's live ranking/i)).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: /virat kohli/i });
    expect(btn).toHaveTextContent('RCB');
    expect(btn).toHaveTextContent(/your pick/i);
    expect(screen.getByRole('button', { name: /devdutt padikkal/i })).toBeInTheDocument();
    fireEvent.click(btn);
    expect(onSelectPlayer).toHaveBeenCalledWith(208);
  });

  it('renders Favourites as a 4th Stats sub-tab and updates on tab switch', () => {
    const onViewChange = vi.fn();
    const onSelectPlayer = vi.fn();
    render(
      <StatsTab
        matchId="demo"
        balls={[]}
        summary={null}
        innings={1}
        teamCodes={{ 'Royal Challengers Bengaluru': 'RCB' }}
        onSelectPlayer={onSelectPlayer}
        view="favourites"
        onViewChange={onViewChange}
        favourites={{
          rows: [
            { rank: 1, playerId: 208, name: 'Virat Kohli', team: 'Royal Challengers Bengaluru', votes: 7 },
          ],
          myPlayerId: 208,
          loading: false,
          error: null,
          onRetry: vi.fn(),
        }}
      />
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Scorecard',
      'Lineups',
      'Charts',
      'Favourites',
    ]);
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/this match's live ranking/i)).toBeInTheDocument();
    expect(screen.getByText('7 votes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Scorecard' }));
    expect(onViewChange).toHaveBeenCalledWith('scorecard');
  });
});

describe('Compact Scoreboard team code', () => {
  it('shows three-letter lineup code (RCB) instead of initials (RC)', () => {
    const match: MatchView = {
      id: 'demo',
      teamA: 'Royal Challengers Bengaluru',
      teamB: 'Chennai Super Kings',
      status: 'LIVE',
      innings: 1,
      over: 1,
      lastSeq: 1,
      score: { runs: 12, wickets: 0, overs: '1.0', runRate: 12 },
      batters: { striker: 'Phil Salt', nonStriker: 'Virat Kohli' },
      bowler: 'Rachin Ravindra',
      nextPredictableOver: { innings: 1, over: 2 },
    };

    render(
      <Scoreboard
        match={match}
        currentOverBalls={[]}
        connectionState="live"
        collapsed
        teamCodes={{ 'Royal Challengers Bengaluru': 'RCB', 'Chennai Super Kings': 'CSK' }}
      />
    );

    expect(screen.getByText('RCB')).toBeInTheDocument();
    expect(screen.queryByText(/^RC$/)).toBeNull();
  });
});
