import { create } from 'zustand';
import type { BallView, ConnectionState, MatchSummary, MatchView } from '../types/match';
import type { LeaderboardRow, OverScoredMessage } from '../types/live';
import {
  applyPendingCommentary,
  filterToLatestLoop,
  findGapSince,
  getHighestSeq,
  isNewLoopStart,
} from '../lib/ballStoreLogic';
import { saveLastScorecard, type CachedScorecard } from '../lib/scorecardCache';

export interface IngestBallResult {
  accepted: boolean;
  duplicate: boolean;
  seqWentBackwards: boolean;
  loopReset: boolean;
  overChanged: boolean;
  inningsChanged: boolean;
  gapSince: number | null;
}

export interface IngestHeartbeatResult {
  seqWentBackwards: boolean;
  gapSince: number | null;
}

export interface MatchStoreState {
  matchId: string | null;
  match: MatchView | null;
  ballsBySeq: Record<number, BallView>;
  balls: BallView[]; // sorted ascending, latest simulator loop only
  pendingCommentary: Record<number, string>;
  maxSeenSeq: number;
  summary: MatchSummary | null;
  leaderboard: LeaderboardRow[];
  lastScoredOver: OverScoredMessage | null;
  connectionState: ConnectionState;
  isCachedSnapshot: boolean;
  slowWake: boolean;
  isLoading: boolean;
  error: string | null;
  lastUpdatedAt: number | null;
  lastSeqChangedAt: number | null;
  lastHeartbeatAt: number | null;
  duplicateCount: number;
  backfillCount: number;
  loopResetCount: number;
  lastReconnectMs: number | null;

  resetForMatch: (matchId: string) => void;
  clearStaleForRestart: (matchId: string) => void;
  applyBootstrap: (
    match: MatchView,
    restBalls: BallView[],
    summary: MatchSummary | null,
    nowMs: number
  ) => { highestLoadedSeq: number };
  applyCachedSnapshot: (snapshot: CachedScorecard) => void;
  setMatchMeta: (match: MatchView, nowMs: number) => void;
  ingestBall: (ball: BallView, nowMs: number) => IngestBallResult;
  ingestBallsBatch: (balls: BallView[], nowMs: number) => { added: number; duplicates: number };
  ingestCommentary: (ballSeq: number, text: string) => void;
  ingestHeartbeat: (latestSeq: number, nowMs: number) => IngestHeartbeatResult;
  ingestSummary: (summary: MatchSummary) => void;
  ingestLeaderboard: (rows: LeaderboardRow[]) => void;
  ingestOverScored: (msg: OverScoredMessage) => void;
  setConnectionState: (state: ConnectionState) => void;
  setSlowWake: (slow: boolean) => void;
  setError: (error: string | null) => void;
  recordBackfill: (addedCount: number) => void;
  recordReconnectMs: (ms: number) => void;
}

function buildSortedBalls(ballsBySeq: Record<number, BallView>): BallView[] {
  const allAsc = Object.values(ballsBySeq).sort((a, b) => a.seq - b.seq);
  return filterToLatestLoop(allAsc);
}

function deriveMatchFromLatestBall(base: MatchView, latest: BallView): MatchView {
  // Note: BallView carries the pre-delivery striker/nonStriker and bowler.
  // REST refetch on over/innings change gives exact post-delivery batters and nextPredictableOver.
  return {
    ...base,
    innings: latest.innings,
    over: latest.over,
    lastSeq: Math.max(base.lastSeq, latest.seq),
    score: latest.score,
  };
}

const initialData = {
  matchId: null as string | null,
  match: null as MatchView | null,
  ballsBySeq: {} as Record<number, BallView>,
  balls: [] as BallView[],
  pendingCommentary: {} as Record<number, string>,
  maxSeenSeq: 0,
  summary: null as MatchSummary | null,
  leaderboard: [] as LeaderboardRow[],
  lastScoredOver: null as OverScoredMessage | null,
  connectionState: 'connecting' as ConnectionState,
  isCachedSnapshot: false,
  slowWake: false,
  isLoading: true,
  error: null as string | null,
  lastUpdatedAt: null as number | null,
  lastSeqChangedAt: null as number | null,
  lastHeartbeatAt: null as number | null,
  duplicateCount: 0,
  backfillCount: 0,
  loopResetCount: 0,
  lastReconnectMs: null as number | null,
};

export const useMatchStore = create<MatchStoreState>((set, get) => ({
  ...initialData,

  resetForMatch: (matchId) => {
    set({
      ...initialData,
      matchId,
      connectionState: 'connecting',
      isLoading: true,
    });
  },

  clearStaleForRestart: (matchId) => {
    set({
      ...initialData,
      matchId,
      connectionState: 'connecting',
      isLoading: true,
    });
  },

  applyBootstrap: (match, restBalls, summary, nowMs) => {
    const state = get();
    // Preserve any live balls/commentary that arrived while the REST load was in flight
    const mergedBySeq: Record<number, BallView> = {};

    for (const ball of restBalls) {
      mergedBySeq[ball.seq] = applyPendingCommentary(ball, state.pendingCommentary);
    }

    for (const [seqStr, liveBall] of Object.entries(state.ballsBySeq)) {
      const seq = Number(seqStr);
      const existing = mergedBySeq[seq];
      if (!existing) {
        mergedBySeq[seq] = applyPendingCommentary(liveBall, state.pendingCommentary);
      } else {
        const comment =
          state.pendingCommentary[seq] ?? liveBall.commentary ?? existing.commentary;
        mergedBySeq[seq] = { ...liveBall, commentary: comment };
      }
    }

    const sortedLoopBalls = buildSortedBalls(mergedBySeq);
    const highestFromAll = getHighestSeq(Object.values(mergedBySeq));
    const highestLoadedSeq = highestFromAll ?? match.lastSeq;
    const maxSeenSeq = Math.max(state.maxSeenSeq, match.lastSeq, highestLoadedSeq);

    const latestBall = sortedLoopBalls[sortedLoopBalls.length - 1];
    const resolvedMatch =
      latestBall && latestBall.seq >= match.lastSeq
        ? deriveMatchFromLatestBall(match, latestBall)
        : match;

    // Trim ballsBySeq to the latest loop so stale previous-loop balls do not accumulate
    const loopMap: Record<number, BallView> = {};
    for (const b of sortedLoopBalls) {
      loopMap[b.seq] = b;
    }

    set({
      matchId: match.id,
      match: resolvedMatch,
      ballsBySeq: loopMap,
      balls: sortedLoopBalls,
      maxSeenSeq,
      summary: summary ?? state.summary,
      isCachedSnapshot: false,
      isLoading: false,
      slowWake: false,
      error: null,
      lastUpdatedAt: nowMs,
      lastSeqChangedAt: state.lastSeqChangedAt ?? nowMs,
    });

    saveLastScorecard(match.id, resolvedMatch, sortedLoopBalls, summary ?? state.summary, nowMs);

    return { highestLoadedSeq };
  },

  applyCachedSnapshot: (snapshot) => {
    const loopMap: Record<number, BallView> = {};
    for (const b of snapshot.balls) {
      loopMap[b.seq] = b;
    }
    const sorted = filterToLatestLoop([...snapshot.balls].sort((a, b) => a.seq - b.seq));
    const maxSeq = getHighestSeq(sorted) ?? snapshot.match.lastSeq;
    set({
      matchId: snapshot.matchId,
      match: snapshot.match,
      ballsBySeq: loopMap,
      balls: sorted,
      summary: snapshot.summary,
      maxSeenSeq: maxSeq,
      connectionState: 'offline',
      isCachedSnapshot: true,
      isLoading: false,
      slowWake: false,
      lastUpdatedAt: snapshot.savedAt,
    });
  },

  setMatchMeta: (incoming, nowMs) => {
    const state = get();
    if (!state.match) {
      set({
        match: incoming,
        maxSeenSeq: Math.max(state.maxSeenSeq, incoming.lastSeq),
        lastUpdatedAt: nowMs,
        isCachedSnapshot: false,
      });
      saveLastScorecard(state.matchId ?? incoming.id, incoming, state.balls, state.summary, nowMs);
      return;
    }
    const latestBall = state.balls[state.balls.length - 1];
    const keepBallScore = latestBall !== undefined && latestBall.seq > incoming.lastSeq;
    const nextMatch = keepBallScore
      ? {
          ...incoming,
          innings: latestBall.innings,
          over: latestBall.over,
          lastSeq: latestBall.seq,
          score: latestBall.score,
        }
      : incoming;
    set({
      match: nextMatch,
      maxSeenSeq: Math.max(state.maxSeenSeq, incoming.lastSeq),
      lastUpdatedAt: nowMs,
      isCachedSnapshot: false,
    });
    if (state.matchId) {
      saveLastScorecard(state.matchId, nextMatch, state.balls, state.summary, nowMs);
    }
  },

  ingestBall: (incoming, nowMs) => {
    const state = get();

    // Detect backend DB restart / seq going backwards
    if (state.maxSeenSeq > 0 && incoming.seq < state.maxSeenSeq && !state.ballsBySeq[incoming.seq]) {
      // Distinguish a slightly out-of-order backfill ball (close to existing balls) from a full DB restart
      const oldestSeq = state.balls[0]?.seq ?? state.maxSeenSeq;
      const isBackfillBall = incoming.seq >= oldestSeq - 200;
      if (!isBackfillBall) {
        return {
          accepted: false,
          duplicate: false,
          seqWentBackwards: true,
          loopReset: false,
          overChanged: false,
          inningsChanged: false,
          gapSince: null,
        };
      }
    }

    // Duplicate check
    const existing = state.ballsBySeq[incoming.seq];
    if (existing) {
      // Still allow commentary upgrade if the duplicate carries newer commentary
      const pending = state.pendingCommentary[incoming.seq];
      const nextComment = pending ?? incoming.commentary ?? existing.commentary;
      if (nextComment !== existing.commentary) {
        const updatedMap = {
          ...state.ballsBySeq,
          [incoming.seq]: { ...existing, commentary: nextComment },
        };
        set({
          ballsBySeq: updatedMap,
          balls: buildSortedBalls(updatedMap),
          duplicateCount: state.duplicateCount + 1,
        });
      } else {
        set({ duplicateCount: state.duplicateCount + 1 });
      }
      return {
        accepted: false,
        duplicate: true,
        seqWentBackwards: false,
        loopReset: false,
        overChanged: false,
        inningsChanged: false,
        gapSince: null,
      };
    }

    const hydrated = applyPendingCommentary(incoming, state.pendingCommentary);
    const prevLatest = state.balls[state.balls.length - 1];
    const loopReset =
      prevLatest !== undefined &&
      hydrated.seq > prevLatest.seq &&
      isNewLoopStart(prevLatest, hydrated);

    let nextMap: Record<number, BallView>;
    if (loopReset) {
      nextMap = { [hydrated.seq]: hydrated };
    } else {
      nextMap = { ...state.ballsBySeq, [hydrated.seq]: hydrated };
    }

    const nextBalls = buildSortedBalls(nextMap);
    const latestAfter = nextBalls[nextBalls.length - 1];

    const overChanged =
      prevLatest !== undefined &&
      hydrated.seq > prevLatest.seq &&
      (hydrated.over !== prevLatest.over || hydrated.innings !== prevLatest.innings);
    const inningsChanged =
      prevLatest !== undefined &&
      hydrated.seq > prevLatest.seq &&
      hydrated.innings !== prevLatest.innings;

    const nextMaxSeq = Math.max(state.maxSeenSeq, hydrated.seq);
    const seqs = nextBalls.map((b) => b.seq);
    let gapSince: number | null = null;
    if (!loopReset) {
      gapSince = findGapSince(seqs, state.maxSeenSeq);
      if (gapSince === null && state.maxSeenSeq > 0 && hydrated.seq > state.maxSeenSeq + 1) {
        gapSince = state.maxSeenSeq;
      }
    }

    const trimmedMap: Record<number, BallView> = {};
    for (const b of nextBalls) {
      trimmedMap[b.seq] = b;
    }

    const nextMatch =
      state.match && latestAfter
        ? deriveMatchFromLatestBall(state.match, latestAfter)
        : state.match;

    // Clear old innings summary when a fresh loop starts
    const nextSummary = loopReset ? null : state.summary;

    set({
      ballsBySeq: trimmedMap,
      balls: nextBalls,
      match: nextMatch,
      summary: nextSummary,
      maxSeenSeq: nextMaxSeq,
      isCachedSnapshot: false,
      lastUpdatedAt: nowMs,
      lastSeqChangedAt: hydrated.seq > state.maxSeenSeq ? nowMs : state.lastSeqChangedAt,
      loopResetCount: loopReset ? state.loopResetCount + 1 : state.loopResetCount,
    });
    if (state.matchId && nextMatch) {
      saveLastScorecard(state.matchId, nextMatch, nextBalls, nextSummary, nowMs);
    }

    return {
      accepted: true,
      duplicate: false,
      seqWentBackwards: false,
      loopReset,
      overChanged,
      inningsChanged,
      gapSince,
    };
  },

  ingestBallsBatch: (incomingList, nowMs) => {
    let added = 0;
    let duplicates = 0;
    if (incomingList.length === 0) return { added, duplicates };

    const sorted = [...incomingList].sort((a, b) => a.seq - b.seq);
    const state = get();
    const nextMap: Record<number, BallView> = { ...state.ballsBySeq };
    let nextMax = state.maxSeenSeq;

    for (const ball of sorted) {
      const existing = nextMap[ball.seq];
      if (existing) {
        duplicates++;
        const pending = state.pendingCommentary[ball.seq];
        const nextComment = pending ?? ball.commentary ?? existing.commentary;
        if (nextComment !== existing.commentary) {
          nextMap[ball.seq] = { ...existing, commentary: nextComment };
        }
        continue;
      }
      nextMap[ball.seq] = applyPendingCommentary(ball, state.pendingCommentary);
      added++;
      if (ball.seq > nextMax) nextMax = ball.seq;
    }

    const nextBalls = buildSortedBalls(nextMap);
    const trimmedMap: Record<number, BallView> = {};
    for (const b of nextBalls) {
      trimmedMap[b.seq] = b;
    }
    const latestAfter = nextBalls[nextBalls.length - 1];
    const nextMatch =
      state.match && latestAfter && latestAfter.seq >= state.match.lastSeq
        ? deriveMatchFromLatestBall(state.match, latestAfter)
        : state.match;

    set({
      ballsBySeq: trimmedMap,
      balls: nextBalls,
      match: nextMatch,
      maxSeenSeq: nextMax,
      duplicateCount: state.duplicateCount + duplicates,
      lastUpdatedAt: nowMs,
      lastSeqChangedAt: nextMax > state.maxSeenSeq ? nowMs : state.lastSeqChangedAt,
    });
    if (added > 0 && state.matchId && nextMatch) {
      saveLastScorecard(state.matchId, nextMatch, nextBalls, state.summary, nowMs);
    }

    return { added, duplicates };
  },

  ingestCommentary: (ballSeq, text) => {
    const state = get();
    // Always overwrite latest text for repeated commentary events
    const nextPending = { ...state.pendingCommentary, [ballSeq]: text };
    const existing = state.ballsBySeq[ballSeq];

    if (!existing) {
      set({ pendingCommentary: nextPending });
      return;
    }

    if (existing.commentary === text) {
      set({ pendingCommentary: nextPending });
      return;
    }

    const nextMap = {
      ...state.ballsBySeq,
      [ballSeq]: { ...existing, commentary: text },
    };

    set({
      pendingCommentary: nextPending,
      ballsBySeq: nextMap,
      balls: buildSortedBalls(nextMap),
    });
  },

  ingestHeartbeat: (latestSeq, nowMs) => {
    const state = get();
    set({ lastHeartbeatAt: nowMs });

    if (state.maxSeenSeq > 0 && latestSeq < state.maxSeenSeq) {
      return { seqWentBackwards: true, gapSince: null };
    }

    if (latestSeq > state.maxSeenSeq) {
      return { seqWentBackwards: false, gapSince: state.maxSeenSeq };
    }

    return { seqWentBackwards: false, gapSince: null };
  },

  ingestSummary: (summary) => {
    const state = get();
    set({ summary });
    if (state.matchId && state.match) {
      saveLastScorecard(state.matchId, state.match, state.balls, summary, state.lastUpdatedAt ?? Date.now());
    }
  },
  ingestLeaderboard: (rows) => set({ leaderboard: rows }),
  ingestOverScored: (msg) => set({ lastScoredOver: msg }),
  setConnectionState: (connectionState) => set({ connectionState }),
  setSlowWake: (slowWake) => set({ slowWake }),
  setError: (error) => set({ error, isLoading: false }),
  recordBackfill: (addedCount) =>
    set((s) => ({ backfillCount: s.backfillCount + addedCount })),
  recordReconnectMs: (lastReconnectMs) => set({ lastReconnectMs }),
}));
