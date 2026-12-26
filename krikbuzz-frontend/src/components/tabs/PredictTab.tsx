import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleNotch, Lock, Trophy } from '@phosphor-icons/react';
import type { BallView, BucketLabel, MatchView } from '../../types/match';
import { ApiError, fetchLeaderboard, postPrediction } from '../../lib/api';
import {
  BUCKET_ORDER,
  ballsUntilOverStarts,
  matchLeaderboardRow,
} from '../../lib/predictionLogic';
import { useAuthStore } from '../../stores/useAuthStore';
import { useMatchStore } from '../../stores/useMatchStore';
import { usePredictionStore } from '../../stores/usePredictionStore';

interface PredictTabProps {
  matchId: string;
  match: MatchView;
  currentOverBalls: BallView[];
  onRefetchMatch: () => void;
}

export function PredictTab({
  matchId,
  match,
  currentOverBalls,
  onRefetchMatch,
}: PredictTabProps) {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const logout = useAuthStore((s) => s.logout);

  const maxSeenSeq = useMatchStore((s) => s.maxSeenSeq);
  const leaderboard = useMatchStore((s) => s.leaderboard);
  const ingestLeaderboard = useMatchStore((s) => s.ingestLeaderboard);

  const picks = usePredictionStore((s) => s.picks);
  const addPick = usePredictionStore((s) => s.addPick);

  const [submittingBucket, setSubmittingBucket] = useState<BucketLabel | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusOk, setStatusOk] = useState<string | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [boardReloadTick, setBoardReloadTick] = useState(0);
  const inFlightRef = useRef(false);

  const nextOver = match.nextPredictableOver;
  const legalInCurrent = currentOverBalls.filter((b) => b.legal).length;
  const ballsLeft = ballsUntilOverStarts(
    match.innings,
    match.over,
    legalInCurrent,
    nextOver.innings,
    nextOver.over
  );

  useEffect(() => {
    const controller = new AbortController();
    setBoardLoading(true);
    setBoardError(null);
    void fetchLeaderboard(matchId, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted || useMatchStore.getState().matchId !== matchId) return;
        ingestLeaderboard(rows);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setBoardError(err instanceof Error ? err.message : 'Could not load leaderboard.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBoardLoading(false);
        }
      });
    return () => controller.abort();
  }, [matchId, ingestLeaderboard, boardReloadTick]);

  const userPicksForMatch = user
    ? picks.filter((p) => p.userId === user.id && p.matchId === matchId)
    : [];

  const activePickForTarget = userPicksForMatch.find(
    (p) => p.innings === nextOver.innings && p.over === nextOver.over && p.status === 'open'
  );

  const returnUrl = `/login?next=${encodeURIComponent(`/match/${matchId}?tab=predict`)}`;

  const handlePredict = async (bucket: BucketLabel) => {
    if (!token || !user || inFlightRef.current) return;
    setStatusError(null);
    setStatusOk(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatusError('You are offline. Reconnect to lock your prediction.');
      return;
    }

    inFlightRef.current = true;
    setSubmittingBucket(bucket);

    const submittedAfterSeq = Math.max(maxSeenSeq, match.lastSeq);
    try {
      await postPrediction(
        matchId,
        { innings: nextOver.innings, over: nextOver.over, bucket },
        token
      );
      addPick({
        userId: user.id,
        matchId,
        innings: nextOver.innings,
        over: nextOver.over,
        bucket,
        submittedAfterSeq,
      });
      setStatusOk(`Pick locked: ${bucket} runs for Inn ${nextOver.innings} · Over ${nextOver.over}.`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          logout('Your session expired. Sign in again to predict.');
          return;
        }
        if (err.code === 'PREDICTION_LOCKED') {
          setStatusError('That over just locked. Refreshing the next open over.');
          onRefetchMatch();
          return;
        }
        if (err.code === 'ALREADY_PREDICTED') {
          setStatusError('You already submitted a prediction for this over.');
          return;
        }
        setStatusError(err.message);
      } else {
        setStatusError('Could not submit your prediction. Check your connection and try again.');
      }
    } finally {
      inFlightRef.current = false;
      setSubmittingBucket(null);
    }
  };

  const { matchedRow, ambiguous } = matchLeaderboardRow(leaderboard, user?.name);

  return (
    <div className="mx-auto flex w-full max-w-[768px] flex-col gap-5 px-4 pt-4 pb-28">
      {/* Prediction card */}
      <section className="border border-line bg-surface p-4" aria-label="Next over prediction">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] font-semibold tracking-wider text-signal uppercase">
              Next open over
            </p>
            <h2 className="mt-0.5 font-display text-[36px] leading-none font-black text-chalk uppercase">
              Inn {nextOver.innings} · Over {nextOver.over}
            </h2>
          </div>
          <div className="shrink-0 rounded-sm border border-line-strong bg-pitch px-2.5 py-1 text-right">
            <p className="font-mono text-[10px] tracking-wider text-muted uppercase">
              Locks in
            </p>
            <p className="font-mono text-[13px] font-bold text-chalk tnum">
              {ballsLeft} {ballsLeft === 1 ? 'ball' : 'balls'}
            </p>
          </div>
        </div>

        <p className="mt-2 font-mono text-[11px] text-muted">
          Total runs in the over including extras. Exact bucket: 10 pts · adjacent: 3 pts.
        </p>

        {!user || !token ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-[13px] text-muted">
              Sign in to lock your pick for Over {nextOver.over}.
            </p>
            <Link
              to={returnUrl}
              className="pressable inline-flex min-h-[44px] items-center rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase"
            >
              Sign in to predict
            </Link>
          </div>
        ) : activePickForTarget ? (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-sm border border-signal/50 bg-signal/10 px-3 py-3">
            <div className="flex items-center gap-2">
              <Lock size={16} weight="bold" className="text-signal" aria-hidden="true" />
              <span className="font-mono text-[12px] font-semibold text-chalk">
                Locked on <span className="text-signal">{activePickForTarget.bucket}</span> runs
              </span>
            </div>
            <span className="font-mono text-[10px] tracking-wider text-muted uppercase">
              Waiting result
            </span>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-2">
            {BUCKET_ORDER.map((bucket) => {
              const busy = submittingBucket === bucket;
              return (
                <button
                  key={bucket}
                  type="button"
                  disabled={submittingBucket !== null}
                  onClick={() => void handlePredict(bucket)}
                  className="pressable flex min-h-[56px] flex-col items-center justify-center rounded-sm border border-line-strong bg-pitch px-2 py-2 text-center hover:border-signal disabled:opacity-60"
                >
                  {busy ? (
                    <CircleNotch size={18} weight="bold" className="animate-spin text-signal" aria-hidden="true" />
                  ) : (
                    <>
                      <span className="font-display text-[28px] leading-none font-black text-chalk tnum">
                        {bucket}
                      </span>
                      <span className="mt-0.5 font-mono text-[10px] text-muted uppercase">
                        Runs
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {statusError && (
          <p role="alert" className="mt-3 text-[13px] font-medium text-wicket">
            {statusError}
          </p>
        )}
        {statusOk && (
          <p role="status" className="mt-3 text-[13px] font-medium text-signal">
            {statusOk}
          </p>
        )}
      </section>

      {/* Local picks saved on this device (honestly labelled) */}
      {user && userPicksForMatch.length > 0 && (
        <section aria-label="Your recent picks on this device" className="border border-line bg-surface p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
              Your recent picks
            </h3>
            <span className="font-mono text-[10px] text-muted">
              Saved on this device
            </span>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {userPicksForMatch.slice(0, 6).map((pick) => (
              <li key={pick.id} className="flex items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="font-mono text-[12px] font-semibold text-chalk tnum">
                    Inn {pick.innings} · Over {pick.over} — {pick.bucket} runs
                  </p>
                  <p className="font-mono text-[10px] text-muted">
                    {pick.status === 'open' && 'Waiting for over to finish'}
                    {pick.status === 'unavailable' && 'result unavailable'}
                    {pick.status === 'settled' &&
                      `Actual: ${pick.actualRuns ?? 0} runs (${pick.actualBucket ?? ''})${
                        pick.settledVia === 'balls' ? ' · local calculation' : ''
                      }`}
                  </p>
                </div>
                <span
                  className={[
                    'shrink-0 rounded-sm px-2 py-1 font-mono text-[11px] font-bold tnum',
                    pick.status === 'open'
                      ? 'border border-line text-muted'
                      : pick.status === 'unavailable'
                        ? 'border border-line text-muted'
                        : (pick.points ?? 0) === 10
                          ? 'bg-signal text-pitch'
                          : (pick.points ?? 0) === 3
                            ? 'bg-six text-pitch'
                            : 'border border-line text-muted',
                  ].join(' ')}
                >
                  {pick.status === 'open' && 'OPEN'}
                  {pick.status === 'unavailable' && 'N/A'}
                  {pick.status === 'settled' && `+${pick.points ?? 0} pts`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Server leaderboard */}
      <section aria-label="Leaderboard" className="border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Trophy size={15} weight="bold" className="text-six" aria-hidden="true" />
            <h3 className="font-mono text-[11px] font-semibold tracking-wider text-chalk uppercase">
              Leaderboard
            </h3>
          </div>
          {boardLoading && (
            <CircleNotch size={13} weight="bold" className="animate-spin text-muted" aria-hidden="true" />
          )}
        </div>

        {ambiguous && (
          <p className="mt-2 rounded-sm border border-line-strong bg-pitch px-3 py-2 font-mono text-[11px] text-muted">
            Multiple fans share your display name, so no row is pinned.
          </p>
        )}

        {boardError && leaderboard.length === 0 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p role="alert" className="text-[13px] text-wicket">
              {boardError}
            </p>
            <button
              type="button"
              onClick={() => setBoardReloadTick((n) => n + 1)}
              className="pressable inline-flex min-h-[44px] items-center rounded-sm border border-line-strong bg-pitch px-3 font-mono text-[11px] font-semibold text-chalk uppercase"
            >
              Retry
            </button>
          </div>
        ) : leaderboard.length === 0 ? (
          <p className="mt-3 text-[13px] text-muted">
            No scored predictions yet for this match.
          </p>
        ) : (
          <ol className="mt-3 divide-y divide-line">
            {leaderboard.slice(0, 20).map((row, idx) => {
              const isMatch = matchedRow !== null && matchedRow.rank === row.rank && matchedRow.name === row.name;
              return (
                <li
                  key={`${row.rank}-${row.name}-${idx}`}
                  className={[
                    'flex items-center justify-between gap-2 px-2 py-2.5',
                    isMatch ? 'border-l-2 border-signal bg-signal/10' : '',
                  ].join(' ')}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="w-6 shrink-0 font-mono text-[12px] font-semibold text-muted tnum">
                      #{row.rank}
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate text-[14px] font-medium text-chalk">
                        {row.name}
                      </span>
                      {isMatch && (
                        <span className="font-mono text-[10px] font-semibold text-signal uppercase">
                          name match
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono tnum">
                    <span className="block text-[13px] font-bold text-chalk">
                      {row.points} pts
                    </span>
                    <span className="block text-[10px] text-muted">
                      {row.correct} exact
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
