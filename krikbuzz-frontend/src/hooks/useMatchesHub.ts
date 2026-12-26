import { useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { fetchLineups, fetchMatches } from '../lib/api';
import { getTeamInitials } from '../lib/ballFormat';
import { SLOW_WAKE_MS } from '../lib/ballStoreLogic';
import { readHubMatches, saveHubMatches } from '../lib/scorecardCache';
import type { MatchView } from '../types/match';

export const HUB_POLL_MS = 8_000;

export function sortMatchesWithDemoFirst(matches: MatchView[]): MatchView[] {
  return [...matches].sort((a, b) => {
    if (a.id === 'demo' && b.id !== 'demo') return -1;
    if (b.id === 'demo' && a.id !== 'demo') return 1;
    if (a.status === 'LIVE' && b.status !== 'LIVE') return -1;
    if (b.status === 'LIVE' && a.status !== 'LIVE') return 1;
    return a.id.localeCompare(b.id);
  });
}

export function useMatchesHub(poll = true) {
  const [visible, setVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [slowWake, setSlowWake] = useState(false);

  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState === 'visible');
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const query = useQuery({
    queryKey: ['matches'],
    queryFn: async ({ signal }) => {
      const list = await fetchMatches(signal);
      saveHubMatches(list, Date.now());
      return list;
    },
    enabled: online,
    staleTime: 4_000,
    refetchInterval: poll && visible && online ? HUB_POLL_MS : false,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  useEffect(() => {
    if (!query.isPending || !online) {
      setSlowWake(false);
      return;
    }
    const timer = setTimeout(() => setSlowWake(true), SLOW_WAKE_MS);
    return () => clearTimeout(timer);
  }, [query.isPending, online]);

  const cached = useMemo(() => {
    if (query.data) return null;
    return readHubMatches();
  }, [query.data]);

  const matches = useMemo(() => {
    const source = query.data ?? cached?.matches ?? [];
    return sortMatchesWithDemoFirst(source);
  }, [query.data, cached]);

  const isCached = !query.data && cached !== null;
  const lastUpdatedAt = query.data ? query.dataUpdatedAt : cached?.savedAt ?? null;

  return {
    matches,
    isLoading: !query.data && !cached && online && query.isPending,
    isFetching: query.isFetching,
    error:
      !query.data && !cached
        ? !online
          ? 'You appear to be offline. Waiting for a network connection.'
          : query.error instanceof Error
            ? query.error.message
            : query.error
              ? 'Could not load matches right now.'
              : null
        : null,
    isOffline: !online,
    isCached,
    slowWake,
    lastUpdatedAt,
    refetch: query.refetch,
  };
}

/**
 * Fetches server team codes (e.g. RCB, CSK, MI) from /lineups once per match.
 * Falls back to getTeamInitials until lineups arrive — no hardcoded team names or codes.
 */
export function useTeamCodes(matches: MatchView[]): Record<string, string> {
  const results = useQueries({
    queries: matches.map((m) => ({
      queryKey: ['lineups', m.id],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchLineups(m.id, signal),
      staleTime: Infinity,
      gcTime: 30 * 60_000,
      retry: 1,
    })),
  });

  return useMemo(() => {
    const map: Record<string, string> = {};
    for (const res of results) {
      if (!res.data?.teams) continue;
      for (const team of res.data.teams) {
        if (team.name && team.code) {
          map[team.name] = team.code;
        }
      }
    }
    return map;
  }, [results]);
}

export function resolveTeamCode(teamName: string, codes: Record<string, string>): string {
  return codes[teamName] ?? getTeamInitials(teamName);
}
