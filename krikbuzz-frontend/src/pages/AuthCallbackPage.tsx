import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CircleNotch } from '@phosphor-icons/react';
import { ApiError, apiOAuthExchange } from '../lib/api';
import { consumeOAuthReturnPath } from '../lib/authRedirect';
import { useAuthStore } from '../stores/useAuthStore';

const OAUTH_ERRORS: Record<string, string> = {
  no_email: 'Google did not share an email address.',
  email_unverified: 'Your Google email address is not verified.',
  email_in_use: 'This email already has a password account. Sign in with your password.',
  oauth_failed: 'Google sign-in failed. Please try again.',
};

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [error, setError] = useState<string | null>(null);
  const handledRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    // Guard against React StrictMode double-invocation consuming the single-use code twice.
    if (handledRef.current) return;
    handledRef.current = true;

    const hash = window.location.hash.replace(/^#/, '');
    // Clear sensitive/single-use fragment from URL immediately before any async work.
    if (window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }

    const params = new URLSearchParams(hash);
    const errCode = params.get('error');
    const code = params.get('code');

    if (errCode) {
      setError(OAUTH_ERRORS[errCode] ?? 'Sign-in could not be completed.');
      return;
    }

    if (!code) {
      setError('Missing sign-in code. Please try signing in again.');
      return;
    }

    void apiOAuthExchange(code)
      .then((res) => {
        setSession(res.token, res.user);
        const returnTo = consumeOAuthReturnPath();
        if (mountedRef.current) {
          navigate(returnTo, { replace: true });
        }
      })
      .catch((err) => {
        if (!mountedRef.current) return;
        setError(
          err instanceof ApiError
            ? err.message
            : 'Invalid or expired sign-in code.'
        );
      });
  }, [navigate, setSession]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col justify-center px-4 py-12">
      <p className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
        Krikbuzz Live
      </p>
      <h1 className="mt-1 font-display text-[44px] leading-none font-black text-chalk uppercase">
        {error ? 'Sign-in failed' : 'Completing sign in'}
      </h1>
      {error ? (
        <>
          <p role="alert" className="mt-3 text-[14px] leading-relaxed text-muted">
            {error}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link
              to="/login"
              className="pressable inline-flex min-h-[44px] items-center rounded-sm bg-signal px-4 font-mono text-[12px] font-bold text-pitch uppercase"
            >
              Back to sign in
            </Link>
            <Link
              to="/match/demo"
              className="pressable inline-flex min-h-[44px] items-center rounded-sm border border-line-strong bg-surface px-4 font-mono text-[12px] font-semibold text-chalk uppercase"
            >
              Watch match
            </Link>
          </div>
        </>
      ) : (
        <p className="mt-4 inline-flex items-center gap-2 text-[14px] text-muted">
          <CircleNotch size={16} weight="bold" className="animate-spin text-signal" aria-hidden="true" />
          Exchanging sign-in code...
        </p>
      )}
    </main>
  );
}
