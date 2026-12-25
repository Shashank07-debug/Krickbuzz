import { create } from 'zustand';
import type { BallView, BucketLabel } from '../types/match';
import type { OverScoredMessage } from '../types/live';
import {
  trySettleFromBalls,
  trySettleWithOverScored,
  type LocalPick,
} from '../lib/predictionLogic';

const PICKS_KEY = 'krikbuzz:localPicks';
const MAX_STORED_PICKS = 40;

function readPicks(): LocalPick[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PICKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LocalPick[]) : [];
  } catch {
    return [];
  }
}

function writePicks(picks: LocalPick[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PICKS_KEY, JSON.stringify(picks.slice(0, MAX_STORED_PICKS)));
  } catch {
    // ignore storage errors
  }
}

export interface PredictionStoreState {
  picks: LocalPick[];

  addPick: (input: {
    userId: number;
    matchId: string;
    innings: number;
    over: number;
    bucket: BucketLabel;
    submittedAfterSeq: number;
  }) => LocalPick;
  settleFromOverScored: (msg: OverScoredMessage, currentMaxSeq: number) => LocalPick[];
  settleFromBalls: (matchId: string, ballsAsc: BallView[]) => LocalPick[];
  clearForUser: (userId: number) => void;
}

export const usePredictionStore = create<PredictionStoreState>((set, get) => ({
  picks: readPicks(),

  addPick: (input) => {
    const pick: LocalPick = {
      id: `${input.userId}-${input.matchId}-${input.innings}-${input.over}-${input.submittedAfterSeq}`,
      userId: input.userId,
      matchId: input.matchId,
      innings: input.innings,
      over: input.over,
      bucket: input.bucket,
      submittedAfterSeq: input.submittedAfterSeq,
      submittedAt: Date.now(),
      status: 'open',
    };
    const next = [pick, ...get().picks.filter((p) => p.id !== pick.id)].slice(0, MAX_STORED_PICKS);
    writePicks(next);
    set({ picks: next });
    return pick;
  },

  settleFromOverScored: (msg, currentMaxSeq) => {
    const settledNow: LocalPick[] = [];
    let changed = false;
    const next = get().picks.map((pick) => {
      const updated = trySettleWithOverScored(pick, msg, currentMaxSeq);
      if (!updated) return pick;
      changed = true;
      settledNow.push(updated);
      return updated;
    });
    if (changed) {
      writePicks(next);
      set({ picks: next });
    }
    return settledNow;
  },

  settleFromBalls: (matchId, ballsAsc) => {
    const settledNow: LocalPick[] = [];
    let changed = false;
    const next = get().picks.map((pick) => {
      if (pick.matchId !== matchId) return pick;
      const updated = trySettleFromBalls(pick, ballsAsc);
      if (!updated) return pick;
      changed = true;
      if (updated.status === 'settled') {
        settledNow.push(updated);
      }
      return updated;
    });
    if (changed) {
      writePicks(next);
      set({ picks: next });
    }
    return settledNow;
  },

  clearForUser: (userId) => {
    const next = get().picks.filter((p) => p.userId !== userId);
    writePicks(next);
    set({ picks: next });
  },
}));
