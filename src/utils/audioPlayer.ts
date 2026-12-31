import type { IgutaWord } from '../data/anagutaDatabase';

export interface PlayResult {
  source: 'tts' | 'speech' | 'error';
  message?: string;
}

const TTS_CACHE_NAME = 'iguta-tts-audio-v1';
const clientAudioCache = new Map<string, string>();
let activeAudio: HTMLAudioElement | null = null;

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

function stopCurrentPlayback() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function playDataUrl(dataUrl: string, slow: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = new Audio(dataUrl);
    audio.playbackRate = slow ? 0.88 : 1.0;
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

function playBrowserSpeech(text: string, slow: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      reject(new Error('Device speech synthesis unavailable'));
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = slow ? 0.68 : 0.92;
    utterance.pitch = 1.0;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase().includes('en-ng')) ||
      voices.find((v) => v.lang.toLowerCase().includes('en-gb')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (preferred) {
      utterance.voice = preferred;
    }
    utterance.onend = () => resolve();
    utterance.onerror = () => reject(new Error('Speech synthesis failed'));
    window.speechSynthesis.speak(utterance);
  });
}

export async function playWordPronunciation(
  word: Pick<IgutaWord, 'id' | 'iguta' | 'phonetic'>,
  options: { slow?: boolean } = {},
): Promise<PlayResult> {
  const slow = Boolean(options.slow);
  stopCurrentPlayback();

  const spokenText = word.phonetic.replace(/-/g, ' ');
  const cacheKey = `${word.id}::${slow ? 'slow' : 'normal'}`;
  const cachedUrl = clientAudioCache.get(cacheKey) || (await readPersistentAudio(cacheKey));

  if (cachedUrl) {
    clientAudioCache.set(cacheKey, cachedUrl);
    try {
      await playDataUrl(cachedUrl, slow);
      return { source: 'tts' };
    } catch {
      clientAudioCache.delete(cacheKey);
    }
  }

  // When offline, skip the remote TTS fetch immediately and use device voice
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (isOnline) {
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
      // Graceful fallback to browser speech synthesis below
    }
  }

  try {
    await playBrowserSpeech(spokenText, slow);
    return {
      source: 'speech',
      message: 'Playing device voice pronunciation',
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
