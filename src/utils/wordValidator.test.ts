import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBulkWordImport,
  slugifyRecordId,
  validateHistoryForm,
  validateSentenceForm,
  validateVoiceClipInput,
  validateWordForm,
} from './wordValidator';

test('validateWordForm accepts clean Iguta entry and rejects missing fields', () => {
  const good = validateWordForm({
    iguta: 'àmìnì',
    english: 'Fresh spring water',
    phonetic: 'ah-MEE-nee',
    ipa: '/àmìnì/',
    category: 'nature',
    partOfSpeech: 'noun',
    plural: '',
    source: 'Jos Elder Interview',
  });
  assert.equal(good.ok, true);
  assert.equal(good.sanitized?.iguta, 'àmìnì');

  const bad = validateWordForm({
    iguta: '   ',
    english: 'Water',
    phonetic: '',
    category: 'nature',
    partOfSpeech: 'noun',
    source: '',
  });
  assert.equal(bad.ok, false);
});

test('parseBulkWordImport parses CSV, TSV, and pipe formats with header detection and row errors', () => {
  const sample = [
    'iguta,english,phonetic,category,partOfSpeech,plural,culturalNote,source',
    'àkùr,Twelve-group,ah-KOOR,numbers,numeral,,Base multiplier,MPI Archive',
    'ùtá | Bow | oo-TAH | culture | noun | tùtá | Traditional emblem | Elder Oral Record',
    'invalidrow_without_english',
  ].join('\n');

  const result = parseBulkWordImport(sample, 'culture', 'Community CSV');
  assert.equal(result.rows.length, 2);
  assert.equal(result.errors.length, 1);
  assert.equal(result.rows[0].category, 'numbers');
  assert.equal(result.rows[1].iguta, 'ùtá');
  assert.equal(result.rows[1].plural, 'tùtá');
  assert.equal(result.errors[0].lineNumber, 4);
});

test('validateSentenceForm validates sentence fields and splits keyWords', () => {
  const ok = validateSentenceForm({
    iguta: 'Màá sùà mmìnì',
    english: 'I am drinking water',
    phonetic: 'mah-AH soo-ah mmee-nee',
    category: 'everyday',
    kind: 'sentence',
    note: 'Progressive aspect',
    keyWordsText: 'màá (I), sùà (drink), mmìnì (water)',
    source: 'Elder Recording Session',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.sanitized?.keyWords.length, 3);

  const missing = validateSentenceForm({
    iguta: '',
    english: 'Hello',
    phonetic: 'hel-lo',
    category: 'everyday',
    kind: 'phrase',
    source: 'Test',
  });
  assert.equal(missing.ok, false);
});

test('validateVoiceClipInput checks mime type, duration bounds, and data URI payload size', () => {
  const valid = validateVoiceClipInput({
    targetId: 'w-mmini',
    targetType: 'word',
    mimeType: 'audio/webm;codecs=opus',
    audioDataUrl: `data:audio/webm;base64,${'A'.repeat(120)}`,
    durationMs: 1400,
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.cleanMime, 'audio/webm');

  const tooLong = validateVoiceClipInput({
    targetId: 'w-mmini',
    targetType: 'word',
    mimeType: 'audio/webm',
    audioDataUrl: `data:audio/webm;base64,${'A'.repeat(120)}`,
    durationMs: 25000,
  });
  assert.equal(tooLong.ok, false);

  const badMime = validateVoiceClipInput({
    targetId: 'w-mmini',
    targetType: 'word',
    mimeType: 'video/mp4',
    audioDataUrl: `data:audio/webm;base64,${'A'.repeat(120)}`,
    durationMs: 1200,
  });
  assert.equal(badMime.ok, false);
});

test('validateHistoryForm enforces title, era, category, and minimum summary length', () => {
  const ok = validateHistoryForm({
    title: 'Shere Hills Farming Terraces',
    era: '1880s',
    category: 'origins',
    summary: 'Early Anaguta families built stone-walled farming terraces across the lower plateau slopes.',
    source: 'Family Oral Account',
  });
  assert.equal(ok.ok, true);

  const tooShort = validateHistoryForm({
    title: 'A',
    era: '',
    category: 'origins',
    summary: 'short',
  });
  assert.equal(tooShort.ok, false);
});

test('slugifyRecordId produces Firestore-safe IDs', () => {
  const id = slugifyRecordId('cw', 'rūkūrə̀ nə̀ bɛ̀rɛ̀ŋ');
  assert.match(id, /^[a-zA-Z0-9_\-]+$/);
  assert.ok(id.length <= 64);
});
