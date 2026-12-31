import type { WordCategory } from '../data/anagutaDatabase';
import type { HistoryCategory } from '../data/anagutaHistory';
import type { SentenceCategory } from '../data/igutaSentences';

const VALID_WORD_CATEGORIES: WordCategory[] = [
  'people',
  'numbers',
  'body',
  'nature',
  'animals',
  'verbs',
  'culture',
];

const VALID_HISTORY_CATEGORIES: HistoryCategory[] = [
  'origins',
  'leadership',
  'language',
  'culture',
  'community',
];

const VALID_SENTENCE_CATEGORIES: SentenceCategory[] = [
  'everyday',
  'family',
  'home',
  'body',
  'culture',
];

const VALID_SENTENCE_KINDS = ['sentence', 'phrase', 'song'] as const;

export interface WordFormInput {
  iguta: string;
  english: string;
  phonetic: string;
  ipa?: string;
  category: WordCategory;
  partOfSpeech: string;
  plural?: string;
  variant?: string;
  exampleNote?: string;
  culturalNote?: string;
  source: string;
}

export interface SentenceFormInput {
  iguta: string;
  english: string;
  phonetic: string;
  category: SentenceCategory;
  kind: 'sentence' | 'phrase' | 'song';
  note?: string;
  keyWordsText?: string;
  source: string;
}

export interface HistoryFormInput {
  title: string;
  era: string;
  category: HistoryCategory;
  summary: string;
  source?: string;
}

export function slugifyRecordId(prefix: string, seed: string): string {
  const clean = seed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const stamp = Date.now().toString(36).slice(-6);
  return `${prefix}-${clean || 'item'}-${stamp}`.slice(0, 64);
}

export function validateWordForm(input: WordFormInput): {
  ok: boolean;
  error?: string;
  sanitized?: {
    iguta: string;
    english: string;
    phonetic: string;
    ipa: string;
    category: WordCategory;
    partOfSpeech: string;
    plural: string;
    variant: string;
    exampleNote: string;
    culturalNote: string;
    source: string;
  };
} {
  const iguta = input.iguta.trim().slice(0, 80);
  const english = input.english.trim().slice(0, 120);
  const phonetic = (input.phonetic.trim() || iguta).slice(0, 120);
  const ipa = (input.ipa || '').trim().slice(0, 80);
  const partOfSpeech = (input.partOfSpeech.trim() || 'noun').slice(0, 40);
  const plural = (input.plural || '').trim().slice(0, 80);
  const variant = (input.variant || '').trim().slice(0, 100);
  const exampleNote = (input.exampleNote || '').trim().slice(0, 240);
  const culturalNote = (input.culturalNote || '').trim().slice(0, 400);
  const source = (input.source.trim() || 'Admin Entry').slice(0, 120);

  if (!iguta) return { ok: false, error: 'Please enter the Iguta word.' };
  if (!english) return { ok: false, error: 'Please enter the English meaning.' };
  if (!phonetic) return { ok: false, error: 'Please enter a pronunciation guide.' };
  if (!VALID_WORD_CATEGORIES.includes(input.category)) {
    return { ok: false, error: 'Please choose a valid category.' };
  }

  return {
    ok: true,
    sanitized: {
      iguta,
      english,
      phonetic,
      ipa,
      category: input.category,
      partOfSpeech,
      plural,
      variant,
      exampleNote,
      culturalNote,
      source,
    },
  };
}

export function validateSentenceForm(input: SentenceFormInput): {
  ok: boolean;
  error?: string;
  sanitized?: {
    iguta: string;
    english: string;
    phonetic: string;
    category: SentenceCategory;
    kind: 'sentence' | 'phrase' | 'song';
    note: string;
    keyWords: string[];
    source: string;
  };
} {
  const iguta = input.iguta.trim().slice(0, 200);
  const english = input.english.trim().slice(0, 240);
  const phonetic = (input.phonetic.trim() || iguta).slice(0, 240);
  const note = (input.note || '').trim().slice(0, 320);
  const source = (input.source.trim() || 'Community Elder Contribution').slice(0, 120);
  const keyWords = (input.keyWordsText || '')
    .split(/[,\n;]+/)
    .map((k) => k.trim().slice(0, 64))
    .filter(Boolean)
    .slice(0, 12);

  if (!iguta) return { ok: false, error: 'Please enter the Iguta sentence or phrase.' };
  if (!english) return { ok: false, error: 'Please enter the English translation.' };
  if (!phonetic) return { ok: false, error: 'Please enter a syllable pronunciation guide.' };
  if (!VALID_SENTENCE_CATEGORIES.includes(input.category)) {
    return { ok: false, error: 'Please choose a valid sentence category.' };
  }
  if (!VALID_SENTENCE_KINDS.includes(input.kind)) {
    return { ok: false, error: 'Please choose a valid sentence kind.' };
  }

  return {
    ok: true,
    sanitized: {
      iguta,
      english,
      phonetic,
      category: input.category,
      kind: input.kind,
      note,
      keyWords,
      source,
    },
  };
}

function splitDelimitedLine(line: string, delimiter: ',' | '\t' | '|'): string[] {
  if (delimiter !== ',') {
    return line.split(delimiter).map((part) => part.trim());
  }
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export interface BulkWordRow {
  lineNumber: number;
  iguta: string;
  english: string;
  phonetic: string;
  ipa: string;
  category: WordCategory;
  partOfSpeech: string;
  plural: string;
  variant: string;
  exampleNote: string;
  culturalNote: string;
  source: string;
}

export function parseBulkWordImport(
  rawText: string,
  defaultCategory: WordCategory = 'culture',
  defaultSource = 'Bulk Community Import',
): {
  rows: BulkWordRow[];
  errors: { lineNumber: number; reason: string; raw: string }[];
} {
  const lines = rawText.split(/\r?\n/);
  const rows: BulkWordRow[] = [];
  const errors: { lineNumber: number; reason: string; raw: string }[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNumber = idx + 1;
    const raw = lines[idx].trim();
    if (!raw || raw.startsWith('#')) continue;

    const delimiter: ',' | '\t' | '|' = raw.includes('\t')
      ? '\t'
      : raw.includes('|')
        ? '|'
        : ',';
    const cols = splitDelimitedLine(raw, delimiter);

    if (
      rows.length === 0 &&
      errors.length === 0 &&
      cols[0]?.toLowerCase() === 'iguta' &&
      (cols[1]?.toLowerCase().includes('english') || cols[1]?.toLowerCase().includes('meaning'))
    ) {
      continue;
    }

    const iguta = cols[0] || '';
    const english = cols[1] || '';
    const phonetic = cols[2] || iguta;
    const rawCat = (cols[3] || '').toLowerCase() as WordCategory;
    const category = VALID_WORD_CATEGORIES.includes(rawCat) ? rawCat : defaultCategory;
    const partOfSpeech = cols[4] || 'noun';
    const plural = cols[5] || '';
    const culturalNote = cols[6] || '';
    const source = cols[7] || defaultSource;

    const check = validateWordForm({
      iguta,
      english,
      phonetic,
      category,
      partOfSpeech,
      plural,
      culturalNote,
      source,
    });

    if (!check.ok || !check.sanitized) {
      errors.push({
        lineNumber,
        reason: check.error || 'Missing Iguta word or English meaning.',
        raw,
      });
    } else {
      rows.push({
        lineNumber,
        ...check.sanitized,
      });
    }
  }

  return { rows, errors };
}

export function validateVoiceClipInput(input: {
  targetId: string;
  targetType: 'word' | 'sentence';
  mimeType: string;
  audioDataUrl: string;
  durationMs: number;
}): { ok: boolean; error?: string; cleanMime?: string } {
  if (!/^[a-zA-Z0-9_\-]{1,64}$/.test(input.targetId)) {
    return { ok: false, error: 'Invalid target word or sentence ID.' };
  }
  if (input.targetType !== 'word' && input.targetType !== 'sentence') {
    return { ok: false, error: 'Invalid target type.' };
  }
  const cleanMime = input.mimeType.split(';')[0].trim().toLowerCase();
  if (!/^audio\/(webm|mp4|ogg)$/.test(cleanMime)) {
    return { ok: false, error: 'Unsupported recording format (expected WebM, MP4, or OGG audio).' };
  }
  if (!input.audioDataUrl.startsWith(`data:${cleanMime}`) && !input.audioDataUrl.startsWith('data:audio/')) {
    return { ok: false, error: 'Invalid audio data encoding.' };
  }
  if (input.audioDataUrl.length < 32 || input.audioDataUrl.length > 160000) {
    return {
      ok: false,
      error: 'Recording is too short or exceeds the 15-second / 120 KB cloud clip limit. Try a concise spoken recording.',
    };
  }
  if (input.durationMs < 200 || input.durationMs > 15000) {
    return { ok: false, error: 'Clip duration must be between 0.2 and 15 seconds.' };
  }
  return { ok: true, cleanMime };
}

export function validateHistoryForm(input: HistoryFormInput): {
  ok: boolean;
  error?: string;
  sanitized?: {
    title: string;
    era: string;
    category: HistoryCategory;
    summary: string;
    source: string;
  };
} {
  const title = input.title.trim().slice(0, 100);
  const era = input.era.trim().slice(0, 40);
  const summary = input.summary.trim().slice(0, 1200);
  const source = (input.source || '').trim().slice(0, 160);

  if (title.length < 2) {
    return { ok: false, error: 'Title must be at least 2 characters.' };
  }
  if (!era) {
    return { ok: false, error: 'Please provide an era or year (for example, "1950s" or "Oral Tradition").' };
  }
  if (!VALID_HISTORY_CATEGORIES.includes(input.category)) {
    return { ok: false, error: 'Please choose a valid history category.' };
  }
  if (summary.length < 10) {
    return { ok: false, error: 'Please write at least 10 characters describing this history entry.' };
  }

  return {
    ok: true,
    sanitized: {
      title,
      era,
      category: input.category,
      summary,
      source,
    },
  };
}
