import type {
  BallView,
  BucketLabel,
  LineupsResponse,
  MatchSummary,
  MatchView,
  PlayerCardResponse,
  ScorecardResponse,
} from '../types/match';
import type { ChatMessage, FavouriteRow, LeaderboardRow } from '../types/live';
import { ENV } from './env';

export type UserRole = 'FAN' | 'ADMIN';

export interface UserDto {
  id: number;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  user: UserDto;
}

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

export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const callerSignal = init.signal ?? undefined;
  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason);
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      throw callerSignal.reason ?? new DOMException('Aborted', 'AbortError');
    }
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (timedOut && !callerSignal?.aborted) {
      throw new ApiError({
        status: 408,
        error: 'TIMEOUT',
        message: 'Request timed out. Check your connection and tap retry.',
      });
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}

async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const init: RequestInit = {
    method: 'GET',
    headers: { Accept: 'application/json' },
    ...(signal ? { signal } : {}),
  };
  const response = await fetchWithTimeout(`${ENV.apiUrl}${path}`, init);
  if (!response.ok) {
    throw await parseApiError(response);
  }
  return (await response.json()) as T;
}

export async function fetchMatches(signal?: AbortSignal): Promise<MatchView[]> {
  const data = await apiGet<{ matches: MatchView[] }>('/api/matches', signal);
  return Array.isArray(data.matches) ? data.matches : [];
}

export async function fetchMatch(matchId: string, signal?: AbortSignal): Promise<MatchView> {
  return apiGet<MatchView>(`/api/matches/${encodeURIComponent(matchId)}`, signal);
}

export async function fetchLineups(
  matchId: string,
  signal?: AbortSignal
): Promise<LineupsResponse> {
  const data = await apiGet<LineupsResponse>(
    `/api/matches/${encodeURIComponent(matchId)}/lineups`,
    signal
  );
  return { teams: Array.isArray(data.teams) ? data.teams : [] };
}

export async function fetchScorecard(
  matchId: string,
  signal?: AbortSignal
): Promise<ScorecardResponse> {
  const data = await apiGet<ScorecardResponse>(
    `/api/matches/${encodeURIComponent(matchId)}/scorecard`,
    signal
  );
  return { innings: Array.isArray(data.innings) ? data.innings : [] };
}

export async function fetchPlayerCard(
  playerId: number,
  signal?: AbortSignal
): Promise<PlayerCardResponse> {
  return apiGet<PlayerCardResponse>(`/api/players/${encodeURIComponent(String(playerId))}`, signal);
}

export async function fetchFavourites(
  matchId: string,
  signal?: AbortSignal
): Promise<FavouriteRow[]> {
  const data = await apiGet<{ leaderboard: FavouriteRow[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/favourites`,
    signal
  );
  return Array.isArray(data.leaderboard) ? data.leaderboard : [];
}

export async function fetchMyFavourite(
  matchId: string,
  token: string,
  signal?: AbortSignal
): Promise<number | null> {
  const init: RequestInit = {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    ...(signal ? { signal } : {}),
  };
  const response = await fetchWithTimeout(
    `${ENV.apiUrl}/api/matches/${encodeURIComponent(matchId)}/favourite`,
    init
  );
  if (!response.ok) {
    throw await parseApiError(response);
  }
  const data = (await response.json()) as { playerId?: number | null };
  return typeof data.playerId === 'number' ? data.playerId : null;
}

export async function postFavouriteVote(
  matchId: string,
  playerId: number,
  token: string
): Promise<{ playerId: number; leaderboard: FavouriteRow[] }> {
  const data = await apiPost<{ playerId: number; leaderboard: FavouriteRow[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/favourite`,
    { playerId },
    token
  );
  return {
    playerId: data.playerId,
    leaderboard: Array.isArray(data.leaderboard) ? data.leaderboard : [],
  };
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
  const response = await fetchWithTimeout(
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

async function apiPost<T>(
  path: string,
  body: unknown,
  token?: string | null,
  signal?: AbortSignal
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const init: RequestInit = {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  };
  const response = await fetchWithTimeout(`${ENV.apiUrl}${path}`, init);
  if (!response.ok) {
    throw await parseApiError(response);
  }
  return (await response.json()) as T;
}

export async function apiSignup(payload: {
  email: string;
  password: string;
  name: string;
}): Promise<AuthResponse> {
  return apiPost<AuthResponse>('/api/auth/signup', payload);
}

export async function apiLogin(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return apiPost<AuthResponse>('/api/auth/login', payload);
}

export async function apiOAuthExchange(code: string): Promise<AuthResponse> {
  return apiPost<AuthResponse>('/api/auth/oauth/exchange', { code });
}

export async function apiMe(token: string, signal?: AbortSignal): Promise<UserDto> {
  const init: RequestInit = {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    ...(signal ? { signal } : {}),
  };
  const response = await fetchWithTimeout(`${ENV.apiUrl}/api/auth/me`, init);
  if (!response.ok) {
    throw await parseApiError(response);
  }
  return (await response.json()) as UserDto;
}

export async function fetchChatHistory(
  matchId: string,
  signal?: AbortSignal
): Promise<ChatMessage[]> {
  const data = await apiGet<{ messages: ChatMessage[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    signal
  );
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function postChatMessage(
  matchId: string,
  text: string,
  token: string
): Promise<ChatMessage> {
  return apiPost<ChatMessage>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    { text },
    token
  );
}

export async function postPrediction(
  matchId: string,
  payload: { innings: number; over: number; bucket: BucketLabel },
  token: string
): Promise<{ status: string }> {
  return apiPost<{ status: string }>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    payload,
    token
  );
}

export async function postAskQuestion(
  matchId: string,
  question: string,
  signal?: AbortSignal
): Promise<{ answer: string }> {
  return apiPost<{ answer: string }>(
    `/api/matches/${encodeURIComponent(matchId)}/ask`,
    { question },
    null,
    signal
  );
}

export type SimCommandType = 'START' | 'PAUSE' | 'INJECT_EVENT';
export type SimEventType = 'WICKET' | 'FOUR' | 'SIX' | 'WIDE' | 'NO_BALL' | 'DOT';

export interface SimulateRequest {
  type: SimCommandType;
  event?: SimEventType;
}

export async function postSimulate(
  matchId: string,
  payload: SimulateRequest,
  token: string
): Promise<{ status: string }> {
  const body =
    payload.type === 'INJECT_EVENT'
      ? { type: payload.type, event: payload.event }
      : { type: payload.type };
  return apiPost<{ status: string }>(
    `/api/matches/${encodeURIComponent(matchId)}/simulate`,
    body,
    token
  );
}
