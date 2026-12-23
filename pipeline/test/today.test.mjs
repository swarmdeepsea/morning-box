import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captionsFor } from '../build.mjs';
import { adultTheme, chooseToday, eligible, scoreOf, updateToday } from '../today.mjs';
import { items } from './helpers.mjs';

const stories = items.map((s) => ({ ...s, excerpt: s.excerpt.length < 40 ? `${s.title}. ${s.excerpt}` : s.excerpt, language: 'en', topic: 'community', captions: captionsFor(s) }));
const pick = (ids) => ids.map((id) => stories.find((s) => s.id === id));
const most = (list, key) => Math.max(...Object.values(list.reduce((m, s) => ({ ...m, [s[key]]: (m[s[key]] ?? 0) + 1 }), {})));

test('seven different stories, at most 2 per source, at least 4 regions, for any date', () => {
  for (const d of ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28', '2027-01-15']) {
    const seven = pick(chooseToday(stories, d));
    assert.equal(new Set(seven).size, 7);
    assert.ok(most(seven, 'source') <= 2);
    assert.ok(new Set(seven.map((s) => s.region)).size >= 4);
  }
});

test('same date gives the same seven, another date gives others', () => {
  assert.deepEqual(chooseToday(stories, '2026-12-22'), chooseToday([...stories].reverse(), '2026-12-22'));
  assert.notDeepEqual(chooseToday(stories, '2026-12-22'), chooseToday(stories, '2026-12-23'));
});

test('new stories during the day do not change the seven; the next day avoids repeats', () => {
  const morning = updateToday(null, stories.slice(10), new Date('2026-12-22T03:00:00Z'));
  assert.equal(updateToday(morning, stories, new Date('2026-12-22T21:00:00Z')), morning);
  const next = updateToday(morning, stories, new Date('2026-12-23T03:00:00Z'));
  assert.equal(next.ids.filter((id) => morning.ids.includes(id)).length, 0);
  assert.deepEqual(next.history['2026-12-22'], morning.ids);
});

const D = '2026-12-22';
const say = (title, extra = {}) => ({ ...stories[0], id: title, title, topic: 'community', place: null, published: '2026-12-21T08:00:00.000Z', captions: ['a', 'b', 'c'], ...extra });
const reasons = (title, extra) => scoreOf(say(title, extra), D).why.map(([, r]) => r);

test('score: a person or animal doing something beats series titles, policy, business and features', () => {
  const warm = say('Residents use a cooking pot to rescue a dog and her puppies during a flood', { topic: 'kindness', place: 'Paraguay' });
  assert.equal(scoreOf(warm, D).score, 11);
  assert.ok(reasons('The Return: The Medical Doctors Rebuilding Healthcare in Nigeria').includes('colon title'));
  assert.ok(reasons('New York Becomes Second US City to Ban Surveillance Pricing').includes('policy'));
  assert.ok(reasons('49-YO Bihar Woman Turns Traditional Thekua & Gujiya Into a Rs 75 Crore Business').includes('business'));
  assert.ok(reasons('How Bogotá Took Back Its Streets With Paint and Plants').includes('feature'));
  assert.ok(reasons('First Responders Execute Daring Road Tunnel Rescue Moments Before Massive Fireball').includes('alarming'));
  const long = 'Brazil protects another 44,000 hectares to conserve the jaguar in the Pantanal, the wetland with the highest density of these cats in the world';
  assert.ok(!reasons(long).includes('short'));
});

test('the opener has somebody doing something, and a series title never opens', () => {
  for (const d of ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']) {
    const [first] = pick(chooseToday(stories, d));
    const { why } = scoreOf(first, d);
    assert.ok(why.some(([, r]) => r === 'someone does something'), first.title);
    assert.ok(!why.some(([, r]) => r === 'colon title'), first.title);
  }
});

test('every one of the seven has a summary of 40 characters or more', () => {
  for (const s of pick(chooseToday(stories, D))) assert.ok(s.excerpt.length >= 40, s.title);
  const bare = say('Residents rescue a dog and her puppies during a flood', { excerpt: 'Too short.', topic: 'kindness', place: 'Paraguay' });
  assert.ok(!chooseToday([...stories, bare], D).includes(bare.id));
});

test('at most two of the seven are shown in another language', () => {
  const pt = (n, extra) => ({ ...say('Moradores usam panela para resgatar cachorrinha', { topic: 'kindness', place: 'Paraguay', region: ['Latin America', 'Asia', 'Africa', 'Europe'][n], source: `s${n}`, excerpt: 'O amor pelos animais fez moradores improvisarem um resgate.' }), id: `pt${n}`, language: 'pt', ...extra });
  const four = [0, 1, 2, 3].map((n) => pt(n));
  assert.equal(chooseToday([...stories, ...four.map((s) => ({ ...s, title: 'Residents protege a dog' }))], D).filter((id) => id.startsWith('pt')).length, 2);
  const read = four.map((s) => ({ ...s, translation: { title: 'Residents rescue a dog', excerpt: 'Love for animals led residents to improvise a moving rescue.', from: 'pt', reviewed: true } }));
  assert.ok(chooseToday([...stories, ...read], D).filter((id) => id.startsWith('pt')).length > 2, 'reviewed translations are shown in English');
});

test('Africa and Asia get a place when a good recent story exists, and never by lowering the bar', () => {
  const others = stories.filter((s) => s.region !== 'Africa' && s.region !== 'Asia');
  const from = (region, extra) => say('Village opens a new library', { id: region, region, source: region, place: region, excerpt: 'The whole village came to see the doors open.', ...extra }); // 6 points or more
  const both = [from('Africa'), from('Asia')];
  assert.ok(both.every((s) => scoreOf(s, D).score >= 4));
  const seven = chooseToday([...others, ...both], D);
  assert.ok(seven.includes('Africa') && seven.includes('Asia'));
  const weak = from('Africa', { title: 'The Return: a village library opens' });
  assert.ok(scoreOf(weak, D).score < 4 && !chooseToday([...others, weak], D).includes('Africa'), 'too few points');
  assert.ok(!chooseToday([...others, from('Africa', { published: '2026-12-01T08:00:00.000Z', topic: 'science' })], D).includes('Africa'), 'too old');
});

test('family-friendly: adult themes stay out of the seven', () => {
  const real = [
    ['‘Tatas for Toys’ strippers break own record, raising $70K for hospitalized children', 'On December 18, Tatas for Toys hosted their 16th annual fundraiser at the Aladdin Theater in Portland, Oregon.'],
    ['Strippers are the No. 1 donor of toys for this children’s hospital in Portland, with over $250,000 raised', 'The annual Holiday event mixes dancing, singing, comedy, and live auctions all in the name of a good cause.'],
  ];
  for (const [title, excerpt] of real) {
    const s = say(title, { excerpt, topic: 'kindness', place: 'Portland' });
    assert.ok(!eligible(s) && !chooseToday([...stories, s], D).includes(s.id), title);
  }
  for (const words of ['sex workers', 'a nude calendar', 'naked bike ride', 'porn', 'drug dealers', 'cocaine', 'a beer festival', 'wine tasting', 'pub crawl', 'trabalhadoras do sexo', 'festival da cerveja', 'maconha']) {
    assert.ok(adultTheme(say('Town raises money', { excerpt: `It was a day of ${words} and more.` })), words);
    assert.ok(adultTheme(say('Cidade em festa', { excerpt: '', translation: { title: 'Town in party mood', excerpt: `A day of ${words}.` } })), `in the English: ${words}`);
  }
});

test('family-friendly: no false alarms', () => {
  const real = ['Scientists Help Tobacco Turn Over New Leaf as a Producer of Critical Chemo Drug', "These Christmas Decorations Are Made From Dal Lake's Weeds. Meet the Kashmiri Woman Behind Them", 'Making a clean living, one soap bar at a time'];
  const words = ['sex education in schools', 'same-sex couples', 'both sexes', 'Essex, Sussex and Middlesex', 'the Gaza Strip', 'a comic strip', 'a naked mole-rat', 'visible to the naked eye', 'a new malaria drug', 'drug-resistant tuberculosis', 'the heroine of the day', 'a street in Beer, Devon', 'lamps made of wine bottles', 'an alcohol-free bar', 'Tata Trusts', 'uma madrugada de trabalho', 'a cotton gin', 'methane', 'uma pelada na praia', 'mais vendido na drogaria', 'a heroína do bairro'];
  for (const t of real) assert.equal(adultTheme(say(t, { excerpt: '' })), null, t);
  for (const w of words) assert.equal(adultTheme(say('Good day', { excerpt: `This is about ${w}.` })), null, w);
});

test('when one of the seven drops out, only its channel changes', () => {
  const day = updateToday(null, stories, new Date(`${D}T05:00:00Z`));
  for (const at of [0, 3, 6]) {
    const gone = day.ids[at], next = updateToday(day, stories.map((s) => (s.id === gone ? { ...s, title: `Strippers: ${s.title}` } : s)), new Date(`${D}T08:00:00Z`));
    assert.equal(new Set(next.ids).size, 7);
    assert.ok(!next.ids.includes(gone));
    assert.deepEqual(next.ids.filter((_, i) => i !== at), day.ids.filter((_, i) => i !== at));
    assert.ok(most(pick(next.ids), 'source') <= 2);
  }
});
