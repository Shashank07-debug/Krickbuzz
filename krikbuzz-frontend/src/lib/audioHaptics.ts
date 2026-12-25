import type { EffectKind } from './effectController';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function playEffectSound(kind: EffectKind): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime;

  try {
    if (kind === 'four') {
      playTone(ctx, 523.25, now, 0.16, 0.08, 'triangle');
      playTone(ctx, 659.25, now + 0.08, 0.22, 0.08, 'triangle');
    } else if (kind === 'six') {
      playTone(ctx, 523.25, now, 0.14, 0.09, 'triangle');
      playTone(ctx, 659.25, now + 0.08, 0.16, 0.09, 'triangle');
      playTone(ctx, 1046.5, now + 0.16, 0.28, 0.08, 'sine');
    } else if (kind === 'wicket') {
      // Filtered wood clatter + low thud
      playNoiseBurst(ctx, now, 0.07, 1800, 0.14);
      playNoiseBurst(ctx, now + 0.06, 0.09, 1200, 0.11);
      playTone(ctx, 110, now, 0.26, 0.12, 'sawtooth', 52);
    } else if (kind === 'prediction_win') {
      playTone(ctx, 523.25, now, 0.12, 0.07, 'sine');
      playTone(ctx, 659.25, now + 0.09, 0.12, 0.07, 'sine');
      playTone(ctx, 783.99, now + 0.18, 0.14, 0.07, 'sine');
      playTone(ctx, 1046.5, now + 0.27, 0.22, 0.07, 'sine');
    } else if (kind === 'cheer') {
      playNoiseBurst(ctx, now, 0.28, 900, 0.04);
    }
  } catch {
    // WebAudio errors must never interrupt live playback
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  start: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType,
  endFreq?: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playNoiseBurst(
  ctx: AudioContext,
  start: number,
  duration: number,
  centerFreq: number,
  gainPeak: number
): void {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(centerFreq, start);
  filter.Q.setValueAtTime(1.8, start);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainPeak, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(start);
  source.stop(start + duration + 0.02);
}

const VIBRATE_PATTERNS: Partial<Record<EffectKind, number | number[]>> = {
  four: 40,
  six: [50, 30, 80],
  wicket: [80, 40, 120],
  prediction_win: [30, 20, 30, 20, 60],
  cheer: 25,
};

export function triggerEffectVibration(kind: EffectKind): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  const pattern = VIBRATE_PATTERNS[kind];
  if (!pattern) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore unsupported device errors
  }
}
