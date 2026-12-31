import { useEffect, useRef, useState } from 'react';
import {
  X,
  Heart,
  CheckCircle2,
  XCircle,
  Trophy,
  Flame,
  Zap,
  ArrowRight,
  RotateCcw,
  Check,
  HelpCircle,
} from 'lucide-react';
import type { QuizQuestion } from '../utils/learningEngine';
import { calculateXpReward, isTypingAnswerCorrect } from '../utils/learningEngine';
import { playSoundEffect } from '../utils/soundEffects';
import { AudioButton } from './AudioButton';

interface QuizRunnerProps {
  title: string;
  mode: 'lesson' | 'daily_quiz';
  questions: QuizQuestion[];
  hearts: number;
  onLoseHeart: () => void;
  onComplete: (result: { score: number; total: number; xpEarned: number }) => void;
  onExit: () => void;
}

const IGUTA_DIACRITIC_KEYS = ['à', 'è', 'ì', 'ò', 'ù', 'ə', 'ɛ', 'ɔ', 'ŋ', 'ʃ', 'ʒ'];

export function QuizRunner({
  title,
  mode,
  questions,
  hearts,
  onLoseHeart,
  onComplete,
  onExit,
}: QuizRunnerProps) {
  const [index, setIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [showTypingHint, setShowTypingHint] = useState(false);
  const [selectedLeftPairId, setSelectedLeftPairId] = useState<string | null>(null);
  const [selectedRightPairId, setSelectedRightPairId] = useState<string | null>(null);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [pairMismatchIds, setPairMismatchIds] = useState<[string, string] | null>(null);
  const [pairMistakes, setPairMistakes] = useState(0);

  const [checked, setChecked] = useState(false);
  const [currentPassed, setCurrentPassed] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);

  const typingInputRef = useRef<HTMLInputElement | null>(null);

  const current = questions[index];
  const progressPct =
    questions.length > 0
      ? Math.round(((index + (checked ? 1 : 0)) / questions.length) * 100)
      : 0;
  const selectedOption = current?.options.find((o) => o.id === selectedId);

  const resetQuestionState = () => {
    setSelectedId(null);
    setTypedAnswer('');
    setShowTypingHint(false);
    setSelectedLeftPairId(null);
    setSelectedRightPairId(null);
    setMatchedPairIds([]);
    setPairMismatchIds(null);
    setPairMistakes(0);
    setChecked(false);
    setCurrentPassed(false);
    setFallbackNote(null);
  };

  useEffect(() => {
    if (current?.type === 'type-iguta' && !checked) {
      typingInputRef.current?.focus();
    }
  }, [index, current?.type, checked]);

  const handleCheck = () => {
    if (!current || checked) return;

    if (current.type === 'type-iguta') {
      if (!typedAnswer.trim()) return;
      const passed = isTypingAnswerCorrect(typedAnswer, current.word);
      setChecked(true);
      setCurrentPassed(passed);
      if (passed) {
        playSoundEffect('correct');
        setScore((s) => s + 1);
      } else {
        playSoundEffect('wrong');
        onLoseHeart();
      }
      return;
    }

    if (!selectedId) return;
    const passed = Boolean(selectedOption?.isCorrect);
    setChecked(true);
    setCurrentPassed(passed);
    if (passed) {
      playSoundEffect('correct');
      setScore((s) => s + 1);
    } else {
      playSoundEffect('wrong');
      onLoseHeart();
    }
  };

  const evaluatePairAttempt = (leftId: string, rightId: string) => {
    if (!current?.pairs) return;
    if (leftId === rightId) {
      const nextMatched = [...matchedPairIds, leftId];
      setMatchedPairIds(nextMatched);
      setSelectedLeftPairId(null);
      setSelectedRightPairId(null);
      setPairMismatchIds(null);
      playSoundEffect('correct');

      if (nextMatched.length >= current.pairs.length) {
        const passed = pairMistakes <= 1;
        setChecked(true);
        setCurrentPassed(passed);
        if (passed) {
          setScore((s) => s + 1);
        } else {
          onLoseHeart();
        }
      }
    } else {
      playSoundEffect('wrong');
      setPairMistakes((m) => m + 1);
      setPairMismatchIds([leftId, rightId]);
      window.setTimeout(() => {
        setPairMismatchIds(null);
        setSelectedLeftPairId(null);
        setSelectedRightPairId(null);
      }, 500);
    }
  };

  const handleSelectLeftPair = (id: string) => {
    if (checked || matchedPairIds.includes(id) || pairMismatchIds) return;
    if (selectedRightPairId) {
      evaluatePairAttempt(id, selectedRightPairId);
    } else {
      setSelectedLeftPairId((prev) => (prev === id ? null : id));
    }
  };

  const handleSelectRightPair = (id: string) => {
    if (checked || matchedPairIds.includes(id) || pairMismatchIds) return;
    if (selectedLeftPairId) {
      evaluatePairAttempt(selectedLeftPairId, id);
    } else {
      setSelectedRightPairId((prev) => (prev === id ? null : id));
    }
  };

  const handleInsertChar = (ch: string) => {
    if (checked) return;
    setTypedAnswer((prev) => prev + ch);
    typingInputRef.current?.focus();
  };

  const handleNext = () => {
    if (index + 1 >= questions.length) {
      playSoundEffect('complete');
      setFinished(true);
      const finalScore = score;
      const xpEarned = calculateXpReward(finalScore, questions.length, mode);
      onComplete({ score: finalScore, total: questions.length, xpEarned });
      return;
    }
    playSoundEffect('tap');
    setIndex((i) => i + 1);
    resetQuestionState();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (finished || !current) return;
      const inInput = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

      if (!checked && !inInput && current.options.length > 0 && ['1', '2', '3', '4'].includes(e.key)) {
        const opt = current.options[Number(e.key) - 1];
        if (opt) setSelectedId(opt.id);
      } else if (e.key === 'Enter') {
        if (!checked) {
          if (current.type === 'type-iguta' && typedAnswer.trim()) {
            e.preventDefault();
            handleCheck();
          } else if (current.options.length > 0 && selectedId) {
            e.preventDefault();
            handleCheck();
          }
        } else {
          e.preventDefault();
          handleNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (finished) {
    const xpEarned = calculateXpReward(score, questions.length, mode);
    const pct = Math.round((score / Math.max(1, questions.length)) * 100);
    return (
      <div className="max-w-xl mx-auto py-12 px-4">
        <div className="bg-white border border-[#D9E2DB] rounded-3xl p-8 sm:p-10 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#EBF5EE] text-[#15803D] flex items-center justify-center mx-auto mb-5">
            <Trophy className="w-8 h-8" />
          </div>
          <h2 className="font-display text-3xl font-extrabold text-[#142119]">
            {mode === 'daily_quiz' ? 'Daily Quiz Complete!' : 'Lesson Complete!'}
          </h2>
          <p className="text-sm text-[#4F6356] mt-2">
            {pct === 100
              ? 'Flawless recall! Bonus XP earned for a perfect round.'
              : 'Every round builds your Iguta vocabulary and keeps your streak alive.'}
          </p>

          <div className="grid grid-cols-3 gap-3 my-8">
            <div className="rounded-2xl bg-[#F6F8F6] border border-[#E5ECE6] p-4">
              <div className="text-xs text-[#4F6356] font-medium mb-1">Score</div>
              <div className="font-display text-2xl font-bold text-[#142119] tabular-nums">
                {score}/{questions.length}
              </div>
            </div>
            <div className="rounded-2xl bg-[#EBF5EE] border border-[#15803D]/20 p-4">
              <div className="text-xs text-[#15803D] font-medium mb-1 flex items-center justify-center gap-1">
                <Zap className="w-3.5 h-3.5" />
                XP Earned
              </div>
              <div className="font-display text-2xl font-bold text-[#14532D] tabular-nums">
                +{xpEarned}
              </div>
            </div>
            <div className="rounded-2xl bg-[#FDF2F3] border border-[#C81E2B]/20 p-4">
              <div className="text-xs text-[#C81E2B] font-medium mb-1 flex items-center justify-center gap-1">
                <Flame className="w-3.5 h-3.5" />
                Accuracy
              </div>
              <div className="font-display text-2xl font-bold text-[#9F1220] tabular-nums">
                {pct}%
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="w-full py-3.5 rounded-2xl bg-[#15803D] border-b-4 border-[#14532D] text-white font-semibold text-sm hover:bg-[#166534] transition-all cursor-pointer"
          >
            Back to Learning Path
          </button>
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="max-w-lg mx-auto py-12 text-center">
        <p className="text-[#4F6356] mb-4">No questions available for this lesson.</p>
        <button
          type="button"
          onClick={onExit}
          className="px-5 py-2.5 rounded-xl bg-[#15803D] text-white text-sm font-semibold cursor-pointer"
        >
          Return
        </button>
      </div>
    );
  }

  const promptModeLabel =
    current.type === 'audio-listen'
      ? 'Listening'
      : current.type === 'english-to-iguta'
        ? 'Translate to Iguta'
        : current.type === 'match-pairs'
          ? 'Match Pairs'
          : current.type === 'type-iguta'
            ? 'Type in Iguta'
            : 'Translate to English';

  return (
    <div className="max-w-2xl mx-auto py-4 px-2 sm:px-0">
      {/* Top Progress Header */}
      <div className="flex items-center gap-4 mb-8">
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit quiz"
          className="w-10 h-10 rounded-xl bg-white border border-[#D9E2DB] flex items-center justify-center text-[#4F6356] hover:text-[#142119] hover:bg-[#F6F8F6] cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <div className="flex items-center justify-between text-xs font-medium text-[#4F6356] mb-1.5">
            <span>{title}</span>
            <span className="font-mono tabular-nums">
              {index + 1} / {questions.length}
            </span>
          </div>
          <div className="h-3.5 rounded-full bg-[#E5ECE6] overflow-hidden">
            <div
              className="h-full bg-[#15803D] rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#C81E2B] tabular-nums shrink-0">
          <Heart className="w-5 h-5 fill-[#C81E2B]" />
          <span>{hearts}</span>
        </div>
      </div>

      {/* Prompt Card */}
      <div className="bg-white border border-[#D9E2DB] rounded-3xl p-6 sm:p-8">
        <p className="text-xs font-semibold text-[#15803D] mb-2">
          {mode === 'daily_quiz' ? 'Daily Challenge' : 'Lesson Prompt'} · {promptModeLabel}
        </p>

        <h2 className="font-sans text-2xl sm:text-3xl font-bold text-[#142119] leading-tight tracking-tight">
          {current.prompt}
        </h2>

        {current.type !== 'match-pairs' && (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <AudioButton
              word={current.word}
              size="lg"
              label={
                current.type === 'audio-listen'
                  ? 'Play Audio'
                  : current.word.partOfSpeech === 'sentence'
                    ? 'Hear Sentence'
                    : 'Hear Word'
              }
              onFallbackNote={setFallbackNote}
            />
            <AudioButton
              word={current.word}
              size="lg"
              slow
              label="Slow"
              onFallbackNote={setFallbackNote}
            />
            {current.type !== 'english-to-iguta' && current.type !== 'type-iguta' && (
              <span className="text-xs font-mono text-[#4F6356] ml-1">
                /{current.word.phonetic}/
              </span>
            )}
          </div>
        )}

        {fallbackNote && (
          <p className="mt-2 text-xs text-[#4F6356]">{fallbackNote}</p>
        )}

        {/* TYPE 1: MATCH PAIRS */}
        {current.type === 'match-pairs' && current.pairs && current.shuffledPairTargets ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-[#4F6356]">
              <span>Select an Iguta word, then its matching English meaning</span>
              <span className="font-mono tabular-nums">
                {matchedPairIds.length}/{current.pairs.length} paired · {pairMistakes} mistakes
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-2.5">
                {current.pairs.map((p) => {
                  const isMatched = matchedPairIds.includes(p.id);
                  const isSelected = selectedLeftPairId === p.id;
                  const isMismatch = pairMismatchIds?.[0] === p.id;
                  return (
                    <button
                      key={`left-${p.id}`}
                      type="button"
                      disabled={isMatched || checked}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectLeftPair(p.id)}
                      className={`w-full p-3.5 rounded-2xl border-2 border-b-4 text-left transition-all cursor-pointer disabled:cursor-default flex items-center justify-between gap-2 ${
                        isMatched
                          ? 'bg-[#EBF5EE] border-[#15803D] text-[#14532D]'
                          : isMismatch
                            ? 'bg-[#FDF2F3] border-[#C81E2B] text-[#9F1220]'
                            : isSelected
                              ? 'bg-[#EBF5EE] border-[#15803D] text-[#142119]'
                              : 'bg-white border-[#D9E2DB] border-b-[#C4D0C7] text-[#142119] hover:bg-[#F6F8F6]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-sm sm:text-base truncate">{p.iguta}</div>
                        <div className="font-mono text-[11px] opacity-75 truncate">{p.phonetic}</div>
                      </div>
                      {isMatched && <Check className="w-4 h-4 shrink-0 text-[#15803D]" />}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                {current.shuffledPairTargets.map((target) => {
                  const isMatched = matchedPairIds.includes(target.id);
                  const isSelected = selectedRightPairId === target.id;
                  const isMismatch = pairMismatchIds?.[1] === target.id;
                  return (
                    <button
                      key={`right-${target.id}`}
                      type="button"
                      disabled={isMatched || checked}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectRightPair(target.id)}
                      className={`w-full p-3.5 rounded-2xl border-2 border-b-4 text-left transition-all cursor-pointer disabled:cursor-default flex items-center justify-between gap-2 min-h-[58px] ${
                        isMatched
                          ? 'bg-[#EBF5EE] border-[#15803D] text-[#14532D]'
                          : isMismatch
                            ? 'bg-[#FDF2F3] border-[#C81E2B] text-[#9F1220]'
                            : isSelected
                              ? 'bg-[#EBF5EE] border-[#15803D] text-[#142119]'
                              : 'bg-white border-[#D9E2DB] border-b-[#C4D0C7] text-[#142119] hover:bg-[#F6F8F6]'
                      }`}
                    >
                      <span className="font-semibold text-sm sm:text-base leading-snug">
                        {target.label}
                      </span>
                      {isMatched && <Check className="w-4 h-4 shrink-0 text-[#15803D]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : current.type === 'type-iguta' ? (
          /* TYPE 2: TYPING PROMPT */
          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="quiz-type-answer" className="sr-only">
                Type your Iguta answer
              </label>
              <input
                ref={typingInputRef}
                id="quiz-type-answer"
                type="text"
                disabled={checked}
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                placeholder="Type the Iguta word (tone accents optional)..."
                className="w-full px-4 py-3.5 rounded-2xl bg-[#F6F8F6] border-2 border-[#D9E2DB] text-lg font-semibold text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white disabled:opacity-70"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {IGUTA_DIACRITIC_KEYS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    disabled={checked}
                    onClick={() => handleInsertChar(ch)}
                    className="w-8 h-8 rounded-lg bg-[#F6F8F6] border border-[#D9E2DB] text-sm font-semibold text-[#142119] hover:bg-[#EBF5EE] disabled:opacity-40 cursor-pointer"
                  >
                    {ch}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowTypingHint((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                {showTypingHint ? `Syllables: ${current.word.phonetic}` : 'Show Syllable Hint'}
              </button>
            </div>
          </div>
        ) : (
          /* TYPE 3: MULTIPLE CHOICE */
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-7">
            {current.options.map((opt, optIdx) => {
              const isSelected = selectedId === opt.id;
              let stateClasses =
                'bg-white border-[#D9E2DB] border-b-[#C4D0C7] text-[#142119] hover:bg-[#F6F8F6]';
              if (checked) {
                if (opt.isCorrect) {
                  stateClasses =
                    'bg-[#EBF5EE] border-[#15803D] border-b-[#14532D] text-[#14532D]';
                } else if (isSelected && !opt.isCorrect) {
                  stateClasses =
                    'bg-[#FDF2F3] border-[#C81E2B] border-b-[#9F1220] text-[#9F1220]';
                } else {
                  stateClasses = 'bg-[#F6F8F6] border-[#E5ECE6] text-[#4F6356] opacity-70';
                }
              } else if (isSelected) {
                stateClasses =
                  'bg-[#EBF5EE] border-[#15803D] border-b-[#14532D] text-[#14532D]';
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={checked}
                  onClick={() => {
                    playSoundEffect('tap');
                    setSelectedId(opt.id);
                  }}
                  className={`p-4 rounded-2xl border-2 border-b-4 text-left transition-all cursor-pointer active:scale-[0.98] disabled:cursor-default flex items-start gap-3 ${stateClasses}`}
                >
                  <span className="w-7 h-7 rounded-lg bg-black/5 flex items-center justify-center font-mono text-xs font-bold shrink-0 mt-0.5">
                    {optIdx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-base leading-snug">{opt.label}</div>
                    {opt.sublabel && (
                      <div className="text-xs opacity-75 mt-0.5">{opt.sublabel}</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Bottom Check / Feedback Action */}
        <div
          className={`mt-8 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            !checked
              ? 'bg-[#F6F8F6] border border-[#E5ECE6]'
              : currentPassed
                ? 'bg-[#EBF5EE] border border-[#15803D]/30'
                : 'bg-[#FDF2F3] border border-[#C81E2B]/30'
          }`}
        >
          {!checked ? (
            current.type === 'match-pairs' ? (
              <p className="text-xs text-[#4F6356]">
                Pair all 4 Iguta words on the left with their meanings on the right to continue.
              </p>
            ) : (
              <>
                <p className="text-xs text-[#4F6356]">
                  {current.type === 'type-iguta'
                    ? 'Type your answer and press Enter or click Check Answer.'
                    : 'Select an answer (keys 1–4) then click Check Answer.'}
                </p>
                <button
                  type="button"
                  disabled={
                    current.type === 'type-iguta' ? !typedAnswer.trim() : !selectedId
                  }
                  onClick={handleCheck}
                  className="px-7 py-3 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white font-semibold text-sm hover:bg-[#166534] transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                >
                  Check Answer
                </button>
              </>
            )
          ) : currentPassed ? (
            <>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#15803D] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#14532D] text-sm">Correct!</div>
                  <p className="text-xs text-[#14532D]/85 mt-0.5">
                    {current.type === 'match-pairs'
                      ? `Completed with ${pairMistakes} mistake${pairMistakes === 1 ? '' : 's'}.`
                      : `${current.word.iguta} (${current.word.phonetic}) = ${current.word.english}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white font-semibold text-sm hover:bg-[#166534] cursor-pointer whitespace-nowrap shrink-0"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <XCircle className="w-6 h-6 text-[#C81E2B] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#9F1220] text-sm">
                    {current.type === 'match-pairs'
                      ? `Matched with ${pairMistakes} mistakes`
                      : 'Not quite'}
                  </div>
                  <p className="text-xs text-[#9F1220]/90 mt-0.5">
                    {current.type === 'match-pairs'
                      ? 'Keep practicing these pairs to earn full points.'
                      : (
                        <>
                          Correct answer: <strong>{current.word.iguta}</strong> —{' '}
                          {current.word.english} ({current.word.phonetic})
                        </>
                      )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-[#C81E2B] border-b-4 border-[#9F1220] text-white font-semibold text-sm hover:bg-[#B01824] cursor-pointer whitespace-nowrap shrink-0"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Restart Option */}
      {hearts === 0 && (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C81E2B] hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Practice resets hearts back on the Learning Path
          </button>
        </div>
      )}
    </div>
  );
}
