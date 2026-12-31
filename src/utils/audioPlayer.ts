import { Capacitor } from '@capacitor/core';
import type { IgutaWord } from '../data/anagutaDatabase';

export interface PlayResult {
  source: 'recorded' | 'tts' | 'native' | 'speech' | 'synth' | 'error';
  message?: string;
}

interface IgutaAudioPluginInterface {
  speak: (opts: { text: string; rate?: number }) => Promise<{ spoken?: boolean; reason?: string }>;
  stop: () => Promise<void>;
}

const TTS_CACHE_NAME = 'iguta-tts-audio-v1';
const clientAudioCache = new Map<string, string>();
let recordedClipsByTargetId = new Map<string, string>();
let activeAudio: HTMLAudioElement | null = null;

function isNativeApp(): boolean {
  try {
    return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function getNativeAudioPlugin(): IgutaAudioPluginInterface | null {
  if (!isNativeApp()) return null;
  const plugins = (Capacitor as unknown as { Plugins?: Record<string, unknown> }).Plugins;
  const plugin = plugins?.IgutaAudio as IgutaAudioPluginInterface | undefined;
  return plugin && typeof plugin.speak === 'function' ? plugin : null;
}

export function setRecordedVoiceClips(clips: Record<string, string>): void {
  const next = new Map<string, string>();
  for (const [targetId, dataUrl] of Object.entries(clips)) {
    if (targetId && dataUrl.startsWith('data:audio/')) {
      next.set(targetId, dataUrl);
    }
  }
  recordedClipsByTargetId = next;
}

export function hasRecordedVoiceClip(targetId: string, embeddedDataUrl?: string): boolean {
  return Boolean(embeddedDataUrl?.startsWith('data:audio/')) || recordedClipsByTargetId.has(targetId);
}

function buildPersistentCacheKey(cacheKey: string): string {
  return `/__offline_tts__/${encodeURIComponent(cacheKey)}`;
}

async function readPersistentAudio(cacheKey: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(TTS_CACHE_NAME);
    const match = await cache.match(buildPersistentCacheKey(cacheKey));
    if (!match) return null;
    const text = await match.text();
    return text.startsWith('data:audio/') ? text : null;
  } catch {
    return null;
  }
}

async function writePersistentAudio(cacheKey: string, dataUrl: string): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(TTS_CACHE_NAME);
    await cache.put(
      buildPersistentCacheKey(cacheKey),
      new Response(dataUrl, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      }),
    );
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

export async function getOfflineCachedAudioCount(): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return recordedClipsByTargetId.size;
  }
  try {
    const cache = await window.caches.open(TTS_CACHE_NAME);
    const keys = await cache.keys();
    return keys.length + recordedClipsByTargetId.size;
  } catch {
    return recordedClipsByTargetId.size;
  }
}

export async function clearOfflineAudioCache(): Promise<void> {
  clientAudioCache.clear();
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    await window.caches.delete(TTS_CACHE_NAME);
  } catch {
    // Ignore errors
  }
}

export interface OfflinePackProgress {
  completed: number;
  total: number;
  cachedAudioCount: number;
  speechFallbackCount: number;
}

export async function downloadOfflineAudioPack(
  words: Pick<IgutaWord, 'id' | 'iguta' | 'phonetic' | 'audioDataUrl'>[],
  onProgress: (progress: OfflinePackProgress) => void,
  signal?: AbortSignal,
): Promise<OfflinePackProgress> {
  const total = words.length;
  let completed = 0;
  let cachedAudioCount = 0;
  let speechFallbackCount = 0;
  let cursor = 0;
  const concurrency = 3;
  const native = isNativeApp();

  const worker = async () => {
    while (cursor < words.length) {
      if (signal?.aborted) return;
      const word = words[cursor++];
      if (!word) break;

      if (hasRecordedVoiceClip(word.id, word.audioDataUrl)) {
        cachedAudioCount += 1;
        completed += 1;
        onProgress({ completed, total, cachedAudioCount, speechFallbackCount });
        continue;
      }

      const cacheKey = `${word.id}::normal`;
      const existing = clientAudioCache.get(cacheKey) || (await readPersistentAudio(cacheKey));
      if (existing) {
        clientAudioCache.set(cacheKey, existing);
        cachedAudioCount += 1;
        completed += 1;
        onProgress({ completed, total, cachedAudioCount, speechFallbackCount });
        continue;
      }

      if (native || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        speechFallbackCount += 1;
        completed += 1;
        onProgress({ completed, total, cachedAudioCount, speechFallbackCount });
        continue;
      }

      try {
        const spokenText = word.phonetic.replace(/-/g, ' ');
        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: spokenText,
            word: word.iguta,
            slow: false,
          }),
          signal,
        });
        if (response.ok) {
          const data = (await response.json()) as {
            audioBase64?: string;
            mimeType?: string;
          };
          if (data.audioBase64) {
            const mime = data.mimeType || 'audio/wav';
            const dataUrl = `data:${mime};base64,${data.audioBase64}`;
            clientAudioCache.set(cacheKey, dataUrl);
            await writePersistentAudio(cacheKey, dataUrl);
            cachedAudioCount += 1;
          } else {
            speechFallbackCount += 1;
          }
        } else {
          speechFallbackCount += 1;
        }
      } catch {
        if (signal?.aborted) return;
        speechFallbackCount += 1;
      }

      completed += 1;
      onProgress({ completed, total, cachedAudioCount, speechFallbackCount });
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, words.length)) }, () => worker()),
  );

  return { completed, total, cachedAudioCount, speechFallbackCount };
}

function stopCurrentPlayback() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  const nativePlugin = getNativeAudioPlugin();
  if (nativePlugin && typeof nativePlugin.stop === 'function') {
    void nativePlugin.stop().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function playDataUrl(dataUrl: string, slow: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = new Audio(dataUrl);
    audio.playbackRate = slow ? 0.82 : 1.0;
    activeAudio = audio;
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      resolve();
    };
    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      reject(new Error('Audio playback failed'));
    };
    audio.play().catch((err) => {
      if (activeAudio === audio) activeAudio = null;
      reject(err);
    });
  });
}

function getVoicesWithWait(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve([]);
      return;
    }
    const immediate = window.speechSynthesis.getVoices();
    if (immediate.length > 0) {
      resolve(immediate);
      return;
    }
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', done);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', done);
    window.setTimeout(done, 250);
  });
}

async function playBrowserSpeech(text: string, slow: boolean): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    throw new Error('Device speech synthesis unavailable');
  }
  const voices = await getVoicesWithWait();
  if (voices.length === 0) {
    throw new Error('No system speech voices installed');
  }
  await new Promise<void>((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = slow ? 0.68 : 0.92;
    utterance.pitch = 1.0;
    const preferred =
      voices.find((v) => v.lang.toLowerCase().includes('en-ng')) ||
      voices.find((v) => v.lang.toLowerCase().includes('en-gb')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
      voices[0];
    if (preferred) {
      utterance.voice = preferred;
    }
    let finished = false;
    const timer = window.setTimeout(() => {
      if (!finished) {
        finished = true;
        resolve();
      }
    }, Math.max(1800, text.length * 140));
    utterance.onend = () => {
      if (!finished) {
        finished = true;
        window.clearTimeout(timer);
        resolve();
      }
    };
    utterance.onerror = () => {
      if (!finished) {
        finished = true;
        window.clearTimeout(timer);
        reject(new Error('Speech synthesis failed'));
      }
    };
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * Syllabic tone-contour synthesizer fallback using Web Audio API.
 * Guarantees audible, rhythm-matched tonal feedback on every device even when
 * no SpeechSynthesis voice or network connection exists.
 */
function playPhoneticSynth(iguta: string, phonetic: string, slow: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Audio unavailable'));
      return;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      reject(new Error('Web Audio unavailable'));
      return;
    }

    const ctx = new Ctor();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const syllables = phonetic
      .split(/[\s\-·]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    const items = syllables.length > 0 ? syllables : [phonetic || iguta];
    const stepDur = slow ? 0.24 : 0.16;
    const gapDur = slow ? 0.06 : 0.04;

    items.forEach((syl, idx) => {
      const start = ctx.currentTime + idx * (stepDur + gapDur);
      const isStressed = syl === syl.toUpperCase() && /[A-Z]/.test(syl);
      const hasHighTone = /[áéíóúÁÉÍÓÚ]/.test(iguta);
      const baseFreq = isStressed ? (hasHighTone ? 392 : 349.23) : 261.63;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(isStressed ? baseFreq * 1.08 : baseFreq * 0.94, start + stepDur);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + stepDur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + stepDur + 0.02);
    });

    const totalMs = Math.round(items.length * (stepDur + gapDur) * 1000) + 60;
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
      resolve();
    }, totalMs);
  });
}

export async function playWordPronunciation(
  word: Pick<IgutaWord, 'id' | 'iguta' | 'phonetic' | 'audioDataUrl'>,
  options: { slow?: boolean } = {},
): Promise<PlayResult> {
  const slow = Boolean(options.slow);
  stopCurrentPlayback();

  // 1. Highest priority: Merged App Data audio clip OR Elder Voice Clip recorded in Admin
  const mergedOrRecordedClip = word.audioDataUrl?.startsWith('data:audio/')
    ? word.audioDataUrl
    : recordedClipsByTargetId.get(word.id);

  if (mergedOrRecordedClip) {
    try {
      await playDataUrl(mergedOrRecordedClip, slow);
      return { source: 'recorded' };
    } catch {
      // Fall through if local playback fails
    }
  }

  const spokenText = (word.phonetic || word.iguta).replace(/-/g, ' ');
  const cacheKey = `${word.id}::${slow ? 'slow' : 'normal'}`;
  const fallbackNormalKey = `${word.id}::normal`;
  const cachedUrl =
    clientAudioCache.get(cacheKey) ||
    (await readPersistentAudio(cacheKey)) ||
    (slow ? clientAudioCache.get(fallbackNormalKey) || (await readPersistentAudio(fallbackNormalKey)) : null);

  if (cachedUrl) {
    clientAudioCache.set(cacheKey, cachedUrl);
    try {
      await playDataUrl(cachedUrl, slow);
      return { source: 'tts' };
    } catch {
      clientAudioCache.delete(cacheKey);
    }
  }

  // 2. Native Android APK offline TextToSpeech bridge (bypasses missing https://localhost/api/tts)
  const nativeAudio = getNativeAudioPlugin();
  if (nativeAudio) {
    try {
      const res = await nativeAudio.speak({
        text: spokenText,
        rate: slow ? 0.68 : 0.92,
      });
      if (res?.spoken) {
        return { source: 'native' };
      }
    } catch {
      // Fall through to Web Speech / Synth fallback
    }
  }

  // 3. Hosted Web App TTS endpoint when online and not inside static Capacitor APK
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (isOnline && !isNativeApp()) {
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: spokenText,
          word: word.iguta,
          slow,
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as {
          audioBase64?: string;
          mimeType?: string;
        };
        if (data.audioBase64) {
          const mime = data.mimeType || 'audio/wav';
          const dataUrl = `data:${mime};base64,${data.audioBase64}`;
          clientAudioCache.set(cacheKey, dataUrl);
          void writePersistentAudio(cacheKey, dataUrl);
          await playDataUrl(dataUrl, slow);
          return { source: 'tts' };
        }
      }
    } catch {
      // Graceful fallback below
    }
  }

  // 4. Browser Web Speech API fallback (desktop/mobile browsers)
  try {
    await playBrowserSpeech(spokenText, slow);
    return { source: 'speech' };
  } catch {
    // Fall through to tonal syllable synthesizer if speech fails entirely
  }

  // 5. Guaranteed offline Web Audio syllabic tone-contour synthesizer (only if speech fails)
  try {
    await playPhoneticSynth(word.iguta, word.phonetic, slow);
    return {
      source: 'synth',
      message: `Playing syllable tone guide: ${word.phonetic}`,
    };
  } catch (err) {
    return {
      source: 'error',
      message: err instanceof Error ? err.message : 'Unable to play audio',
    };
  }
}

export function stopPronunciation() {
  stopCurrentPlayback();
}
