import { useState } from 'react';
import {
  Check,
  Flame,
  Heart,
  Play,
  BookOpen,
  Trophy,
  Zap,
  ChevronRight,
  Layers,
  Calculator,
  Volume2,
} from 'lucide-react';
import {
  ANAGUTA_CLANS,
  type IgutaWord,
  type LearningUnit,
} from '../data/anagutaDatabase';
import {
  decomposeBase12,
  getLessonKey,
  getLevelInfo,
  type LearnerState,
  type RankedLearner,
} from '../utils/learningEngine';
import { playWordPronunciation } from '../utils/audioPlayer';
import { playSoundEffect } from '../utils/soundEffects';
import { AudioButton } from './AudioButton';

interface LearnViewProps {
  units: LearningUnit[];
  allWords: IgutaWord[];
  learner: LearnerState;
  todayKey: string;
  topLearners: RankedLearner[];
  onStartLesson: (unit: LearningUnit, lessonIndex: number) => void;
  onStartDailyQuiz: () => void;
  onNavigate: (tab: 'learn' | 'flashcards' | 'dictionary' | 'history' | 'leaderboard' | 'admin') => void;
  onOpenSentences: () => void;
}

export function LearnView({
  units,
  allWords,
  learner,
  todayKey,
  topLearners,
  onStartLesson,
  onStartDailyQuiz,
  onNavigate,
  onOpenSentences,
}: LearnViewProps) {
  const [selectedTipUnitId, setSelectedTipUnitId] = useState<string>('');
  const [base12Value, setBase12Value] = useState<number>(24);
  const [activeSoundId, setActiveSoundId] = useState<string | null>(null);

  const dailyDone = learner.dailyQuizCompletedDate === todayKey;
  const levelInfo = getLevelInfo(learner.xp);
  const converted = decomposeBase12(base12Value);
  const totalLessons = units.reduce((sum, u) => sum + u.lessonCount, 0);
  const completedCount = learner.completedLessons.length;
  const coursePct = totalLessons > 0 ? Math.min(100, Math.round((completedCount / totalLessons) * 100)) : 0;
  const soundboardWords = (() => {
    const preferredCats: Array<IgutaWord['category']> = [
      'nature',
      'numbers',
      'people',
      'body',
      'animals',
      'culture',
    ];
    const picked: IgutaWord[] = [];
    const seen = new Set<string>();
    const starterWater = allWords.find((w) => w.id === 'w-mmini');
    if (starterWater) {
      picked.push(starterWater);
      seen.add(starterWater.id);
    }
    for (const cat of preferredCats) {
      if (picked.length >= 6) break;
      const match = allWords.find((w) => w.category === cat && !seen.has(w.id));
      if (match) {
        picked.push(match);
        seen.add(match.id);
      }
    }
    return picked.slice(0, 6);
  })();

  const handlePlaySoundboard = async (w: IgutaWord) => {
    playSoundEffect('tap');
    setActiveSoundId(w.id);
    await playWordPronunciation(w);
    window.setTimeout(() => setActiveSoundId((curr) => (curr === w.id ? null : curr)), 600);
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#D9E2DB] bg-[#14532D] min-h-[260px] flex items-end">
        <img
          src="/src/assets/images/hero_anaguta_highlands_1798621264563.jpg"
          alt="Shere Hills and Jos Plateau highlands"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F2A1A]/92 via-[#0F2A1A]/75 to-[#0F2A1A]/20"
        />
        <div className="relative z-10 w-full p-6 md:p-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-white p-1 shrink-0 overflow-hidden">
                <img
                  src="/src/assets/images/badge_bow_arrow_1798621265579.jpg"
                  alt="Anaguta bow and leaf emblem"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <p className="text-xs font-medium text-white/90 tracking-wide">
                Jos North, Plateau State · ISO 639-3: nar · {allWords.length} documented words
              </p>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-extrabold text-white leading-[1.08] tracking-tight text-balance">
              Speak Iguta, keep the highlands alive.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-white/90 max-w-lg leading-relaxed">
              Short daily lessons, base-12 counting practice, audio dictionary pronunciations, and flashcards built from documented Anaguta wordlists.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                playSoundEffect('tap');
                onStartDailyQuiz();
              }}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#C81E2B] border-b-4 border-[#9F1220] text-white font-semibold text-sm hover:bg-[#B01824] transition-all cursor-pointer active:translate-y-[1px] active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Zap className="w-4 h-4 fill-current" />
              {dailyDone ? 'Replay Daily Quiz' : 'Start Daily Quiz'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dictionary')}
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white border-b-4 border-[#D9E2DB] text-[#142119] font-semibold text-sm hover:bg-[#F6F8F6] transition-all cursor-pointer active:translate-y-[1px] whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4 text-[#15803D]" />
              Dictionary
            </button>
          </div>
        </div>
      </section>

      {/* Full-width 4-Column Stat Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#D9E2DB] rounded-2xl divide-y lg:divide-y-0 divide-x divide-[#E5ECE6]">
        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#4F6356] mb-1">
            <Flame className="w-4 h-4 text-[#C81E2B]" />
            <span>Current Streak</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-[#142119] tabular-nums">
              {learner.streak}
            </span>
            <span className="text-xs text-[#4F6356]">
              {learner.streak === 1 ? 'day' : 'days'} · Best {learner.longestStreak}
            </span>
          </div>
        </div>
        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#4F6356] mb-1">
            <Zap className="w-4 h-4 text-[#15803D]" />
            <span>Total XP</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-[#142119] tabular-nums">
              {learner.xp}
            </span>
            <span className="text-xs text-[#4F6356]">
              Lv {levelInfo.level} · {levelInfo.title}
            </span>
          </div>
        </div>
        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#4F6356] mb-1">
            <Heart className="w-4 h-4 text-[#C81E2B] fill-[#C81E2B]" />
            <span>Practice Hearts</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-[#142119] tabular-nums">
              {learner.hearts}/5
            </span>
            <span className="text-xs text-[#4F6356]">
              {dailyDone ? 'Daily quiz complete' : 'Daily quiz ready'}
            </span>
          </div>
        </div>
        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#4F6356] mb-1">
            <Layers className="w-4 h-4 text-[#15803D]" />
            <span>Vocabulary Mastery</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-[#142119] tabular-nums">
              {learner.masteredWordIds.length}
            </span>
            <span className="text-xs text-[#4F6356]">
              of {allWords.length} words · {coursePct}% path
            </span>
          </div>
        </div>
      </section>

      {/* Interactive Quick Iguta Soundboard */}
      {soundboardWords.length > 0 && (
        <section className="bg-white border border-[#D9E2DB] rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#142119]">
                Tap &amp; Hear Iguta
              </h2>
              <p className="text-xs text-[#4F6356]">
                Instant voice pronunciation from the Anaguta wordlist — works offline on mobile and web.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                playSoundEffect('tap');
                onNavigate('flashcards');
              }}
              className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Flashcards
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {soundboardWords.map((w) => {
              const speaking = activeSoundId === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => void handlePlaySoundboard(w)}
                  className={`text-left rounded-2xl p-3 border-2 border-b-4 transition-all cursor-pointer active:translate-y-[1px] active:scale-[0.98] ${
                    speaking
                      ? 'bg-[#EBF5EE] border-[#15803D] border-b-[#14532D]'
                      : 'bg-[#F6F8F6] border-[#D9E2DB] border-b-[#C4D0C7] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-bold text-sm text-[#142119] truncate">{w.iguta}</span>
                    <Volume2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        speaking ? 'text-[#C81E2B] animate-pulse' : 'text-[#15803D]'
                      }`}
                    />
                  </div>
                  <div className="text-xs text-[#4F6356] truncate mt-0.5">{w.english}</div>
                  <div className="font-mono text-[10px] text-[#15803D] truncate mt-0.5">
                    {w.phonetic}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Two-Column Learning Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Guided Learning Path */}
        <div className="lg:col-span-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#142119]">Learning Path</h2>
              <p className="text-sm text-[#4F6356]">
                Complete lessons in order or jump to any topic you want to practice.
              </p>
            </div>
            <div className="text-xs font-mono font-medium text-[#15803D] tabular-nums shrink-0">
              {completedCount}/{totalLessons} lessons done
            </div>
          </div>

          <div className="space-y-6">
            {units.map((unit) => {
              const unitWords = allWords.filter((w) => unit.wordIds.includes(w.id));
              const unitDoneLessons = Array.from({ length: unit.lessonCount }).filter((_, i) =>
                learner.completedLessons.includes(getLessonKey(unit.id, i + 1)),
              ).length;
              const isGreen = unit.accent === 'green';
              const showTip = selectedTipUnitId === unit.id;

              return (
                <article
                  key={unit.id}
                  className="bg-white border border-[#D9E2DB] rounded-3xl overflow-hidden"
                >
                  {/* Unit Header */}
                  <div
                    className={`px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isGreen ? 'bg-[#15803D] text-white' : 'bg-[#C81E2B] text-white'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold text-white/85">
                        Unit {unit.order} · {unitWords.length} words · {unitDoneLessons}/{unit.lessonCount} lessons
                      </p>
                      <h3 className="font-display text-xl sm:text-2xl font-bold mt-0.5">
                        {unit.title}
                      </h3>
                      <p className="text-sm text-white/90 mt-1">{unit.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedTipUnitId(showTip ? '' : unit.id)}
                      className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      {showTip ? 'Hide Note' : 'Grammar Note'}
                    </button>
                  </div>

                  {/* Grammar / Cultural Tip Drawer */}
                  {showTip && (
                    <div className="px-6 py-4 bg-[#F6F8F6] border-b border-[#E5ECE6] flex flex-col sm:flex-row gap-4 items-start">
                      <div className="flex-1">
                        <h4 className="text-sm font-bold text-[#142119]">{unit.tipTitle}</h4>
                        <p className="text-sm text-[#4F6356] mt-1 leading-relaxed">
                          {unit.tipBody}
                        </p>
                      </div>
                      {unit.image && (
                        <div className="w-full sm:w-36 h-24 rounded-xl overflow-hidden border border-[#D9E2DB] bg-white shrink-0">
                          <img
                            src={unit.image}
                            alt={unit.title}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover ${
                              unit.id === 'unit-4' ? 'scale-[1.22]' : ''
                            }`}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Duolingo-style Tactile Lesson Nodes */}
                  <div className="p-6">
                    <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                      {Array.from({ length: unit.lessonCount }).map((_, idx) => {
                        const lessonNum = idx + 1;
                        const key = getLessonKey(unit.id, lessonNum);
                        const done = learner.completedLessons.includes(key);

                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              playSoundEffect('tap');
                              onStartLesson(unit, lessonNum);
                            }}
                            className={`group flex items-center gap-3.5 px-4 py-3 rounded-2xl border transition-all cursor-pointer active:translate-y-[2px] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                              done
                                ? 'bg-[#EBF5EE] border-[#15803D]/30 border-b-4 border-b-[#15803D] text-[#14532D]'
                                : isGreen
                                  ? 'bg-white border-[#D9E2DB] border-b-4 border-b-[#15803D] hover:bg-[#F6F8F6] text-[#142119]'
                                  : 'bg-white border-[#D9E2DB] border-b-4 border-b-[#C81E2B] hover:bg-[#FDF2F3] text-[#142119]'
                            }`}
                          >
                            <span
                              className={`w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                                done
                                  ? 'bg-[#15803D] text-white'
                                  : isGreen
                                    ? 'bg-[#15803D] text-white'
                                    : 'bg-[#C81E2B] text-white'
                              }`}
                            >
                              {done ? (
                                <Check className="w-5 h-5" />
                              ) : (
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              )}
                            </span>
                            <div className="text-left">
                              <div className="text-sm font-bold leading-tight">
                                Lesson {lessonNum}
                              </div>
                              <div className="text-xs text-[#4F6356] mt-0.5">
                                {done ? 'Completed · Practice' : '5 prompts · +35 XP'}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Preview Word Row with Instant Audio */}
                    <div className="mt-5 pt-4 border-t border-[#E5ECE6] flex flex-wrap items-center gap-x-5 gap-y-2.5">
                      <span className="text-xs font-semibold text-[#4F6356]">Preview:</span>
                      {unitWords.slice(0, 3).map((w) => (
                        <div key={w.id} className="inline-flex items-center gap-2">
                          <AudioButton word={w} size="sm" />
                          <span className="text-sm font-semibold text-[#142119]">{w.iguta}</span>
                          <span className="text-xs text-[#4F6356]">({w.english})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Right Rail: Daily Quiz, Base-12 Converter, Leaderboard, Clans */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Interactive Base-12 Explorer */}
          <section className="bg-white border border-[#D9E2DB] rounded-3xl p-6">
            <div className="flex items-center gap-2 mb-1">
              <Calculator className="w-4 h-4 text-[#C81E2B]" />
              <h3 className="font-display text-lg font-bold text-[#142119]">
                Base-12 Number Explorer
              </h3>
            </div>
            <p className="text-xs text-[#4F6356] mb-4 leading-relaxed">
              Slide any number from 1 to 143 to hear how Iguta builds numbers using twelves (rūkūrə̀).
            </p>
            <div className="rounded-2xl bg-[#F6F8F6] border border-[#E5ECE6] p-4 mb-4">
              <div className="flex items-center justify-between gap-3 mb-2">
                <span className="font-mono text-2xl font-bold text-[#C81E2B] tabular-nums">
                  {converted.value}
                </span>
                <span className="text-xs font-mono text-[#4F6356]">
                  {converted.mathNote}
                </span>
              </div>
              <div className="font-display text-xl font-bold text-[#142119]">
                {converted.igutaPhrase}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <AudioButton
                  word={{
                    id: `b12-${converted.value}`,
                    iguta: converted.igutaPhrase,
                    phonetic: converted.igutaPhrase
                      .replace(/rūkūrə̀/g, 'roo koo ruh')
                      .replace(/àkùr/g, 'ah koor')
                      .replace(/nə̀/g, 'nuh')
                      .replace(/dínkā/g, 'deen kah')
                      .replace(/rɛ̀ːpú/g, 'reh poo')
                      .replace(/tààrū/g, 'tah roo')
                      .replace(/nàːnzī/g, 'nahn zee')
                      .replace(/ʃùːbì/g, 'shoo bee')
                      .replace(/twàːsì/g, 'twah see')
                      .replace(/súnāːrí/g, 'soo nah ree')
                      .replace(/ùrū/g, 'oo roo')
                      .replace(/tɔ̀rbɔ̀/g, 'tor boh')
                      .replace(/būtúːrú/g, 'boo too roo')
                      .replace(/bɛ̀rɛ̀ŋ/g, 'beh rehng'),
                  }}
                  size="sm"
                  label="Listen"
                />
                <div className="flex gap-1.5 ml-auto">
                  {[12, 23, 24, 100].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBase12Value(preset)}
                      className={`px-2 py-1 text-xs font-mono rounded-lg cursor-pointer transition-colors ${
                        base12Value === preset
                          ? 'bg-[#C81E2B] text-white'
                          : 'bg-white border border-[#D9E2DB] text-[#142119] hover:bg-[#EBF5EE]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <label htmlFor="base12-slider" className="flex justify-between text-xs font-medium text-[#4F6356] mb-1.5">
              <span>Number Value</span>
              <span className="font-mono tabular-nums">{base12Value} / 143</span>
            </label>
            <input
              id="base12-slider"
              type="range"
              min={1}
              max={143}
              value={base12Value}
              onChange={(e) => setBase12Value(Number(e.target.value))}
              className="w-full accent-[#15803D] cursor-pointer"
            />
          </section>

          {/* Compact Leaderboard Preview */}
          <section className="bg-white border border-[#D9E2DB] rounded-3xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#C81E2B]" />
                <h3 className="font-display text-lg font-bold text-[#142119]">Leaderboard</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('leaderboard')}
                className="text-xs font-semibold text-[#15803D] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                View all
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-[#E5ECE6]">
              {topLearners.slice(0, 5).map((entry) => (
                <div
                  key={entry.uid}
                  className={`py-2.5 flex items-center justify-between gap-3 ${
                    entry.isCurrentUser ? 'bg-[#EBF5EE]/70 -mx-3 px-3 rounded-xl' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 text-center font-mono text-xs font-bold tabular-nums ${
                        entry.rank === 1
                          ? 'text-[#C81E2B]'
                          : entry.rank === 2
                            ? 'text-[#15803D]'
                            : 'text-[#4F6356]'
                      }`}
                    >
                      #{entry.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#142119] truncate">
                        {entry.displayName}
                        {entry.isCurrentUser ? ' (You)' : ''}
                      </div>
                      <div className="text-xs text-[#4F6356] tabular-nums">
                        {entry.streak}d streak
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#142119] tabular-nums shrink-0">
                    {entry.xp} XP
                  </span>
                </div>
              ))}
            </div>
            {topLearners.length <= 1 && (
              <p className="mt-3 text-xs text-[#4F6356] leading-relaxed">
                Showing real cloud learners only. Sign in and finish a quiz to sync your rank live.
              </p>
            )}
          </section>

          {/* Five Clans Quick Reference */}
          <section className="bg-white border border-[#D9E2DB] rounded-3xl p-6">
            <h3 className="font-display text-lg font-bold text-[#142119] mb-1">
              Five Anaguta Clans
            </h3>
            <p className="text-xs text-[#4F6356] mb-3">
              Traditional chiefdom divisions in Jos North, Plateau State.
            </p>
            <div className="space-y-2.5">
              {ANAGUTA_CLANS.map((clan) => (
                <div key={clan.name} className="text-sm flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#142119]">{clan.name}</span>
                  <span className="text-xs text-[#4F6356]">{clan.alt}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={onOpenSentences}
                className="w-full py-2.5 rounded-xl bg-[#15803D] border-b-2 border-[#14532D] text-white text-xs font-semibold hover:bg-[#166534] transition-colors cursor-pointer"
              >
                Explore Real Iguta Sentences
              </button>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="w-full py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-[#142119] text-xs font-semibold hover:bg-[#EBF5EE] transition-colors cursor-pointer"
              >
                Read & Add Anaguta History
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
