import type { BallView, WicketType } from '../types/match';

export type EffectKind =
  | 'wicket'
  | 'six'
  | 'four'
  | 'over_end'
  | 'prediction_win'
  | 'cheer';

export type EffectSource = 'live' | 'bootstrap' | 'backfill' | 'replay' | 'dev';

export interface EffectPayload {
  batter?: string;
  bowler?: string;
  dismissed?: string;
  wicketType?: WicketType | null;
  overNumber?: number;
  innings?: number;
  overRuns?: number;
  overWickets?: number;
  points?: number;
}

export interface ActiveEffect {
  id: number;
  kind: EffectKind;
  seq: number | null;
  source: EffectSource;
  priority: number;
  durationMs: number;
  startedAt: number;
  payload: EffectPayload;
}

export const EFFECT_DURATIONS_MS: Record<EffectKind, number> = {
  four: 700,
  six: 1100,
  wicket: 1400,
  over_end: 1800,
  prediction_win: 1600,
  cheer: 650,
};

export const EFFECT_PRIORITY: Record<EffectKind, number> = {
  wicket: 3,
  six: 2,
  four: 1,
  over_end: 0,
  prediction_win: 2,
  cheer: 0,
};

export const RECONNECT_REPLAY_SUPPRESS_MS = 600;
const MAX_SEEN_SEQS = 250;

export interface OverEndSummaryInput {
  overRuns: number;
  overWickets: number;
}

/**
 * Classifies a delivery into at most one visual effect.
 * Priority: wicket > six > four > over_end.
 */
export function classifyBallEffect(
  ball: BallView,
  overSummary?: OverEndSummaryInput
): { kind: EffectKind; priority: number; durationMs: number; payload: EffectPayload } | null {
  if (ball.wicket) {
    return {
      kind: 'wicket',
      priority: EFFECT_PRIORITY.wicket,
      durationMs: EFFECT_DURATIONS_MS.wicket,
      payload: {
        batter: ball.batter,
        bowler: ball.bowler,
        dismissed: ball.dismissed ?? ball.batter,
        wicketType: ball.wicketType,
        overNumber: ball.over,
        innings: ball.innings,
      },
    };
  }
  if (ball.runsBat === 6) {
    return {
      kind: 'six',
      priority: EFFECT_PRIORITY.six,
      durationMs: EFFECT_DURATIONS_MS.six,
      payload: {
        batter: ball.batter,
        bowler: ball.bowler,
        overNumber: ball.over,
        innings: ball.innings,
      },
    };
  }
  if (ball.runsBat === 4) {
    return {
      kind: 'four',
      priority: EFFECT_PRIORITY.four,
      durationMs: EFFECT_DURATIONS_MS.four,
      payload: {
        batter: ball.batter,
        bowler: ball.bowler,
        overNumber: ball.over,
        innings: ball.innings,
      },
    };
  }
  if (ball.legal && ball.ballInOver === 6 && overSummary) {
    return {
      kind: 'over_end',
      priority: EFFECT_PRIORITY.over_end,
      durationMs: EFFECT_DURATIONS_MS.over_end,
      payload: {
        overNumber: ball.over,
        innings: ball.innings,
        bowler: ball.bowler,
        overRuns: overSummary.overRuns,
        overWickets: overSummary.overWickets,
      },
    };
  }
  return null;
}

export function getEffectAnnouncement(effect: ActiveEffect): string {
  switch (effect.kind) {
    case 'four':
      return `Four! ${effect.payload.batter ?? 'Batter'} hits a boundary.`;
    case 'six':
      return `Six! ${effect.payload.batter ?? 'Batter'} clears the rope.`;
    case 'wicket': {
      const who = effect.payload.dismissed ?? effect.payload.batter ?? 'Batter';
      const how = effect.payload.wicketType
        ? effect.payload.wicketType.replace('_', ' ').toLowerCase()
        : 'out';
      return `Wicket! ${who} is ${how}.`;
    }
    case 'over_end':
      return `Over ${effect.payload.overNumber ?? ''} complete: ${effect.payload.overRuns ?? 0} runs.`;
    case 'prediction_win':
      return `Prediction won! Plus ${effect.payload.points ?? 10} points.`;
    case 'cheer':
      return '';
  }
}

export interface EffectControllerDecision {
  action: 'play' | 'cut' | 'ignore';
  effect: ActiveEffect | null;
  reason: string;
}

/**
 * Single authority deciding which motion effect plays, when it cuts a running
 * effect, and when deliveries must stay silent (bootstrap, backfill, replay,
 * hidden tab, duplicate seq).
 */
export class EffectController {
  private nextId = 1;
  private active: ActiveEffect | null = null;
  private seenSeqs = new Set<number>();
  private seenOrder: number[] = [];

  reset(): void {
    this.active = null;
    this.seenSeqs.clear();
    this.seenOrder = [];
  }

  getActive(): ActiveEffect | null {
    return this.active;
  }

  markCleared(id: number): void {
    if (this.active?.id === id) {
      this.active = null;
    }
  }

  /**
   * Decides what to do when a ball arrives.
   * Always cuts/shortens any running effect on a new live ball so animations
   * never queue up behind tickMs=2000 live play.
   */
  handleBall(
    ball: BallView,
    source: EffectSource,
    options: {
      isDocumentVisible: boolean;
      nowMs: number;
      overSummary?: OverEndSummaryInput;
    }
  ): EffectControllerDecision {
    // Track seen seqs for non-live sources too so they can never replay later
    if (source !== 'dev') {
      if (this.seenSeqs.has(ball.seq)) {
        return { action: 'ignore', effect: null, reason: 'duplicate_seq' };
      }
      this.rememberSeq(ball.seq);
    }

    if (source === 'bootstrap' || source === 'backfill' || source === 'replay') {
      return { action: 'ignore', effect: null, reason: `suppressed_${source}` };
    }

    if (source === 'live' && !options.isDocumentVisible) {
      return { action: 'ignore', effect: null, reason: 'tab_hidden' };
    }

    const classified = classifyBallEffect(ball, options.overSummary);
    if (!classified) {
      if (this.active) {
        this.active = null;
        return { action: 'cut', effect: null, reason: 'new_ball_cuts_running' };
      }
      return { action: 'ignore', effect: null, reason: 'no_effect_for_ball' };
    }

    const effect: ActiveEffect = {
      id: this.nextId++,
      kind: classified.kind,
      seq: source === 'dev' ? null : ball.seq,
      source,
      priority: classified.priority,
      durationMs: classified.durationMs,
      startedAt: options.nowMs,
      payload: classified.payload,
    };
    this.active = effect;
    return { action: 'play', effect, reason: 'live_ball_effect' };
  }

  /**
   * Triggers a non-ball effect (prediction_win, cheer, or dev preview).
   * Respects priority if a higher-priority live ball effect is mid-flight.
   */
  triggerDirect(
    kind: EffectKind,
    source: EffectSource,
    payload: EffectPayload,
    nowMs: number
  ): EffectControllerDecision {
    const priority = EFFECT_PRIORITY[kind];
    if (
      source !== 'dev' &&
      this.active &&
      nowMs - this.active.startedAt < this.active.durationMs &&
      this.active.priority > priority
    ) {
      return { action: 'ignore', effect: null, reason: 'higher_priority_active' };
    }

    const effect: ActiveEffect = {
      id: this.nextId++,
      kind,
      seq: null,
      source,
      priority,
      durationMs: EFFECT_DURATIONS_MS[kind],
      startedAt: nowMs,
      payload,
    };
    this.active = effect;
    return { action: 'play', effect, reason: 'direct_trigger' };
  }

  private rememberSeq(seq: number): void {
    this.seenSeqs.add(seq);
    this.seenOrder.push(seq);
    if (this.seenOrder.length > MAX_SEEN_SEQS) {
      const oldest = this.seenOrder.shift();
      if (oldest !== undefined) {
        this.seenSeqs.delete(oldest);
      }
    }
  }
}

export const matchEffectController = new EffectController();
