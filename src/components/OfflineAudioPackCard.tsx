import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  RefreshCw,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { IgutaWord } from '../data/anagutaDatabase';
import {
  clearOfflineAudioCache,
  downloadOfflineAudioPack,
  getOfflineCachedAudioCount,
  type OfflinePackProgress,
} from '../utils/audioPlayer';
import { getDeviceCacheSummary } from '../utils/deviceCache';

interface OfflineAudioPackCardProps {
  words: IgutaWord[];
  coreWordsCount?: number;
  onSyncDeviceCache?: () => Promise<void>;
}

export const OfflineAudioPackCard: React.FC<OfflineAudioPackCardProps> = ({
  words,
  coreWordsCount = 120,
  onSyncDeviceCache,
}) => {
  const [cachedCount, setCachedCount] = useState(0);
  const [dataCacheInfo, setDataCacheInfo] = useState<{
    entryCount: number;
    usageMb: string | null;
  }>({ entryCount: 0, usageMb: null });
  const [downloading, setDownloading] = useState(false);
  const [syncingData, setSyncingData] = useState(false);
  const [progress, setProgress] = useState<OfflinePackProgress | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshCachedCount = async () => {
    const [count, summary] = await Promise.all([
      getOfflineCachedAudioCount(),
      getDeviceCacheSummary(),
    ]);
    setCachedCount(count);
    setDataCacheInfo({
      entryCount: summary.entryCount,
      usageMb: summary.usageMb,
    });
  };

  useEffect(() => {
    void refreshCachedCount();
    return () => {
      abortRef.current?.abort();
    };
  }, [words.length]);

  const handleSyncAppData = async () => {
    if (syncingData || !onSyncDeviceCache) return;
    setSyncingData(true);
    setNotice(null);
    try {
      await onSyncDeviceCache();
      await refreshCachedCount();
      setNotice('All vocabulary, sentences, voice clips, and learning progress saved to device cache.');
    } finally {
      setSyncingData(false);
    }
  };

  const startDownload = async (subset: IgutaWord[], label: string) => {
    if (downloading || subset.length === 0) return;
    setNotice(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setDownloading(true);
    setProgress({
      completed: 0,
      total: subset.length,
      cachedAudioCount: 0,
      speechFallbackCount: 0,
    });

    try {
      const result = await downloadOfflineAudioPack(
        subset,
        (p) => setProgress(p),
        controller.signal,
      );
      await refreshCachedCount();
      if (controller.signal.aborted) {
        setNotice(`Download paused (${result.completed}/${result.total} checked).`);
      } else {
        setNotice(
          result.cachedAudioCount > 0
            ? `${label} ready offline (${result.cachedAudioCount} studio/elder clips cached; ${result.speechFallbackCount} ready via device voice).`
            : `${label} ready offline via your device voice (${result.total} words).`,
        );
      }
    } finally {
      setDownloading(false);
      abortRef.current = null;
    }
  };

  const handleClear = async () => {
    await clearOfflineAudioCache();
    setProgress(null);
    await refreshCachedCount();
    setNotice('Cleared cached TTS audio clips (app data cache, elder recordings, and device voice remain active).');
  };

  const coreSubset = words.slice(0, Math.min(coreWordsCount, words.length));
  const pct =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

  return (
    <section className="bg-white border border-[#D9E2DB] rounded-3xl p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#15803D]" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[#142119]">
              Device Cache &amp; Offline Audio
            </h2>
          </div>
          <p className="text-xs text-[#4F6356] leading-relaxed">
            App vocabulary, progress, and pronunciations are cached on this device so lessons work offline.{' '}
            <span className="font-mono text-[#142119] tabular-nums inline-flex items-center gap-1">
              <Database className="w-3 h-3 text-[#15803D]" />
              {dataCacheInfo.entryCount} data snapshots
              {dataCacheInfo.usageMb ? ` (${dataCacheInfo.usageMb} MB)` : ''} · {cachedCount} audio clips
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {downloading ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FDF2F3] border border-[#C81E2B]/30 text-xs font-semibold text-[#9F1220] cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              Cancel ({pct}%)
            </button>
          ) : (
            <>
              {onSyncDeviceCache && (
                <button
                  type="button"
                  disabled={syncingData}
                  onClick={handleSyncAppData}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D9E2DB] text-[#142119] text-xs font-semibold hover:bg-[#EBF5EE] cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#15803D] ${syncingData ? 'animate-spin' : ''}`} />
                  Save Data to Cache
                </button>
              )}
              <button
                type="button"
                onClick={() => startDownload(coreSubset, 'Core Path Pack')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#15803D] border-b-2 border-[#14532D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Cache Core Audio ({coreSubset.length})
              </button>
              <button
                type="button"
                onClick={() => startDownload(words, 'Full Dictionary Pack')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-[#142119] text-xs font-semibold hover:bg-[#EBF5EE] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#15803D]" />
                All {words.length} Words
              </button>
              {cachedCount > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Clear cached audio"
                  className="p-2 rounded-xl bg-white border border-[#D9E2DB] text-[#4F6356] hover:text-[#C81E2B] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {downloading && progress && (
        <div className="mt-4 space-y-1.5">
          <div className="flex justify-between text-xs font-mono text-[#4F6356] tabular-nums">
            <span>Caching offline audio...</span>
            <span>
              {progress.completed} / {progress.total} ({pct}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#E5ECE6] overflow-hidden">
            <div
              className="h-full bg-[#15803D] rounded-full transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {notice && (
        <div className="mt-3 rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 px-3.5 py-2 text-xs font-medium text-[#14532D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
    </section>
  );
};
