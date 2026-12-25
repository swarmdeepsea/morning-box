import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balance, captionsFor, mergeStories, refresh, storyData, recheck } from '../build.mjs';
import { dropRemoved } from '../removed.mjs';
import { NOW, items, rss } from './helpers.mjs';

const days = (n) => new Date(NOW.getTime() + n * 864e5);
const ids = (list) => list.map((s) => s.id);
const counts = (list, key) => list.reduce((m, s) => ({ ...m, [s[key]]: (m[s[key]] ?? 0) + 1 }), {});

test('merge: no duplicates, old stories keep their slug, 60 days kept', () => {
  const a = { ...items[0], slug: 'first-slug' };
  const merged = mergeStories([a], [{ ...items[0], slug: 'changed' }, items[1]], NOW);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((s) => s.id === a.id).slug, 'first-slug');
  const at = (d) => mergeStories([a], [], new Date(Date.parse(a.published) + d * 864e5)).length;
  assert.equal(at(59), 1);
  assert.equal(at(61), 0);
});

test('balance: first 12 have at most 2 per source and at least 4 regions, nothing lost', () => {
  const out = balance(items);
  const lead = out.slice(0, 12);
  assert.ok(Math.max(...Object.values(counts(lead, 'source'))) <= 2);
  assert.ok(Object.keys(counts(lead, 'region')).filter((r) => r !== 'Global').length >= 4);
  assert.deepEqual(ids(out).sort(), ids(items).sort());
});

test('balance: a rare region is lifted into the first 12 even when it is old news', () => {
  const pick = (r, n) => items.filter((s) => s.region === r).slice(0, n);
  const many = [...pick('North America', 25), ...pick('Latin America', 10), ...pick('Asia', 10)];
  const oldest = { ...pick('Africa', 1)[0], published: '2026-12-08T00:00:00.000Z' };
  assert.ok(ids(balance([...many, oldest]).slice(0, 12)).includes(oldest.id));
});

test('balance: works with few stories', () => {
  assert.deepEqual(balance([]), []);
  assert.equal(balance(items.slice(0, 3)).length, 3);
});

test('captionsFor: 2 or 3 captions, only words from the title and summary', () => {
  const flat = (x) => x.replace(/\s+/g, ' ');
  for (const s of items) {
    const c = captionsFor(s);
    assert.ok(c.length === 2 || c.length === 3, s.title);
    assert.equal(c[0], s.title);
    for (const line of c.slice(1)) assert.ok(flat(s.excerpt).includes(flat(line)) || line === `Reported by ${s.source}`, line);
    assert.ok(c.slice(1).every((x) => x.length <= 200));
    assert.ok(c.slice(1).every((x) => x.startsWith('Reported by') || /[.!?][”’"')]*$/.test(x)), `cut sentence: ${c.slice(1)}`);
  }
  const thin = items.find((s) => !s.excerpt);
  assert.equal(captionsFor(thin).length, 2);
});

// End to end, with real items served by a stand-in for the network.
const sources = [...new Set(items.map((i) => i.source))].map((name) =>
  ({ name, url: `https://feeds.test/${encodeURIComponent(name)}`, region: items.find((i) => i.source === name).region, language: 'en', mixed: false }));
const network = ({ serve = items, down = [], gone = [] } = {}) => async (url) => {
  const feed = sources.find((s) => s.url === url);
  if (!feed) return new Response('', { status: gone.includes(url) ? 404 : 200 });
  if (down.includes(feed.name)) throw new Error('ECONNRESET');
  return new Response(rss(serve.filter((i) => i.source === feed.name)));
};
const run = (net, prev = {}, now = NOW) => refresh({ sources, fetchImpl: network(net), now, pauseMs: 0, engine: async () => null, stories: [...(prev.stories ?? []), ...(prev.grouped ?? [])], rejected: prev.rejected });

test('refresh twice: no duplicates, nothing lost, identical output', async () => {
  const one = await run();
  const two = await run({}, one);
  assert.ok(one.stories.length > 30);
  assert.equal(new Set(ids(two.stories)).size, two.stories.length);
  assert.deepEqual(two.stories, one.stories);
  assert.deepEqual(two.rejected, one.rejected);
  assert.equal(two.added, 0);
});

test('refresh: stories stay after leaving the feed, and after turning 15 days old', async () => {
  const one = await run();
  const later = await run({ serve: items.slice(0, 5) }, one, days(20));
  assert.deepEqual(ids(later.stories).sort(), ids(one.stories).sort());
  assert.ok(!later.rejected.some((r) => ids(one.stories).includes(r.id)));
});

test('refresh: one feed down is reported and loses nothing', async () => {
  const one = await run();
  const two = await run({ down: ['Good News Network'] }, one);
  assert.equal(two.feeds.find((f) => f.name === 'Good News Network').ok, false);
  assert.deepEqual(ids(two.stories), ids(one.stories));
});

test('removed.json: a story goes, does not come back, and is not named under others', async () => {
  const one = await run(), [gone, other] = one.stories;
  const removed = [{ url: gone.url, date: '2026-12-22', reason: 'Asked by the publisher' }];
  const two = await refresh({ sources, fetchImpl: network(), now: NOW, pauseMs: 0, engine: async () => null, stories: one.stories, rejected: one.rejected, today: one.today, removed });
  assert.equal(two.stories.length, one.stories.length - 1);
  assert.ok(![...two.stories, ...two.grouped, ...two.rejected].some((s) => s.id === gone.id) && !two.today.ids.includes(gone.id));
  const also = { ...other, alsoReportedBy: [{ source: gone.source, title: gone.title, url: gone.url }] };
  assert.deepEqual(dropRemoved([gone, also], removed)[0].alsoReportedBy, []);
  assert.equal(dropRemoved([gone], [{ slug: gone.slug }]).length, 0);
});

test('refresh: a source that forbids translation keeps its own words', async () => {
  const own = sources.map((s) => ({ ...s, language: 'pt', translate: false }));
  const out = await refresh({ sources: own, fetchImpl: network(), now: NOW, pauseMs: 0, engine: async () => assert.fail('must not translate') });
  assert.ok(out.stories.length > 30 && out.stories.every((s) => !s.translation && s.captions[0] === s.title));
});

test('refresh: a dead source link is rejected with its reason', async () => {
  const { stories } = await run();
  const dead = stories[0];
  const out = await run({ gone: [dead.url] });
  assert.ok(!ids(out.stories).includes(dead.id));
  assert.match(out.rejected.find((r) => r.id === dead.id).reasons[0].reason, /404/);
});

test('what counts as a change: stories and the day, not times, feed counts or rejected items', async () => {
  const one = await run(), later = await run({}, one, new Date(NOW.getTime() + 36e5));
  const today = { date: '2026-12-22', ids: ['a'] };
  const feeds = later.feeds.map((f) => ({ ...f, items: f.items + 1 }));
  assert.equal(storyData({ ...later, feeds, generatedAt: 'later', rejected: [] }, today), storyData({ ...one, generatedAt: 'before' }, today));
  assert.notEqual(storyData({ ...one, stories: one.stories.slice(1) }, today), storyData(one, today));
  assert.notEqual(storyData(one, { ...today, date: '2026-12-23' }), storyData(one, today));
});

test('recheck: stories already on the TV follow new headline and region rules', () => {
  const sources = [{ name: 'Mongabay', region: 'Global', mixed: true }, { name: 'The Optimist Daily', region: 'Global', mixed: false }, { name: 'Happy Eco News', region: 'Global', mixed: false }];
  const story = (title, source, more = {}) => ({ id: title, title, source, region: 'North America', regionFrom: 'source', place: null, checks: [{ rule: 'good-outcome', pass: true, reason: 'old' }], ...more });
  const { kept, dropped } = recheck([
    story('First ‘state of the Arctic’ report published without NOAA support paints grim picture', 'Mongabay'),
    story('Lebanon and Sierra Leone show how free care cuts maternal mortality', 'The Optimist Daily'),
    story('Caring for Ennals Pool: What a Former Cornish Clay Pit Taught Us About Helping Nature Recover', 'Happy Eco News'),
    story('New study finds that nearly 84 million Americans volunteered last year — a 24-year high', 'The Optimist Daily'),
    story('Nerve implant restores bladder and bowel control in animals with spinal injury', 'Mongabay', { topic: 'nature' }),
    story('At 2,000 Metres, This Arunachal Pradesh Observatory Is Bringing the Stars Closer to Visitors', 'The Optimist Daily', { topic: 'science' }),
    story('A trip through a wolf’s gut helps blueberries grow', 'Mongabay', { regionFrom: 'story', place: 'Minnesota' }),
  ], sources);
  assert.deepEqual(dropped.map(({ check }) => [check.rule, check.pass]), [['good-outcome', false]]);
  assert.deepEqual(kept.map((s) => s.region), ['Global', 'Europe', 'North America', 'Global', 'Asia', 'North America']);
  assert.deepEqual(kept.slice(3, 5).map((s) => s.topic), ['health', 'science']);
  assert.equal(kept[5].place, 'Minnesota');
});
