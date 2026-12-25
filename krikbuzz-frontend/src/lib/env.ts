const DEFAULT_API_URL = 'https://krickbuzz-sepp.onrender.com';
const DEFAULT_WS_URL = 'wss://krickbuzz-sepp.onrender.com';

function stripTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, '');
}

export function parseBooleanFlag(value: unknown): boolean {
  return String(value ?? 'false').trim().toLowerCase() === 'true';
}

export const ENV = {
  apiUrl: stripTrailingSlashes(
    (import.meta.env.VITE_API_URL as string | undefined) || DEFAULT_API_URL
  ),
  wsUrl: stripTrailingSlashes(
    (import.meta.env.VITE_WS_URL as string | undefined) || DEFAULT_WS_URL
  ),
  googleEnabled: parseBooleanFlag(import.meta.env.VITE_GOOGLE_ENABLED),
} as const;

export function buildWsUrl(matchId: string, since: number): string {
  const base = ENV.wsUrl.endsWith('/ws') ? ENV.wsUrl : `${ENV.wsUrl}/ws`;
  const params = new URLSearchParams({
    matchId,
    since: String(Math.max(0, Math.floor(since))),
  });
  return `${base}?${params.toString()}`;
}
