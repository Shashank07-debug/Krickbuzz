export const OAUTH_RETURN_KEY = 'krikbuzz:oauthReturn';

export function safeReturnPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) {
    return '/';
  }
  return next;
}

export function rememberOAuthReturnPath(path: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(OAUTH_RETURN_KEY, safeReturnPath(path));
  } catch {
    // ignore storage errors
  }
}

export function consumeOAuthReturnPath(): string {
  if (typeof window === 'undefined') return '/';
  try {
    const raw = window.sessionStorage.getItem(OAUTH_RETURN_KEY);
    window.sessionStorage.removeItem(OAUTH_RETURN_KEY);
    return safeReturnPath(raw);
  } catch {
    return '/';
  }
}
