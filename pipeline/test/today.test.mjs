import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captionsFor } from '../build.mjs';
import { chooseToday, updateToday } from '../today.mjs';
import { items } from './helpers.mjs';

const stories = items.map((s) => ({ ...s, topic: 'community', captions: captionsFor(s) }));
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
