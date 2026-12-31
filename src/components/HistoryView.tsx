import { useMemo, useState } from 'react';
import { Plus, Trash2, Clock, BookMarked, X } from 'lucide-react';
import {
  HISTORY_CATEGORY_LABELS,
  type HistoryCategory,
  type HistoryItem,
} from '../data/anagutaHistory';
import { validateHistoryForm } from '../utils/wordValidator';

interface HistoryViewProps {
  entries: HistoryItem[];
  currentUserId: string;
  isAdmin: boolean;
  isSignedIn: boolean;
  onAddEntry: (entry: {
    title: string;
    era: string;
    category: HistoryCategory;
    summary: string;
    source: string;
  }) => Promise<void>;
  onDeleteEntry: (entry: HistoryItem) => Promise<void>;
}

const HISTORY_CATS: (HistoryCategory | 'all')[] = [
  'all',
  'origins',
  'leadership',
  'language',
  'culture',
  'community',
];

export function HistoryView({
  entries,
  currentUserId,
  isAdmin,
  isSignedIn,
  onAddEntry,
  onDeleteEntry,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryCategory | 'all'>('all');
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [era, setEra] = useState('');
  const [category, setCategory] = useState<HistoryCategory>('community');
  const [summary, setSummary] = useState('');
  const [source, setSource] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const visibleEntries = useMemo(() => {
    const filtered =
      filter === 'all' ? entries : entries.filter((e) => e.category === filter);
    return [...filtered].sort((a, b) => {
      if (a.isSeed && b.isSeed) return a.createdAtMs - b.createdAtMs;
      if (a.isSeed) return 1;
      if (b.isSeed) return -1;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [entries, filter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const check = validateHistoryForm({ title, era, category, summary, source });
    if (!check.ok || !check.sanitized) {
      setError(check.error || 'Please check your entry details.');
      return;
    }

    setSubmitting(true);
    try {
      await onAddEntry(check.sanitized);
      setTitle('');
      setEra('');
      setCategory('community');
      setSummary('');
      setSource('');
      setShowForm(false);
      setNotice(
        isSignedIn
          ? 'History record published to the shared timeline.'
          : 'History record saved to your browser. Sign in to publish it to the shared timeline.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save history record.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Editorial History Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#D9E2DB] bg-[#14532D] min-h-[220px] flex items-end">
        <img
          src="/src/assets/images/card_shere_village_1798621265912.jpg"
          alt="Traditional Anaguta hilltop dwellings in Jos Plateau"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover scale-[1.2]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F2A1A]/92 via-[#0F2A1A]/75 to-[#0F2A1A]/25"
        />
        <div className="relative z-10 w-full p-6 md:p-9 flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="max-w-xl">
            <p className="text-xs font-semibold text-white/85 mb-2">
              Living Archive · {entries.length} records
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white leading-tight text-balance">
              Anaguta Heritage & Oral History
            </h1>
            <p className="text-sm text-white/90 mt-2 leading-relaxed">
              Explore milestones from the Shere Hills, traditional leadership, and Iguta language preservation — or add family stories and historical notes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setError(null);
            }}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#C81E2B] border-b-4 border-[#9F1220] text-white text-sm font-semibold hover:bg-[#B01824] cursor-pointer whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showForm ? 'Close Form' : 'Add History'}
          </button>
        </div>
      </section>

      {notice && (
        <div className="rounded-2xl bg-[#EBF5EE] border border-[#15803D]/30 px-5 py-3.5 text-sm text-[#14532D] font-medium">
          {notice}
        </div>
      )}

      {/* Add History Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#D9E2DB] rounded-3xl p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#142119]">
                Add a History Record
              </h2>
              <p className="text-xs text-[#4F6356] mt-0.5">
                {isSignedIn
                  ? 'Saved directly to the shared cloud history timeline.'
                  : 'Saved locally in your browser until you sign in with Google.'}
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-[#FDF2F3] border border-[#C81E2B]/30 px-4 py-3 text-xs font-medium text-[#9F1220]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="history-title" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Title *
              </label>
              <input
                id="history-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="e.g., Traditional Ironworking on the Plateau"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="history-era" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Era / Year *
              </label>
              <input
                id="history-era"
                type="text"
                required
                value={era}
                onChange={(e) => setEra(e.target.value)}
                maxLength={40}
                placeholder="e.g., 1920s or Oral Tradition"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="history-category" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Category *
              </label>
              <select
                id="history-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as HistoryCategory)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              >
                {(['origins', 'leadership', 'language', 'culture', 'community'] as HistoryCategory[]).map(
                  (c) => (
                    <option key={c} value={c}>
                      {HISTORY_CATEGORY_LABELS[c]}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label htmlFor="history-source" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Source / Narrator (optional)
              </label>
              <input
                id="history-source"
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                maxLength={160}
                placeholder="e.g., Elder interview, family archive, or book"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="history-summary" className="block text-xs font-semibold text-[#142119] mb-1.5">
              Historical Account *
            </label>
            <textarea
              id="history-summary"
              required
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              maxLength={1200}
              placeholder="Write the historical story, tradition, place, or linguistic milestone clearly..."
              className="w-full px-4 py-3 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white leading-relaxed"
            />
            <div className="text-right text-xs text-[#4F6356] mt-1 font-mono tabular-nums">
              {summary.length}/1200
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm font-semibold text-[#142119] hover:bg-[#E5ECE6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white text-sm font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save History Record'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {HISTORY_CATS.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              filter === cat
                ? 'bg-[#15803D] text-white border-b-2 border-[#14532D]'
                : 'bg-white border border-[#D9E2DB] text-[#142119] hover:bg-[#F6F8F6]'
            }`}
          >
            {HISTORY_CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Timeline Grid */}
      <div className="space-y-4">
        {visibleEntries.length === 0 ? (
          <div className="bg-white border border-[#D9E2DB] rounded-3xl p-10 text-center text-sm text-[#4F6356]">
            No history entries in this category yet. Click “Add History” to contribute the first record.
          </div>
        ) : (
          visibleEntries.map((item) => {
            const canDelete = !item.isSeed && (isAdmin || item.ownerId === currentUserId || item.isLocalOnly);
            return (
              <article
                key={item.id}
                className="bg-white border border-[#D9E2DB] rounded-3xl p-6 sm:p-7 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4F6356] mb-1.5">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#C81E2B]">
                        <Clock className="w-3.5 h-3.5" />
                        {item.era}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{HISTORY_CATEGORY_LABELS[item.category]}</span>
                      {item.isLocalOnly && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#15803D]">Saved locally</span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#142119]">
                      {item.title}
                    </h2>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(item)}
                      aria-label={`Delete history entry "${item.title}"`}
                      className="p-2 rounded-xl border border-[#D9E2DB] text-[#4F6356] hover:text-[#C81E2B] hover:border-[#C81E2B]/40 hover:bg-[#FDF2F3] transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-sm text-[#142119]/90 leading-relaxed max-w-3xl">
                  {item.summary}
                </p>

                <div className="pt-3 border-t border-[#E5ECE6] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4F6356]">
                  <span className="inline-flex items-center gap-1">
                    <BookMarked className="w-3.5 h-3.5 text-[#15803D]" />
                    Source: {item.source || 'Community submission'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Recorded by {item.authorName}</span>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
