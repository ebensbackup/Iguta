import test from 'node:test';
import assert from 'node:assert/strict';
import { IGUTA_WORDS, LEARNING_UNITS } from '../data/anagutaDatabase';
import { IGUTA_SENTENCES } from '../data/igutaSentences';
import {
  buildMergedAppAudioBundle,
  mergeAudioIntoSentences,
  mergeAudioIntoWords,
} from '../data/bundledAudioClips';
import {
  applyFlashcardReview,
  buildDailyQuizQuestions,
  buildLeaderboard,
  buildLessonQuestions,
  buildQuizQuestions,
  buildSentenceQuizQuestions,
  calculateUpdatedStreak,
  calculateXpReward,
  decomposeBase12,
  filterDictionaryWords,
  getLevelInfo,
  isTypingAnswerCorrect,
  normalizeIgutaForTyping,
} from './learningEngine';

test('anaguta database maps 100% of documented 560+ words across expanded learning units', () => {
  assert.ok(IGUTA_WORDS.length >= 560, `Expected >= 560 words, got ${IGUTA_WORDS.length}`);
  assert.equal(LEARNING_UNITS.length, 17);
  const ids = new Set(IGUTA_WORDS.map((w) => w.id));
  assert.equal(ids.size, IGUTA_WORDS.length);

  const coveredIds = new Set<string>();
  let totalLessons = 0;
  for (const unit of LEARNING_UNITS) {
    assert.ok(unit.wordIds.length > 0, `Unit ${unit.id} has no wordIds`);
    totalLessons += unit.lessonCount;
    for (const wordId of unit.wordIds) {
      assert.ok(ids.has(wordId), `Missing wordId ${wordId} referenced by ${unit.id}`);
      coveredIds.add(wordId);
    }
  }
  assert.equal(
    coveredIds.size,
    IGUTA_WORDS.length,
    `Expected all ${IGUTA_WORDS.length} words in learning units, covered ${coveredIds.size}`,
  );
  assert.ok(totalLessons <= 120, `Total lessons (${totalLessons}) must fit within 120-entry limit`);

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

test('typing normalization handles Iguta tone marks, special vowels, and slash variants', () => {
  assert.equal(normalizeIgutaForTyping('rūkūrə̀'), 'rukure');
  assert.equal(normalizeIgutaForTyping('bɛ̀rɛ̀ŋ'), 'bereng');
  assert.equal(normalizeIgutaForTyping('ʃùːbì'), 'shubi');
  assert.equal(isTypingAnswerCorrect('mmini', { iguta: 'mmìnì' }), true);
  assert.equal(isTypingAnswerCorrect('bereng', { iguta: 'bɛ̀rɛ̀ŋ' }), true);
  assert.equal(isTypingAnswerCorrect('dinka', { iguta: 'dínkā / dínkà' }), true);
  assert.equal(isTypingAnswerCorrect('wrongword', { iguta: 'mmìnì' }), false);
});

test('daily quiz generator is deterministic and includes match-pairs and typing questions', () => {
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
  assert.ok(q1.some((q) => q.type === 'match-pairs'));
  assert.ok(q1.some((q) => q.type === 'type-iguta'));

  for (const q of q1) {
    if (q.type === 'match-pairs') {
      assert.equal(q.pairs?.length, 4);
      assert.equal(q.shuffledPairTargets?.length, 4);
    } else if (q.type === 'type-iguta') {
      assert.ok(q.word.iguta.length > 0);
    } else {
      assert.equal(q.options.length, 4);
      assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
    }
  }
});

test('lesson builder creates valid questions across every unit and lesson', () => {
  for (const unit of LEARNING_UNITS) {
    for (let lessonIdx = 1; lessonIdx <= unit.lessonCount; lessonIdx++) {
      const qs = buildLessonQuestions(unit, lessonIdx, IGUTA_WORDS);
      assert.ok(qs.length >= 4, `${unit.id} lesson ${lessonIdx} had too few questions`);
      for (const q of qs) {
        if (q.type === 'match-pairs') {
          assert.ok((q.pairs?.length || 0) >= 3);
        } else if (q.type !== 'type-iguta') {
          assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
        }
      }
    }
  }
  const explicitMatch = buildQuizQuestions(IGUTA_WORDS.slice(0, 6), IGUTA_WORDS, 'seed-check', 6);
  assert.equal(explicitMatch[3].type, 'match-pairs');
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
    [
      {
        uid: 'cloud-user-1',
        displayName: 'Bulus N.',
        avatarColor: 'green',
        xp: 640,
        weeklyXp: 215,
        streak: 14,
      },
    ],
    'xp',
  );
  assert.equal(ranked[0].uid, 'guest-me');
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].uid, 'cloud-user-1');
  assert.equal(ranked[1].rank, 2);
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

test('audio clips merge directly into words, sentences, and exported app bundle', () => {
  const sampleWord = IGUTA_WORDS[0];
  const sampleSentence = IGUTA_SENTENCES[0];
  const clipMap = {
    [sampleWord.id]: {
      targetId: sampleWord.id,
      targetType: 'word' as const,
      mimeType: 'audio/webm',
      audioDataUrl: 'data:audio/webm;base64,AAAA',
      durationMs: 950,
    },
    [sampleSentence.id]: {
      targetId: sampleSentence.id,
      targetType: 'sentence' as const,
      mimeType: 'audio/mp4',
      audioDataUrl: 'data:audio/mp4;base64,BBBB',
      durationMs: 1400,
    },
  };

  const mergedWords = mergeAudioIntoWords([sampleWord], clipMap);
  assert.equal(mergedWords[0].audioDataUrl, 'data:audio/webm;base64,AAAA');
  assert.equal(mergedWords[0].audioMimeType, 'audio/webm');
  assert.equal(mergedWords[0].audioDurationMs, 950);

  const mergedSentences = mergeAudioIntoSentences([sampleSentence], clipMap);
  assert.equal(mergedSentences[0].audioDataUrl, 'data:audio/mp4;base64,BBBB');
  assert.equal(mergedSentences[0].audioDurationMs, 1400);

  const bundle = buildMergedAppAudioBundle({
    words: [sampleWord],
    sentences: [sampleSentence],
    clips: clipMap,
  });
  assert.equal(bundle.words[0].audioDataUrl, 'data:audio/webm;base64,AAAA');
  assert.equal(bundle.sentences[0].audioDataUrl, 'data:audio/mp4;base64,BBBB');
});
