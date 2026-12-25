import { create } from 'zustand';
import type { ActiveEffect } from '../lib/effectController';

const SOUND_KEY = 'krikbuzz:soundEnabled';
const VIBRATION_KEY = 'krikbuzz:vibrationEnabled';

function readBoolPref(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeBoolPref(key: string, value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export interface MotionStoreState {
  activeEffect: ActiveEffect | null;
  lastLiveSlotSeq: number | null;
  scoreboardShakeTick: number;
  scorePulseTick: number;
  announcement: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  cheerCountLocal: number;

  setActiveEffect: (effect: ActiveEffect | null) => void;
  setLastLiveSlotSeq: (seq: number | null) => void;
  triggerScoreboardShake: () => void;
  triggerScorePulse: () => void;
  setAnnouncement: (text: string) => void;
  toggleSound: () => void;
  toggleVibration: () => void;
  incrementLocalCheer: () => void;
  resetEffects: () => void;
}

export const useMotionStore = create<MotionStoreState>((set) => ({
  activeEffect: null,
  lastLiveSlotSeq: null,
  scoreboardShakeTick: 0,
  scorePulseTick: 0,
  announcement: '',
  soundEnabled: readBoolPref(SOUND_KEY),
  vibrationEnabled: readBoolPref(VIBRATION_KEY),
  cheerCountLocal: 0,

  setActiveEffect: (activeEffect) => set({ activeEffect }),
  setLastLiveSlotSeq: (lastLiveSlotSeq) => set({ lastLiveSlotSeq }),
  triggerScoreboardShake: () =>
    set((s) => ({ scoreboardShakeTick: s.scoreboardShakeTick + 1 })),
  triggerScorePulse: () =>
    set((s) => ({ scorePulseTick: s.scorePulseTick + 1 })),
  setAnnouncement: (announcement) => set({ announcement }),
  toggleSound: () =>
    set((s) => {
      const next = !s.soundEnabled;
      writeBoolPref(SOUND_KEY, next);
      return { soundEnabled: next };
    }),
  toggleVibration: () =>
    set((s) => {
      const next = !s.vibrationEnabled;
      writeBoolPref(VIBRATION_KEY, next);
      return { vibrationEnabled: next };
    }),
  incrementLocalCheer: () =>
    set((s) => ({ cheerCountLocal: s.cheerCountLocal + 1 })),
  resetEffects: () =>
    set({
      activeEffect: null,
      lastLiveSlotSeq: null,
      announcement: '',
    }),
}));
