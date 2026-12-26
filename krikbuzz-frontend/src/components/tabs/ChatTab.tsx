import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CircleNotch, PaperPlaneRight } from '@phosphor-icons/react';
import { ApiError, fetchChatHistory, postChatMessage } from '../../lib/api';
import { useAuthStore } from '../../stores/useAuthStore';
import { useChatStore } from '../../stores/useChatStore';

interface ChatTabProps {
  matchId: string;
}

const MAX_CHAT_LEN = 280;

export function ChatTab({ matchId }: ChatTabProps) {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const logout = useAuthStore((s) => s.logout);

  const storeMatchId = useChatStore((s) => s.matchId);
  const messages = useChatStore((s) => s.messages);
  const loaded = useChatStore((s) => s.loaded);
  const loading = useChatStore((s) => s.loading);
  const error = useChatStore((s) => s.error);
  const resetForMatch = useChatStore((s) => s.resetForMatch);
  const setHistory = useChatStore((s) => s.setHistory);
  const setLoading = useChatStore((s) => s.setLoading);
  const setError = useChatStore((s) => s.setError);
  const addOptimistic = useChatStore((s) => s.addOptimistic);
  const confirmOptimistic = useChatStore((s) => s.confirmOptimistic);
  const rollbackOptimistic = useChatStore((s) => s.rollbackOptimistic);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const logRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef(false);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    const controller = new AbortController();
    const switchingMatch = storeMatchId !== matchId;
    if (!loaded || switchingMatch) {
      resetForMatch(matchId);
      setLoading(true);
    }
    void fetchChatHistory(matchId, controller.signal)
      .then((history) => {
        setHistory(matchId, history);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Could not load chat.');
      });
    return () => controller.abort();
  }, [matchId, storeMatchId, loaded, resetForMatch, setHistory, setLoading, setError, reloadTick]);

  useEffect(() => {
    const el = logRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const handleLogScroll = () => {
    const el = logRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 48;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !user || inFlightRef.current) return;
    setSendError(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSendError('You are offline. Reconnect to send chat messages.');
      return;
    }

    const trimmed = draft.trim();
    if (!trimmed || trimmed.length > MAX_CHAT_LEN) {
      setSendError('Message must be between 1 and 280 characters.');
      return;
    }

    inFlightRef.current = true;
    stickToBottomRef.current = true;
    const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const previousDraft = draft;
    addOptimistic(tempId, user.name, trimmed);
    setDraft('');
    setSending(true);

    try {
      const saved = await postChatMessage(matchId, trimmed, token);
      if (useChatStore.getState().matchId === matchId) {
        confirmOptimistic(tempId, saved);
      }
    } catch (err) {
      if (useChatStore.getState().matchId !== matchId) return;
      rollbackOptimistic(tempId);
      setDraft(previousDraft);
      if (err instanceof ApiError) {
        if (err.status === 401) {
          logout('Your session expired. Sign in again to chat.');
          return;
        }
        if (err.status === 429 || err.code === 'RATE_LIMITED') {
          setSendError('Too many messages. Max 5 messages per 10 seconds.');
          return;
        }
        if (err.status === 422 || err.code === 'MESSAGE_BLOCKED') {
          setSendError('Message blocked by moderation. Keep chat respectful.');
          return;
        }
        setSendError(err.message);
      } else {
        setSendError('Could not send message. Check your connection and try again.');
      }
    } finally {
      inFlightRef.current = false;
      setSending(false);
    }
  };

  const returnUrl = `/login?next=${encodeURIComponent(`/match/${matchId}?tab=chat`)}`;

  return (
    <div className="mx-auto flex w-full max-w-[768px] flex-col gap-3 px-4 pt-4 pb-32">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-[32px] leading-none font-black text-chalk uppercase">
          Fan chat
        </h2>
        <span className="font-mono text-[10px] text-muted uppercase">
          Last 50 messages
        </span>
      </div>

      {/* Messages list — all user names and text rendered strictly as plain text */}
      <div
        ref={logRef}
        onScroll={handleLogScroll}
        role="log"
        aria-label="Live fan chat"
        className="flex max-h-[46dvh] min-h-[200px] flex-col gap-2 overflow-y-auto overscroll-contain border border-line bg-surface p-3"
      >
        {loading && messages.length === 0 ? (
          <p className="inline-flex items-center gap-2 py-6 text-[13px] text-muted">
            <CircleNotch size={14} weight="bold" className="animate-spin text-signal" aria-hidden="true" />
            Loading chat
          </p>
        ) : error && messages.length === 0 ? (
          <div className="flex flex-col items-start gap-3 py-6">
            <p role="alert" className="text-[13px] text-wicket">
              {error}
            </p>
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              className="pressable inline-flex min-h-[44px] items-center rounded-sm border border-line-strong bg-pitch px-3 font-mono text-[11px] font-semibold text-chalk uppercase"
            >
              Retry
            </button>
          </div>
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-muted">
            No messages yet. Say hello once the next over starts.
          </p>
        ) : (
          messages.map((msg) => (
            <article
              key={msg.key}
              className={[
                'rounded-sm border border-line bg-pitch/65 px-3 py-2',
                msg.status === 'sending' ? 'opacity-65' : '',
              ].join(' ')}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate font-mono text-[11px] font-semibold text-signal">
                  {msg.name}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-muted tnum">
                  {msg.status === 'sending' ? 'Sending' : formatChatTime(msg.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-[14px] leading-snug wrap-anywhere text-chalk">
                {msg.text}
              </p>
            </article>
          ))
        )}
      </div>

      {/* Keyboard-safe input */}
      {!user || !token ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-surface p-4">
          <p className="text-[13px] text-muted">Sign in to join the live chat.</p>
          <Link
            to={returnUrl}
            className="pressable inline-flex min-h-[44px] items-center rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase"
          >
            Sign in to chat
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-2 border border-line bg-surface p-3" noValidate>
          <label htmlFor="chat-input" className="sr-only">
            Send a chat message
          </label>
          <div className="flex items-center gap-2">
            <input
              id="chat-input"
              type="text"
              maxLength={MAX_CHAT_LEN}
              enterKeyHint="send"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a message"
              className="min-h-[44px] min-w-0 flex-1 rounded-sm border border-line-strong bg-pitch px-3 text-[16px] text-chalk placeholder:text-muted/60"
            />
            <button
              type="submit"
              disabled={sending || draft.trim().length === 0}
              aria-label="Send message"
              className="pressable inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-sm bg-signal px-3 text-pitch disabled:opacity-50"
            >
              {sending ? (
                <CircleNotch size={18} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <PaperPlaneRight size={18} weight="bold" aria-hidden="true" />
              )}
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-muted">
            <span>{sendError ? '' : 'Moderated · max 5 messages per 10s'}</span>
            <span className="tnum">
              {draft.length}/{MAX_CHAT_LEN}
            </span>
          </div>
          {sendError && (
            <p role="alert" className="text-[12px] font-medium text-wicket">
              {sendError}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

function formatChatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
