import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('DRAFT_firestore.rules', 'utf8');

test('rules declare version 2 and global default-deny catch-all', () => {
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('rules enforce PII isolation, verified writes, strict keys, and ID guards', () => {
  assert.match(rules, /match \/users\/\{userId\}\/private\/\{docId\}/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /data\.keys\(\)\.hasAll/);
  assert.match(rules, /data\.keys\(\)\.hasOnly/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /existing\(\)\.isPublic == true/);
  assert.match(rules, /existing\(\)\.ownerId == request\.auth\.uid/);
  assert.doesNotMatch(rules, /allow read:\s*if true;/);
  assert.doesNotMatch(rules, /allow write:\s*if true;/);
});
