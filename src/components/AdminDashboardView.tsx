import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Pencil,
  ShieldCheck,
  LogIn,
  CheckCircle2,
  X,
  Upload,
  FileSpreadsheet,
  MessageSquareText,
  Mic,
  Square,
  Volume2,
  Search,
  Download,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  type IgutaWord,
  type WordCategory,
} from '../data/anagutaDatabase';
import {
  SENTENCE_CATEGORY_LABELS,
  type IgutaSentence,
  type SentenceCategory,
} from '../data/igutaSentences';
import { buildMergedAppAudioBundle, type MergedAudioEntry } from '../data/bundledAudioClips';
import type { HistoryItem } from '../data/anagutaHistory';
import {
  parseBulkWordImport,
  validateSentenceForm,
  validateVoiceClipInput,
  validateWordForm,
  type BulkWordRow,
} from '../utils/wordValidator';
import { AudioButton } from './AudioButton';

export interface VoiceClipEntry {
  targetId: string;
  targetType: 'word' | 'sentence';
  mimeType: string;
  audioDataUrl: string;
  durationMs: number;
  isLocalOnly?: boolean;
}

interface AdminDashboardViewProps {
  totalWordsCount: number;
  baseNumbersCount: number;
  allWords: IgutaWord[];
  allSentences: IgutaSentence[];
  customWords: IgutaWord[];
  customSentences: IgutaSentence[];
  recordedClips: Record<string, VoiceClipEntry>;
  historyEntries: HistoryItem[];
  isSignedIn: boolean;
  isAdmin: boolean;
  onSignIn: () => void;
  onCreateWord: (word: Omit<IgutaWord, 'id' | 'unitId'>) => Promise<void>;
  onBulkCreateWords: (words: Omit<IgutaWord, 'id' | 'unitId'>[]) => Promise<number>;
  onUpdateWord: (id: string, word: Omit<IgutaWord, 'id' | 'unitId'>) => Promise<void>;
  onDeleteWord: (id: string) => Promise<void>;
  onCreateSentence: (sentence: Omit<IgutaSentence, 'id'>) => Promise<void>;
  onUpdateSentence: (id: string, sentence: Omit<IgutaSentence, 'id'>) => Promise<void>;
  onDeleteSentence: (id: string) => Promise<void>;
  onSaveVoiceClip: (clip: VoiceClipEntry) => Promise<void>;
  onDeleteVoiceClip: (targetId: string) => Promise<void>;
  onDeleteHistory: (item: HistoryItem) => Promise<void>;
}

type AdminSection = 'words' | 'bulk' | 'sentences' | 'voice';

const WORD_CATEGORIES: WordCategory[] = [
  'people',
  'numbers',
  'body',
  'nature',
  'animals',
  'verbs',
  'culture',
];

const SENTENCE_CATEGORIES: SentenceCategory[] = [
  'everyday',
  'family',
  'home',
  'body',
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

const SAMPLE_CSV = `iguta,english,phonetic,category,partOfSpeech,plural,culturalNote,source
àkùr,Twelve-group / Dozen,ah-KOOR,numbers,numeral,,Base multiplier in duodecimal counting,Community Elder Contribution
ùtá,Bow,oo-TAH,culture,noun,tùtá,Traditional symbol of the Anaguta people,Community Elder Contribution`;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode audio clip.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function AdminDashboardView({
  totalWordsCount,
  baseNumbersCount,
  allWords,
  allSentences,
  customWords,
  customSentences,
  recordedClips,
  historyEntries,
  isSignedIn,
  isAdmin,
  onSignIn,
  onCreateWord,
  onBulkCreateWords,
  onUpdateWord,
  onDeleteWord,
  onCreateSentence,
  onUpdateSentence,
  onDeleteSentence,
  onSaveVoiceClip,
  onDeleteVoiceClip,
  onDeleteHistory,
}: AdminDashboardViewProps) {
  const [section, setSection] = useState<AdminSection>('words');

  // Single Word Form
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

  // Bulk Import State
  const [bulkText, setBulkText] = useState('');
  const [bulkCategory, setBulkCategory] = useState<WordCategory>('culture');
  const [bulkSource, setBulkSource] = useState('Bulk Community Import');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);

  // Sentence Editor State
  const [editingSentenceId, setEditingSentenceId] = useState<string | null>(null);
  const [sentIguta, setSentIguta] = useState('');
  const [sentEnglish, setSentEnglish] = useState('');
  const [sentPhonetic, setSentPhonetic] = useState('');
  const [sentCategory, setSentCategory] = useState<SentenceCategory>('everyday');
  const [sentKind, setSentKind] = useState<'sentence' | 'phrase' | 'song'>('sentence');
  const [sentKeyWords, setSentKeyWords] = useState('');
  const [sentNote, setSentNote] = useState('');
  const [sentSource, setSentSource] = useState('Community Elder Contribution');
  const [sentBusy, setSentBusy] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [sentError, setSentError] = useState<string | null>(null);

  // Voice Studio State
  const [voiceTargetType, setVoiceTargetType] = useState<'word' | 'sentence'>('word');
  const [voiceSearch, setVoiceSearch] = useState('');
  const [voiceFilter, setVoiceFilter] = useState<'all' | 'unrecorded' | 'recorded'>('all');
  const [selectedVoiceTargetId, setSelectedVoiceTargetId] = useState<string>(
    allWords[0]?.id || '',
  );
  const [recording, setRecording] = useState(false);
  const [recordElapsedMs, setRecordElapsedMs] = useState(0);
  const [draftClip, setDraftClip] = useState<{
    dataUrl: string;
    mimeType: string;
    durationMs: number;
  } | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const parsedBulk = useMemo(
    () => parseBulkWordImport(bulkText, bulkCategory, bulkSource),
    [bulkText, bulkCategory, bulkSource],
  );

  const voiceCandidates = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    const list =
      voiceTargetType === 'word'
        ? allWords.map((w) => ({
            id: w.id,
            iguta: w.iguta,
            english: w.english,
            phonetic: w.phonetic,
          }))
        : allSentences.map((s) => ({
            id: s.id,
            iguta: s.iguta,
            english: s.english,
            phonetic: s.phonetic,
          }));

    return list
      .filter((item) => {
        const hasClip = Boolean(recordedClips[item.id]);
        if (voiceFilter === 'recorded' && !hasClip) return false;
        if (voiceFilter === 'unrecorded' && hasClip) return false;
        if (!q) return true;
        return (
          item.iguta.toLowerCase().includes(q) ||
          item.english.toLowerCase().includes(q) ||
          item.phonetic.toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [voiceTargetType, allWords, allSentences, voiceSearch, voiceFilter, recordedClips]);

  const activeVoiceTarget = useMemo(() => {
    const pool =
      voiceTargetType === 'word'
        ? allWords.map((w) => ({
            id: w.id,
            iguta: w.iguta,
            english: w.english,
            phonetic: w.phonetic,
          }))
        : allSentences.map((s) => ({
            id: s.id,
            iguta: s.iguta,
            english: s.english,
            phonetic: s.phonetic,
          }));
    return pool.find((item) => item.id === selectedVoiceTargetId) || pool[0] || null;
  }, [voiceTargetType, allWords, allSentences, selectedVoiceTargetId]);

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

  const resetSentenceForm = () => {
    setEditingSentenceId(null);
    setSentIguta('');
    setSentEnglish('');
    setSentPhonetic('');
    setSentCategory('everyday');
    setSentKind('sentence');
    setSentKeyWords('');
    setSentNote('');
    setSentSource('Community Elder Contribution');
    setSentError(null);
  };

  const startEdit = (w: IgutaWord) => {
    setSection('words');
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

  const startEditSentence = (s: IgutaSentence) => {
    setSection('sentences');
    setEditingSentenceId(s.id);
    setSentIguta(s.iguta);
    setSentEnglish(s.english);
    setSentPhonetic(s.phonetic);
    setSentCategory(s.category);
    setSentKind(s.kind);
    setSentKeyWords((s.keyWords || []).join(', '));
    setSentNote(s.note || '');
    setSentSource(s.source);
    setSentNotice(null);
    setSentError(null);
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

  const handleBulkFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setBulkText(text);
    setBulkNotice(null);
    setBulkError(null);
  };

  const handleBulkImportSubmit = async () => {
    setBulkNotice(null);
    setBulkError(null);
    if (parsedBulk.rows.length === 0) {
      setBulkError('No valid rows found to import.');
      return;
    }
    setBulkBusy(true);
    try {
      const payload: Omit<IgutaWord, 'id' | 'unitId'>[] = parsedBulk.rows.map(
        (r: BulkWordRow) => ({
          iguta: r.iguta,
          english: r.english,
          phonetic: r.phonetic,
          ipa: r.ipa,
          category: r.category,
          partOfSpeech: r.partOfSpeech,
          plural: r.plural || undefined,
          variant: r.variant || undefined,
          exampleNote: r.exampleNote || undefined,
          culturalNote: r.culturalNote || undefined,
          source: r.source,
        }),
      );
      const count = await onBulkCreateWords(payload);
      setBulkNotice(
        isAdmin
          ? `Published ${count} words to the cloud dictionary!`
          : `Added ${count} draft words locally for immediate preview.`,
      );
      setBulkText('');
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSentenceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSentError(null);
    setSentNotice(null);

    const check = validateSentenceForm({
      iguta: sentIguta,
      english: sentEnglish,
      phonetic: sentPhonetic,
      category: sentCategory,
      kind: sentKind,
      note: sentNote,
      keyWordsText: sentKeyWords,
      source: sentSource,
    });
    if (!check.ok || !check.sanitized) {
      setSentError(check.error || 'Please check the sentence fields.');
      return;
    }

    setSentBusy(true);
    try {
      if (editingSentenceId) {
        await onUpdateSentence(editingSentenceId, check.sanitized);
        setSentNotice(`Updated sentence "${check.sanitized.iguta}".`);
      } else {
        await onCreateSentence(check.sanitized);
        setSentNotice(
          isAdmin
            ? `Published sentence "${check.sanitized.iguta}" to the live Sentences tab.`
            : `Saved draft sentence "${check.sanitized.iguta}" locally in the Sentences tab.`,
        );
      }
      resetSentenceForm();
    } catch (err) {
      setSentError(err instanceof Error ? err.message : 'Unable to save sentence.');
    } finally {
      setSentBusy(false);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const startRecording = async () => {
    setVoiceError(null);
    setVoiceNotice(null);
    setDraftClip(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime =
        typeof MediaRecorder !== 'undefined'
          ? candidates.find((m) => MediaRecorder.isTypeSupported(m)) || ''
          : '';

      const recorder = new MediaRecorder(
        stream,
        chosenMime
          ? { mimeType: chosenMime, audioBitsPerSecond: 24000 }
          : { audioBitsPerSecond: 24000 },
      );

      chunksRef.current = [];
      recordStartRef.current = Date.now();
      setRecordElapsedMs(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        const durationMs = Math.max(250, Date.now() - recordStartRef.current);
        const rawMime = recorder.mimeType || chosenMime || 'audio/webm';
        const cleanMime = rawMime.split(';')[0].trim().toLowerCase();
        const blob = new Blob(chunksRef.current, { type: cleanMime });
        try {
          const dataUrl = await blobToDataUrl(blob);
          setDraftClip({ dataUrl, mimeType: cleanMime, durationMs });
        } catch (err) {
          setVoiceError(err instanceof Error ? err.message : 'Unable to process audio.');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);

      timerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - recordStartRef.current;
        setRecordElapsedMs(elapsed);
        if (elapsed >= 12000) {
          stopRecording();
        }
      }, 150);
    } catch (err) {
      setVoiceError(
        err instanceof Error
          ? `Microphone access failed: ${err.message}`
          : 'Could not access microphone.',
      );
    }
  };

  const handleSaveVoiceClip = async () => {
    if (!activeVoiceTarget || !draftClip) return;
    setVoiceError(null);
    setVoiceNotice(null);

    const check = validateVoiceClipInput({
      targetId: activeVoiceTarget.id,
      targetType: voiceTargetType,
      mimeType: draftClip.mimeType,
      audioDataUrl: draftClip.dataUrl,
      durationMs: draftClip.durationMs,
    });
    if (!check.ok || !check.cleanMime) {
      setVoiceError(check.error || 'Invalid voice clip.');
      return;
    }

    setVoiceBusy(true);
    try {
      await onSaveVoiceClip({
        targetId: activeVoiceTarget.id,
        targetType: voiceTargetType,
        mimeType: check.cleanMime,
        audioDataUrl: draftClip.dataUrl,
        durationMs: Math.round(draftClip.durationMs),
      });
      setDraftClip(null);
      setVoiceNotice(
        isAdmin
          ? `Saved native voice recording for "${activeVoiceTarget.iguta}" to the cloud.`
          : `Saved local voice preview for "${activeVoiceTarget.iguta}" on this device.`,
      );
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Unable to save voice clip.');
    } finally {
      setVoiceBusy(false);
    }
  };

  const communityHistory = historyEntries.filter((h) => !h.isSeed);
  const recordedCount = Object.keys(recordedClips).length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#142119]">
            Admin Dashboard
          </h1>
          <p className="text-sm text-[#4F6356] mt-1">
            Add words individually or in bulk CSV, curate Iguta sentences, and record authentic elder voice clips.
          </p>
        </div>

        <div className="shrink-0">
          {isAdmin ? (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 text-xs font-semibold text-[#14532D]">
              <ShieldCheck className="w-4 h-4" />
              Cloud Admin Verified
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              {isSignedIn ? 'Switch Account' : 'Sign In'}
            </button>
          )}
        </div>
      </div>

      {/* Mode Notice for Non-Admins */}
      {!isAdmin && (
        <div className="rounded-2xl bg-white border border-[#D9E2DB] p-4 sm:px-5 text-sm text-[#4F6356]">
          Publishing to the <strong className="text-[#142119]">shared cloud dictionary</strong> requires signing in with an authorized account. Entries added locally are saved on this device.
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
          <div className="text-xs font-semibold text-[#4F6356] mb-1">Sentences</div>
          <div className="font-display text-3xl font-bold text-[#15803D] tabular-nums">
            {allSentences.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-semibold text-[#4F6356] mb-1">Elder Voice Clips</div>
          <div className="font-display text-3xl font-bold text-[#C81E2B] tabular-nums">
            {recordedCount}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-semibold text-[#4F6356] mb-1">Base-12 Entries</div>
          <div className="font-display text-3xl font-bold text-[#142119] tabular-nums">
            {baseNumbersCount}
          </div>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div
        role="tablist"
        aria-label="Admin workspace tabs"
        className="flex flex-wrap gap-2 bg-white border border-[#D9E2DB] rounded-2xl p-1.5"
      >
        {[
          { key: 'words' as const, label: 'Words', icon: Plus },
          { key: 'bulk' as const, label: 'Bulk CSV Import', icon: FileSpreadsheet },
          { key: 'sentences' as const, label: 'Sentences', icon: MessageSquareText },
          { key: 'voice' as const, label: 'Voice Studio', icon: Mic },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#15803D] text-white'
                  : 'text-[#4F6356] hover:bg-[#F6F8F6] hover:text-[#142119]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SINGLE WORD */}
      {section === 'words' && (
        <>
          <section className="bg-white border border-[#D9E2DB] rounded-3xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#142119]">
                  {editingId ? 'Edit Iguta Word' : 'Add New Iguta Word'}
                </h2>
                <p className="text-xs text-[#4F6356] mt-0.5">
                  New entries automatically appear in Dictionary, Flashcards, and Quizzes.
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
                        id: editingId || 'admin-preview',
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

          <section className="bg-white border border-[#D9E2DB] rounded-3xl overflow-hidden">
            <div className="p-6 border-b border-[#E5ECE6]">
              <h2 className="font-display text-lg font-bold text-[#142119]">
                Added Words ({customWords.length})
              </h2>
              <p className="text-xs text-[#4F6356] mt-0.5">
                Words managed here appear live inside the Dictionary, Flashcards, and Quizzes.
              </p>
            </div>

            {customWords.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#4F6356]">
                No custom words added yet. Use the form above or Bulk CSV Import.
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
        </>
      )}

      {/* TAB 2: BULK CSV / TEXT IMPORTER */}
      {section === 'bulk' && (
        <section className="bg-white border border-[#D9E2DB] rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#142119]">
                Bulk CSV / Text Word Importer
              </h2>
              <p className="text-xs text-[#4F6356] mt-0.5">
                Paste comma, tab, or pipe-separated rows: <span className="font-mono">iguta, english, phonetic, category, partOfSpeech, plural, culturalNote, source</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBulkText(SAMPLE_CSV)}
                className="px-3.5 py-2 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-xs font-semibold text-[#142119] hover:bg-[#EBF5EE] cursor-pointer"
              >
                Load Example Rows
              </button>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload CSV / TSV
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={handleBulkFileUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bulk-default-cat" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Default Category (when omitted)
              </label>
              <select
                id="bulk-default-cat"
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value as WordCategory)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119]"
              >
                {WORD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bulk-default-source" className="block text-xs font-semibold text-[#142119] mb-1.5">
                Default Source Citation
              </label>
              <input
                id="bulk-default-source"
                type="text"
                maxLength={120}
                value={bulkSource}
                onChange={(e) => setBulkSource(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="bulk-textarea" className="block text-xs font-semibold text-[#142119] mb-1.5">
              Word List Input
            </label>
            <textarea
              id="bulk-textarea"
              rows={7}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`iguta,english,phonetic,category\nrìjì,Eye,ree-JEE,body\nm̀míní,Water,mm-MEE-nee,nature`}
              className="w-full px-4 py-3 rounded-2xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm font-mono text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
            />
          </div>

          {bulkNotice && (
            <div className="rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 px-4 py-3 text-xs font-semibold text-[#14532D] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{bulkNotice}</span>
            </div>
          )}

          {bulkError && (
            <div className="rounded-xl bg-[#FDF2F3] border border-[#C81E2B]/30 px-4 py-3 text-xs font-semibold text-[#9F1220]">
              {bulkError}
            </div>
          )}

          {bulkText.trim() && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-mono text-[#4F6356] tabular-nums">
                  <strong className="text-[#15803D]">{parsedBulk.rows.length}</strong> valid rows ready ·{' '}
                  <strong className="text-[#C81E2B]">{parsedBulk.errors.length}</strong> skipped
                </span>
                <button
                  type="button"
                  disabled={bulkBusy || parsedBulk.rows.length === 0}
                  onClick={handleBulkImportSubmit}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  {bulkBusy
                    ? 'Importing...'
                    : `Import ${parsedBulk.rows.length} Valid Words`}
                </button>
              </div>

              {parsedBulk.errors.length > 0 && (
                <div className="rounded-2xl bg-[#FDF2F3] border border-[#C81E2B]/30 p-4 text-xs text-[#9F1220] space-y-1">
                  {parsedBulk.errors.slice(0, 6).map((err) => (
                    <div key={err.lineNumber}>
                      Line {err.lineNumber}: {err.reason} (<span className="font-mono">{err.raw}</span>)
                    </div>
                  ))}
                </div>
              )}

              {parsedBulk.rows.length > 0 && (
                <div className="overflow-x-auto border border-[#E5ECE6] rounded-2xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F6F8F6] border-b border-[#E5ECE6] text-[#4F6356]">
                        <th className="py-2.5 px-4">Line</th>
                        <th className="py-2.5 px-4">Iguta</th>
                        <th className="py-2.5 px-4">English</th>
                        <th className="py-2.5 px-4">Phonetic</th>
                        <th className="py-2.5 px-4">Category</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5ECE6]">
                      {parsedBulk.rows.slice(0, 15).map((row) => (
                        <tr key={row.lineNumber}>
                          <td className="py-2 px-4 font-mono tabular-nums">{row.lineNumber}</td>
                          <td className="py-2 px-4 font-bold text-[#142119]">{row.iguta}</td>
                          <td className="py-2 px-4">{row.english}</td>
                          <td className="py-2 px-4 font-mono text-[#15803D]">{row.phonetic}</td>
                          <td className="py-2 px-4">{CATEGORY_LABELS[row.category]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: SENTENCE EDITOR */}
      {section === 'sentences' && (
        <>
          <section className="bg-white border border-[#D9E2DB] rounded-3xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#142119]">
                  {editingSentenceId ? 'Edit Iguta Sentence' : 'Add Iguta Sentence or Phrase'}
                </h2>
                <p className="text-xs text-[#4F6356] mt-0.5">
                  Sentences published here appear live in Dictionary → Sentences and Practice Sentences quizzes.
                </p>
              </div>
              {editingSentenceId && (
                <button
                  type="button"
                  onClick={resetSentenceForm}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F6356] hover:text-[#142119] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  Cancel edit
                </button>
              )}
            </div>

            {sentNotice && (
              <div className="mb-5 rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 px-4 py-3 text-xs font-semibold text-[#14532D] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{sentNotice}</span>
              </div>
            )}

            {sentError && (
              <div className="mb-5 rounded-xl bg-[#FDF2F3] border border-[#C81E2B]/30 px-4 py-3 text-xs font-semibold text-[#9F1220]">
                {sentError}
              </div>
            )}

            <form onSubmit={handleSentenceSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sent-iguta" className="block text-xs font-semibold text-[#142119] mb-1.5">
                    Iguta Sentence / Phrase *
                  </label>
                  <input
                    id="sent-iguta"
                    type="text"
                    required
                    maxLength={200}
                    value={sentIguta}
                    onChange={(e) => setSentIguta(e.target.value)}
                    placeholder="e.g., Pir mah um na'susa."
                    className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="sent-english" className="block text-xs font-semibold text-[#142119] mb-1.5">
                    English Translation *
                  </label>
                  <input
                    id="sent-english"
                    type="text"
                    required
                    maxLength={240}
                    value={sentEnglish}
                    onChange={(e) => setSentEnglish(e.target.value)}
                    placeholder="e.g., I am going home."
                    className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="sent-phonetic" className="block text-xs font-semibold text-[#142119] mb-1.5">
                    Syllable Guide *
                  </label>
                  <input
                    id="sent-phonetic"
                    type="text"
                    required
                    maxLength={240}
                    value={sentPhonetic}
                    onChange={(e) => setSentPhonetic(e.target.value)}
                    placeholder="e.g., peer mah oom nah SOO-sah"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119]"
                  />
                </div>
                <div>
                  <label htmlFor="sent-category" className="block text-xs font-semibold text-[#142119] mb-1.5">
                    Category *
                  </label>
                  <select
                    id="sent-category"
                    value={sentCategory}
                    onChange={(e) => setSentCategory(e.target.value as SentenceCategory)}
                    className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119]"
                  >
                    {SENTENCE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {SENTENCE_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sent-kind" className="block text-xs font-semibold text-[#142119] mb-1.5">
                    Type *
                  </label>
                  <select
                    id="sent-kind"
                    value={sentKind}
                    onChange={(e) => setSentKind(e.target.value as 'sentence' | 'phrase' | 'song')}
                    className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119]"
                  >
                    <option value="sentence">Sentence</option>
                    <option value="phrase">Noun Phrase</option>
                    <option value="song">Song Line</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sent-keywords" className="block text-xs font-semibold text-[#142119] mb-1.5">
                    Key Word Glosses (comma-separated, optional)
                  </label>
                  <input
                    id="sent-keywords"
                    type="text"
                    value={sentKeyWords}
                    onChange={(e) => setSentKeyWords(e.target.value)}
                    placeholder="e.g., asusa (house), rau (come)"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119]"
                  />
                </div>
                <div>
                  <label htmlFor="sent-source" className="block text-xs font-semibold text-[#142119] mb-1.5">
                    Source / Elder Speaker *
                  </label>
                  <input
                    id="sent-source"
                    type="text"
                    required
                    maxLength={120}
                    value={sentSource}
                    onChange={(e) => setSentSource(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sent-note" className="block text-xs font-semibold text-[#142119] mb-1.5">
                  Grammar / Context Note (optional)
                </label>
                <textarea
                  id="sent-note"
                  rows={2}
                  maxLength={320}
                  value={sentNote}
                  onChange={(e) => setSentNote(e.target.value)}
                  placeholder="Optional grammar or cultural usage note..."
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm text-[#142119]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div>
                  {sentPhonetic.trim() && (
                    <AudioButton
                      word={{
                        id: editingSentenceId || 'admin-sentence-preview',
                        iguta: sentIguta || sentPhonetic,
                        phonetic: sentPhonetic.trim(),
                      }}
                      size="sm"
                      label="Preview Audio"
                    />
                  )}
                </div>
                <button
                  type="submit"
                  disabled={sentBusy}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white text-sm font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {sentBusy
                    ? 'Saving...'
                    : editingSentenceId
                      ? 'Save Sentence'
                      : isAdmin
                        ? 'Publish Sentence'
                        : 'Add Draft Sentence'}
                </button>
              </div>
            </form>
          </section>

          <section className="bg-white border border-[#D9E2DB] rounded-3xl overflow-hidden">
            <div className="p-6 border-b border-[#E5ECE6]">
              <h2 className="font-display text-lg font-bold text-[#142119]">
                Added Sentences ({customSentences.length})
              </h2>
            </div>
            {customSentences.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#4F6356]">
                No custom sentences added yet. Use the form above to add phrases or dialogues.
              </div>
            ) : (
              <div className="divide-y divide-[#E5ECE6]">
                {customSentences.map((s) => (
                  <div key={s.id} className="p-5 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-base text-[#142119]">{s.iguta}</div>
                      <div className="text-sm text-[#142119]">{s.english}</div>
                      <div className="text-xs font-mono text-[#15803D] mt-0.5">
                        {s.phonetic} · {SENTENCE_CATEGORY_LABELS[s.category]}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <AudioButton word={{ id: s.id, iguta: s.iguta, phonetic: s.phonetic }} size="sm" />
                      <button
                        type="button"
                        onClick={() => startEditSentence(s)}
                        aria-label={`Edit sentence "${s.iguta}"`}
                        className="p-1.5 rounded-lg border border-[#D9E2DB] text-[#4F6356] hover:text-[#142119] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSentence(s.id)}
                        aria-label={`Delete sentence "${s.iguta}"`}
                        className="p-1.5 rounded-lg border border-[#D9E2DB] text-[#4F6356] hover:text-[#C81E2B] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* TAB 4: VOICE STUDIO */}
      {section === 'voice' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Target Picker */}
          <div className="lg:col-span-5 bg-white border border-[#D9E2DB] rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setVoiceTargetType('word');
                  setSelectedVoiceTargetId(allWords[0]?.id || '');
                  setDraftClip(null);
                }}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  voiceTargetType === 'word'
                    ? 'bg-[#15803D] text-white'
                    : 'bg-[#F6F8F6] text-[#142119]'
                }`}
              >
                Words ({allWords.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setVoiceTargetType('sentence');
                  setSelectedVoiceTargetId(allSentences[0]?.id || '');
                  setDraftClip(null);
                }}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  voiceTargetType === 'sentence'
                    ? 'bg-[#15803D] text-white'
                    : 'bg-[#F6F8F6] text-[#142119]'
                }`}
              >
                Sentences ({allSentences.length})
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#4F6356] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={voiceSearch}
                onChange={(e) => setVoiceSearch(e.target.value)}
                placeholder="Find word or sentence to record..."
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-xs text-[#142119]"
              />
            </div>

            <div className="flex gap-1.5">
              {(['all', 'unrecorded', 'recorded'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setVoiceFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    voiceFilter === f
                      ? 'bg-[#C81E2B] text-white'
                      : 'bg-[#F6F8F6] text-[#4F6356] hover:text-[#142119]'
                  }`}
                >
                  {f === 'all' ? 'All' : f === 'unrecorded' ? 'Missing Clip' : 'Has Elder Clip'}
                </button>
              ))}
            </div>

            <div className="max-h-[360px] overflow-y-auto divide-y divide-[#E5ECE6] border border-[#E5ECE6] rounded-2xl">
              {voiceCandidates.map((item) => {
                const selected = activeVoiceTarget?.id === item.id;
                const hasClip = Boolean(recordedClips[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedVoiceTargetId(item.id);
                      setDraftClip(null);
                      setVoiceError(null);
                      setVoiceNotice(null);
                    }}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selected ? 'bg-[#EBF5EE]' : 'hover:bg-[#FAFBF9]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#142119] truncate">
                        {item.iguta}
                      </div>
                      <div className="text-xs text-[#4F6356] truncate">{item.english}</div>
                    </div>
                    {hasClip && (
                      <Mic className="w-4 h-4 text-[#15803D] shrink-0" aria-label="Recorded" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Microphone Recorder Studio */}
          <div className="lg:col-span-7 bg-white border border-[#D9E2DB] rounded-3xl p-6 sm:p-8 space-y-5">
            {activeVoiceTarget ? (
              <>
                <div>
                  <p className="text-xs font-semibold text-[#15803D]">
                    Recording Native Pronunciation · {voiceTargetType === 'word' ? 'Word' : 'Sentence'}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#142119] mt-1">
                    {activeVoiceTarget.iguta}
                  </h2>
                  <p className="text-sm text-[#4F6356] mt-1">
                    {activeVoiceTarget.english} ·{' '}
                    <span className="font-mono text-[#15803D]">{activeVoiceTarget.phonetic}</span>
                  </p>
                </div>

                {voiceNotice && (
                  <div className="rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 px-4 py-3 text-xs font-semibold text-[#14532D] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{voiceNotice}</span>
                  </div>
                )}

                {voiceError && (
                  <div className="rounded-xl bg-[#FDF2F3] border border-[#C81E2B]/30 px-4 py-3 text-xs font-semibold text-[#9F1220]">
                    {voiceError}
                  </div>
                )}

                <div className="rounded-2xl bg-[#F6F8F6] border border-[#E5ECE6] p-5 space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    {!recording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#C81E2B] border-b-4 border-[#9F1220] text-white text-sm font-semibold hover:bg-[#B01824] cursor-pointer"
                      >
                        <Mic className="w-4 h-4" />
                        Start Recording
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#142119] text-white text-sm font-semibold cursor-pointer"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        Stop Recording ({(recordElapsedMs / 1000).toFixed(1)}s / 12s)
                      </button>
                    )}

                    <AudioButton
                      word={activeVoiceTarget}
                      size="md"
                      label="Play Current Audio"
                    />
                  </div>
                  <p className="text-xs text-[#4F6356]">
                    Speak clearly near your microphone (up to 12 seconds). Saved voice clips automatically take top priority across Lessons, Flashcards, and the Dictionary.
                  </p>
                </div>

                {draftClip && (
                  <div className="rounded-2xl bg-[#EBF5EE] border border-[#15803D]/30 p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#14532D]">
                      <span>New Recording Preview ({(draftClip.durationMs / 1000).toFixed(1)}s)</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(draftClip.dataUrl.length / 1024)} KB
                      </span>
                    </div>
                    <audio controls src={draftClip.dataUrl} className="w-full h-10" />
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        disabled={voiceBusy}
                        onClick={handleSaveVoiceClip}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                        {voiceBusy
                          ? 'Saving Clip...'
                          : isAdmin
                            ? 'Publish Elder Voice Clip'
                            : 'Save Local Voice Preview'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftClip(null)}
                        className="px-4 py-2.5 rounded-xl bg-white border border-[#D9E2DB] text-xs font-semibold text-[#142119] cursor-pointer"
                      >
                        Discard Take
                      </button>
                    </div>
                  </div>
                )}

                {recordedClips[activeVoiceTarget.id] && (
                  <div className="rounded-2xl bg-white border border-[#D9E2DB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-[#4F6356]">
                      <strong className="text-[#142119]">Saved Clip Active</strong> ·{' '}
                      {(recordedClips[activeVoiceTarget.id].durationMs / 1000).toFixed(1)}s
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteVoiceClip(activeVoiceTarget.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2DB] text-xs font-semibold text-[#C81E2B] hover:bg-[#FDF2F3] cursor-pointer self-start"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove Saved Clip
                    </button>
                  </div>
                )}

                <div className="rounded-2xl bg-[#F6F8F6] border border-[#E5ECE6] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-[#4F6356]">
                    <strong className="text-[#142119]">Merged App Data &amp; Audio Bundle</strong>
                    <p className="mt-0.5">
                      Export words, sentences, and recorded voice clips merged together, or import an exported audio bundle.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const clipEntries: Record<string, MergedAudioEntry> = {};
                        for (const [id, c] of Object.entries(recordedClips)) {
                          clipEntries[id] = {
                            targetId: c.targetId,
                            targetType: c.targetType,
                            mimeType: c.mimeType,
                            audioDataUrl: c.audioDataUrl,
                            durationMs: c.durationMs,
                          };
                        }
                        const bundle = buildMergedAppAudioBundle({
                          words: allWords,
                          sentences: allSentences,
                          clips: clipEntries,
                        });
                        const blob = new Blob([JSON.stringify(bundle, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `iguta-path-merged-audio-${new Date().toISOString().slice(0, 10)}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        setVoiceNotice('Exported merged app data and audio bundle.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D9E2DB] text-xs font-semibold text-[#142119] hover:bg-[#EBF5EE] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#15803D]" />
                      Export Merged Bundle
                    </button>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Import Audio Bundle
                      <input
                        type="file"
                        accept=".json,application/json"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const parsed = JSON.parse(await file.text()) as {
                              audioClips?: Record<string, VoiceClipEntry>;
                            };
                            const entries = Object.values(parsed.audioClips || {});
                            if (entries.length === 0) {
                              setVoiceError('No audio clips found inside that bundle file.');
                              return;
                            }
                            setVoiceBusy(true);
                            let saved = 0;
                            for (const clip of entries) {
                              const check = validateVoiceClipInput(clip);
                              if (check.ok && check.cleanMime) {
                                await onSaveVoiceClip({
                                  targetId: clip.targetId,
                                  targetType: clip.targetType === 'sentence' ? 'sentence' : 'word',
                                  mimeType: check.cleanMime,
                                  audioDataUrl: clip.audioDataUrl,
                                  durationMs: Math.round(clip.durationMs),
                                });
                                saved += 1;
                              }
                            }
                            setVoiceNotice(`Merged ${saved} audio clips into app data.`);
                          } catch (err) {
                            setVoiceError(
                              err instanceof Error ? err.message : 'Unable to parse audio bundle.',
                            );
                          } finally {
                            setVoiceBusy(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#4F6356]">Select a word or sentence on the left to record.</p>
            )}
          </div>
        </section>
      )}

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
