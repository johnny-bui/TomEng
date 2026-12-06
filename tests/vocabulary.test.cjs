const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'data.js'), 'utf8'), sandbox);
vm.runInNewContext(fs.readFileSync(path.join(root, 'vocabulary.js'), 'utf8'), sandbox);
const phrases = sandbox.window.SPEAK5_PHRASES;
const vocabulary = sandbox.window.TOMENG_VOCABULARY;
assert.equal(phrases.length, 1200);
for (const phrase of phrases) {
  const entry = vocabulary.entryForPhrase(phrase);
  assert.ok(entry?.expression && entry?.example && entry?.meaning, `missing vocabulary for ${phrase.id}`);
}
assert.equal(vocabulary.entryForPhrase(phrases.find(p => p.id === 'p032')).expression, 'impact on');
assert.equal(vocabulary.entryForPhrase(phrases.find(p => p.id === 'p001')).expression, 'concerned about');
const selected = vocabulary.collect(phrases, ['p032', 'p001', 'p032', 'unknown']);
assert.equal(selected.length, 2);
assert.deepEqual([...selected[0].phraseIds], ['p032']);
assert.ok(!selected.some(entry => entry.id === 'unknown'));
console.log('PASS: 1,200 vocabulary entries, prepositions, deduplication and learned ID filter');
