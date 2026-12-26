import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  DEFAULT_REQUEST_TIMEOUT_MS,
  fetchMatches,
} from './api';
import { KNOWN_TEAM_CODES, getTeamAccent } from './teamColors';
import { useMatchFavourites } from '../hooks/useMatchFavourites';
import PlayerCardSheet from '../components/PlayerCardSheet';
import { useAuthStore } from '../stores/useAuthStore';
import { useFavouriteStore } from '../stores/useFavouriteStore';
import * as apiModule from './api';

describe('Phase D polish', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().logout();
    useFavouriteStore.getState().resetForMatch('demo');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('teamColors', () => {
    it('maps all 10 backend team codes and falls back cleanly for unknown values', () => {
      const expected = ['CSK', 'DC', 'GT', 'KKR', 'LSG', 'MI', 'PBKS', 'RR', 'RCB', 'SRH'];
      expect([...KNOWN_TEAM_CODES].sort()).toEqual([...expected].sort());

      for (const code of expected) {
        const accent = getTeamAccent(code);
        expect(accent.accent).toMatch(/^#[0-9A-F]{6}$/i);
        expect(getTeamAccent(` ${code.toLowerCase()} `)).toEqual(accent);
      }

      const fallback = getTeamAccent('UNKNOWN');
      expect(fallback.accent).toBe('#9DB0A3');
      expect(getTeamAccent(null)).toEqual(fallback);
      expect(getTeamAccent(undefined)).toEqual(fallback);
    });
  });

  describe('api request timeouts', () => {
    it('rejects a stalled request with a retryable 408 TIMEOUT ApiError', async () => {
      vi.useFakeTimers();
      globalThis.fetch = vi.fn(
        (_url, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          })
      );

      const promise = fetchMatches();
      const expectation = promise.catch((err: unknown) => err);
      await vi.advanceTimersByTimeAsync(DEFAULT_REQUEST_TIMEOUT_MS + 10);

      const err = await expectation;
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(408);
      expect((err as ApiError).code).toBe('TIMEOUT');
      expect((err as ApiError).message).toMatch(/timed out/i);
    });

    it('preserves caller abort errors instead of reporting a timeout', async () => {
      const controller = new AbortController();
      globalThis.fetch = vi.fn(
        (_url, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          })
      );

      const promise = fetchMatches(controller.signal);
      controller.abort();

      await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    });
  });

  describe('rapid voting and match switching', () => {
    it('sends only one POST on rapid double-tap and ignores stale responses after match switch', async () => {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const jwt = `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(
        JSON.stringify({ sub: '1', role: 'FAN', exp })
      )}.sig`;
      useAuthStore.getState().setSession(jwt, {
        id: 1,
        email: 'fan@example.com',
        name: 'Aarav',
        role: 'FAN',
      });

      vi.spyOn(apiModule, 'fetchFavourites').mockResolvedValue([]);
      vi.spyOn(apiModule, 'fetchMyFavourite').mockResolvedValue(null);

      let resolveVote!: (value: {
        playerId: number;
        leaderboard: { rank: number; playerId: number; name: string; team: string; votes: number }[];
      }) => void;
      const voteSpy = vi.spyOn(apiModule, 'postFavouriteVote').mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveVote = resolve;
          })
      );

      const { result, rerender } = renderHook(
        ({ matchId }: { matchId: string }) => useMatchFavourites(matchId),
        { initialProps: { matchId: 'demo' } }
      );

      let first!: Promise<boolean>;
      let second!: Promise<boolean>;
      await act(async () => {
        first = result.current.voteForPlayer(208, 'Virat Kohli');
        second = result.current.voteForPlayer(208, 'Virat Kohli');
      });

      expect(voteSpy).toHaveBeenCalledTimes(1);
      expect(await second).toBe(false);

      // Switch to m2 before demo's POST resolves
      rerender({ matchId: 'm2' });

      await act(async () => {
        resolveVote({
          playerId: 208,
          leaderboard: [
            { rank: 1, playerId: 208, name: 'Virat Kohli', team: 'Royal Challengers Bengaluru', votes: 1 },
          ],
        });
        expect(await first).toBe(false);
      });

      // Stale demo vote must NOT leak into m2 state
      expect(result.current.myPlayerId).toBeNull();
      expect(result.current.rows).toEqual([]);
    });
  });

  describe('worst-case long player names', () => {
    it('wraps very long player names cleanly inside PlayerCardSheet with team badge', async () => {
      const longName = 'Venkatesh Subramanian Krishnamurthy-Raghavan';
      vi.spyOn(apiModule, 'fetchPlayerCard').mockResolvedValue({
        id: 301,
        name: longName,
        team: 'Royal Challengers Bengaluru',
        teamCode: 'RCB',
        role: 'ALL_ROUNDER',
        inXi: true,
        statsSource: 'simulated',
        batting: { balls: 12, runs: 28, fours: 3, sixes: 2, dismissals: 0, strikeRate: 233.3 },
        bowling: { overs: '2.0', runs: 14, wickets: 1, economy: 7.0 },
        favouriteVotes: 1,
      });

      render(
        <MemoryRouter initialEntries={['/match/demo']}>
          <PlayerCardSheet
            matchId="demo"
            playerId={301}
            myPlayerId={null}
            votingPlayerId={null}
            voteError={null}
            voteOk={null}
            onVote={async () => true}
            onClose={() => {}}
          />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: longName })).toBeInTheDocument();
      });
      expect(screen.getByText('RCB')).toBeInTheDocument();
      expect(screen.getByText('Simulated match stats')).toBeInTheDocument();
      expect(screen.getByText('1 vote')).toBeInTheDocument();
    });
  });
});
