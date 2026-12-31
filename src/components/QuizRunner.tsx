import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import type { QuizQuestion } from '../utils/learningEngine';
import { calculateXpReward } from '../utils/learningEngine';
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
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);

  const current = questions[index];
  const progressPct = questions.length > 0 ? Math.round(((index + (checked ? 1 : 0)) / questions.length) * 100) : 0;
  const selectedOption = current?.options.find((o) => o.id === selectedId);
  const isCorrect = Boolean(selectedOption?.isCorrect);

  const handleCheck = () => {
    if (!current || !selectedId || checked) return;
    setChecked(true);
    if (selectedOption?.isCorrect) {
      setScore((s) => s + 1);
    } else {
      onLoseHeart();
    }
  };

  const handleNext = () => {
    if (index + 1 >= questions.length) {
      setFinished(true);
      const finalScore = score;
      const xpEarned = calculateXpReward(finalScore, questions.length, mode);
      onComplete({ score: finalScore, total: questions.length, xpEarned });
      return;
    }
    setIndex((i) => i + 1);
    setSelectedId(null);
    setChecked(false);
    setFallbackNote(null);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (finished || !current) return;
      if (!checked && ['1', '2', '3', '4'].includes(e.key)) {
        const opt = current.options[Number(e.key) - 1];
        if (opt) setSelectedId(opt.id);
      } else if (e.key === 'Enter') {
        if (!checked && selectedId) {
          handleCheck();
        } else if (checked) {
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
          {mode === 'daily_quiz' ? 'Daily Challenge' : 'Lesson Prompt'} ·{' '}
          {current.type === 'audio-listen'
            ? 'Listening'
            : current.type === 'english-to-iguta'
              ? 'Translate to Iguta'
              : 'Translate to English'}
        </p>

        <h2 className="font-sans text-2xl sm:text-3xl font-bold text-[#142119] leading-tight tracking-tight">
          {current.prompt}
        </h2>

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
          {current.type !== 'english-to-iguta' && (
            <span className="text-xs font-mono text-[#4F6356] ml-1">
              /{current.word.phonetic}/
            </span>
          )}
        </div>

        {fallbackNote && (
          <p className="mt-2 text-xs text-[#4F6356]">{fallbackNote}</p>
        )}

        {/* Answer Options */}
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
                onClick={() => setSelectedId(opt.id)}
                className={`p-4 rounded-2xl border-2 border-b-4 text-left transition-all cursor-pointer disabled:cursor-default flex items-start gap-3 ${stateClasses}`}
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

        {/* Bottom Check / Feedback Action */}
        <div
          className={`mt-8 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            !checked
              ? 'bg-[#F6F8F6] border border-[#E5ECE6]'
              : isCorrect
                ? 'bg-[#EBF5EE] border border-[#15803D]/30'
                : 'bg-[#FDF2F3] border border-[#C81E2B]/30'
          }`}
        >
          {!checked ? (
            <>
              <p className="text-xs text-[#4F6356]">
                Select an answer (keys 1–4) then click Check Answer.
              </p>
              <button
                type="button"
                disabled={!selectedId}
                onClick={handleCheck}
                className="px-7 py-3 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white font-semibold text-sm hover:bg-[#166534] transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
              >
                Check Answer
              </button>
            </>
          ) : isCorrect ? (
            <>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#15803D] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#14532D] text-sm">Correct!</div>
                  <p className="text-xs text-[#14532D]/85 mt-0.5">
                    {current.word.iguta} ({current.word.phonetic}) = {current.word.english}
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
                  <div className="font-bold text-[#9F1220] text-sm">Not quite</div>
                  <p className="text-xs text-[#9F1220]/90 mt-0.5">
                    Correct answer: <strong>{current.word.iguta}</strong> — {current.word.english} ({current.word.phonetic})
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
