import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CircleNotch } from '@phosphor-icons/react';
import { ApiError, apiSignup } from '../lib/api';
import { ENV } from '../lib/env';
import { rememberOAuthReturnPath, safeReturnPath } from '../lib/authRedirect';
import { useAuthStore } from '../stores/useAuthStore';

export function SignupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = safeReturnPath(searchParams.get('next'));
  const setSession = useAuthStore((s) => s.setSession);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || trimmedName.length > 80) {
      setError('Display name must be 1 to 80 characters.');
      return;
    }
    if (!trimmedEmail) {
      setError('Enter a valid email address.');
      return;
    }
    const byteLength = new TextEncoder().encode(password).length;
    if (password.length < 8 || byteLength > 72) {
      setError('Password must be 8 to 72 bytes long.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiSignup({
        name: trimmedName,
        email: trimmedEmail,
        password,
      });
      setSession(res.token, res.user);
      navigate(returnTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'EMAIL_ALREADY_REGISTERED') {
          setError('An account with this email already exists. Try signing in.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Could not create your account right now. Please try again.');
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
        Create account
      </h1>
      <p className="mt-2 text-[14px] leading-relaxed text-muted">
        Pick a display name for chat and the predictions leaderboard.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-2">
          <label htmlFor="signup-name" className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Display name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            maxLength={80}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[46px] rounded-sm border border-line-strong bg-surface px-3 text-[16px] text-chalk placeholder:text-muted/60"
            placeholder="Your fan name"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="signup-email" className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Email
          </label>
          <input
            id="signup-email"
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
          <label htmlFor="signup-password" className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
            Password
          </label>
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-[46px] rounded-sm border border-line-strong bg-surface px-3 text-[16px] text-chalk"
          />
          <span className="font-mono text-[11px] text-muted">
            8 to 72 characters.
          </span>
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
          {submitting ? 'Creating account' : 'Create account'}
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
        Already have an account?{' '}
        <Link
          to={`/login?next=${encodeURIComponent(returnTo)}`}
          className="font-semibold text-signal underline"
        >
          Sign in
        </Link>
      </p>
    </main>
  );
}
