// Runs the whole pipeline: fetch, filter, merge, balance, write. `npm run refresh`
import { readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { fetchAll, loadSources, shorten } from './fetch.mjs';
import { RULES, checkLink, runRules, sourceLink } from './filter.mjs';

const DAY = 864e5;
export const KEEP_DAYS = 60;
export const LEAD = 12;
const LEAD_PER_SOURCE = 2;
const LEAD_REGIONS = 4;
const STORIES = new URL('../data/stories.json', import.meta.url);
const REJECTED = new URL('../data/rejected.json', import.meta.url);

/**
 * OPTIONAL HOOK. Returns the three silent captions the TV shows for a story.
 * Today it only reuses the title, the excerpt and the source/place. To write better captions
 * later, replace the body; keep the promise that nothing is added that the source did not say.
 */
export function captionsFor(story) {
  const where = story.place ? (story.place === story.country ? story.place : `${story.place}, ${story.country}`) : null;
  const firstSentence = story.excerpt.match(/^.{30,}?[.!?…](?=\s|$)/u)?.[0] ?? story.excerpt;
  return [
    shorten(story.title, 110),
    firstSentence ? shorten(firstSentence, 140) : `Reported by ${story.source}`,
    where ? `${where}. Source: ${story.source}` : `Source: ${story.source}`,
  ];
}

const newestFirst = (a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id);

// Existing stories win, so their slug and URL never change. Anything over 60 days old leaves.
export function mergeStories(existing, incoming, now = new Date()) {
  const byId = new Map();
  for (const s of [...existing, ...incoming]) if (!byId.has(s.id)) byId.set(s.id, s);
  return [...byId.values()].filter((s) => now - Date.parse(s.published) <= KEEP_DAYS * DAY).sort(newestFirst);
}

// The first 12: at most 2 per source, at least 4 regions when there are that many.
export function balance(stories) {
  const sorted = [...stories].sort(newestFirst);
  const lead = [], perSource = new Map();
  const take = (s) => { lead.push(s); perSource.set(s.source, (perSource.get(s.source) ?? 0) + 1); };
  const free = (s) => !lead.includes(s) && (perSource.get(s.source) ?? 0) < LEAD_PER_SOURCE;
  // Regions served by the fewest sources pick first, so a shared source is not used up early.
  const sourcesOf = new Map();
  for (const s of sorted) if (s.region !== 'Global') sourcesOf.set(s.region, (sourcesOf.get(s.region) ?? new Set()).add(s.source));
  const regions = [...sourcesOf].sort((a, b) => a[1].size - b[1].size).map(([r]) => r);
  const newestIn = (r) => sorted.find((s) => s.region === r && free(s));
  const wanted = regions.length > LEAD_REGIONS
    ? [...regions].sort((a, b) => newestFirst(newestIn(a), newestIn(b))).slice(0, LEAD_REGIONS) : regions;
  for (const r of regions.filter((x) => wanted.includes(x))) { const s = newestIn(r); if (s) take(s); }
  for (const s of sorted) { if (lead.length >= LEAD) break; if (free(s)) take(s); }
  return [...lead.sort(newestFirst), ...sorted.filter((s) => !lead.includes(s))];
}

// One site at a time per host, with a pause, so no publisher gets a burst of requests.
async function checkLinks(stories, fetchImpl, pauseMs) {
  const hosts = Map.groupBy ? Map.groupBy(stories, (s) => new URL(s.url).host)
    : stories.reduce((m, s) => { const h = new URL(s.url).host; return m.set(h, [...(m.get(h) ?? []), s]); }, new Map());
  const links = new Map();
  await Promise.all([...hosts.values()].map(async (list) => {
    for (const s of list) {
      links.set(s.id, await checkLink(s.url, fetchImpl));
      await new Promise((r) => setTimeout(r, pauseMs));
    }
  }));
  return links;
}

const rejection = (story, failed, now) => ({
  id: story.id, title: story.title, url: story.url, source: story.source, published: story.published,
  rejectedAt: now.toISOString(), reasons: failed.map(({ rule, reason }) => ({ rule, reason })),
});

// Pure apart from fetchImpl, so tests can run it end to end.
export async function refresh({ sources, stories: existing = [], rejected: oldRejected = [], fetchImpl = fetch, now = new Date(), pauseMs = 400 }) {
  const results = await fetchAll(sources, fetchImpl);
  const mixed = new Map(sources.map((s) => [s.name, s.mixed]));
  const kept = mergeStories(existing, [], now);
  const known = new Set(existing.map((s) => s.id));
  const seen = new Set();
  let passed = [];
  const rejected = [];
  // Oldest first: when two headlines match, the one published first stays.
  const items = results.flatMap((r) => r.stories).sort((a, b) => (a.published ?? '').localeCompare(b.published ?? ''));
  for (const story of items) {
    if (known.has(story.id) || seen.has(story.id)) continue;
    seen.add(story.id);
    const { pass, checks } = runRules(story, { now, mixed: mixed.get(story.source), others: [...kept, ...passed] });
    if (pass) passed.push({ ...story, checks }); else rejected.push(rejection(story, checks.filter((c) => !c.pass), now));
  }
  const links = await checkLinks(passed, fetchImpl, pauseMs);
  const { label } = RULES.find((r) => r.id === 'source-link');
  passed = passed.flatMap((s) => {
    const check = { rule: 'source-link', label, ...sourceLink(s, { link: links.get(s.id) }) };
    if (!check.pass) { rejected.push(rejection(s, [check], now)); return []; }
    const checked = { ...s, addedAt: now.toISOString(), checks: s.checks.map((c) => (c.rule === 'source-link' ? check : c)) };
    return [{ ...checked, captions: captionsFor(checked) }];
  });

  const stories = balance(mergeStories(kept, passed, now));
  const live = new Set(stories.map((s) => s.id));
  const old = new Map(oldRejected.map((r) => [r.id, r]));
  const sameReasons = (a, b) => JSON.stringify(a?.reasons) === JSON.stringify(b.reasons);
  const byId = new Map(rejected.map((r) => [r.id, sameReasons(old.get(r.id), r) ? old.get(r.id) : r]));
  for (const r of oldRejected) if (!byId.has(r.id) && !live.has(r.id) && now - Date.parse(r.rejectedAt) <= KEEP_DAYS * DAY) byId.set(r.id, r);
  const allRejected = [...byId.values()].sort((a, b) => (b.published ?? '').localeCompare(a.published ?? '') || a.id.localeCompare(b.id));
  const feeds = results.map(({ status }) => ({ ...status, inBox: stories.filter((s) => s.source === status.name).length }));
  return { stories, rejected: allRejected, feeds, added: passed.length };
}

const readJson = async (url, fallback) => {
  try { return JSON.parse(await readFile(url, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
};
async function writeJson(url, data) { // write then rename, so a crash never leaves half a file
  const tmp = new URL(`${url.href}.tmp`);
  await writeFile(tmp, JSON.stringify(data, null, 1) + '\n');
  await rename(tmp, url);
}

async function main() {
  const sources = await loadSources();
  const before = await readJson(STORIES, { stories: [], feeds: [] });
  const beforeRejected = await readJson(REJECTED, { rejected: [] });
  const out = await refresh({ sources, stories: before.stories, rejected: beforeRejected.rejected });
  for (const f of out.feeds) console.log(`${f.ok ? 'ok  ' : 'FAIL'} ${f.name}: ${f.ok ? `${f.items} items, ${f.inBox} in the box` : f.error}`);
  if (!out.feeds.some((f) => f.ok)) throw new Error('Every feed failed. Nothing written.');

  const gist = (stories, rejected, feeds) => JSON.stringify([stories, rejected, feeds.map((f) => [f.name, f.ok])]);
  const changed = gist(out.stories, out.rejected, out.feeds) !== gist(before.stories, beforeRejected.rejected, before.feeds);
  const count = (key) => Object.entries(Object.groupBy ? Object.groupBy(out.stories, (s) => s[key]) : {}).map(([k, v]) => `${k} ${v.length}`).join(', ');
  console.log(`\n${out.stories.length} stories (${out.added} new), ${out.rejected.length} rejected\nRegions: ${count('region')}`);
  if (!changed) return console.log('Nothing changed, files left as they were.');
  const generatedAt = new Date().toISOString();
  await writeJson(STORIES, { generatedAt, feeds: out.feeds, stories: out.stories });
  await writeJson(REJECTED, { generatedAt, rejected: out.rejected });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
