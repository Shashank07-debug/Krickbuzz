import type { BallView, MatchSummary, MatchView } from '../types/match';
import { parseWsMessage } from '../types/live';
import {
  fetchBallsSince as defaultFetchBallsSince,
  fetchMatch as defaultFetchMatch,
  fetchSummary as defaultFetchSummary,
} from './api';
import { buildWsUrl } from './env';
import {
  PAUSE_STALE_MS,
  SLOW_WAKE_MS,
  computeBackoffMs,
  getBootstrapSince,
} from './ballStoreLogic';
import {
  RECONNECT_REPLAY_SUPPRESS_MS,
  matchEffectController,
  type EffectController,
} from './effectController';
import { applyEffectDecision, triggerDirectMatchEffect } from './dispatchEffect';
import { ballRunsTotal } from './ballFormat';
import { useMatchStore, type MatchStoreState } from '../stores/useMatchStore';
import { useMotionStore } from '../stores/useMotionStore';
import { useChatStore } from '../stores/useChatStore';
import { useFavouriteStore } from '../stores/useFavouriteStore';
import { usePredictionStore } from '../stores/usePredictionStore';
import { readLastScorecard } from './scorecardCache';

export interface WebSocketLike {
  readonly readyState: number;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent<string>) => void) | null;
  onerror: ((event: Event) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  close(code?: number, reason?: string): void;
}

export const WS_CONNECTING = 0;
export const WS_OPEN = 1;

export interface LiveMatchClientDeps {
  fetchMatch?: (matchId: string, signal?: AbortSignal) => Promise<MatchView>;
  fetchBallsSince?: (matchId: string, since: number, signal?: AbortSignal) => Promise<BallView[]>;
  fetchSummary?: (matchId: string, signal?: AbortSignal) => Promise<MatchSummary | null>;
  createWebSocket?: (url: string) => WebSocketLike;
  getStore?: () => MatchStoreState;
  effectController?: EffectController;
  now?: () => number;
  random?: () => number;
  isOnline?: () => boolean;
  isDocumentVisible?: () => boolean;
}

export class LiveMatchClient {
  private readonly fetchMatchFn: (matchId: string, signal?: AbortSignal) => Promise<MatchView>;
  private readonly fetchBallsSinceFn: (
    matchId: string,
    since: number,
    signal?: AbortSignal
  ) => Promise<BallView[]>;
  private readonly fetchSummaryFn: (
    matchId: string,
    signal?: AbortSignal
  ) => Promise<MatchSummary | null>;
  private readonly createWsFn: (url: string) => WebSocketLike;
  private readonly getStore: () => MatchStoreState;
  private readonly effectController: EffectController;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly isOnline: () => boolean;
  private readonly isDocumentVisible: () => boolean;

  private matchId: string | null = null;
  private ws: WebSocketLike | null = null;
  private stopped = true;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private slowWakeTimer: ReturnType<typeof setTimeout> | null = null;
  private staleCheckTimer: ReturnType<typeof setInterval> | null = null;
  private abortController: AbortController | null = null;
  private backfillInFlight = false;
  private pendingBackfillSince: number | null = null;
  private metaRefetchInFlight = false;
  private lastPauseCheckSeq = -1;
  private lastPauseCheckAt = 0;
  private reconnectStartedAt: number | null = null;
  private restarting = false;
  private lastBootstrapGeneration = 0;
  private hasConnectedOnce = false;
  private reconnectSuppressUntilMs = 0;

  private readonly onOnlineBound = () => this.handleOnline();
  private readonly onOfflineBound = () => this.handleOffline();
  private readonly onVisibilityBound = () => this.handleVisibilityChange();

  constructor(deps: LiveMatchClientDeps = {}) {
    this.fetchMatchFn = deps.fetchMatch ?? defaultFetchMatch;
    this.fetchBallsSinceFn = deps.fetchBallsSince ?? defaultFetchBallsSince;
    this.fetchSummaryFn = deps.fetchSummary ?? defaultFetchSummary;
    this.createWsFn = deps.createWebSocket ?? ((url) => new WebSocket(url));
    this.getStore = deps.getStore ?? (() => useMatchStore.getState());
    this.effectController = deps.effectController ?? matchEffectController;
    this.now = deps.now ?? (() => Date.now());
    this.random = deps.random ?? (() => Math.random());
    this.isOnline =
      deps.isOnline ??
      (() => (typeof navigator === 'undefined' ? true : navigator.onLine));
    this.isDocumentVisible =
      deps.isDocumentVisible ??
      (() => (typeof document === 'undefined' ? true : document.visibilityState === 'visible'));
  }

  start(matchId: string): void {
    this.stop();
    this.matchId = matchId;
    this.stopped = false;
    this.reconnectAttempt = 0;
    this.lastPauseCheckSeq = -1;
    this.lastPauseCheckAt = 0;
    this.reconnectStartedAt = null;
    this.restarting = false;
    this.hasConnectedOnce = false;
    this.reconnectSuppressUntilMs = 0;

    this.effectController.reset();
    useMotionStore.getState().resetEffects();
    useChatStore.getState().resetForMatch(matchId);
    useFavouriteStore.getState().resetForMatch(matchId);
    this.getStore().resetForMatch(matchId);

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.onOnlineBound);
      window.addEventListener('offline', this.onOfflineBound);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityBound);
    }

    this.staleCheckTimer = setInterval(() => this.checkStalePause(), 1000);
    void this.bootstrap(false);
  }

  stop(): void {
    this.stopped = true;
    this.lastBootstrapGeneration++;
    this.clearReconnectTimer();
    this.clearSlowWakeTimer();
    if (this.staleCheckTimer !== null) {
      clearInterval(this.staleCheckTimer);
      this.staleCheckTimer = null;
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.closeSocket();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnlineBound);
      window.removeEventListener('offline', this.onOfflineBound);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityBound);
    }
    this.matchId = null;
    this.backfillInFlight = false;
    this.pendingBackfillSince = null;
    this.metaRefetchInFlight = false;
  }

  retry(): void {
    if (!this.matchId) return;
    this.stopped = false;
    this.reconnectAttempt = 0;
    this.clearReconnectTimer();
    void this.bootstrap(false);
  }

  refreshMatch(): void {
    void this.refetchMatchMeta();
  }

  private async bootstrap(isRestart: boolean): Promise<void> {
    const matchId = this.matchId;
    if (!matchId || this.stopped) return;

    const generation = ++this.lastBootstrapGeneration;
    if (this.abortController) {
      this.abortController.abort();
    }
    const controller = new AbortController();
    this.abortController = controller;

    if (isRestart) {
      this.effectController.reset();
      useMotionStore.getState().resetEffects();
      this.getStore().clearStaleForRestart(matchId);
    }

    if (!this.isOnline()) {
      const cached = readLastScorecard(matchId);
      if (cached) {
        this.getStore().applyCachedSnapshot(cached);
        this.getStore().setError(null);
      } else {
        this.getStore().setConnectionState('offline');
        this.getStore().setError('You appear to be offline. Waiting for network connection.');
      }
      return;
    }

    this.getStore().setConnectionState('connecting');
    this.getStore().setError(null);
    this.clearSlowWakeTimer();
    this.slowWakeTimer = setTimeout(() => {
      if (!this.stopped && this.lastBootstrapGeneration === generation) {
        this.getStore().setSlowWake(true);
      }
    }, SLOW_WAKE_MS);

    try {
      const match = await this.fetchMatchFn(matchId, controller.signal);
      if (this.stopped || this.lastBootstrapGeneration !== generation) return;

      const bootstrapSince = getBootstrapSince(match.lastSeq);
      const [restBalls, summary] = await Promise.all([
        this.fetchBallsSinceFn(matchId, bootstrapSince, controller.signal),
        this.fetchSummaryFn(matchId, controller.signal).catch(() => null),
      ]);
      if (this.stopped || this.lastBootstrapGeneration !== generation) return;

      this.clearSlowWakeTimer();
      // Mark all bootstrap balls as seen so they never trigger effects
      for (const b of restBalls) {
        this.effectController.handleBall(b, 'bootstrap', {
          isDocumentVisible: this.isDocumentVisible(),
          nowMs: this.now(),
        });
      }
      const { highestLoadedSeq } = this.getStore().applyBootstrap(
        match,
        restBalls,
        summary,
        this.now()
      );
      usePredictionStore.getState().settleFromBalls(matchId, this.getStore().balls);
      this.restarting = false;

      // Connect WS using highest loaded seq (or match.lastSeq if none loaded)
      const wsSince = restBalls.length > 0 ? highestLoadedSeq : match.lastSeq;
      this.openSocket(wsSince);
    } catch (err) {
      this.clearSlowWakeTimer();
      if (controller.signal.aborted || this.stopped || this.lastBootstrapGeneration !== generation) {
        return;
      }
      if (!this.isOnline()) {
        const cached = readLastScorecard(matchId);
        if (cached && !this.getStore().match) {
          this.getStore().applyCachedSnapshot(cached);
          this.getStore().setError(null);
          return;
        }
        this.getStore().setConnectionState('offline');
      } else {
        const cached = readLastScorecard(matchId);
        if (cached && !this.getStore().match) {
          this.getStore().applyCachedSnapshot(cached);
        }
        this.getStore().setConnectionState('reconnecting');
      }
      const message =
        err instanceof Error ? err.message : 'Could not load the match right now.';
      this.getStore().setError(message);
      this.scheduleReconnect(true);
    }
  }

  private openSocket(since: number): void {
    const matchId = this.matchId;
    if (!matchId || this.stopped) return;
    if (!this.isOnline()) {
      this.getStore().setConnectionState('offline');
      return;
    }

    this.closeSocket();
    const url = buildWsUrl(matchId, since);
    const socket = this.createWsFn(url);
    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket || this.stopped) return;
      if (this.hasConnectedOnce) {
        // Suppress effects for catch-up balls replayed immediately after reconnect
        this.reconnectSuppressUntilMs = this.now() + RECONNECT_REPLAY_SUPPRESS_MS;
      }
      this.hasConnectedOnce = true;
      if (this.reconnectStartedAt !== null) {
        this.getStore().recordReconnectMs(this.now() - this.reconnectStartedAt);
        this.reconnectStartedAt = null;
      }
      this.reconnectAttempt = 0;
      this.getStore().setConnectionState('live');
      this.getStore().setSlowWake(false);
    };

    socket.onmessage = (event) => {
      if (this.ws !== socket || this.stopped) return;
      if (typeof event.data !== 'string') return;
      this.handleRawMessage(event.data);
    };

    socket.onerror = () => {
      // onclose handles reconnection deterministically
    };

    socket.onclose = () => {
      if (this.ws !== socket || this.stopped) return;
      this.ws = null;
      if (!this.isOnline()) {
        this.getStore().setConnectionState('offline');
        return;
      }
      if (this.reconnectStartedAt === null) {
        this.reconnectStartedAt = this.now();
      }
      this.getStore().setConnectionState('reconnecting');
      this.scheduleReconnect(false);
    };
  }

  private handleRawMessage(raw: string): void {
    const msg = parseWsMessage(raw);
    if (!msg) return;

    const store = this.getStore();
    switch (msg.type) {
      case 'ball': {
        const nowMs = this.now();
        const res = store.ingestBall(msg, nowMs);
        if (res.seqWentBackwards) {
          this.triggerRestart();
          return;
        }
        if (res.accepted) {
          const source =
            nowMs < this.reconnectSuppressUntilMs ? 'replay' : 'live';
          let overSummary: { overRuns: number; overWickets: number } | undefined;
          if (msg.legal && msg.ballInOver === 6) {
            const sameOver = this.getStore().balls.filter(
              (b) => b.innings === msg.innings && b.over === msg.over
            );
            overSummary = {
              overRuns: sameOver.reduce((acc, b) => acc + ballRunsTotal(b), 0),
              overWickets: sameOver.reduce((acc, b) => acc + (b.wicket ? 1 : 0), 0),
            };
          }
          if (source === 'live' && this.isDocumentVisible()) {
            useMotionStore.getState().setLastLiveSlotSeq(msg.seq);
          }
          const decision = this.effectController.handleBall(msg, source, {
            isDocumentVisible: this.isDocumentVisible(),
            nowMs,
            ...(overSummary ? { overSummary } : {}),
          });
          applyEffectDecision(decision.action, decision.effect);
        }
        if (res.gapSince !== null) {
          void this.runBackfill(res.gapSince);
        }
        if (res.overChanged || res.inningsChanged || res.loopReset) {
          if (this.matchId) {
            usePredictionStore.getState().settleFromBalls(this.matchId, this.getStore().balls);
          }
          void this.refetchMatchMeta();
        }
        break;
      }
      case 'commentary': {
        store.ingestCommentary(msg.ballSeq, msg.text);
        break;
      }
      case 'heartbeat': {
        if (msg.matchId && this.matchId && msg.matchId !== this.matchId) return;
        const res = store.ingestHeartbeat(msg.latestSeq, this.now());
        if (res.seqWentBackwards) {
          this.triggerRestart();
          return;
        }
        if (res.gapSince !== null) {
          void this.runBackfill(res.gapSince);
        }
        break;
      }
      case 'summary': {
        store.ingestSummary(msg);
        break;
      }
      case 'leaderboard': {
        if (msg.matchId && this.matchId && msg.matchId !== this.matchId) return;
        store.ingestLeaderboard(msg.rows);
        break;
      }
      case 'favourites': {
        if (msg.matchId && this.matchId && msg.matchId !== this.matchId) return;
        useFavouriteStore.getState().ingestLiveFavourites(msg.matchId, msg.rows);
        break;
      }
      case 'over_scored': {
        if (msg.matchId && this.matchId && msg.matchId !== this.matchId) return;
        store.ingestOverScored(msg);
        const settled = usePredictionStore
          .getState()
          .settleFromOverScored(msg, store.maxSeenSeq);
        const bestWin = settled.reduce((max, p) => Math.max(max, p.points ?? 0), 0);
        if (bestWin > 0 && this.isDocumentVisible()) {
          triggerDirectMatchEffect('prediction_win', 'live', { points: bestWin });
        }
        break;
      }
      case 'chat': {
        useChatStore.getState().ingestLiveMessage(msg);
        break;
      }
    }
  }

  private async runBackfill(since: number): Promise<void> {
    const matchId = this.matchId;
    if (!matchId || this.stopped || !this.isOnline()) return;

    if (this.backfillInFlight) {
      this.pendingBackfillSince =
        this.pendingBackfillSince === null
          ? since
          : Math.min(this.pendingBackfillSince, since);
      return;
    }

    this.backfillInFlight = true;
    try {
      const balls = await this.fetchBallsSinceFn(matchId, since, this.abortController?.signal);
      if (this.stopped || this.matchId !== matchId) return;
      for (const b of balls) {
        this.effectController.handleBall(b, 'backfill', {
          isDocumentVisible: this.isDocumentVisible(),
          nowMs: this.now(),
        });
      }
      const { added } = this.getStore().ingestBallsBatch(balls, this.now());
      usePredictionStore.getState().settleFromBalls(matchId, this.getStore().balls);
      if (added > 0) {
        this.getStore().recordBackfill(added);
      }
    } catch {
      // Next heartbeat or reconnect will retry backfill
    } finally {
      this.backfillInFlight = false;
      const nextSince = this.pendingBackfillSince;
      this.pendingBackfillSince = null;
      if (nextSince !== null && !this.stopped) {
        void this.runBackfill(nextSince);
      }
    }
  }

  private async refetchMatchMeta(): Promise<void> {
    const matchId = this.matchId;
    if (!matchId || this.stopped || this.metaRefetchInFlight || !this.isOnline()) return;

    this.metaRefetchInFlight = true;
    try {
      const match = await this.fetchMatchFn(matchId, this.abortController?.signal);
      if (this.stopped || this.matchId !== matchId) return;

      const store = this.getStore();
      if (store.maxSeenSeq > 0 && match.lastSeq < store.maxSeenSeq) {
        this.triggerRestart();
        return;
      }
      store.setMatchMeta(match, this.now());
    } catch {
      // Non-fatal metadata refresh failure
    } finally {
      this.metaRefetchInFlight = false;
    }
  }

  private checkStalePause(): void {
    if (this.stopped || !this.matchId) return;
    const store = this.getStore();
    if (store.connectionState !== 'live' || store.isLoading) return;
    if (store.lastSeqChangedAt === null || store.lastHeartbeatAt === null) return;

    const nowMs = this.now();
    const staleFor = nowMs - store.lastSeqChangedAt;
    const heartbeatRecent = nowMs - store.lastHeartbeatAt < PAUSE_STALE_MS;
    if (!heartbeatRecent || staleFor < PAUSE_STALE_MS) return;

    const alreadyCheckedThisWindow =
      this.lastPauseCheckSeq === store.maxSeenSeq &&
      nowMs - this.lastPauseCheckAt < PAUSE_STALE_MS;
    if (alreadyCheckedThisWindow) return;

    this.lastPauseCheckSeq = store.maxSeenSeq;
    this.lastPauseCheckAt = nowMs;
    void this.refetchMatchMeta();
  }

  private triggerRestart(): void {
    if (this.restarting || this.stopped) return;
    this.restarting = true;
    this.clearReconnectTimer();
    this.closeSocket();
    void this.bootstrap(true);
  }

  private scheduleReconnect(needsBootstrap: boolean): void {
    if (this.stopped || this.reconnectTimer !== null) return;
    const delay = computeBackoffMs(this.reconnectAttempt, this.random);
    this.reconnectAttempt++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.stopped || !this.isOnline()) return;
      if (needsBootstrap || !this.getStore().match) {
        void this.bootstrap(false);
      } else {
        const since = this.getStore().maxSeenSeq || this.getStore().match?.lastSeq || 0;
        this.openSocket(since);
      }
    }, delay);
  }

  private handleOnline(): void {
    if (this.stopped) return;
    this.reconnectAttempt = 0;
    this.clearReconnectTimer();
    if (!this.getStore().match) {
      void this.bootstrap(false);
      return;
    }
    if (!this.ws || (this.ws.readyState !== WS_OPEN && this.ws.readyState !== WS_CONNECTING)) {
      this.getStore().setConnectionState('reconnecting');
      const since = this.getStore().maxSeenSeq || this.getStore().match?.lastSeq || 0;
      this.openSocket(since);
    }
  }

  private handleOffline(): void {
    if (this.stopped) return;
    this.clearReconnectTimer();
    this.closeSocket();
    if (this.reconnectStartedAt === null) {
      this.reconnectStartedAt = this.now();
    }
    this.getStore().setConnectionState('offline');
  }

  private handleVisibilityChange(): void {
    if (this.stopped || !this.isDocumentVisible() || !this.isOnline()) return;
    if (!this.ws || (this.ws.readyState !== WS_OPEN && this.ws.readyState !== WS_CONNECTING)) {
      this.reconnectAttempt = 0;
      this.clearReconnectTimer();
      this.getStore().setConnectionState('reconnecting');
      if (!this.getStore().match) {
        void this.bootstrap(false);
      } else {
        const since = this.getStore().maxSeenSeq || this.getStore().match?.lastSeq || 0;
        this.openSocket(since);
      }
    } else {
      // Tab became visible again — quietly refresh match status & nextPredictableOver
      void this.refetchMatchMeta();
    }
  }

  private closeSocket(): void {
    if (!this.ws) return;
    const old = this.ws;
    this.ws = null;
    old.onopen = null;
    old.onmessage = null;
    old.onerror = null;
    old.onclose = null;
    try {
      old.close(1000, 'client_reset');
    } catch {
      // already closed
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearSlowWakeTimer(): void {
    if (this.slowWakeTimer !== null) {
      clearTimeout(this.slowWakeTimer);
      this.slowWakeTimer = null;
    }
  }
}
