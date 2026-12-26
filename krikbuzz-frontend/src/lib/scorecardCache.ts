import type { BallView, MatchSummary, MatchView } from '../types/match';

const SCORECARD_CACHE_PREFIX = 'krikbuzz:lastScorecard:';
const HUB_CACHE_KEY = 'krikbuzz:hubMatches';

export interface CachedHubMatches {
  matches: MatchView[];
  savedAt: number;
}

export function saveHubMatches(matches: MatchView[], savedAt: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: CachedHubMatches = { matches, savedAt };
    window.localStorage.setItem(HUB_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota or private-browsing storage failures
  }
}

export function readHubMatches(): CachedHubMatches | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(HUB_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedHubMatches>;
    if (!Array.isArray(parsed.matches) || typeof parsed.savedAt !== 'number') {
      return null;
    }
    return { matches: parsed.matches, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export interface CachedScorecard {
  matchId: string;
  match: MatchView;
  balls: BallView[];
  summary: MatchSummary | null;
  savedAt: number;
}

export function saveLastScorecard(
  matchId: string,
  match: MatchView,
  balls: BallView[],
  summary: MatchSummary | null,
  savedAt: number = Date.now()
): void {
  if (typeof window === 'undefined') return;
  try {
    // Store at most last 36 balls of the current loop so storage stays compact
    const payload: CachedScorecard = {
      matchId,
      match,
      balls: balls.slice(-36),
      summary,
      savedAt,
    };
    window.localStorage.setItem(`${SCORECARD_CACHE_PREFIX}${matchId}`, JSON.stringify(payload));
  } catch {
    // Ignore quota or private-browsing storage failures
  }
}

export function readLastScorecard(matchId: string): CachedScorecard | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${SCORECARD_CACHE_PREFIX}${matchId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedScorecard>;
    if (!parsed.match || typeof parsed.savedAt !== 'number' || !Array.isArray(parsed.balls)) {
      return null;
    }
    return {
      matchId: parsed.matchId ?? matchId,
      match: parsed.match,
      balls: parsed.balls,
      summary: parsed.summary ?? null,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function formatLastUpdated(timestampMs: number | null): string {
  if (!timestampMs) return 'Unknown time';
  try {
    return new Date(timestampMs).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return 'Unknown time';
  }
}
