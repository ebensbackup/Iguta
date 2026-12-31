import test from 'node:test';
import assert from 'node:assert/strict';
import { slugifyRecordId, validateHistoryForm, validateWordForm } from './wordValidator';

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
