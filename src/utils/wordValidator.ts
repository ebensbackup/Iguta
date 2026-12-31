import type { WordCategory } from '../data/anagutaDatabase';
import type { HistoryCategory } from '../data/anagutaHistory';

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
