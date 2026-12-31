import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  History,
  Layers,
  LogIn,
  LogOut,
  Map as MapIcon,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import {
  COMMUNITY_LEARNERS,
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
  auth,
  createCloudHistoryEntry,
  createCloudWord,
  deleteCloudHistoryEntry,
  deleteCloudWord,
  fetchHistoryEntries,
  fetchPublishedCustomWords,
  fetchPublicLeaderboard,
  isAdminUser,
  loadOrCreateLearnerProfile,
  recordQuizEntry,
  saveLearnerProgress,
  signInWithGoogle,
  signOutLearner,
  syncPrivateProfile,
  testConnection,
  updateCloudWord,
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
import { slugifyRecordId } from './utils/wordValidator';
import { LearnView } from './components/LearnView';
import { QuizRunner } from './components/QuizRunner';
import { FlashcardsView } from './components/FlashcardsView';
import { DictionaryView } from './components/DictionaryView';
import { LeaderboardView } from './components/LeaderboardView';
import { HistoryView } from './components/HistoryView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

type TabKey = 'learn' | 'flashcards' | 'dictionary' | 'history' | 'leaderboard' | 'admin';

const VALID_TABS: TabKey[] = [
  'learn',
  'flashcards',
  'dictionary',
  'history',
  'leaderboard',
  'admin',
];

function getInitialTab(): TabKey {
  if (typeof window === 'undefined') return 'learn';
  const param = new URLSearchParams(window.location.search).get('tab');
  return param && VALID_TABS.includes(param as TabKey) ? (param as TabKey) : 'learn';
}

const STORAGE_LEARNER = 'iguta_path_learner_v1';
const STORAGE_WORDS = 'iguta_path_custom_words_v1';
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

  const [learner, setLearner] = useState<LearnerState>(() =>
    readStorage<LearnerState>(STORAGE_LEARNER, DEFAULT_LEARNER),
  );
  const [localWords, setLocalWords] = useState<IgutaWord[]>(() =>
    readStorage<IgutaWord[]>(STORAGE_WORDS, []),
  );
  const [cloudWords, setCloudWords] = useState<IgutaWord[]>([]);
  const [localHistory, setLocalHistory] = useState<HistoryItem[]>(() =>
    readStorage<HistoryItem[]>(STORAGE_HISTORY, []),
  );
  const [cloudHistory, setCloudHistory] = useState<HistoryItem[]>([]);
  const [cloudLeaderboard, setCloudLeaderboard] = useState<
    Omit<RankedLearner, 'rank' | 'isCurrentUser'>[]
  >([]);
  const [activeSession, setActiveSession] = useState<ActiveQuizSession | null>(null);

  const todayKey = useMemo(() => getTodayKey(), []);
  const adminFlag = isAdminUser(user);

  // Initial Firestore connectivity verification
  useEffect(() => {
    void testConnection();
  }, []);

  // Persist guest/local caches
  useEffect(() => {
    writeStorage(STORAGE_LEARNER, learner);
  }, [learner]);

  useEffect(() => {
    writeStorage(STORAGE_WORDS, localWords);
  }, [localWords]);

  useEffect(() => {
    writeStorage(STORAGE_HISTORY, localHistory);
  }, [localHistory]);

  // Auth listener & cloud sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setAuthReady(true);
        setCloudLeaderboard([]);
        setCloudWords([]);
        setCloudHistory([]);
        return;
      }

      try {
        await syncPrivateProfile(nextUser);
        const guestSeed = readStorage<LearnerState>(STORAGE_LEARNER, DEFAULT_LEARNER);
        const synced = await loadOrCreateLearnerProfile(nextUser, guestSeed);
        setLearner(synced);

        const [lb, cw, ch] = await Promise.all([
          fetchPublicLeaderboard(),
          fetchPublishedCustomWords(isAdminUser(nextUser)),
          fetchHistoryEntries(),
        ]);
        setCloudLeaderboard(lb);
        setCloudWords(cw.map(cloudWordToIgutaWord));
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
        console.error('Cloud sync notice:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  const customWords = useMemo(() => {
    const map = new Map<string, IgutaWord>();
    for (const w of localWords) map.set(w.id, w);
    for (const w of cloudWords) map.set(w.id, w);
    return Array.from(map.values());
  }, [localWords, cloudWords]);

  const customWordIds = useMemo(() => new Set(customWords.map((w) => w.id)), [customWords]);

  const allWords = useMemo(() => [...IGUTA_WORDS, ...customWords], [customWords]);

  const allHistoryEntries = useMemo(() => {
    const map = new Map<string, HistoryItem>();
    for (const item of SEED_HISTORY_ENTRIES) map.set(item.id, item);
    for (const item of localHistory) map.set(item.id, item);
    for (const item of cloudHistory) map.set(item.id, item);
    return Array.from(map.values());
  }, [localHistory, cloudHistory]);

  const baseLearnersPool = useMemo(() => {
    const merged = new Map<string, Omit<RankedLearner, 'rank' | 'isCurrentUser'>>();
    for (const c of COMMUNITY_LEARNERS) merged.set(c.uid, c);
    for (const c of cloudLeaderboard) merged.set(c.uid, c);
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
      if (user && next.uid === user.uid) {
        void saveLearnerProgress(next).catch((err) => console.error('Save progress failed:', err));
      }
      return next;
    });
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    await signOutLearner();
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
    const sourcePool = pool.length >= 4 ? pool : IGUTA_SENTENCES;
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
          ? [...prev.completedLessons, activeSession.lessonKey].slice(0, 64)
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

    if (user) {
      void recordQuizEntry({
        mode: activeSession.mode,
        unitId: activeSession.lessonKey || activeSession.unitId,
        score: result.score,
        total: result.total,
        xpEarned: result.xpEarned,
        dateKey: todayKey,
      }).catch((err) => console.error('Quiz history write failed:', err));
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

    if (user) {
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

  const navItems: { key: TabKey; label: string; shortLabel: string; icon: typeof MapIcon }[] = [
    { key: 'learn', label: 'Learn', shortLabel: 'Learn', icon: MapIcon },
    { key: 'flashcards', label: 'Flashcards', shortLabel: 'Cards', icon: Layers },
    { key: 'dictionary', label: 'Dictionary', shortLabel: 'Dict', icon: BookOpen },
    { key: 'history', label: 'History', shortLabel: 'History', icon: History },
    { key: 'leaderboard', label: 'Leaderboard', shortLabel: 'Ranks', icon: Trophy },
    { key: 'admin', label: 'Admin', shortLabel: 'Admin', icon: ShieldCheck },
  ];

  const handleNav = (tab: TabKey) => {
    setActiveSession(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const baseNumbersCount = allWords.filter((w) => w.category === 'numbers').length;

  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#142119] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#D9E2DB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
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

          {/* Zone 3: Install & Sign In Action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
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
                onClick={handleSignIn}
                className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-[#15803D] border-b-2 border-[#14532D] text-xs font-semibold text-white hover:bg-[#166534] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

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
            sentences={IGUTA_SENTENCES}
            mode={dictionaryMode}
            onModeChange={setDictionaryMode}
            masteredWordIds={learner.masteredWordIds}
            onToggleMastered={handleToggleMastered}
            customWordIds={customWordIds}
            onStartSentenceQuiz={handleStartSentenceQuiz}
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
            isSignedIn={Boolean(user && authReady)}
            onSignIn={handleSignIn}
            onUpdateDisplayName={handleUpdateDisplayName}
          />
        ) : (
          <AdminDashboardView
            totalWordsCount={allWords.length}
            baseNumbersCount={baseNumbersCount}
            customWords={customWords}
            historyEntries={allHistoryEntries}
            isSignedIn={Boolean(user)}
            isAdmin={adminFlag}
            userEmail={user?.email || null}
            onSignIn={handleSignIn}
            onCreateWord={handleCreateWord}
            onUpdateWord={handleUpdateWord}
            onDeleteWord={handleDeleteWord}
            onDeleteHistory={handleDeleteHistory}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="hidden md:block border-t border-[#D9E2DB] bg-white">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#4F6356]">
          <span>Iguta Path · Preserving the Anaguta (Iguta) language of Jos North, Plateau State</span>
          <div className="flex items-center gap-4">
            <PWAInstallButton variant="footer" />
            <span>·</span>
            <span>Data attributed to Shimizu (1979), MPI Numeral Systems, Ado (2017) &amp; Anaguta heritage archives</span>
          </div>
        </div>
      </footer>

      {/* Compact Mobile Bottom Navigation (56px, well under 15% of 844px viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white border-t border-[#D9E2DB] grid grid-cols-6"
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

      <OfflineIndicator />
    </div>
  );
}
