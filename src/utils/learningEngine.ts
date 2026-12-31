import type { IgutaWord, LearningUnit } from '../data/anagutaDatabase';

export type QuizQuestionType =
  | 'iguta-to-english'
  | 'english-to-iguta'
  | 'audio-listen'
  | 'match-pairs'
  | 'type-iguta';

export interface QuizPairItem {
  id: string;
  iguta: string;
  phonetic: string;
  english: string;
}

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  hint?: string;
  word: IgutaWord;
  options: { id: string; label: string; sublabel?: string; isCorrect: boolean }[];
  pairs?: QuizPairItem[];
  shuffledPairTargets?: { id: string; label: string }[];
}

export interface LearnerState {
  uid: string;
  displayName: string;
  avatarColor: 'green' | 'red' | 'forest' | 'crimson' | 'emerald';
  isPublic: boolean;
  xp: number;
  weeklyXp: number;
  streak: number;
  longestStreak: number;
  hearts: number;
  lastPracticeDate: string;
  dailyQuizCompletedDate: string;
  completedLessons: string[];
  masteredWordIds: string[];
}

export type ReviewRating = 'again' | 'good' | 'easy';

export interface RankedLearner {
  uid: string;
  displayName: string;
  avatarColor: 'green' | 'red' | 'forest' | 'crimson' | 'emerald';
  xp: number;
  weeklyXp: number;
  streak: number;
  clanNote?: string;
  isCurrentUser: boolean;
  rank: number;
}

export function getTodayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKeyDaysDiff(prevKey: string, nextKey: string): number | null {
  if (!prevKey || !nextKey) return null;
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(prevKey);
  const n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nextKey);
  if (!p || !n) return null;
  const prevUtc = Date.UTC(Number(p[1]), Number(p[2]) - 1, Number(p[3]));
  const nextUtc = Date.UTC(Number(n[1]), Number(n[2]) - 1, Number(n[3]));
  return Math.round((nextUtc - prevUtc) / 86400000);
}

export function calculateUpdatedStreak(
  currentStreak: number,
  longestStreak: number,
  lastPracticeDate: string,
  todayKey: string,
): { streak: number; longestStreak: number; lastPracticeDate: string; incremented: boolean } {
  const diff = parseDateKeyDaysDiff(lastPracticeDate, todayKey);
  if (diff === 0) {
    return {
      streak: Math.max(1, currentStreak),
      longestStreak: Math.max(longestStreak, Math.max(1, currentStreak)),
      lastPracticeDate: todayKey,
      incremented: false,
    };
  }
  const nextStreak = diff === 1 ? currentStreak + 1 : 1;
  return {
    streak: nextStreak,
    longestStreak: Math.max(longestStreak, nextStreak),
    lastPracticeDate: todayKey,
    incremented: true,
  };
}

export function calculateXpReward(
  correctCount: number,
  totalCount: number,
  mode: 'lesson' | 'daily_quiz' | 'flashcard_review',
): number {
  if (totalCount <= 0) return 0;
  const accuracy = correctCount / totalCount;
  const perfectBonus = accuracy === 1 ? 10 : 0;
  if (mode === 'daily_quiz') return correctCount * 8 + 15 + perfectBonus;
  if (mode === 'lesson') return correctCount * 5 + 10 + perfectBonus;
  return correctCount * 2;
}

export function getLevelInfo(xp: number): {
  level: number;
  title: string;
  progressPercent: number;
  xpIntoLevel: number;
  xpForNext: number;
} {
  const safeXp = Math.max(0, xp);
  const perLevel = 120;
  const level = Math.floor(safeXp / perLevel) + 1;
  const xpIntoLevel = safeXp % perLevel;
  const titles = [
    'Plateau Newcomer',
    'Word Seeker',
    'Hill Speaker',
    'Base-12 Counter',
    'Drum Keeper',
    'Iguta Storyteller',
    'Shere Scholar',
  ];
  const title = titles[Math.min(level - 1, titles.length - 1)];
  return {
    level,
    title,
    progressPercent: Math.round((xpIntoLevel / perLevel) * 100),
    xpIntoLevel,
    xpForNext: perLevel - xpIntoLevel,
  };
}

/** Deterministic PRNG (Mulberry32) so daily quizzes stay consistent all day. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeIgutaForTyping(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ɛ/g, 'e')
    .replace(/ɔ/g, 'o')
    .replace(/ŋ/g, 'ng')
    .replace(/ʃ/g, 'sh')
    .replace(/ʒ/g, 'zh')
    .replace(/[ːʔ]/g, '')
    .replace(/['’".,!?;:()\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isTypingAnswerCorrect(
  userInput: string,
  word: Pick<IgutaWord, 'iguta'>,
): boolean {
  const normalizedInput = normalizeIgutaForTyping(userInput);
  if (!normalizedInput) return false;
  const variants = word.iguta
    .split(/[\/,]/)
    .map((v) => normalizeIgutaForTyping(v))
    .filter(Boolean);
  return variants.includes(normalizedInput);
}

export function buildQuizQuestions(
  targetWords: IgutaWord[],
  allWords: IgutaWord[],
  seedStr: string,
  maxQuestions: number,
): QuizQuestion[] {
  const rng = mulberry32(hashString(seedStr));
  const pool = shuffleWithRng(targetWords, rng).slice(0, maxQuestions);
  const questionTypes: QuizQuestionType[] = [
    'iguta-to-english',
    'english-to-iguta',
    'audio-listen',
    'match-pairs',
    'type-iguta',
    'iguta-to-english',
  ];

  return pool.map((word, idx) => {
    const type =
      idx === 3 && allWords.length >= 4
        ? 'match-pairs'
        : questionTypes[idx % questionTypes.length];

    if (type === 'match-pairs') {
      const uniqueCandidates: IgutaWord[] = [];
      const seenEnglish = new Set<string>();
      const seenIguta = new Set<string>();
      for (const candidate of shuffleWithRng([...targetWords, ...allWords], rng)) {
        if (seenEnglish.has(candidate.english) || seenIguta.has(candidate.iguta)) continue;
        seenEnglish.add(candidate.english);
        seenIguta.add(candidate.iguta);
        uniqueCandidates.push(candidate);
        if (uniqueCandidates.length >= 4) break;
      }

      const pairs: QuizPairItem[] = uniqueCandidates.map((c) => ({
        id: c.id,
        iguta: c.iguta,
        phonetic: c.phonetic,
        english: c.english,
      }));

      const shuffledPairTargets = shuffleWithRng(
        pairs.map((p) => ({ id: p.id, label: p.english })),
        rng,
      );

      return {
        id: `${seedStr}-match-${idx}`,
        type: 'match-pairs',
        prompt: 'Match each Iguta word with its English meaning',
        word: uniqueCandidates[0] || word,
        options: [],
        pairs,
        shuffledPairTargets,
      };
    }

    if (type === 'type-iguta') {
      return {
        id: `${seedStr}-${word.id}-type-${idx}`,
        type: 'type-iguta',
        prompt: `Type "${word.english}" in Iguta`,
        hint: `Syllables: ${word.phonetic}`,
        word,
        options: [],
      };
    }

    const sameCategory = allWords.filter(
      (w) => w.id !== word.id && w.category === word.category,
    );
    const otherWords = allWords.filter(
      (w) => w.id !== word.id && w.category !== word.category,
    );
    const distractors = shuffleWithRng(
      [...shuffleWithRng(sameCategory, rng).slice(0, 3), ...otherWords],
      rng,
    )
      .filter((w) => w.english !== word.english && w.iguta !== word.iguta)
      .slice(0, 3);

    const choices = shuffleWithRng([word, ...distractors], rng).map((c) => {
      if (type === 'english-to-iguta') {
        return {
          id: c.id,
          label: c.iguta,
          sublabel: c.phonetic,
          isCorrect: c.id === word.id,
        };
      }
      return {
        id: c.id,
        label: c.english,
        sublabel: c.partOfSpeech,
        isCorrect: c.id === word.id,
      };
    });

    const prompt =
      type === 'iguta-to-english'
        ? `What does "${word.iguta}" mean?`
        : type === 'english-to-iguta'
          ? `How do you say "${word.english}" in Iguta?`
          : 'Listen closely and choose the meaning';

    return {
      id: `${seedStr}-${word.id}-${idx}`,
      type,
      prompt,
      hint: type === 'audio-listen' ? `Syllables: ${word.phonetic}` : word.exampleNote,
      word,
      options: choices,
    };
  });
}

export function buildLessonQuestions(
  unit: LearningUnit,
  lessonIndex: number,
  allWords: IgutaWord[],
): QuizQuestion[] {
  const unitWords = allWords.filter((w) => unit.wordIds.includes(w.id));
  const half = Math.ceil(unitWords.length / unit.lessonCount);
  const start = Math.max(0, (lessonIndex - 1) * half);
  const slice = unitWords.slice(start, start + half);
  const selected = slice.length >= 4 ? slice : unitWords.slice(0, 5);
  return buildQuizQuestions(selected, allWords, `${unit.id}-l${lessonIndex}`, 5);
}

export function buildDailyQuizQuestions(
  allWords: IgutaWord[],
  dateKey: string,
): QuizQuestion[] {
  return buildQuizQuestions(allWords, allWords, `daily-${dateKey}`, 6);
}

export function getLessonKey(unitId: string, lessonIndex: number): string {
  return `${unitId}-l${lessonIndex}`;
}

export function applyFlashcardReview(
  masteredWordIds: string[],
  wordId: string,
  rating: ReviewRating,
): string[] {
  const set = new Set(masteredWordIds);
  if (rating === 'again') {
    set.delete(wordId);
  } else {
    set.add(wordId);
  }
  return Array.from(set).slice(0, 650);
}

export function filterDictionaryWords(
  words: IgutaWord[],
  query: string,
  category: string,
): IgutaWord[] {
  const q = query.trim().toLowerCase();
  return words.filter((w) => {
    const matchesCategory = category === 'all' || w.category === category;
    if (!matchesCategory) return false;
    if (!q) return true;
    return (
      w.iguta.toLowerCase().includes(q) ||
      w.english.toLowerCase().includes(q) ||
      w.phonetic.toLowerCase().includes(q) ||
      w.partOfSpeech.toLowerCase().includes(q) ||
      (w.culturalNote?.toLowerCase().includes(q) ?? false) ||
      (w.variant?.toLowerCase().includes(q) ?? false)
    );
  });
}

/** Decompose an integer 1..143 into Iguta duodecimal (base-12) components. */
export function decomposeBase12(value: number): {
  value: number;
  dozens: number;
  remainder: number;
  igutaPhrase: string;
  mathNote: string;
} {
  const safe = Math.max(1, Math.min(143, Math.floor(value)));
  const digits = [
    '',
    'dínkā',
    'rɛ̀ːpú',
    'tààrū',
    'nàːnzī',
    'ʃùːbì',
    'twàːsì',
    'súnāːrí',
    'ùrū',
    'tɔ̀rbɔ̀',
    'būtúːrú',
    'bɛ̀rɛ̀ŋ',
  ];
  const dozens = Math.floor(safe / 12);
  const remainder = safe % 12;

  if (dozens === 0) {
    return {
      value: safe,
      dozens: 0,
      remainder: safe,
      igutaPhrase: digits[safe],
      mathNote: `Single digit (${safe})`,
    };
  }
  if (dozens === 1 && remainder === 0) {
    return {
      value: 12,
      dozens: 1,
      remainder: 0,
      igutaPhrase: 'rūkūrə̀',
      mathNote: 'One dozen (12)',
    };
  }
  if (dozens === 1) {
    return {
      value: safe,
      dozens: 1,
      remainder,
      igutaPhrase: `rūkūrə̀ nə̀ ${digits[remainder]}`,
      mathNote: `12 + ${remainder}`,
    };
  }
  if (remainder === 0) {
    return {
      value: safe,
      dozens,
      remainder: 0,
      igutaPhrase: `àkùr ${digits[dozens]}`,
      mathNote: `12 × ${dozens}`,
    };
  }
  return {
    value: safe,
    dozens,
    remainder,
    igutaPhrase: `àkùr ${digits[dozens]} nə̀ ${digits[remainder]}`,
    mathNote: `(12 × ${dozens}) + ${remainder}`,
  };
}

export function buildLeaderboard(
  currentUser: LearnerState,
  cloudLearners: Omit<RankedLearner, 'rank' | 'isCurrentUser'>[],
  sortBy: 'xp' | 'weeklyXp' | 'streak',
): RankedLearner[] {
  const byId = new Map<string, Omit<RankedLearner, 'rank' | 'isCurrentUser'>>();

  for (const item of cloudLearners) {
    byId.set(item.uid, item);
  }
  byId.set(currentUser.uid, {
    uid: currentUser.uid,
    displayName: currentUser.displayName,
    avatarColor: currentUser.avatarColor,
    xp: currentUser.xp,
    weeklyXp: currentUser.weeklyXp,
    streak: currentUser.streak,
    clanNote: 'You',
  });

  const sorted = Array.from(byId.values()).sort((a, b) => {
    const diff = b[sortBy] - a[sortBy];
    if (diff !== 0) return diff;
    return b.xp - a.xp;
  });

  return sorted.map((entry, idx) => ({
    ...entry,
    isCurrentUser: entry.uid === currentUser.uid,
    rank: idx + 1,
  }));
}

export function sanitizeDisplayName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ').slice(0, 48);
  return trimmed.length > 0 ? trimmed : 'Learner';
}

export function buildSentenceQuizQuestions(
  sentences: {
    id: string;
    iguta: string;
    english: string;
    phonetic: string;
    note?: string;
    source: string;
  }[],
  count = 6,
  seed = 'sentences-practice',
): QuizQuestion[] {
  if (sentences.length < 4) return [];
  const rng = mulberry32(hashString(seed));
  const picked = shuffleWithRng(sentences, rng).slice(0, Math.min(count, sentences.length));

  return picked.map((s, idx) => {
    const type: QuizQuestionType =
      idx % 3 === 0
        ? 'iguta-to-english'
        : idx % 3 === 1
          ? 'english-to-iguta'
          : 'audio-listen';

    const distractors = shuffleWithRng(
      sentences.filter((cand) => cand.id !== s.id && cand.english !== s.english),
      rng,
    ).slice(0, 3);

    const ordered = shuffleWithRng([s, ...distractors], rng);

    const wordAdapter: IgutaWord = {
      id: s.id,
      iguta: s.iguta,
      english: s.english,
      phonetic: s.phonetic,
      ipa: '',
      category: 'culture',
      partOfSpeech: 'sentence',
      unitId: 'sentences',
      source: s.source,
    };

    const options = ordered.map((opt) => ({
      id: opt.id,
      label: type === 'english-to-iguta' ? opt.iguta : opt.english,
      sublabel: type === 'english-to-iguta' ? opt.phonetic : undefined,
      isCorrect: opt.id === s.id,
    }));

    return {
      id: `sq-${idx}-${s.id}`,
      type,
      prompt:
        type === 'iguta-to-english'
          ? `What does "${s.iguta}" mean?`
          : type === 'english-to-iguta'
            ? `How do you say "${s.english}" in Iguta?`
            : 'Listen closely and choose the matching meaning',
      hint: s.note,
      word: wordAdapter,
      options,
    };
  });
}

