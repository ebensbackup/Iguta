import { useMemo, useState } from 'react';
import { MessageSquareText, Search, Zap } from 'lucide-react';
import {
  IGUTA_SENTENCES,
  SENTENCE_CATEGORY_LABELS,
  type IgutaSentence,
  type SentenceCategory,
} from '../data/igutaSentences';
import { AudioButton } from './AudioButton';

interface SentencesViewProps {
  sentences?: IgutaSentence[];
  onStartSentenceQuiz: (sentences: IgutaSentence[]) => void;
}

const CATEGORIES: (SentenceCategory | 'all')[] = [
  'all',
  'everyday',
  'family',
  'home',
  'body',
  'culture',
];

const KIND_LABELS: Record<IgutaSentence['kind'], string> = {
  sentence: 'Sentence',
  phrase: 'Noun Phrase',
  song: 'Song Line',
};

export function SentencesView({
  sentences = IGUTA_SENTENCES,
  onStartSentenceQuiz,
}: SentencesViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SentenceCategory | 'all'>('all');
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sentences.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (!q) return true;
      const haystack = [
        s.iguta,
        s.english,
        s.phonetic,
        s.note || '',
        s.source,
        ...(s.keyWords || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [sentences, query, category]);

  return (
    <div className="space-y-5">
      {/* Search, Categories & Practice Trigger */}
      <div className="bg-white border border-[#D9E2DB] rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#4F6356] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="sentences-search" className="sr-only">
              Search Iguta sentences or English translations
            </label>
            <input
              id="sentences-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search sentences, English meaning, or notes (e.g. rain, mother, farm, Ujah)..."
              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] placeholder:text-[#6B7F72] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={() => onStartSentenceQuiz(filtered.length >= 4 ? filtered : sentences)}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#C81E2B] border-b-4 border-[#9F1220] text-white font-semibold text-xs hover:bg-[#B01824] transition-all cursor-pointer whitespace-nowrap shrink-0 active:translate-y-[1px]"
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            Practice Sentences
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-[#C81E2B] text-white border-b-2 border-[#9F1220]'
                  : 'bg-[#F6F8F6] text-[#142119] hover:bg-[#EBF5EE]'
              }`}
            >
              {SENTENCE_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {fallbackNote && (
          <p className="text-xs text-[#4F6356]">{fallbackNote}</p>
        )}
      </div>

      {/* Sentences List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#D9E2DB] rounded-3xl p-12 text-center">
          <MessageSquareText className="w-8 h-8 text-[#4F6356] mx-auto mb-3 opacity-60" />
          <h2 className="font-display text-lg font-bold text-[#142119]">No matching sentences</h2>
          <p className="text-sm text-[#4F6356] mt-1">
            Try another keyword or switch back to All Sentences.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
            }}
            className="mt-4 px-4 py-2 rounded-xl bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((s) => (
            <article
              key={s.id}
              className="bg-white border border-[#D9E2DB] rounded-3xl p-5 flex flex-col justify-between gap-4 hover:border-[#15803D]/40 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#4F6356]">
                  <span className="font-semibold text-[#15803D]">{KIND_LABELS[s.kind]}</span>
                  <span className="truncate">{s.source}</span>
                </div>
                <p className="font-sans text-xl font-bold text-[#142119] leading-snug">
                  {s.iguta}
                </p>
                <p className="font-mono text-xs text-[#15803D] leading-relaxed">
                  {s.phonetic}
                </p>
                <p className="text-sm font-medium text-[#142119] pt-1 border-t border-[#F0F4F1]">
                  {s.english}
                </p>
                {(s.keyWords?.length || s.note) && (
                  <div className="text-xs text-[#4F6356] leading-relaxed space-y-1">
                    {s.keyWords && s.keyWords.length > 0 && (
                      <div>
                        <strong className="text-[#142119]">Words:</strong> {s.keyWords.join(' · ')}
                      </div>
                    )}
                    {s.note && <p>{s.note}</p>}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <AudioButton
                  word={{ id: s.id, iguta: s.iguta, phonetic: s.phonetic }}
                  size="sm"
                  label="Listen"
                  onFallbackNote={setFallbackNote}
                />
                <AudioButton
                  word={{ id: s.id, iguta: s.iguta, phonetic: s.phonetic }}
                  size="sm"
                  slow
                  label="Slow"
                  onFallbackNote={setFallbackNote}
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
