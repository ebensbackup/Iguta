import test from 'node:test';
import assert from 'node:assert/strict';
import { IGUTA_WORDS, LEARNING_UNITS, COMMUNITY_LEARNERS } from '../data/anagutaDatabase';
import { IGUTA_SENTENCES } from '../data/igutaSentences';
import {
  applyFlashcardReview,
  buildDailyQuizQuestions,
  buildLeaderboard,
  buildLessonQuestions,
  buildSentenceQuizQuestions,
  calculateUpdatedStreak,
  calculateXpReward,
  decomposeBase12,
  filterDictionaryWords,
  getLevelInfo,
} from './learningEngine';

test('anaguta database contains real unique entries across all units', () => {
  assert.ok(IGUTA_WORDS.length >= 550, `Expected >= 550 words, got ${IGUTA_WORDS.length}`);
  assert.equal(LEARNING_UNITS.length, 7);
  const ids = new Set(IGUTA_WORDS.map((w) => w.id));
  assert.equal(ids.size, IGUTA_WORDS.length);
  for (const unit of LEARNING_UNITS) {
    assert.ok(unit.wordIds.length > 0, `Unit ${unit.id} has no wordIds`);
    for (const wordId of unit.wordIds) {
      assert.ok(ids.has(wordId), `Missing wordId ${wordId} referenced by ${unit.id}`);
    }
  }
  assert.ok(ids.has('ado-a399-fingernail'));
  assert.ok(ids.has('ado-a400-pigeon'));
  assert.ok(ids.has('ado-b66-those'));
  for (const w of IGUTA_WORDS) {
    assert.ok(w.iguta.length > 0);
    assert.ok(w.english.length > 0);
    assert.ok(w.phonetic.length > 0);
    assert.ok(w.source.length > 0);
    assert.ok(!w.phonetic.includes('--'), `Double hyphen in phonetic for ${w.id}: ${w.phonetic}`);
  }
});

test('streak counter increments on consecutive day, holds same day, and resets after gap', () => {
  const first = calculateUpdatedStreak(0, 0, '', '2026-12-30');
  assert.equal(first.streak, 1);
  assert.equal(first.longestStreak, 1);
  assert.equal(first.incremented, true);

  const sameDay = calculateUpdatedStreak(4, 6, '2026-12-30', '2026-12-30');
  assert.equal(sameDay.streak, 4);
  assert.equal(sameDay.longestStreak, 6);
  assert.equal(sameDay.incremented, false);

  const nextDay = calculateUpdatedStreak(4, 4, '2026-12-29', '2026-12-30');
  assert.equal(nextDay.streak, 5);
  assert.equal(nextDay.longestStreak, 5);
  assert.equal(nextDay.incremented, true);

  const afterGap = calculateUpdatedStreak(9, 9, '2026-12-25', '2026-12-30');
  assert.equal(afterGap.streak, 1);
  assert.equal(afterGap.longestStreak, 9);
  assert.equal(afterGap.incremented, true);
});

test('base-12 duodecimal converter matches documented MPI Iguta numerals', () => {
  assert.equal(decomposeBase12(1).igutaPhrase, 'dínkā');
  assert.equal(decomposeBase12(11).igutaPhrase, 'bɛ̀rɛ̀ŋ');
  assert.equal(decomposeBase12(12).igutaPhrase, 'rūkūrə̀');
  assert.equal(decomposeBase12(23).igutaPhrase, 'rūkūrə̀ nə̀ bɛ̀rɛ̀ŋ');
  assert.equal(decomposeBase12(24).igutaPhrase, 'àkùr rɛ̀ːpú');
  assert.equal(decomposeBase12(100).igutaPhrase, 'àkùr ùrū nə̀ nàːnzī');
});

test('daily quiz generator is deterministic for a given date', () => {
  const q1 = buildDailyQuizQuestions(IGUTA_WORDS, '2026-12-30');
  const q2 = buildDailyQuizQuestions(IGUTA_WORDS, '2026-12-30');
  const qNext = buildDailyQuizQuestions(IGUTA_WORDS, '2026-12-31');
  assert.equal(q1.length, 6);
  assert.deepEqual(
    q1.map((q) => q.word.id),
    q2.map((q) => q.word.id),
  );
  assert.notDeepEqual(
    q1.map((q) => q.word.id),
    qNext.map((q) => q.word.id),
  );
  for (const q of q1) {
    assert.equal(q.options.length, 4);
    assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
  }
});

test('lesson builder creates valid multiple-choice questions for every unit and lesson', () => {
  for (const unit of LEARNING_UNITS) {
    for (let lessonIdx = 1; lessonIdx <= unit.lessonCount; lessonIdx++) {
      const qs = buildLessonQuestions(unit, lessonIdx, IGUTA_WORDS);
      assert.ok(qs.length >= 4, `${unit.id} lesson ${lessonIdx} had too few questions`);
      for (const q of qs) {
        assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
      }
    }
  }
});

test('XP rewards, levels, flashcards, dictionary filtering, and leaderboard sorting', () => {
  assert.equal(calculateXpReward(5, 5, 'lesson'), 45);
  assert.equal(calculateXpReward(6, 6, 'daily_quiz'), 73);
  assert.equal(getLevelInfo(250).level, 3);

  const afterEasy = applyFlashcardReview([], 'w-mmini', 'easy');
  assert.deepEqual(afterEasy, ['w-mmini']);
  const afterAgain = applyFlashcardReview(afterEasy, 'w-mmini', 'again');
  assert.deepEqual(afterAgain, []);

  const waterHits = filterDictionaryWords(IGUTA_WORDS, 'mmini', 'all');
  assert.ok(waterHits.some((w) => w.id === 'w-mmini'));
  const numHits = filterDictionaryWords(IGUTA_WORDS, '', 'numbers');
  assert.ok(numHits.length >= 12);

  const ranked = buildLeaderboard(
    {
      uid: 'guest-me',
      displayName: 'You',
      avatarColor: 'red',
      isPublic: true,
      xp: 900,
      weeklyXp: 300,
      streak: 1,
      longestStreak: 1,
      hearts: 5,
      lastPracticeDate: '2026-12-30',
      dailyQuizCompletedDate: '',
      completedLessons: [],
      masteredWordIds: [],
    },
    COMMUNITY_LEARNERS,
    'xp',
  );
  assert.equal(ranked[0].uid, 'guest-me');
  assert.equal(ranked[0].rank, 1);
});

test('documented Iguta sentences dataset is clean and powers sentence quizzes', () => {
  assert.ok(IGUTA_SENTENCES.length >= 45, `Expected >= 45 sentences, got ${IGUTA_SENTENCES.length}`);
  const ids = new Set(IGUTA_SENTENCES.map((s) => s.id));
  assert.equal(ids.size, IGUTA_SENTENCES.length);
  for (const s of IGUTA_SENTENCES) {
    assert.ok(s.iguta.length > 0);
    assert.ok(s.english.length > 0);
    assert.ok(s.phonetic.length > 0);
    assert.ok(s.source.length > 0);
    assert.ok(!/john doe/i.test(s.iguta) && !/john doe/i.test(s.english));
  }
  const quiz = buildSentenceQuizQuestions(IGUTA_SENTENCES, 6, '2026-12-30');
  assert.equal(quiz.length, 6);
  for (const q of quiz) {
    assert.equal(q.options.length, 4);
    assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
    if (q.type === 'iguta-to-english') {
      assert.ok(q.prompt.includes(q.word.iguta), `Prompt missing Iguta sentence: ${q.prompt}`);
    } else if (q.type === 'english-to-iguta') {
      assert.ok(q.prompt.includes(q.word.english), `Prompt missing English sentence: ${q.prompt}`);
    }
  }
});
