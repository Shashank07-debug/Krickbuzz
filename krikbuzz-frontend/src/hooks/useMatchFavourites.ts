import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  fetchFavourites,
  fetchMyFavourite,
  postFavouriteVote,
} from '../lib/api';
import { useAuthStore } from '../stores/useAuthStore';
import { useFavouriteStore } from '../stores/useFavouriteStore';
import type { FavouriteRow } from '../types/live';

const EMPTY_FAVOURITES: FavouriteRow[] = [];

export function useMatchFavourites(matchId: string) {
  const token = useAuthStore((s) => s.token);
  const logout = useAuthStore((s) => s.logout);

  const rows = useFavouriteStore((s) => (s.matchId === matchId ? s.rows : EMPTY_FAVOURITES));
  const myPlayerId = useFavouriteStore((s) => (s.matchId === matchId ? s.myPlayerId : null));
  const setFavourites = useFavouriteStore((s) => s.setFavourites);
  const setMyPlayerId = useFavouriteStore((s) => s.setMyPlayerId);

  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [votingPlayerId, setVotingPlayerId] = useState<number | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [voteOk, setVoteOk] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const inFlightRef = useRef(false);
  const activeMatchIdRef = useRef(matchId);
  activeMatchIdRef.current = matchId;

  useEffect(() => {
    setVoteError(null);
    setVoteOk(null);
    setListError(null);
    const controller = new AbortController();
    setLoadingList(true);

    void fetchFavourites(matchId, controller.signal)
      .then((list) => {
        if (controller.signal.aborted || activeMatchIdRef.current !== matchId) return;
        setFavourites(matchId, list);
      })
      .catch((err) => {
        if (controller.signal.aborted || activeMatchIdRef.current !== matchId) return;
        setListError(err instanceof Error ? err.message : 'Could not load fan favourites.');
      })
      .finally(() => {
        if (!controller.signal.aborted && activeMatchIdRef.current === matchId) {
          setLoadingList(false);
        }
      });

    return () => controller.abort();
  }, [matchId, setFavourites, reloadTick]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();

    void fetchMyFavourite(matchId, token, controller.signal)
      .then((pid) => {
        if (controller.signal.aborted || activeMatchIdRef.current !== matchId) return;
        setMyPlayerId(matchId, pid);
      })
      .catch((err) => {
        if (controller.signal.aborted || activeMatchIdRef.current !== matchId) return;
        if (err instanceof ApiError && err.status === 401) {
          logout('Your session expired. Sign in again to vote.');
        }
      });

    return () => controller.abort();
  }, [matchId, token, setMyPlayerId, logout]);

  const voteForPlayer = useCallback(
    async (playerId: number, playerName?: string): Promise<boolean> => {
      if (!token || inFlightRef.current) return false;
      setVoteError(null);
      setVoteOk(null);

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setVoteError('You are offline. Reconnect to cast your vote.');
        return false;
      }

      const targetMatch = matchId;
      inFlightRef.current = true;
      setVotingPlayerId(playerId);

      try {
        const res = await postFavouriteVote(targetMatch, playerId, token);
        if (activeMatchIdRef.current !== targetMatch) return false;
        setMyPlayerId(targetMatch, res.playerId);
        setFavourites(targetMatch, res.leaderboard);
        setVoteOk(playerName ? `Voted for ${playerName}.` : 'Vote saved.');
        return true;
      } catch (err) {
        if (activeMatchIdRef.current !== targetMatch) return false;
        if (err instanceof ApiError) {
          if (err.status === 401) {
            logout('Your session expired. Sign in again to vote.');
            return false;
          }
          if (err.status === 400) {
            setVoteError('That player is not playing in this match.');
            return false;
          }
          setVoteError(err.message);
          return false;
        }
        setVoteError('Could not save your vote. Try again.');
        return false;
      } finally {
        inFlightRef.current = false;
        if (activeMatchIdRef.current === targetMatch) {
          setVotingPlayerId(null);
        }
      }
    },
    [matchId, token, setMyPlayerId, setFavourites, logout]
  );

  const reloadList = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  return {
    rows,
    myPlayerId,
    loadingList,
    listError,
    votingPlayerId,
    voteError,
    voteOk,
    voteForPlayer,
    reloadList,
  };
}
