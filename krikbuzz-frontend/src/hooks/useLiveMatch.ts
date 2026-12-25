import { useEffect, useRef } from 'react';
import { LiveMatchClient } from '../lib/liveMatchClient';

export function useLiveMatch(matchId: string, enabled = true) {
  const clientRef = useRef<LiveMatchClient | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const client = new LiveMatchClient();
    clientRef.current = client;
    client.start(matchId);

    return () => {
      client.stop();
      clientRef.current = null;
    };
  }, [matchId, enabled]);

  return {
    retry: () => clientRef.current?.retry(),
    refreshMatch: () => clientRef.current?.refreshMatch(),
  };
}
