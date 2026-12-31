import { useEffect, useMemo, useState } from 'react';
import { RotateCw, Check, RefreshCw, Shuffle, Layers } from 'lucide-react';
import { CATEGORY_LABELS, type IgutaWord, type WordCategory } from '../data/anagutaDatabase';
import type { ReviewRating } from '../utils/learningEngine';
import { playSoundEffect } from '../utils/soundEffects';
import { AudioButton } from './AudioButton';

interface FlashcardsViewProps {
  words: IgutaWord[];
  masteredWordIds: string[];
  onRateWord: (wordId: string, rating: ReviewRating) => void;
}

const DECK_OPTIONS: (WordCategory | 'all')[] = [
  'all',
  'people',
  'numbers',
  'body',
  'nature',
  'animals',
  'verbs',
  'culture',
];

export function FlashcardsView({
  words,
  masteredWordIds,
  onRateWord,
}: FlashcardsViewProps) {
  const [deckCategory, setDeckCategory] = useState<WordCategory | 'all'>('all');
  const [deckOrder, setDeckOrder] = useState<string[]>([]);
  const [cursor, setCursor] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);

  const deckWords = useMemo(() => {
    const filtered =
      deckCategory === 'all' ? words : words.filter((w) => w.category === deckCategory);
    if (deckOrder.length === 0) return filtered;
    const map = new Map(filtered.map((w) => [w.id, w]));
    const ordered = deckOrder.map((id) => map.get(id)).filter((w): w is IgutaWord => Boolean(w));
    const missing = filtered.filter((w) => !deckOrder.includes(w.id));
    return [...ordered, ...missing];
  }, [words, deckCategory, deckOrder]);

  const current = deckWords[cursor % Math.max(1, deckWords.length)];
  const masteredInDeck = deckWords.filter((w) => masteredWordIds.includes(w.id)).length;
  const pct = deckWords.length > 0 ? Math.round((masteredInDeck / deckWords.length) * 100) : 0;

  const handleShuffle = () => {
    playSoundEffect('tap');
    const ids = deckWords.map((w) => w.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setDeckOrder(ids);
    setCursor(0);
    setFlipped(false);
  };

  const handleSelectCategory = (cat: WordCategory | 'all') => {
    playSoundEffect('tap');
    setDeckCategory(cat);
    setDeckOrder([]);
    setCursor(0);
    setFlipped(false);
    setFallbackNote(null);
  };

  const handleRate = (rating: ReviewRating) => {
    if (!current) return;
    playSoundEffect(rating === 'again' ? 'tap' : 'correct');
    onRateWord(current.id, rating);
    setReviewedCount((n) => n + 1);
    setFlipped(false);
    setFallbackNote(null);
    setCursor((c) => (c + 1) % Math.max(1, deckWords.length));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight' && deckWords.length > 0) {
        e.preventDefault();
        setFlipped(false);
        setFallbackNote(null);
        setCursor((c) => (c + 1) % deckWords.length);
      } else if (e.key === 'ArrowLeft' && deckWords.length > 0) {
        e.preventDefault();
        setFlipped(false);
        setFallbackNote(null);
        setCursor((c) => (c - 1 + deckWords.length) % deckWords.length);
      } else if (flipped && e.key === '1') {
        handleRate('again');
      } else if (flipped && e.key === '2') {
        handleRate('good');
      } else if (flipped && e.key === '3') {
        handleRate('easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#142119]">
            Vocabulary Flashcards
          </h1>
          <p className="text-sm text-[#4F6356] mt-1">
            Tap any card (or press Space) to flip. Listen to audio pronunciations and rate your recall.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium text-[#4F6356] shrink-0">
          <span className="font-mono tabular-nums">
            <strong className="text-[#15803D]">{masteredInDeck}</strong>/{deckWords.length} mastered ({pct}%)
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {reviewedCount} reviewed today
          </span>
        </div>
      </div>

      {/* Interactive Deck Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {DECK_OPTIONS.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => handleSelectCategory(cat)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              deckCategory === cat
                ? 'bg-[#15803D] text-white border-b-2 border-[#14532D]'
                : 'bg-white border border-[#D9E2DB] text-[#142119] hover:bg-[#F6F8F6]'
            }`}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
        <button
          type="button"
          onClick={handleShuffle}
          className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D9E2DB] text-xs font-semibold text-[#142119] hover:bg-[#F6F8F6] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Shuffle className="w-3.5 h-3.5 text-[#C81E2B]" />
          Shuffle Deck
        </button>
      </div>

      {/* Progress Line */}
      <div className="h-2.5 rounded-full bg-[#E5ECE6] overflow-hidden">
        <div
          className="h-full bg-[#15803D] rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Flippable Card Stage */}
      {current ? (
        <div className="max-w-2xl mx-auto space-y-5 pt-2">
          <div className="perspective-1200">
            <button
              type="button"
              onClick={() => {
                playSoundEffect('flip');
                setFlipped((f) => !f);
              }}
              aria-label={flipped ? 'Show Iguta front side' : 'Reveal English translation'}
              className={`relative w-full min-h-[300px] sm:min-h-[330px] preserve-3d transition-transform duration-500 cursor-pointer block text-center ${
                flipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front Side: Iguta */}
              <div className="absolute inset-0 backface-hidden bg-white border-2 border-[#D9E2DB] border-b-[6px] border-b-[#15803D] rounded-3xl p-8 flex flex-col items-center justify-between">
                <div className="w-full flex items-center justify-between text-xs text-[#4F6356]">
                  <span className="font-semibold">
                    {CATEGORY_LABELS[current.category]} · {current.partOfSpeech}
                  </span>
                  <span className="font-mono tabular-nums">
                    {(cursor % deckWords.length) + 1} / {deckWords.length}
                  </span>
                </div>

                <div className="my-auto py-4">
                  <div className="font-sans text-4xl sm:text-5xl font-bold text-[#142119] tracking-tight">
                    {current.iguta}
                  </div>
                  <div className="font-mono text-sm text-[#15803D] mt-3">
                    {current.phonetic} · {current.ipa}
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F6356]">
                  <RotateCw className="w-3.5 h-3.5" />
                  Tap card or press Space to reveal meaning
                </div>
              </div>

              {/* Back Side: English + Notes */}
              <div className="absolute inset-0 backface-hidden rotate-y-180 bg-[#14532D] border-2 border-[#14532D] border-b-[6px] border-b-[#C81E2B] rounded-3xl p-8 flex flex-col items-center justify-between text-white">
                <div className="w-full flex items-center justify-between text-xs text-white/80">
                  <span>{current.iguta}</span>
                  <span>{current.source}</span>
                </div>

                <div className="my-auto py-4 max-w-md">
                  <div className="text-xs font-semibold text-white/75 mb-2">English Meaning</div>
                  <div className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                    {current.english}
                  </div>
                  {current.plural && (
                    <p className="text-sm text-white/90 mt-3">Plural: {current.plural}</p>
                  )}
                  {current.exampleNote && (
                    <p className="text-sm text-white/85 mt-2">{current.exampleNote}</p>
                  )}
                  {current.culturalNote && (
                    <p className="text-xs text-white/80 mt-3 leading-relaxed">
                      {current.culturalNote}
                    </p>
                  )}
                </div>

                <div className="text-xs text-white/75">
                  Rate how well you remembered this word below
                </div>
              </div>
            </button>
          </div>

          {/* Dedicated Sibling Audio Bar (Zero nested buttons) */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <AudioButton
              word={current}
              size="md"
              label="Listen Pronunciation"
              onFallbackNote={setFallbackNote}
            />
            <AudioButton
              word={current}
              size="md"
              slow
              label="Slow (0.7×)"
              onFallbackNote={setFallbackNote}
            />
            {fallbackNote && (
              <span className="text-xs text-[#4F6356] w-full text-center">{fallbackNote}</span>
            )}
          </div>

          {/* Rating Controls */}
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => handleRate('again')}
              className="py-3.5 px-3 rounded-2xl bg-white border border-[#C81E2B]/40 border-b-4 border-b-[#C81E2B] text-[#9F1220] text-sm font-semibold hover:bg-[#FDF2F3] transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              Again
            </button>
            <button
              type="button"
              onClick={() => handleRate('good')}
              className="py-3.5 px-3 rounded-2xl bg-white border border-[#D9E2DB] border-b-4 border-b-[#15803D] text-[#142119] text-sm font-semibold hover:bg-[#EBF5EE] transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4 text-[#15803D]" />
              Good
            </button>
            <button
              type="button"
              onClick={() => handleRate('easy')}
              className="py-3.5 px-3 rounded-2xl bg-[#15803D] border border-[#166534] border-b-4 border-b-[#14532D] text-white text-sm font-semibold hover:bg-[#166534] transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Layers className="w-4 h-4" />
              Mastered
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#D9E2DB] rounded-3xl p-10 text-center text-sm text-[#4F6356]">
          No flashcards in this category yet.
        </div>
      )}
    </div>
  );
}
