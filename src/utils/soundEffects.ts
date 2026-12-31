export type SoundEffectKind = 'tap' | 'flip' | 'correct' | 'wrong' | 'complete';

const SFX_PREF_KEY = 'iguta_sfx_enabled_v1';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isSoundEffectsEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(SFX_PREF_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setSoundEffectsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SFX_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage restriction
  }
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'triangle',
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playSoundEffect(kind: SoundEffectKind): void {
  if (!isSoundEffectsEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (kind) {
      case 'tap':
        scheduleTone(ctx, 520, 0, 0.06, 0.05, 'sine');
        break;
      case 'flip':
        scheduleTone(ctx, 440, 0, 0.05, 0.05, 'triangle');
        scheduleTone(ctx, 587.33, 0.035, 0.07, 0.045, 'triangle');
        break;
      case 'correct':
        scheduleTone(ctx, 523.25, 0, 0.11, 0.08, 'triangle');
        scheduleTone(ctx, 659.25, 0.07, 0.16, 0.09, 'triangle');
        break;
      case 'wrong':
        scheduleTone(ctx, 240, 0, 0.12, 0.08, 'sawtooth');
        scheduleTone(ctx, 185, 0.09, 0.18, 0.07, 'sawtooth');
        break;
      case 'complete':
        scheduleTone(ctx, 523.25, 0, 0.11, 0.08, 'triangle');
        scheduleTone(ctx, 659.25, 0.08, 0.11, 0.08, 'triangle');
        scheduleTone(ctx, 783.99, 0.16, 0.12, 0.085, 'triangle');
        scheduleTone(ctx, 1046.5, 0.24, 0.28, 0.095, 'triangle');
        break;
    }
  } catch {
    // Ignore restricted Web Audio errors
  }
}
