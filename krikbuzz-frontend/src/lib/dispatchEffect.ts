import {
  getEffectAnnouncement,
  matchEffectController,
  type ActiveEffect,
  type EffectKind,
  type EffectPayload,
  type EffectSource,
} from './effectController';
import { playEffectSound, triggerEffectVibration } from './audioHaptics';
import { useMotionStore } from '../stores/useMotionStore';

export function applyEffectDecision(
  action: 'play' | 'cut' | 'ignore',
  effect: ActiveEffect | null
): void {
  const motion = useMotionStore.getState();

  if (action === 'cut') {
    motion.setActiveEffect(null);
    return;
  }

  if (action !== 'play' || !effect) return;

  motion.setActiveEffect(effect);

  if (effect.kind === 'wicket') {
    motion.triggerScoreboardShake();
  }

  const announce = getEffectAnnouncement(effect);
  if (announce) {
    motion.setAnnouncement(announce);
  }

  if (motion.soundEnabled) {
    playEffectSound(effect.kind);
  }
  if (motion.vibrationEnabled) {
    triggerEffectVibration(effect.kind);
  }
}

export function triggerDirectMatchEffect(
  kind: EffectKind,
  source: EffectSource,
  payload: EffectPayload = {}
): void {
  const decision = matchEffectController.triggerDirect(kind, source, payload, Date.now());
  applyEffectDecision(decision.action, decision.effect);
}

export function clearMatchEffect(id: number): void {
  matchEffectController.markCleared(id);
  const motion = useMotionStore.getState();
  if (motion.activeEffect?.id === id) {
    motion.setActiveEffect(null);
  }
}
