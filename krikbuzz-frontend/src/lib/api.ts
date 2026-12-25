import type { BallView, MatchSummary, MatchView } from '../types/match';
import type { LeaderboardRow } from '../types/live';
import { ENV } from './env';

export interface ApiErrorShape {
  status: number;
  error: string;
  message: string;
  timestamp?: string;
  details?: { field: string; message: string }[];
  retryAfterSeconds?: number;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: { field: string; message: string }[] | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(shape: ApiErrorShape) {
    super(shape.message);
    this.name = 'ApiError';
    this.status = shape.status;
    this.code = shape.error;
    this.details = shape.details;
    this.retryAfterSeconds = shape.retryAfterSeconds;
  }
}

export async function parseApiError(response: Response): Promise<ApiError> {
  const retryHeader = response.headers.get('Retry-After');
  const parsedRetry = retryHeader ? Number.parseInt(retryHeader, 10) : NaN;
  const retryAfterSeconds = Number.isFinite(parsedRetry) ? parsedRetry : undefined;

  let text = '';
  try {
    text = await response.text();
  } catch {
    text = '';
  }

  if (text.trim().length > 0) {
    try {
      const json = JSON.parse(text) as Record<string, unknown>;
      const code =
        typeof json.error === 'string' && json.error.length > 0
          ? json.error
          : `HTTP_${response.status}`;
      const message =
        typeof json.message === 'string' && json.message.length > 0
          ? json.message
          : response.statusText || `Request failed (${response.status})`;
      const details = Array.isArray(json.details)
        ? (json.details as { field: string; message: string }[])
        : undefined;
      return new ApiError({
        status: typeof json.status === 'number' ? json.status : response.status,
        error: code,
        message,
        ...(details ? { details } : {}),
        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      });
    } catch {
      // Fall through to generic error
    }
  }

  return new ApiError({
    status: response.status,
    error: `HTTP_${response.status}`,
    message:
      response.status === 404
        ? 'Match not found'
        : response.statusText || `Request failed (${response.status})`,
    ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
  });
}

async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const init: RequestInit = {
    method: 'GET',
    headers: { Accept: 'application/json' },
    ...(signal ? { signal } : {}),
  };
  const response = await fetch(`${ENV.apiUrl}${path}`, init);
  if (!response.ok) {
    throw await parseApiError(response);
  }
  return (await response.json()) as T;
}

export async function fetchMatch(matchId: string, signal?: AbortSignal): Promise<MatchView> {
  return apiGet<MatchView>(`/api/matches/${encodeURIComponent(matchId)}`, signal);
}

export async function fetchBallsSince(
  matchId: string,
  since: number,
  signal?: AbortSignal
): Promise<BallView[]> {
  const safeSince = Math.max(0, Math.floor(since));
  const data = await apiGet<{ balls: BallView[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/balls?since=${safeSince}`,
    signal
  );
  return Array.isArray(data.balls) ? data.balls : [];
}

export async function fetchSummary(
  matchId: string,
  signal?: AbortSignal
): Promise<MatchSummary | null> {
  const init: RequestInit = {
    method: 'GET',
    headers: { Accept: 'application/json' },
    ...(signal ? { signal } : {}),
  };
  const response = await fetch(
    `${ENV.apiUrl}/api/matches/${encodeURIComponent(matchId)}/summary`,
    init
  );
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw await parseApiError(response);
  }
  return (await response.json()) as MatchSummary;
}

export async function fetchLeaderboard(
  matchId: string,
  signal?: AbortSignal
): Promise<LeaderboardRow[]> {
  const data = await apiGet<{ leaderboard: LeaderboardRow[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    signal
  );
  return Array.isArray(data.leaderboard) ? data.leaderboard : [];
}
