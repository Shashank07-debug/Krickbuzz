import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CircleNotch } from '@phosphor-icons/react';
import { ApiError, apiLogin } from '../lib/api';
import { ENV } from '../lib/env';
import { rememberOAuthReturnPath, safeReturnPath } from '../lib/authRedirect';
import { useAuthStore } from '../stores/useAuthStore';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = safeReturnPath(searchParams.get('next'));
  const setSession = useAuthStore((s) => s.setSession);
  const notice = useAuthStore((s) => s.notice);
  const clearNotice = useAuthStore((s) => s.clearNotice);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    clearNotice();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiLogin({ email: trimmedEmail, password });
      setSession(res.token, res.user);
      navigate(returnTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setError(
            `Too many login attempts. Try again in ${err.retryAfterSeconds ?? 60} seconds.`
          );
        } else {
          setError(err.message);
        }
      } else {
        setError('Could not sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col justify-center px-4 py-8">
      <Link
        to={returnTo}
        className="mb-6 inline-flex min-h-[44px] w-fit items-center gap-1.5 font-mono text-[11px] font-semibold text-muted uppercase hover:text-chalk"
      >
        <ArrowLeft size={14} weight="bold" aria-hidden="true" />
        {returnTo === '/' ? 'Back to hub' : 'Back to match'}
      </Link>

      <p className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
        Krikbuzz Live
      </p>
      <h1 className="mt-1 font-display text-[48px] leading-none font-black text-chalk uppercase">
        Sign in
      </h1>
      <p className="mt-2 text-[14px] leading-relaxed text-muted">
        Sign in to vote, chat, and predict overs. Watching live needs no account.
      </p>

      {notice && (
        <div role="status" className="mt-4 rounded-sm border border-six/60 bg-six/15 px-3 py-2 text-[13px] text-chalk">
          {notice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-2">
          <label htmlFor="login-email" className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            maxLength={254}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-[46px] rounded-sm border border-line-strong bg-surface px-3 text-[16px] text-chalk placeholder:text-muted/60"
            placeholder="fan@example.com"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="login-password" className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            maxLength={72}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-[46px] rounded-sm border border-line-strong bg-surface px-3 text-[16px] text-chalk"
          />
        </div>

        {error && (
          <p role="alert" className="text-[13px] font-medium text-wicket">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="pressable inline-flex min-h-[48px] items-center justify-center gap-2 rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase disabled:opacity-60"
        >
          {submitting && <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />}
          {submitting ? 'Signing in' : 'Sign in'}
        </button>
      </form>

      {ENV.googleEnabled && (
        <div className="mt-4 flex flex-col gap-4">
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            <span className="font-mono text-[11px] text-muted uppercase">or</span>
            <span className="h-px flex-1 bg-line" />
          </div>
          <a
            href={`${ENV.apiUrl}/oauth2/authorization/google`}
            onClick={() => rememberOAuthReturnPath(returnTo)}
            className="pressable inline-flex min-h-[48px] w-full items-center justify-center rounded-sm border border-line-strong bg-surface px-4 font-mono text-[12px] font-semibold text-chalk uppercase"
          >
            Continue with Google
          </a>
        </div>
      )}

      <p className="mt-6 text-[14px] text-muted">
        New here?{' '}
        <Link
          to={`/signup?next=${encodeURIComponent(returnTo)}`}
          className="font-semibold text-signal underline"
        >
          Create an account
        </Link>
      </p>
    </main>
  );
}
