import { useMemo, useState } from 'react';
import { Search, CheckCircle2, Circle, BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import {
  CATEGORY_LABELS,
  DATA_SOURCES,
  type IgutaWord,
  type WordCategory,
} from '../data/anagutaDatabase';
import { filterDictionaryWords } from '../utils/learningEngine';
import type { IgutaSentence } from '../data/igutaSentences';
import { AudioButton } from './AudioButton';
import { SentencesView } from './SentencesView';
import { OfflineAudioPackCard } from './OfflineAudioPackCard';

interface DictionaryViewProps {
  words: IgutaWord[];
  sentences: IgutaSentence[];
  mode: 'words' | 'sentences';
  onModeChange: (mode: 'words' | 'sentences') => void;
  masteredWordIds: string[];
  onToggleMastered: (wordId: string) => void;
  customWordIds: Set<string>;
  onStartSentenceQuiz: (sentences: IgutaSentence[]) => void;
  onSyncDeviceCache?: () => Promise<void>;
}

const CATEGORIES: (WordCategory | 'all')[] = [
  'all',
  'people',
  'numbers',
  'body',
  'nature',
  'animals',
  'verbs',
  'culture',
];

const PAGE_SIZE = 60;

export function DictionaryView({
  words,
  sentences,
  mode,
  onModeChange,
  masteredWordIds,
  onToggleMastered,
  customWordIds,
  onStartSentenceQuiz,
  onSyncDeviceCache,
}: DictionaryViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<WordCategory | 'all'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filtered = useMemo(
    () => filterDictionaryWords(words, query, category),
    [words, query, category],
  );

  const visibleWords = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );

  const remainingCount = filtered.length - visibleWords.length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#142119]">
            {mode === 'words' ? 'Iguta Audio Dictionary' : 'Iguta Sentences & Phrases'}
          </h1>
          <p className="text-sm text-[#4F6356] mt-1">
            {mode === 'words'
              ? 'Every documented word includes syllable guides, IPA, source notes, and instant normal or slow pronunciation.'
              : 'Real documented sentences, head-first noun phrases, and traditional song lines with audio pronunciation and practice.'}
          </p>
        </div>
        <div className="flex flex-col sm:items-end gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Dictionary view mode"
            className="inline-flex bg-white border border-[#D9E2DB] rounded-2xl p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'words'}
              onClick={() => onModeChange('words')}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'words'
                  ? 'bg-[#15803D] text-white'
                  : 'text-[#4F6356] hover:text-[#142119]'
              }`}
            >
              Words ({words.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'sentences'}
              onClick={() => onModeChange('sentences')}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'sentences'
                  ? 'bg-[#15803D] text-white'
                  : 'text-[#4F6356] hover:text-[#142119]'
              }`}
            >
              Sentences ({sentences.length})
            </button>
          </div>
          {mode === 'words' && (
            <div className="text-xs font-mono text-[#4F6356] tabular-nums">
              Showing <strong className="text-[#142119]">{filtered.length}</strong> of {words.length} entries
            </div>
          )}
        </div>
      </div>

      {mode === 'sentences' ? (
        <SentencesView
          sentences={sentences}
          onStartSentenceQuiz={onStartSentenceQuiz}
        />
      ) : (
        <>
          <OfflineAudioPackCard words={words} onSyncDeviceCache={onSyncDeviceCache} />

          {/* Search & Category Controls */}
          <div className="bg-white border border-[#D9E2DB] rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[#4F6356] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="dictionary-search" className="sr-only">
            Search Iguta or English words
          </label>
          <input
            id="dictionary-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Search Iguta, English, phonetic guide, or note (e.g. mmini, water, drum, 12)..."
            className="w-full pl-11 pr-4 py-3 rounded-2xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] placeholder:text-[#6B7F72] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                setVisibleCount(PAGE_SIZE);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-[#C81E2B] text-white border-b-2 border-[#9F1220]'
                  : 'bg-[#F6F8F6] text-[#142119] hover:bg-[#EBF5EE]'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {fallbackNote && (
          <p className="text-xs text-[#4F6356]">{fallbackNote}</p>
        )}
      </div>

      {/* Results List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#D9E2DB] rounded-3xl p-12 text-center">
          <BookOpen className="w-8 h-8 text-[#4F6356] mx-auto mb-3 opacity-60" />
          <h2 className="font-display text-lg font-bold text-[#142119]">No matching words</h2>
          <p className="text-sm text-[#4F6356] mt-1">
            Try another search term or switch back to All Words.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
              setVisibleCount(PAGE_SIZE);
            }}
            className="mt-4 px-4 py-2 rounded-xl bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-[#D9E2DB] rounded-3xl divide-y divide-[#E5ECE6] overflow-hidden">
            {visibleWords.map((word) => {
            const isExpanded = expandedId === word.id;
            const isMastered = masteredWordIds.includes(word.id);
            const isCustom = customWordIds.has(word.id);

            return (
              <div key={word.id} className="transition-colors hover:bg-[#FAFBF9]">
                <div className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-sans text-xl font-bold text-[#142119]">
                        {word.iguta}
                      </span>
                      <span className="font-mono text-xs text-[#15803D]">
                        {word.phonetic}
                      </span>
                      <span className="font-mono text-xs text-[#4F6356]">
                        {word.ipa}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[#142119]">
                      <span className="font-medium">{word.english}</span>
                      <span aria-hidden="true" className="text-[#4F6356]">·</span>
                      <span className="text-xs text-[#4F6356]">
                        {word.partOfSpeech}
                      </span>
                      <span aria-hidden="true" className="text-[#4F6356]">·</span>
                      <span className="text-xs text-[#4F6356]">
                        {CATEGORY_LABELS[word.category]}
                      </span>
                      {isCustom && (
                        <>
                          <span aria-hidden="true" className="text-[#4F6356]">·</span>
                          <span className="text-xs font-semibold text-[#C81E2B]">
                            Community Addition
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <AudioButton
                      word={word}
                      size="sm"
                      label="Listen"
                      onFallbackNote={setFallbackNote}
                    />
                    <AudioButton
                      word={word}
                      size="sm"
                      slow
                      label="Slow"
                      onFallbackNote={setFallbackNote}
                    />
                    <button
                      type="button"
                      onClick={() => onToggleMastered(word.id)}
                      aria-label={
                        isMastered
                          ? `Remove ${word.iguta} from mastered words`
                          : `Mark ${word.iguta} as mastered`
                      }
                      className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                        isMastered
                          ? 'bg-[#EBF5EE] border-[#15803D]/30 text-[#15803D]'
                          : 'bg-white border-[#D9E2DB] text-[#4F6356] hover:text-[#15803D]'
                      }`}
                    >
                      {isMastered ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : word.id)}
                      aria-label={isExpanded ? `Collapse details for ${word.iguta}` : `Expand details for ${word.iguta}`}
                      aria-expanded={isExpanded}
                      className="p-2 rounded-lg bg-white border border-[#D9E2DB] text-[#4F6356] hover:text-[#142119] cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-4 sm:px-6 pb-5 pt-1 text-sm text-[#4F6356] grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[#F0F4F1] bg-[#F6F8F6]/60">
                    <div>
                      <div className="text-xs font-semibold text-[#142119] mb-1">
                        Forms & Variants
                      </div>
                      <p className="text-xs leading-relaxed">
                        {word.plural ? `Plural: ${word.plural}. ` : ''}
                        {word.variant ? `${word.variant}. ` : ''}
                        {!word.plural && !word.variant ? 'No alternate recorded form.' : ''}
                      </p>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#142119] mb-1">
                        Usage & Cultural Note
                      </div>
                      <p className="text-xs leading-relaxed">
                        {word.exampleNote ? `${word.exampleNote} ` : ''}
                        {word.culturalNote || (!word.exampleNote ? 'Core documented lexicon item.' : '')}
                      </p>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#142119] mb-1">Source</div>
                      <p className="text-xs leading-relaxed">{word.source}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          </div>

          {remainingCount > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-[#D9E2DB] rounded-2xl px-5 py-3.5">
              <span className="text-xs font-mono text-[#4F6356] tabular-nums">
                Showing {visibleWords.length} of {filtered.length} matching entries
              </span>
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="px-4 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold border-b-2 border-[#14532D] transition-colors cursor-pointer"
              >
                Show {Math.min(PAGE_SIZE, remainingCount)} more ({remainingCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}
        </>
      )}

      {/* Sources Attribution */}
      <section className="bg-white border border-[#D9E2DB] rounded-3xl p-6">
        <h2 className="font-display text-lg font-bold text-[#142119] mb-3">
          Documented Language Sources
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DATA_SOURCES.map((src) => (
            <div key={src.title} className="text-xs leading-relaxed">
              <div className="font-bold text-[#142119]">{src.title}</div>
              <div className="text-[#15803D] font-medium">{src.author}</div>
              <p className="text-[#4F6356] mt-0.5">{src.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
