import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captionsFor } from '../build.mjs';
import { chooseToday, scoreOf, updateToday } from '../today.mjs';
import { items } from './helpers.mjs';

const stories = items.map((s) => ({ ...s, language: 'en', topic: 'community', captions: captionsFor(s) }));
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

test('an unreviewed translation never enters the seven, and leaves it if the flag goes away', () => {
  const pt = (reviewed) => ({ ...say('Moradores usam panela para resgatar cachorrinha'), id: 'pt1', language: 'pt', topic: 'kindness', place: 'Paraguay', region: 'Latin America', translation: { title: 'Residents rescue a dog', excerpt: '', from: 'pt', reviewed } });
  assert.ok(chooseToday([...stories, pt(true)], D).includes('pt1'));
  assert.ok(!chooseToday([...stories, pt(false)], D).includes('pt1'));
  const { translation, ...raw } = pt(false);
  assert.ok(!chooseToday([...stories, raw], D).includes('pt1'));
  const day = updateToday(null, [...stories, pt(true)], new Date(`${D}T05:00:00Z`));
  assert.ok(!updateToday(day, [...stories, pt(false)], new Date(`${D}T08:00:00Z`)).ids.includes('pt1'));
});
