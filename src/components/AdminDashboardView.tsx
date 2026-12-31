import { useState } from 'react';
import {
  Plus,
  Trash2,
  Pencil,
  ShieldCheck,
  LogIn,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  type IgutaWord,
  type WordCategory,
} from '../data/anagutaDatabase';
import type { HistoryItem } from '../data/anagutaHistory';
import { ADMIN_EMAIL } from '../lib/firebase';
import { validateWordForm } from '../utils/wordValidator';
import { AudioButton } from './AudioButton';

interface AdminDashboardViewProps {
  totalWordsCount: number;
  baseNumbersCount: number;
  customWords: IgutaWord[];
  historyEntries: HistoryItem[];
  isSignedIn: boolean;
  isAdmin: boolean;
  userEmail: string | null;
  onSignIn: () => void;
  onCreateWord: (word: Omit<IgutaWord, 'id' | 'unitId'>) => Promise<void>;
  onUpdateWord: (id: string, word: Omit<IgutaWord, 'id' | 'unitId'>) => Promise<void>;
  onDeleteWord: (id: string) => Promise<void>;
  onDeleteHistory: (item: HistoryItem) => Promise<void>;
}

const WORD_CATEGORIES: WordCategory[] = [
  'people',
  'numbers',
  'body',
  'nature',
  'animals',
  'verbs',
  'culture',
];

const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'pronoun',
  'adjective',
  'numeral',
  'numeral phrase',
  'title',
  'proper noun',
  'phrase',
];

export function AdminDashboardView({
  totalWordsCount,
  baseNumbersCount,
  customWords,
  historyEntries,
  isSignedIn,
  isAdmin,
  userEmail,
  onSignIn,
  onCreateWord,
  onUpdateWord,
  onDeleteWord,
  onDeleteHistory,
}: AdminDashboardViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [iguta, setIguta] = useState('');
  const [english, setEnglish] = useState('');
  const [phonetic, setPhonetic] = useState('');
  const [ipa, setIpa] = useState('');
  const [category, setCategory] = useState<WordCategory>('nature');
  const [partOfSpeech, setPartOfSpeech] = useState('noun');
  const [plural, setPlural] = useState('');
  const [variant, setVariant] = useState('');
  const [exampleNote, setExampleNote] = useState('');
  const [culturalNote, setCulturalNote] = useState('');
  const [source, setSource] = useState('Community Elder Contribution');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setIguta('');
    setEnglish('');
    setPhonetic('');
    setIpa('');
    setCategory('nature');
    setPartOfSpeech('noun');
    setPlural('');
    setVariant('');
    setExampleNote('');
    setCulturalNote('');
    setSource('Community Elder Contribution');
    setError(null);
  };

  const startEdit = (w: IgutaWord) => {
    setEditingId(w.id);
    setIguta(w.iguta);
    setEnglish(w.english);
    setPhonetic(w.phonetic);
    setIpa(w.ipa || '');
    setCategory(w.category);
    setPartOfSpeech(w.partOfSpeech);
    setPlural(w.plural || '');
    setVariant(w.variant || '');
    setExampleNote(w.exampleNote || '');
    setCulturalNote(w.culturalNote || '');
    setSource(w.source);
    setNotice(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const check = validateWordForm({
      iguta,
      english,
      phonetic,
      ipa,
      category,
      partOfSpeech,
      plural,
      variant,
      exampleNote,
      culturalNote,
      source,
    });
    if (!check.ok || !check.sanitized) {
      setError(check.error || 'Please check the word fields.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await onUpdateWord(editingId, check.sanitized);
        setNotice(`Updated "${check.sanitized.iguta}" in the dictionary, flashcards, and quizzes.`);
      } else {
        await onCreateWord(check.sanitized);
        setNotice(
          isAdmin
            ? `Published "${check.sanitized.iguta}" to the cloud dictionary for all learners.`
            : `Added "${check.sanitized.iguta}" as a local draft so you can preview it right away in the Dictionary & Flashcards.`,
        );
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save word.');
    } finally {
      setSubmitting(false);
    }
  };

  const communityHistory = historyEntries.filter((h) => !h.isSeed);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#142119]">
            Admin Dashboard
          </h1>
          <p className="text-sm text-[#4F6356] mt-1">
            Add new Iguta words, edit syllable pronunciations, and moderate community history entries.
          </p>
        </div>

        <div className="shrink-0">
          {isAdmin ? (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 text-xs font-semibold text-[#14532D]">
              <ShieldCheck className="w-4 h-4" />
              Cloud Admin Verified ({userEmail})
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              {isSignedIn ? `Switch to Admin (${ADMIN_EMAIL})` : 'Sign In as Admin'}
            </button>
          )}
        </div>
      </div>

      {/* Mode Notice for Non-Admins */}
      {!isAdmin && (
        <div className="rounded-2xl bg-white border border-[#D9E2DB] p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <p className="text-[#4F6356]">
            Publishing words to the <strong className="text-[#142119]">shared cloud dictionary</strong> requires signing in with the admin account (<span className="font-mono text-xs">{ADMIN_EMAIL}</span>). Words you add right now are saved locally in your browser so you can test them immediately across the Dictionary, Flashcards, and Audio player.
          </p>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#D9E2DB] rounded-2xl divide-y lg:divide-y-0 divide-x divide-[#E5ECE6]">
        <div className="p-5">
          <div className="text-xs font-semibold text-[#4F6356] mb-1">Total Words</div>
          <div className="font-display text-3xl font-bold text-[#142119] tabular-nums">
            {totalWordsCount}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-semibold text-[#4F6356] mb-1">Added Words</div>
          <div className="font-display text-3xl font-bold text-[#15803D] tabular-nums">
            {customWords.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-semibold text-[#4F6356] mb-1">Base-12 Entries</div>
          <div className="font-display text-3xl font-bold text-[#C81E2B] tabular-nums">
            {baseNumbersCount}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-semibold text-[#4F6356] mb-1">History Records</div>
          <div className="font-display text-3xl font-bold text-[#142119] tabular-nums">
            {historyEntries.length}
          </div>
        </div>
      </div>

      {/* Add / Edit Word Form */}
      <section className="bg-white border border-[#D9E2DB] rounded-3xl p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-xl font-bold text-[#142119]">
              {editingId ? 'Edit Iguta Word' : 'Add New Iguta Word'}
            </h2>
            <p className="text-xs text-[#4F6356] mt-0.5">
              New entries automatically get audio pronunciation using your phonetic syllable guide.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F6356] hover:text-[#142119] cursor-pointer"
            >
              <X className="w-4 h-4" />
              Cancel edit
            </button>
          )}
        </div>

        {notice && (
          <div className="mb-5 rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 px-4 py-3 text-xs font-semibold text-[#14532D] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-xl bg-[#FDF2F3] border border-[#C81E2B]/30 px-4 py-3 text-xs font-semibold text-[#9F1220]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="word-iguta" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Iguta Word *
              </label>
              <input
                id="word-iguta"
                type="text"
                required
                maxLength={80}
                value={iguta}
                onChange={(e) => setIguta(e.target.value)}
                placeholder="e.g., àkùr"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="word-english" className="block text-xs font-semibold text-[#142119] mb-1.5">
                English Meaning *
              </label>
              <input
                id="word-english"
                type="text"
                required
                maxLength={120}
                value={english}
                onChange={(e) => setEnglish(e.target.value)}
                placeholder="e.g., Twelve-group / Dozen"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="word-phonetic" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Pronunciation Guide *
              </label>
              <input
                id="word-phonetic"
                type="text"
                required
                maxLength={120}
                value={phonetic}
                onChange={(e) => setPhonetic(e.target.value)}
                placeholder="e.g., ah-KOOR"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="word-category" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Category *
              </label>
              <select
                id="word-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as WordCategory)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              >
                {WORD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="word-pos" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Part of Speech *
              </label>
              <select
                id="word-pos"
                value={partOfSpeech}
                onChange={(e) => setPartOfSpeech(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              >
                {PARTS_OF_SPEECH.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="word-ipa" className="block text-xs font-semibold text-[#142119] mb-1.5">
                IPA (optional)
              </label>
              <input
                id="word-ipa"
                type="text"
                maxLength={80}
                value={ipa}
                onChange={(e) => setIpa(e.target.value)}
                placeholder="e.g., /àkùr/"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm font-mono text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="word-plural" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Plural Form (optional)
              </label>
              <input
                id="word-plural"
                type="text"
                maxLength={80}
                value={plural}
                onChange={(e) => setPlural(e.target.value)}
                placeholder="e.g., tíraì"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="word-example" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Example / Usage Note (optional)
              </label>
              <input
                id="word-example"
                type="text"
                maxLength={240}
                value={exampleNote}
                onChange={(e) => setExampleNote(e.target.value)}
                placeholder="e.g., Used to multiply twelves in base-12 counting"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="word-source" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Source / Citation *
              </label>
              <input
                id="word-source"
                type="text"
                required
                maxLength={120}
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g., Elder interview in Andirgiza"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="word-cultural" className="block text-xs font-semibold text-[#142119] mb-1.5">
              Cultural Note (optional)
            </label>
            <textarea
              id="word-cultural"
              rows={2}
              maxLength={400}
              value={culturalNote}
              onChange={(e) => setCulturalNote(e.target.value)}
              placeholder="Optional heritage context, clan usage, or dialect note..."
              className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div>
              {phonetic.trim() && (
                <AudioButton
                  word={{
                    id: 'admin-preview',
                    iguta: iguta || phonetic,
                    phonetic: phonetic.trim(),
                  }}
                  size="sm"
                  label="Preview Audio"
                />
              )}
            </div>
            <div className="flex items-center gap-3">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm font-semibold text-[#142119] cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white text-sm font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submitting
                  ? 'Saving...'
                  : editingId
                    ? 'Save Changes'
                    : isAdmin
                      ? 'Publish Word'
                      : 'Add Draft Word'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Added Custom Words Table */}
      <section className="bg-white border border-[#D9E2DB] rounded-3xl overflow-hidden">
        <div className="p-6 border-b border-[#E5ECE6] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#142119]">
              Added Words ({customWords.length})
            </h2>
            <p className="text-xs text-[#4F6356] mt-0.5">
              Words managed here appear live inside the Dictionary, Flashcards, and Quizzes.
            </p>
          </div>
        </div>

        {customWords.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#4F6356]">
            No custom words added yet. Use the form above to add your first Iguta word.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F8F6] border-b border-[#E5ECE6] text-xs font-semibold text-[#4F6356]">
                  <th className="py-3 px-6">Iguta</th>
                  <th className="py-3 px-4">English</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Pronunciation</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5ECE6] text-sm">
                {customWords.map((w) => (
                  <tr key={w.id} className="hover:bg-[#FAFBF9]">
                    <td className="py-3.5 px-6 font-bold text-[#142119]">{w.iguta}</td>
                    <td className="py-3.5 px-4 text-[#142119]">{w.english}</td>
                    <td className="py-3.5 px-4 text-xs text-[#4F6356]">
                      {CATEGORY_LABELS[w.category]}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#15803D]">
                      {w.phonetic}
                    </td>
                    <td className="py-3.5 px-6">
                      <div className="flex items-center justify-end gap-2">
                        <AudioButton word={w} size="sm" />
                        <button
                          type="button"
                          onClick={() => startEdit(w)}
                          aria-label={`Edit "${w.iguta}"`}
                          className="p-1.5 rounded-lg border border-[#D9E2DB] text-[#4F6356] hover:text-[#142119] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWord(w.id)}
                          aria-label={`Delete "${w.iguta}"`}
                          className="p-1.5 rounded-lg border border-[#D9E2DB] text-[#4F6356] hover:text-[#C81E2B] hover:border-[#C81E2B]/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* History Moderation */}
      {communityHistory.length > 0 && (
        <section className="bg-white border border-[#D9E2DB] rounded-3xl overflow-hidden">
          <div className="p-6 border-b border-[#E5ECE6]">
            <h2 className="font-display text-lg font-bold text-[#142119]">
              Contributed History Entries ({communityHistory.length})
            </h2>
          </div>
          <div className="divide-y divide-[#E5ECE6]">
            {communityHistory.map((item) => (
              <div key={item.id} className="p-5 px-6 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#142119] truncate">{item.title}</div>
                  <div className="text-xs text-[#4F6356] mt-0.5">
                    {item.era} · {item.authorName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteHistory(item)}
                  aria-label={`Delete history "${item.title}"`}
                  className="p-2 rounded-lg border border-[#D9E2DB] text-[#4F6356] hover:text-[#C81E2B] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
