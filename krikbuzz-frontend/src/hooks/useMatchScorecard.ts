import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchScorecard } from '../lib/api';
import type { ConnectionState, ScorecardResponse } from '../types/match';

export const SCORECARD_THROTTLE_MS = 6_000;

interface UseMatchScorecardOptions {
  matchId: string;
  latestSeq: number;
  innings: number;
  wickets?: number;
  loopResetCount: number;
  connectionState: ConnectionState;
  enabled?: boolean;
}

export function useMatchScorecard({
  matchId,
  latestSeq,
  innings,
  wickets = 0,
  loopResetCount,
  connectionState,
  enabled = true,
}: UseMatchScorecardOptions) {
  const [data, setData] = useState<ScorecardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null);

  const activeMatchIdRef = useRef(matchId);
  const abortRef = useRef<AbortController | null>(null);
  const lastFetchStartedAtRef = useRef(0);
  const trailingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  const prevInningsRef = useRef(innings);
  const prevWicketsRef = useRef(wickets);
  const prevLoopResetRef = useRef(loopResetCount);
  const prevConnRef = useRef(connectionState);
  const prevSeqRef = useRef(latestSeq);

  const clearTrailingTimer = useCallback(() => {
    if (trailingTimerRef.current !== null) {
      clearTimeout(trailingTimerRef.current);
      trailingTimerRef.current = null;
    }
  }, []);

  const executeFetch = useCallback(
    async (targetMatchId: string) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      const reqId = ++requestIdRef.current;
      lastFetchStartedAtRef.current = Date.now();
      setLoading(true);
      setError(null);

      try {
        const res = await fetchScorecard(targetMatchId, controller.signal);
        if (
          controller.signal.aborted ||
          activeMatchIdRef.current !== targetMatchId ||
          requestIdRef.current !== reqId
        ) {
          return;
        }
        setData(res);
        setLastFetchedAt(Date.now());
      } catch (err) {
        if (
          controller.signal.aborted ||
          activeMatchIdRef.current !== targetMatchId ||
          requestIdRef.current !== reqId
        ) {
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load scorecard.');
      } finally {
        if (
          activeMatchIdRef.current === targetMatchId &&
          requestIdRef.current === reqId
        ) {
          setLoading(false);
        }
      }
    },
    []
  );

  const scheduleThrottledFetch = useCallback(
    (targetMatchId: string, immediate: boolean) => {
      if (!enabled) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      if (immediate) {
        clearTrailingTimer();
        void executeFetch(targetMatchId);
        return;
      }

      const elapsed = Date.now() - lastFetchStartedAtRef.current;
      if (elapsed >= SCORECARD_THROTTLE_MS) {
        clearTrailingTimer();
        void executeFetch(targetMatchId);
        return;
      }

      if (trailingTimerRef.current === null) {
        const waitMs = Math.max(0, SCORECARD_THROTTLE_MS - elapsed);
        trailingTimerRef.current = setTimeout(() => {
          trailingTimerRef.current = null;
          if (activeMatchIdRef.current === targetMatchId) {
            void executeFetch(targetMatchId);
          }
        }, waitMs);
      }
    },
    [enabled, clearTrailingTimer, executeFetch]
  );

  // Reset and fetch immediately when matchId changes or component mounts
  useEffect(() => {
    activeMatchIdRef.current = matchId;
    clearTrailingTimer();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setData(null);
    setError(null);
    setLastFetchedAt(null);
    lastFetchStartedAtRef.current = 0;
    prevInningsRef.current = innings;
    prevWicketsRef.current = wickets;
    prevLoopResetRef.current = loopResetCount;
    prevConnRef.current = connectionState;
    prevSeqRef.current = latestSeq;

    if (enabled) {
      scheduleThrottledFetch(matchId, true);
    }

    return () => {
      clearTrailingTimer();
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
    // Intentionally reset only on matchId or enabled change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, enabled]);

  // Immediate refresh on innings change, wicket, loop reset, or reconnect to 'live'
  useEffect(() => {
    if (!enabled) return;
    const inningsChanged = innings !== prevInningsRef.current;
    const wicketFell = wickets > prevWicketsRef.current;
    const loopReset = loopResetCount !== prevLoopResetRef.current;
    const reconnected =
      prevConnRef.current !== 'live' && connectionState === 'live' && lastFetchStartedAtRef.current > 0;
    const ballAdvanced = latestSeq > prevSeqRef.current;

    prevInningsRef.current = innings;
    prevWicketsRef.current = wickets;
    prevLoopResetRef.current = loopResetCount;
    prevConnRef.current = connectionState;
    prevSeqRef.current = latestSeq;

    if (inningsChanged || wicketFell || loopReset || reconnected) {
      if (loopReset) {
        setData(null);
      }
      scheduleThrottledFetch(matchId, true);
    } else if (ballAdvanced) {
      scheduleThrottledFetch(matchId, false);
    }
  }, [enabled, matchId, innings, wickets, loopResetCount, connectionState, latestSeq, scheduleThrottledFetch]);

  const refetch = useCallback(() => {
    scheduleThrottledFetch(matchId, true);
  }, [matchId, scheduleThrottledFetch]);

  return {
    data,
    loading,
    error,
    lastFetchedAt,
    refetch,
  };
}
