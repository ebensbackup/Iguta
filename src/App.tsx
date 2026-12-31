import { useCallback, useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bell,
  BookOpen,
  History,
  Layers,
  LogIn,
  LogOut,
  MailCheck,
  Map as MapIcon,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  IGUTA_WORDS,
  LEARNING_UNITS,
  type IgutaWord,
  type LearningUnit,
} from './data/anagutaDatabase';
import {
  SEED_HISTORY_ENTRIES,
  type HistoryCategory,
  type HistoryItem,
} from './data/anagutaHistory';
import { IGUTA_SENTENCES, type IgutaSentence } from './data/igutaSentences';
import {
  BUNDLED_AUDIO_CLIPS,
  buildMergedAppAudioBundle,
  mergeAudioIntoSentences,
  mergeAudioIntoWords,
  type MergedAudioEntry,
} from './data/bundledAudioClips';
import {
  auth,
  createCloudHistoryEntry,
  createCloudSentence,
  createCloudWord,
  deleteCloudHistoryEntry,
  deleteCloudSentence,
  deleteCloudVoiceClip,
  deleteCloudWord,
  fetchCustomSentences,
  fetchHistoryEntries,
  fetchPublishedCustomWords,
  fetchPublicLeaderboard,
  fetchVoiceClips,
  isAdminUser,
  loadOrCreateLearnerProfile,
  recordQuizEntry,
  refreshCurrentUser,
  resendVerificationEmail,
  saveCloudVoiceClip,
  saveLearnerProgress,
  signOutLearner,
  syncPrivateProfile,
  testConnection,
  updateCloudSentence,
  updateCloudWord,
  type CloudSentenceRecord,
  type CloudVoiceClipRecord,
  type CloudWordRecord,
} from './lib/firebase';
import {
  applyFlashcardReview,
  buildDailyQuizQuestions,
  buildLeaderboard,
  buildLessonQuestions,
  buildSentenceQuizQuestions,
  calculateUpdatedStreak,
  getLessonKey,
  getTodayKey,
  sanitizeDisplayName,
  type LearnerState,
  type QuizQuestion,
  type RankedLearner,
  type ReviewRating,
} from './utils/learningEngine';
import { setRecordedVoiceClips } from './utils/audioPlayer';
import {
  maybeTriggerDailyReminder,
  readReminderPreferences,
  syncNativeDailyNotificationSchedule,
  writeReminderPreferences,
  type ReminderPreferences,
} from './utils/notifications';
import { slugifyRecordId } from './utils/wordValidator';
import { hydrateAllCachedData, writeCachedData } from './utils/deviceCache';
import {
  isSoundEffectsEnabled,
  playSoundEffect,
  setSoundEffectsEnabled,
} from './utils/soundEffects';
import { LearnView } from './components/LearnView';
import { QuizRunner } from './components/QuizRunner';
import { FlashcardsView } from './components/FlashcardsView';
import { DictionaryView } from './components/DictionaryView';
import { LeaderboardView } from './components/LeaderboardView';
import { HistoryView } from './components/HistoryView';
import { AdminDashboardView, type VoiceClipEntry } from './components/AdminDashboardView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AuthModal } from './components/AuthModal';
import { NotificationsModal } from './components/NotificationsModal';

type TabKey = 'learn' | 'flashcards' | 'dictionary' | 'history' | 'leaderboard' | 'admin';

const PUBLIC_TABS: TabKey[] = [
  'learn',
  'flashcards',
  'dictionary',
  'history',
  'leaderboard',
];

function getInitialTab(): TabKey {
  if (typeof window === 'undefined') return 'learn';
  const param = new URLSearchParams(window.location.search).get('tab');
  return param && PUBLIC_TABS.includes(param as TabKey) ? (param as TabKey) : 'learn';
}

const STORAGE_LEARNER = 'iguta_path_learner_v1';
const STORAGE_WORDS = 'iguta_path_custom_words_v1';
const STORAGE_SENTENCES = 'iguta_path_custom_sentences_v1';
const STORAGE_VOICE_CLIPS = 'iguta_path_voice_clips_v1';
const STORAGE_HISTORY = 'iguta_path_history_v1';

const DEFAULT_LEARNER: LearnerState = {
  uid: 'guest-local',
  displayName: 'Guest Learner',
  avatarColor: 'green',
  isPublic: true,
  xp: 0,
  weeklyXp: 0,
  streak: 0,
  longestStreak: 0,
  hearts: 5,
  lastPracticeDate: '',
  dailyQuizCompletedDate: '',
  completedLessons: [],
  masteredWordIds: [],
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function cloudWordToIgutaWord(cw: CloudWordRecord): IgutaWord {
  return {
    id: cw.wordId,
    iguta: cw.iguta,
    english: cw.english,
    phonetic: cw.phonetic,
    ipa: cw.ipa || `/${cw.iguta}/`,
    category: cw.category,
    partOfSpeech: cw.partOfSpeech,
    unitId: 'custom',
    plural: cw.plural || undefined,
    variant: cw.variant || undefined,
    exampleNote: cw.exampleNote || undefined,
    culturalNote: cw.culturalNote || undefined,
    source: cw.source,
  };
}

function cloudSentenceToIgutaSentence(cs: CloudSentenceRecord): IgutaSentence {
  return {
    id: cs.sentenceId,
    iguta: cs.iguta,
    english: cs.english,
    phonetic: cs.phonetic,
    category: cs.category,
    kind: cs.kind,
    note: cs.note || undefined,
    keyWords: cs.keyWords.length > 0 ? cs.keyWords : undefined,
    source: cs.source,
  };
}

function cloudClipToEntry(cv: CloudVoiceClipRecord): VoiceClipEntry {
  return {
    targetId: cv.targetId,
    targetType: cv.targetType,
    mimeType: cv.mimeType,
    audioDataUrl: cv.audioDataUrl,
    durationMs: cv.durationMs,
  };
}

interface ActiveQuizSession {
  title: string;
  mode: 'lesson' | 'daily_quiz';
  unitId: string;
  lessonKey?: string;
  questions: QuizQuestion[];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>(getInitialTab);
  const [dictionaryMode, setDictionaryMode] = useState<'words' | 'sentences'>('words');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signup' | 'signin'>('signup');
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [verifyingBusy, setVerifyingBusy] = useState(false);

  const [learner, setLearner] = useState<LearnerState>(() =>
    readStorage<LearnerState>(STORAGE_LEARNER, DEFAULT_LEARNER),
  );
  const [localWords, setLocalWords] = useState<IgutaWord[]>(() =>
    readStorage<IgutaWord[]>(STORAGE_WORDS, []),
  );
  const [cloudWords, setCloudWords] = useState<IgutaWord[]>([]);
  const [localSentences, setLocalSentences] = useState<IgutaSentence[]>(() =>
    readStorage<IgutaSentence[]>(STORAGE_SENTENCES, []),
  );
  const [cloudSentences, setCloudSentences] = useState<IgutaSentence[]>([]);
  const [localVoiceClips, setLocalVoiceClips] = useState<Record<string, VoiceClipEntry>>(() =>
    readStorage<Record<string, VoiceClipEntry>>(STORAGE_VOICE_CLIPS, {}),
  );
  const [cloudVoiceClips, setCloudVoiceClips] = useState<Record<string, VoiceClipEntry>>({});
  const [localHistory, setLocalHistory] = useState<HistoryItem[]>(() =>
    readStorage<HistoryItem[]>(STORAGE_HISTORY, []),
  );
  const [cloudHistory, setCloudHistory] = useState<HistoryItem[]>([]);
  const [cloudLeaderboard, setCloudLeaderboard] = useState<
    Omit<RankedLearner, 'rank' | 'isCurrentUser'>[]
  >([]);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(() =>
    readReminderPreferences(),
  );
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => isSoundEffectsEnabled());
  const [activeSession, setActiveSession] = useState<ActiveQuizSession | null>(null);

  const todayKey = useMemo(() => getTodayKey(), []);
  const adminFlag = isAdminUser(user);

  // Never allow unauthorized users to stay on admin route
  useEffect(() => {
    if (!adminFlag && activeTab === 'admin') {
      setActiveTab('learn');
    }
  }, [adminFlag, activeTab]);

  // Initial Firestore connectivity verification & on-device Cache API hydration
  useEffect(() => {
    void testConnection();
    void hydrateAllCachedData().then((snap) => {
      if (!auth.currentUser && snap.learner) {
        setLearner((prev) =>
          prev.xp === 0 && prev.completedLessons.length === 0 && prev.masteredWordIds.length === 0
            ? snap.learner!
            : prev,
        );
      }
      if (snap.localWords?.length) {
        setLocalWords((prev) => (prev.length > 0 ? prev : snap.localWords!));
      }
      if (snap.cloudWords?.length) {
        setCloudWords((prev) => (prev.length > 0 ? prev : snap.cloudWords!));
      }
      if (snap.localSentences?.length) {
        setLocalSentences((prev) => (prev.length > 0 ? prev : snap.localSentences!));
      }
      if (snap.cloudSentences?.length) {
        setCloudSentences((prev) => (prev.length > 0 ? prev : snap.cloudSentences!));
      }
      if (snap.localVoiceClips && Object.keys(snap.localVoiceClips).length > 0) {
        setLocalVoiceClips((prev) =>
          Object.keys(prev).length > 0 ? prev : snap.localVoiceClips!,
        );
      }
      if (snap.cloudVoiceClips && Object.keys(snap.cloudVoiceClips).length > 0) {
        setCloudVoiceClips((prev) =>
          Object.keys(prev).length > 0 ? prev : snap.cloudVoiceClips!,
        );
      }
      if (snap.localHistory?.length) {
        setLocalHistory((prev) => (prev.length > 0 ? prev : snap.localHistory!));
      }
      if (snap.cloudHistory?.length) {
        setCloudHistory((prev) => (prev.length > 0 ? prev : snap.cloudHistory!));
      }
      if (snap.leaderboard?.length) {
        const realOnly = snap.leaderboard.filter((entry) => !entry.uid.startsWith('community-'));
        if (realOnly.length > 0) {
          setCloudLeaderboard((prev) => (prev.length > 0 ? prev : realOnly));
        }
      }
      if (snap.reminderPrefs) {
        setReminderPrefs(snap.reminderPrefs);
      }
    });
  }, []);

  // Persist app datasets in localStorage AND on-device Cache API
  useEffect(() => {
    writeStorage(STORAGE_LEARNER, learner);
    void writeCachedData('learner', learner);
  }, [learner]);

  useEffect(() => {
    writeStorage(STORAGE_WORDS, localWords);
    void writeCachedData('local-words', localWords);
  }, [localWords]);

  useEffect(() => {
    if (cloudWords.length > 0) {
      void writeCachedData('cloud-words', cloudWords);
    }
  }, [cloudWords]);

  useEffect(() => {
    writeStorage(STORAGE_SENTENCES, localSentences);
    void writeCachedData('local-sentences', localSentences);
  }, [localSentences]);

  useEffect(() => {
    if (cloudSentences.length > 0) {
      void writeCachedData('cloud-sentences', cloudSentences);
    }
  }, [cloudSentences]);

  useEffect(() => {
    writeStorage(STORAGE_VOICE_CLIPS, localVoiceClips);
    void writeCachedData('local-voice-clips', localVoiceClips);
  }, [localVoiceClips]);

  useEffect(() => {
    if (Object.keys(cloudVoiceClips).length > 0) {
      void writeCachedData('cloud-voice-clips', cloudVoiceClips);
    }
  }, [cloudVoiceClips]);

  useEffect(() => {
    writeStorage(STORAGE_HISTORY, localHistory);
    void writeCachedData('local-history', localHistory);
  }, [localHistory]);

  useEffect(() => {
    if (cloudHistory.length > 0) {
      void writeCachedData('cloud-history', cloudHistory);
    }
  }, [cloudHistory]);

  useEffect(() => {
    if (cloudLeaderboard.length > 0) {
      void writeCachedData('leaderboard', cloudLeaderboard);
    }
  }, [cloudLeaderboard]);

  const customWords = useMemo(() => {
    const map = new Map<string, IgutaWord>();
    for (const w of localWords) map.set(w.id, w);
    for (const w of cloudWords) map.set(w.id, w);
    return Array.from(map.values());
  }, [localWords, cloudWords]);

  const customWordIds = useMemo(() => new Set(customWords.map((w) => w.id)), [customWords]);

  const customSentences = useMemo(() => {
    const map = new Map<string, IgutaSentence>();
    for (const s of localSentences) map.set(s.id, s);
    for (const s of cloudSentences) map.set(s.id, s);
    return Array.from(map.values());
  }, [localSentences, cloudSentences]);

  const recordedClips = useMemo(
    () => ({ ...localVoiceClips, ...cloudVoiceClips }),
    [localVoiceClips, cloudVoiceClips],
  );

  const mergedAudioClips = useMemo(() => {
    const out: Record<string, MergedAudioEntry> = { ...BUNDLED_AUDIO_CLIPS };
    for (const [targetId, clip] of Object.entries(recordedClips)) {
      out[targetId] = {
        targetId: clip.targetId,
        targetType: clip.targetType,
        mimeType: clip.mimeType,
        audioDataUrl: clip.audioDataUrl,
        durationMs: clip.durationMs,
      };
    }
    return out;
  }, [recordedClips]);

  // Audio clips merged directly into words & sentences data
  const allWords = useMemo(
    () => mergeAudioIntoWords([...IGUTA_WORDS, ...customWords], mergedAudioClips),
    [customWords, mergedAudioClips],
  );

  const allSentences = useMemo(
    () => mergeAudioIntoSentences([...IGUTA_SENTENCES, ...customSentences], mergedAudioClips),
    [customSentences, mergedAudioClips],
  );

  useEffect(() => {
    const urlMap: Record<string, string> = {};
    for (const [targetId, clip] of Object.entries(mergedAudioClips)) {
      urlMap[targetId] = clip.audioDataUrl;
    }
    setRecordedVoiceClips(urlMap);
  }, [mergedAudioClips]);

  const handleSyncDeviceCache = useCallback(async () => {
    const mergedBundle = buildMergedAppAudioBundle({
      words: allWords,
      sentences: allSentences,
      clips: mergedAudioClips,
    });
    await Promise.all([
      writeCachedData('learner', learner),
      writeCachedData('local-words', localWords),
      writeCachedData('cloud-words', cloudWords),
      writeCachedData('local-sentences', localSentences),
      writeCachedData('cloud-sentences', cloudSentences),
      writeCachedData('local-voice-clips', localVoiceClips),
      writeCachedData('cloud-voice-clips', cloudVoiceClips),
      writeCachedData('local-history', localHistory),
      writeCachedData('cloud-history', cloudHistory),
      writeCachedData('leaderboard', cloudLeaderboard),
      writeCachedData('reminder-prefs', reminderPrefs),
      writeCachedData('merged-audio-bundle', mergedBundle),
    ]);
  }, [
    allWords,
    allSentences,
    mergedAudioClips,
    learner,
    localWords,
    cloudWords,
    localSentences,
    cloudSentences,
    localVoiceClips,
    cloudVoiceClips,
    localHistory,
    cloudHistory,
    cloudLeaderboard,
    reminderPrefs,
  ]);

  const refreshCloudReads = useCallback(async (nextUser: User) => {
    try {
      const includeDrafts = isAdminUser(nextUser);
      const [lb, cw, cs, cv, ch] = await Promise.all([
        fetchPublicLeaderboard(),
        fetchPublishedCustomWords(includeDrafts),
        fetchCustomSentences(includeDrafts),
        fetchVoiceClips(includeDrafts),
        fetchHistoryEntries(),
      ]);
      setCloudLeaderboard(lb.filter((entry) => !entry.uid.startsWith('community-')));
      setCloudWords(cw.map(cloudWordToIgutaWord));
      setCloudSentences(cs.map(cloudSentenceToIgutaSentence));

      const clipMap: Record<string, VoiceClipEntry> = {};
      for (const clip of cv) {
        clipMap[clip.targetId] = cloudClipToEntry(clip);
      }
      setCloudVoiceClips(clipMap);

      setCloudHistory(
        ch.map((h) => ({
          id: h.entryId,
          title: h.title,
          era: h.era,
          category: h.category,
          summary: h.summary,
          source: h.source,
          authorName: h.authorName,
          ownerId: h.ownerId,
          createdAtMs: h.createdAtMs,
        })),
      );
    } catch (err) {
      console.error('Cloud read sync notice:', err);
    }
  }, []);

  const syncCloudForUser = useCallback(
    async (nextUser: User) => {
      if (!nextUser.emailVerified) {
        return;
      }
      try {
        await syncPrivateProfile(nextUser);
        const guestSeed = readStorage<LearnerState>(STORAGE_LEARNER, DEFAULT_LEARNER);
        const synced = await loadOrCreateLearnerProfile(nextUser, guestSeed);
        setLearner(synced);
        await refreshCloudReads(nextUser);
      } catch (err) {
        console.error('Cloud sync notice:', err);
      }
    },
    [refreshCloudReads],
  );

  // Auth listener & cloud sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setAuthReady(true);
        return;
      }

      if (nextUser.displayName) {
        const cleanName = sanitizeDisplayName(nextUser.displayName);
        setLearner((prev) =>
          prev.uid === nextUser.uid && prev.displayName !== 'Guest Learner'
            ? prev
            : { ...prev, displayName: cleanName },
        );
      }

      if (nextUser.emailVerified) {
        await syncCloudForUser(nextUser);
      } else {
        await refreshCloudReads(nextUser);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [syncCloudForUser, refreshCloudReads]);

  // Daily study notification check
  useEffect(() => {
    const check = () => {
      void maybeTriggerDailyReminder({
        prefs: reminderPrefs,
        todayKey,
        dailyDone: learner.dailyQuizCompletedDate === todayKey,
        streak: learner.streak,
      });
    };
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, [reminderPrefs, todayKey, learner.dailyQuizCompletedDate, learner.streak]);

  const allHistoryEntries = useMemo(() => {
    const map = new Map<string, HistoryItem>();
    for (const item of SEED_HISTORY_ENTRIES) map.set(item.id, item);
    for (const item of localHistory) map.set(item.id, item);
    for (const item of cloudHistory) map.set(item.id, item);
    return Array.from(map.values());
  }, [localHistory, cloudHistory]);

  const baseLearnersPool = useMemo(() => {
    const merged = new Map<string, Omit<RankedLearner, 'rank' | 'isCurrentUser'>>();
    for (const c of cloudLeaderboard) {
      if (!c.uid.startsWith('community-')) {
        merged.set(c.uid, c);
      }
    }
    return Array.from(merged.values());
  }, [cloudLeaderboard]);

  const rankedTotal = useMemo(
    () => buildLeaderboard(learner, baseLearnersPool, 'xp'),
    [learner, baseLearnersPool],
  );
  const rankedWeekly = useMemo(
    () => buildLeaderboard(learner, baseLearnersPool, 'weeklyXp'),
    [learner, baseLearnersPool],
  );
  const rankedStreak = useMemo(
    () => buildLeaderboard(learner, baseLearnersPool, 'streak'),
    [learner, baseLearnersPool],
  );

  const commitLearnerUpdate = (updater: (prev: LearnerState) => LearnerState) => {
    setLearner((prev) => {
      const next = updater(prev);
      if (user && user.emailVerified && next.uid === user.uid) {
        void saveLearnerProgress(next).catch((err) => console.error('Save progress failed:', err));
      }
      return next;
    });
  };

  const handleOpenAuth = (mode: 'signup' | 'signin' = 'signup') => {
    setAuthError(null);
    setAuthModalMode(mode);
    setShowAuthModal(true);
  };

  const handleRefreshVerification = async () => {
    setVerifyingBusy(true);
    setAuthError(null);
    try {
      const reloaded = await refreshCurrentUser();
      if (reloaded && reloaded.emailVerified) {
        setUser(reloaded);
        await syncCloudForUser(reloaded);
        setAuthNotice('Email verified! Your Iguta Path progress is now syncing with the cloud.');
      } else {
        setAuthNotice('Verification pending — please click the link in your email inbox first.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to refresh account status.');
    } finally {
      setVerifyingBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setVerifyingBusy(true);
    setAuthError(null);
    try {
      if (user.emailVerified) {
        setAuthNotice('Your account is already verified.');
      } else {
        await resendVerificationEmail(user);
        setAuthNotice(
          `Verification email re-sent to ${user.email}. Please check your inbox and spam folder.`,
        );
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setVerifyingBusy(false);
    }
  };

  const handleSaveReminderPrefs = (next: ReminderPreferences) => {
    setReminderPrefs(next);
    writeReminderPreferences(next);
    void writeCachedData('reminder-prefs', next);
    void syncNativeDailyNotificationSchedule(next);
  };

  const handleSignOut = async () => {
    await signOutLearner();
    setAuthNotice(null);
    setLearner((prev) => ({ ...prev, uid: 'guest-local' }));
  };

  const handleStartLesson = (unit: LearningUnit, lessonIndex: number) => {
    if (learner.hearts === 0) {
      commitLearnerUpdate((prev) => ({ ...prev, hearts: 5 }));
    }
    const questions = buildLessonQuestions(unit, lessonIndex, allWords);
    setActiveSession({
      title: `${unit.title} — Lesson ${lessonIndex}`,
      mode: 'lesson',
      unitId: unit.id,
      lessonKey: getLessonKey(unit.id, lessonIndex),
      questions,
    });
  };

  const handleStartDailyQuiz = () => {
    if (learner.hearts === 0) {
      commitLearnerUpdate((prev) => ({ ...prev, hearts: 5 }));
    }
    const questions = buildDailyQuizQuestions(allWords, todayKey);
    setActiveSession({
      title: 'Daily Iguta Quiz',
      mode: 'daily_quiz',
      unitId: 'daily-quiz',
      questions,
    });
  };

  const handleStartSentenceQuiz = (pool: IgutaSentence[]) => {
    if (learner.hearts === 0) {
      commitLearnerUpdate((prev) => ({ ...prev, hearts: 5 }));
    }
    const sourcePool = pool.length >= 4 ? pool : allSentences;
    const questions = buildSentenceQuizQuestions(
      sourcePool,
      6,
      `${todayKey}-${Date.now()}`,
    );
    if (questions.length === 0) return;
    setActiveSession({
      title: 'Iguta Sentences Practice',
      mode: 'lesson',
      unitId: 'sentences',
      questions,
    });
  };

  const handleOpenSentences = () => {
    setDictionaryMode('sentences');
    setActiveSession(null);
    setActiveTab('dictionary');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuizComplete = (result: { score: number; total: number; xpEarned: number }) => {
    if (!activeSession) return;
    commitLearnerUpdate((prev) => {
      const streakUpdate = calculateUpdatedStreak(
        prev.streak,
        prev.longestStreak,
        prev.lastPracticeDate,
        todayKey,
      );
      const completedLessons =
        activeSession.lessonKey && !prev.completedLessons.includes(activeSession.lessonKey)
          ? [...prev.completedLessons, activeSession.lessonKey].slice(0, 120)
          : prev.completedLessons;

      return {
        ...prev,
        xp: prev.xp + result.xpEarned,
        weeklyXp: prev.weeklyXp + result.xpEarned,
        streak: streakUpdate.streak,
        longestStreak: streakUpdate.longestStreak,
        lastPracticeDate: streakUpdate.lastPracticeDate,
        dailyQuizCompletedDate:
          activeSession.mode === 'daily_quiz' ? todayKey : prev.dailyQuizCompletedDate,
        completedLessons,
        hearts: 5,
      };
    });

    if (user && user.emailVerified) {
      void recordQuizEntry({
        mode: activeSession.mode,
        unitId: activeSession.lessonKey || activeSession.unitId,
        score: result.score,
        total: result.total,
        xpEarned: result.xpEarned,
        dateKey: todayKey,
      }).catch((err) => console.error('Quiz history write failed:', err));
      void fetchPublicLeaderboard()
        .then((lb) => setCloudLeaderboard(lb.filter((e) => !e.uid.startsWith('community-'))))
        .catch(() => {});
    }
  };

  const handleRateFlashcard = (wordId: string, rating: ReviewRating) => {
    commitLearnerUpdate((prev) => {
      const masteredWordIds = applyFlashcardReview(prev.masteredWordIds, wordId, rating);
      const xpGain = rating === 'again' ? 0 : 2;
      const streakUpdate =
        xpGain > 0
          ? calculateUpdatedStreak(
              prev.streak,
              prev.longestStreak,
              prev.lastPracticeDate,
              todayKey,
            )
          : {
              streak: prev.streak,
              longestStreak: prev.longestStreak,
              lastPracticeDate: prev.lastPracticeDate,
            };
      return {
        ...prev,
        masteredWordIds,
        xp: prev.xp + xpGain,
        weeklyXp: prev.weeklyXp + xpGain,
        streak: streakUpdate.streak,
        longestStreak: streakUpdate.longestStreak,
        lastPracticeDate: streakUpdate.lastPracticeDate,
      };
    });
  };

  const handleToggleMastered = (wordId: string) => {
    commitLearnerUpdate((prev) => {
      const exists = prev.masteredWordIds.includes(wordId);
      const masteredWordIds = exists
        ? prev.masteredWordIds.filter((id) => id !== wordId)
        : [...prev.masteredWordIds, wordId].slice(0, 650);
      return { ...prev, masteredWordIds };
    });
  };

  const handleUpdateDisplayName = (name: string) => {
    const clean = sanitizeDisplayName(name);
    commitLearnerUpdate((prev) => ({ ...prev, displayName: clean }));
  };

  // History CRUD
  const handleAddHistory = async (input: {
    title: string;
    era: string;
    category: HistoryCategory;
    summary: string;
    source: string;
  }) => {
    const entryId = slugifyRecordId('hist', input.title);
    const authorName = learner.displayName || 'Community Member';

    if (user && user.emailVerified) {
      await createCloudHistoryEntry({
        entryId,
        ...input,
        authorName,
      });
      setCloudHistory((prev) => [
        {
          id: entryId,
          ...input,
          authorName,
          ownerId: user.uid,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
    } else {
      setLocalHistory((prev) => [
        {
          id: entryId,
          ...input,
          authorName,
          ownerId: 'guest-local',
          isLocalOnly: true,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
    }
  };

  const handleDeleteHistory = async (item: HistoryItem) => {
    if (item.isLocalOnly) {
      setLocalHistory((prev) => prev.filter((h) => h.id !== item.id));
      return;
    }
    if (user && (adminFlag || item.ownerId === user.uid)) {
      await deleteCloudHistoryEntry(item.id);
      setCloudHistory((prev) => prev.filter((h) => h.id !== item.id));
    }
  };

  // Admin Word CRUD
  const handleCreateWord = async (word: Omit<IgutaWord, 'id' | 'unitId'>) => {
    const wordId = slugifyRecordId('cw', word.iguta);
    if (adminFlag && user) {
      await createCloudWord({
        wordId,
        iguta: word.iguta,
        english: word.english,
        phonetic: word.phonetic,
        ipa: word.ipa || '',
        category: word.category,
        partOfSpeech: word.partOfSpeech,
        plural: word.plural || '',
        variant: word.variant || '',
        exampleNote: word.exampleNote || '',
        culturalNote: word.culturalNote || '',
        source: word.source,
        isPublished: true,
      });
      setCloudWords((prev) => [
        { id: wordId, unitId: 'custom', ...word },
        ...prev,
      ]);
    } else {
      setLocalWords((prev) => [
        { id: wordId, unitId: 'custom', ...word },
        ...prev,
      ]);
    }
  };

  const handleUpdateWord = async (
    id: string,
    word: Omit<IgutaWord, 'id' | 'unitId'>,
  ) => {
    const isCloud = cloudWords.some((w) => w.id === id);
    if (isCloud && adminFlag && user) {
      await updateCloudWord(id, {
        iguta: word.iguta,
        english: word.english,
        phonetic: word.phonetic,
        ipa: word.ipa || '',
        category: word.category,
        partOfSpeech: word.partOfSpeech,
        plural: word.plural || '',
        variant: word.variant || '',
        exampleNote: word.exampleNote || '',
        culturalNote: word.culturalNote || '',
        source: word.source,
        isPublished: true,
      });
      setCloudWords((prev) =>
        prev.map((w) => (w.id === id ? { id, unitId: 'custom', ...word } : w)),
      );
    } else {
      setLocalWords((prev) =>
        prev.map((w) => (w.id === id ? { id, unitId: 'custom', ...word } : w)),
      );
    }
  };

  const handleDeleteWord = async (id: string) => {
    const isCloud = cloudWords.some((w) => w.id === id);
    if (isCloud && adminFlag && user) {
      await deleteCloudWord(id);
      setCloudWords((prev) => prev.filter((w) => w.id !== id));
    } else {
      setLocalWords((prev) => prev.filter((w) => w.id !== id));
    }
  };

  const handleBulkCreateWords = async (words: Omit<IgutaWord, 'id' | 'unitId'>[]): Promise<number> => {
    const prepared: IgutaWord[] = words.map((word, idx) => {
      const base = slugifyRecordId('cw', word.iguta).slice(0, 56);
      const wordId = `${base}-${idx}`;
      return { id: wordId, unitId: 'custom', ...word };
    });

    if (adminFlag && user) {
      for (const item of prepared) {
        await createCloudWord({
          wordId: item.id,
          iguta: item.iguta,
          english: item.english,
          phonetic: item.phonetic,
          ipa: item.ipa || '',
          category: item.category,
          partOfSpeech: item.partOfSpeech,
          plural: item.plural || '',
          variant: item.variant || '',
          exampleNote: item.exampleNote || '',
          culturalNote: item.culturalNote || '',
          source: item.source,
          isPublished: true,
        });
      }
      setCloudWords((prev) => [...prepared, ...prev]);
    } else {
      setLocalWords((prev) => [...prepared, ...prev]);
    }
    return prepared.length;
  };

  // Admin Sentence CRUD
  const handleCreateSentence = async (sentence: Omit<IgutaSentence, 'id'>) => {
    const sentenceId = slugifyRecordId('cs', sentence.iguta);
    if (adminFlag && user) {
      await createCloudSentence({
        sentenceId,
        iguta: sentence.iguta,
        english: sentence.english,
        phonetic: sentence.phonetic,
        category: sentence.category,
        kind: sentence.kind,
        note: sentence.note || '',
        keyWords: sentence.keyWords || [],
        source: sentence.source,
        isPublished: true,
      });
      setCloudSentences((prev) => [{ id: sentenceId, ...sentence }, ...prev]);
    } else {
      setLocalSentences((prev) => [{ id: sentenceId, ...sentence }, ...prev]);
    }
  };

  const handleUpdateSentence = async (id: string, sentence: Omit<IgutaSentence, 'id'>) => {
    const isCloud = cloudSentences.some((s) => s.id === id);
    if (isCloud && adminFlag && user) {
      await updateCloudSentence(id, {
        iguta: sentence.iguta,
        english: sentence.english,
        phonetic: sentence.phonetic,
        category: sentence.category,
        kind: sentence.kind,
        note: sentence.note || '',
        keyWords: sentence.keyWords || [],
        source: sentence.source,
        isPublished: true,
      });
      setCloudSentences((prev) => prev.map((s) => (s.id === id ? { id, ...sentence } : s)));
    } else {
      setLocalSentences((prev) => prev.map((s) => (s.id === id ? { id, ...sentence } : s)));
    }
  };

  const handleDeleteSentence = async (id: string) => {
    const isCloud = cloudSentences.some((s) => s.id === id);
    if (isCloud && adminFlag && user) {
      await deleteCloudSentence(id);
      setCloudSentences((prev) => prev.filter((s) => s.id !== id));
    } else {
      setLocalSentences((prev) => prev.filter((s) => s.id !== id));
    }
  };

  // Admin Voice Studio CRUD
  const handleSaveVoiceClip = async (clip: VoiceClipEntry) => {
    if (adminFlag && user) {
      await saveCloudVoiceClip({
        clipId: clip.targetId,
        targetId: clip.targetId,
        targetType: clip.targetType,
        mimeType: clip.mimeType,
        audioDataUrl: clip.audioDataUrl,
        durationMs: clip.durationMs,
        isPublished: true,
      });
      setCloudVoiceClips((prev) => ({
        ...prev,
        [clip.targetId]: { ...clip, isLocalOnly: false },
      }));
    } else {
      setLocalVoiceClips((prev) => ({
        ...prev,
        [clip.targetId]: { ...clip, isLocalOnly: true },
      }));
    }
  };

  const handleDeleteVoiceClip = async (targetId: string) => {
    const isCloud = Boolean(cloudVoiceClips[targetId]);
    if (isCloud && adminFlag && user) {
      await deleteCloudVoiceClip(targetId);
      setCloudVoiceClips((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
    } else {
      setLocalVoiceClips((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
    }
  };

  const navItems: { key: TabKey; label: string; shortLabel: string; icon: typeof MapIcon }[] = [
    { key: 'learn', label: 'Learn', shortLabel: 'Learn', icon: MapIcon },
    { key: 'flashcards', label: 'Flashcards', shortLabel: 'Cards', icon: Layers },
    { key: 'dictionary', label: 'Dictionary', shortLabel: 'Dict', icon: BookOpen },
    { key: 'history', label: 'History', shortLabel: 'History', icon: History },
    { key: 'leaderboard', label: 'Leaderboard', shortLabel: 'Ranks', icon: Trophy },
    ...(adminFlag
      ? [{ key: 'admin' as const, label: 'Admin', shortLabel: 'Admin', icon: ShieldCheck }]
      : []),
  ];

  const handleNav = (tab: TabKey) => {
    if (tab === 'admin' && !adminFlag) return;
    playSoundEffect('tap');
    setActiveSession(null);
    setActiveTab(tab);
    if (tab === 'leaderboard' && user) {
      void fetchPublicLeaderboard()
        .then((lb) => setCloudLeaderboard(lb.filter((e) => !e.uid.startsWith('community-'))))
        .catch(() => {});
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    setSoundEffectsEnabled(next);
    if (next) {
      playSoundEffect('tap');
    }
  };

  const handleHeaderNavKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (idx === -1) return;
    e.preventDefault();
    const nextIdx =
      e.key === 'ArrowRight'
        ? (idx + 1) % buttons.length
        : (idx - 1 + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus();
  };

  const baseNumbersCount = allWords.filter((w) => w.category === 'numbers').length;

  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#142119] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#D9E2DB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('learn')}
            className="font-display text-xl font-extrabold tracking-tight text-[#142119] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] rounded-md"
          >
            Iguta <span className="text-[#15803D]">Path</span>
          </button>

          {/* Zone 2: Single-line Navigation Links */}
          <nav
            aria-label="Primary navigation"
            onKeyDown={handleHeaderNavKeyDown}
            className="hidden md:flex items-center gap-6 text-sm font-semibold"
          >
            {navItems.map((item) => {
              const active = !activeSession && activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNav(item.key)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#15803D] border-[#15803D]'
                      : 'text-[#4F6356] border-transparent hover:text-[#142119]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Sound, Reminders & Account Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleSfx}
              aria-label={sfxEnabled ? 'Mute app sound effects' : 'Enable app sound effects'}
              title={sfxEnabled ? 'Sound effects on' : 'Sound effects muted'}
              className="p-2 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-[#142119] hover:bg-[#EBF5EE] hover:text-[#15803D] transition-colors cursor-pointer shrink-0"
            >
              {sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#4F6356]" />}
            </button>
            <button
              type="button"
              onClick={() => setShowNotificationsModal(true)}
              aria-label="Daily practice notifications"
              title="Daily practice reminders"
              className="relative p-2 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-[#142119] hover:bg-[#EBF5EE] hover:text-[#15803D] transition-colors cursor-pointer shrink-0"
            >
              <Bell className="w-4 h-4" />
              {reminderPrefs.enabled && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#15803D]"
                />
              )}
            </button>
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-xs font-semibold text-[#142119] hover:bg-[#FDF2F3] hover:text-[#C81E2B] hover:border-[#C81E2B]/30 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleOpenAuth('signup')}
                className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-[#15803D] border-b-2 border-[#14532D] text-xs font-semibold text-white hover:bg-[#166534] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Account Verification / Feedback Banners */}
      {user && !user.emailVerified && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 w-full">
          <div className="rounded-2xl bg-[#EBF5EE] border border-[#15803D]/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 text-xs text-[#142119]">
              <MailCheck className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Verify <strong>{user.email}</strong> via the link sent to your inbox so your XP and progress sync to the cloud.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={verifyingBusy}
                onClick={handleRefreshVerification}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                I've Verified — Sync Now
              </button>
              <button
                type="button"
                disabled={verifyingBusy}
                onClick={handleResendVerification}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#D9E2DB] text-xs font-semibold text-[#142119] hover:bg-[#F6F8F6] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                Resend Email
              </button>
            </div>
          </div>
        </div>
      )}

      {authNotice && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 w-full">
          <div className="rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 px-4 py-2.5 text-xs font-medium text-[#14532D] flex items-center justify-between gap-3">
            <span>{authNotice}</span>
            <button
              type="button"
              onClick={() => setAuthNotice(null)}
              className="text-xs font-bold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {authError && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 w-full">
          <div className="rounded-xl bg-[#FDF2F3] border border-[#C81E2B]/30 px-4 py-2.5 text-xs font-medium text-[#9F1220]">
            {authError}
          </div>
        </div>
      )}

      {/* Main Content Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7 pb-24 md:pb-12">
        {activeSession ? (
          <QuizRunner
            title={activeSession.title}
            mode={activeSession.mode}
            questions={activeSession.questions}
            hearts={learner.hearts}
            onLoseHeart={() =>
              commitLearnerUpdate((prev) => ({
                ...prev,
                hearts: Math.max(0, prev.hearts - 1),
              }))
            }
            onComplete={handleQuizComplete}
            onExit={() => setActiveSession(null)}
          />
        ) : activeTab === 'learn' ? (
          <LearnView
            units={LEARNING_UNITS}
            allWords={allWords}
            learner={learner}
            todayKey={todayKey}
            topLearners={rankedTotal}
            onStartLesson={handleStartLesson}
            onStartDailyQuiz={handleStartDailyQuiz}
            onNavigate={handleNav}
            onOpenSentences={handleOpenSentences}
          />
        ) : activeTab === 'flashcards' ? (
          <FlashcardsView
            words={allWords}
            masteredWordIds={learner.masteredWordIds}
            onRateWord={handleRateFlashcard}
          />
        ) : activeTab === 'dictionary' ? (
          <DictionaryView
            words={allWords}
            sentences={allSentences}
            mode={dictionaryMode}
            onModeChange={setDictionaryMode}
            masteredWordIds={learner.masteredWordIds}
            onToggleMastered={handleToggleMastered}
            customWordIds={customWordIds}
            onStartSentenceQuiz={handleStartSentenceQuiz}
            onSyncDeviceCache={handleSyncDeviceCache}
          />
        ) : activeTab === 'history' ? (
          <HistoryView
            entries={allHistoryEntries}
            currentUserId={user?.uid || 'guest-local'}
            isAdmin={adminFlag}
            isSignedIn={Boolean(user)}
            onAddEntry={handleAddHistory}
            onDeleteEntry={handleDeleteHistory}
          />
        ) : activeTab === 'leaderboard' ? (
          <LeaderboardView
            rankedTotal={rankedTotal}
            rankedWeekly={rankedWeekly}
            rankedStreak={rankedStreak}
            learner={learner}
            isSignedIn={Boolean(user && user.emailVerified && authReady)}
            onSignIn={() => handleOpenAuth('signup')}
            onUpdateDisplayName={handleUpdateDisplayName}
          />
        ) : activeTab === 'admin' && adminFlag ? (
          <AdminDashboardView
            totalWordsCount={allWords.length}
            baseNumbersCount={baseNumbersCount}
            allWords={allWords}
            allSentences={allSentences}
            customWords={customWords}
            customSentences={customSentences}
            recordedClips={recordedClips}
            historyEntries={allHistoryEntries}
            isSignedIn={Boolean(user)}
            isAdmin={adminFlag}
            onSignIn={() => handleOpenAuth('signin')}
            onCreateWord={handleCreateWord}
            onBulkCreateWords={handleBulkCreateWords}
            onUpdateWord={handleUpdateWord}
            onDeleteWord={handleDeleteWord}
            onCreateSentence={handleCreateSentence}
            onUpdateSentence={handleUpdateSentence}
            onDeleteSentence={handleDeleteSentence}
            onSaveVoiceClip={handleSaveVoiceClip}
            onDeleteVoiceClip={handleDeleteVoiceClip}
            onDeleteHistory={handleDeleteHistory}
          />
        ) : (
          <LearnView
            units={LEARNING_UNITS}
            allWords={allWords}
            learner={learner}
            todayKey={todayKey}
            topLearners={rankedTotal}
            onStartLesson={handleStartLesson}
            onStartDailyQuiz={handleStartDailyQuiz}
            onNavigate={handleNav}
            onOpenSentences={handleOpenSentences}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="hidden md:block border-t border-[#D9E2DB] bg-white">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#4F6356]">
          <span>Iguta Path · Preserving the Anaguta (Iguta) language of Jos North, Plateau State</span>
          <span>Data attributed to Shimizu (1979), MPI Numeral Systems, Ado (2017) &amp; Anaguta heritage archives</span>
        </div>
      </footer>

      {/* Compact Mobile Bottom Navigation (56px, well under 15% of 844px viewport) */}
      <nav
        aria-label="Mobile navigation"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white border-t border-[#D9E2DB] grid ${
          adminFlag ? 'grid-cols-6' : 'grid-cols-5'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = !activeSession && activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNav(item.key)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                active ? 'text-[#15803D]' : 'text-[#4F6356]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <AuthModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        defaultMode={authModalMode}
        onAuthSuccess={(message) => {
          if (message) setAuthNotice(message);
        }}
      />

      <NotificationsModal
        open={showNotificationsModal}
        onClose={() => setShowNotificationsModal(false)}
        prefs={reminderPrefs}
        onSavePrefs={handleSaveReminderPrefs}
      />

      <OfflineIndicator />
    </div>
  );
}
