import { test } from 'node:test';
import assert from 'node:assert/strict';
import { namesIn, problemWith, translateStories, keysOf } from '../translate.mjs';
import { captionsFor } from '../build.mjs';
import { items } from './helpers.mjs';

const medina = { ...items.find((i) => i.title.startsWith('Cadela Stella') || i.source === 'Só Notícia Boa'), language: 'pt', excerpt: '' };

test('names are found inside a sentence, not at its start', () => {
  assert.deepEqual(namesIn('Bilionária MacKenzie Scott faz doação de R$ 6,1 bilhões'), ['MacKenzie', 'Scott', 'R']);
});

test('the gate stops real mistakes the model made', () => {
  const bad = [
    ['Gabriel Medina conquista tetracampeonato mundial de surfe no Havaí', "Gabriel modelling conquers the world's world-wide surf championship in Hawaii"],
    ['Bilionária MacKenzie Scott faz doação de R$ 6,1 bilhões para combater a fome nos EUA', 'Billionaire MacK County Scott donates R$ 6.1 billion to fight hunger in the US'],
    ['Aos 17 anos, a baiana Maria Fernanda Éssi conquistou uma bolsa', 'At 17, the bay Maria 136a Essi won a scholarship'],
    ['En marzo de 2017, Andrés McKinley', 'In March 2007, Andrés McKinley'],
  ];
  for (const [a, b] of bad) assert.ok(problemWith(a, b), b);
  const good = [
    ['Gabriel Medina conquista tetracampeonato mundial de surfe no Havaí', 'Gabriel Medina wins fourth world surfing title in Hawaii'],
    ['Brasil protege otras 44 mil hectáreas para conservar al jaguar en el Pantanal', 'Brazil protects another 44,000 hectares to conserve the jaguar in the Pantanal'],
    ['Bilionária MacKenzie Scott faz doação de R$ 6,1 bilhões para combater a fome nos EUA', 'Billionaire MacKenzie Scott donates R$ 6.1 billion to fight hunger in the US'],
  ];
  for (const [a, b] of good) assert.equal(problemWith(a, b), null, b);
});

test('each text is translated once, pass or fail', async () => {
  let calls = 0;
  const engine = async (text) => { calls++; return text; };
  const one = await translateStories([medina], { engine });
  assert.equal(one.stories[0].translation.from, 'pt');
  assert.equal(calls, 1);
  const two = await translateStories(one.stories, { cache: one.cache, engine });
  assert.equal(calls, 1);
  assert.deepEqual(two.stories, one.stories);
  const failing = async () => { calls++; return ''; };
  const three = await translateStories([medina], { engine: failing });
  const after = calls;
  assert.equal(three.stories[0].translation, undefined);
  await translateStories([medina], { cache: three.cache, engine: failing });
  assert.equal(calls, after);
});

test('a missing model leaves the original and is tried again next time', async () => {
  const out = await translateStories([medina], { engine: async () => { throw new Error('offline'); } });
  assert.equal(out.stories[0].translation, undefined);
  assert.deepEqual(out.cache, {});
});

test('corrections win, null shows the original, English is left alone', async () => {
  const engine = async () => { throw new Error('must not run'); };
  const fixed = await translateStories([{ ...medina, excerpt: 'Sim.' }], { engine, fixes: { [medina.id]: { title: 'Corrected', excerpt: 'Yes.' } } });
  assert.deepEqual(fixed.stories[0].translation, { title: 'Corrected', excerpt: 'Yes.', from: 'pt', reviewed: true, corrected: true });
  assert.equal((await translateStories([medina], { engine, fixes: { [medina.id]: null } })).stories[0].translation, undefined);
  const en = { ...items[0], language: 'en' };
  assert.deepEqual((await translateStories([en], { engine })).stories, [en]);
});

test('a new translation is unreviewed until every part was read, and never becomes a caption', async () => {
  const english = { title: 'Residents use a pot', excerpt: 'They saved the dog.' };
  const s = { ...items[0], id: 'new1', language: 'pt', title: 'Moradores usam uma panela', excerpt: 'Eles salvaram a cachorrinha.' };
  const engine = async (t) => (t === s.title ? english.title : english.excerpt);
  const first = await translateStories([s], { engine });
  assert.equal(first.stories[0].translation.reviewed, false);
  assert.equal(captionsFor(first.stories[0])[0], s.title);
  const [title, sentence] = keysOf(s);
  const half = { ...first.cache, [title]: { ...first.cache[title], reviewed: true } };
  assert.equal((await translateStories([s], { engine, cache: half })).stories[0].translation.reviewed, false);
  const all = { ...half, [sentence]: { ...half[sentence], reviewed: true } };
  const read = await translateStories([s], { engine, cache: all });
  assert.deepEqual(read.stories[0].translation, { ...english, from: 'pt', reviewed: true });
  assert.equal(captionsFor(read.stories[0])[0], english.title);
  assert.equal(read.cache[title].reviewed, true, 'the flag stays in the cache');
});
