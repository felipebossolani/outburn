import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { LANGUAGES, pickLanguage } from '../web/js/i18n.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const copies = Object.fromEntries(LANGUAGES.map((l) => [l, JSON.parse(read(`../i18n/${l}.json`))]));
const slots = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

test('Should_HaveTheSameKeysAndSlots_When_ComparingLanguages', () => {
  for (const [language, copy] of Object.entries(copies)) {
    assert.deepEqual(Object.keys(copy).sort(), Object.keys(copies.en).sort(), language);
    for (const [key, text] of Object.entries(copy)) {
      assert.ok(text.trim(), `${language} ${key} is empty`);
      assert.deepEqual(slots(text), slots(copies.en[key]), `${language} ${key}`);
    }
  }
});

test('Should_KnowEveryKey_When_TheClientAsksForIt', () => {
  const html = read('../web/index.html');
  const used = [...html.matchAll(/data-i18n(?:-label)?="([^"]+)"/g)].map((m) => m[1]);
  for (const file of readdirSync(new URL('../web/js/', import.meta.url))) {
    used.push(...[...read(`../web/js/${file}`).matchAll(/copy\.text\('([^']+)'/g)].map((m) => m[1]));
  }
  assert.deepEqual([...new Set(used)].sort(), Object.keys(copies.en).sort());
});

test('Should_FollowThePriority_When_PickingALanguage', () => {
  assert.equal(pickLanguage({ query: 'es', saved: 'en', preferred: ['pt-BR'] }), 'es');
  assert.equal(pickLanguage({ query: 'xx', saved: 'pt-BR', preferred: ['es'] }), 'pt-BR');
  assert.equal(pickLanguage({ query: null, saved: null, preferred: ['fr', 'pt-PT'] }), 'pt-BR');
  assert.equal(pickLanguage({ query: null, saved: null, preferred: ['fr'] }), 'en');
});
