import type { IgutaWord } from '../data/anagutaDatabase';
import type { IgutaSentence } from '../data/igutaSentences';
import type { HistoryItem } from '../data/anagutaHistory';
import type { LearnerState, RankedLearner } from './learningEngine';
import type { ReminderPreferences } from './notifications';
import type { VoiceClipEntry } from '../components/AdminDashboardView';

export const APP_DATA_CACHE_NAME = 'iguta-app-data-v1';

export type DeviceCacheKey =
  | 'learner'
  | 'local-words'
  | 'cloud-words'
  | 'local-sentences'
  | 'cloud-sentences'
  | 'local-voice-clips'
  | 'cloud-voice-clips'
  | 'local-history'
  | 'cloud-history'
  | 'leaderboard'
  | 'reminder-prefs'
  | 'merged-audio-bundle';

export interface DeviceCachedSnapshot {
  learner?: LearnerState;
  localWords?: IgutaWord[];
  cloudWords?: IgutaWord[];
  localSentences?: IgutaSentence[];
  cloudSentences?: IgutaSentence[];
  localVoiceClips?: Record<string, VoiceClipEntry>;
  cloudVoiceClips?: Record<string, VoiceClipEntry>;
  localHistory?: HistoryItem[];
  cloudHistory?: HistoryItem[];
  leaderboard?: Omit<RankedLearner, 'rank' | 'isCurrentUser'>[];
  reminderPrefs?: ReminderPreferences;
}

function buildCacheUrl(key: DeviceCacheKey): string {
  return `/__iguta_cache__/${key}.json`;
}

export function isCacheApiAvailable(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

export async function writeCachedData<T>(key: DeviceCacheKey, data: T): Promise<boolean> {
  if (!isCacheApiAvailable()) return false;
  try {
    const cache = await window.caches.open(APP_DATA_CACHE_NAME);
    const payload = JSON.stringify({
      updatedAt: Date.now(),
      data,
    });
    await cache.put(
      buildCacheUrl(key),
      new Response(payload, {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'max-age=31536000',
        },
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export async function readCachedData<T>(key: DeviceCacheKey): Promise<T | null> {
  if (!isCacheApiAvailable()) return null;
  try {
    const cache = await window.caches.open(APP_DATA_CACHE_NAME);
    const match = await cache.match(buildCacheUrl(key));
    if (!match) return null;
    const parsed = (await match.json()) as { data?: T };
    return parsed?.data ?? null;
  } catch {
    return null;
  }
}

export async function hydrateAllCachedData(): Promise<DeviceCachedSnapshot> {
  const [
    learner,
    localWords,
    cloudWords,
    localSentences,
    cloudSentences,
    localVoiceClips,
    cloudVoiceClips,
    localHistory,
    cloudHistory,
    leaderboard,
    reminderPrefs,
  ] = await Promise.all([
    readCachedData<LearnerState>('learner'),
    readCachedData<IgutaWord[]>('local-words'),
    readCachedData<IgutaWord[]>('cloud-words'),
    readCachedData<IgutaSentence[]>('local-sentences'),
    readCachedData<IgutaSentence[]>('cloud-sentences'),
    readCachedData<Record<string, VoiceClipEntry>>('local-voice-clips'),
    readCachedData<Record<string, VoiceClipEntry>>('cloud-voice-clips'),
    readCachedData<HistoryItem[]>('local-history'),
    readCachedData<HistoryItem[]>('cloud-history'),
    readCachedData<Omit<RankedLearner, 'rank' | 'isCurrentUser'>[]>('leaderboard'),
    readCachedData<ReminderPreferences>('reminder-prefs'),
  ]);

  return {
    learner: learner ?? undefined,
    localWords: localWords ?? undefined,
    cloudWords: cloudWords ?? undefined,
    localSentences: localSentences ?? undefined,
    cloudSentences: cloudSentences ?? undefined,
    localVoiceClips: localVoiceClips ?? undefined,
    cloudVoiceClips: cloudVoiceClips ?? undefined,
    localHistory: localHistory ?? undefined,
    cloudHistory: cloudHistory ?? undefined,
    leaderboard: leaderboard ?? undefined,
    reminderPrefs: reminderPrefs ?? undefined,
  };
}

export async function getDeviceCacheSummary(): Promise<{
  supported: boolean;
  entryCount: number;
  usageMb: string | null;
}> {
  if (!isCacheApiAvailable()) {
    return { supported: false, entryCount: 0, usageMb: null };
  }
  try {
    const cache = await window.caches.open(APP_DATA_CACHE_NAME);
    const keys = await cache.keys();
    let usageMb: string | null = null;
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') {
        usageMb = (est.usage / (1024 * 1024)).toFixed(2);
      }
    }
    return {
      supported: true,
      entryCount: keys.length,
      usageMb,
    };
  } catch {
    return { supported: false, entryCount: 0, usageMb: null };
  }
}

export async function clearDeviceDataCache(): Promise<void> {
  if (!isCacheApiAvailable()) return;
  try {
    await window.caches.delete(APP_DATA_CACHE_NAME);
  } catch {
    // ignore cache clear failures
  }
}
