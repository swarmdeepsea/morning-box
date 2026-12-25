// Runs the whole pipeline: fetch, filter, merge, translate, group, balance, write. `npm run refresh`
import { readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { detectTopic, fetchAll, loadSources } from './fetch.mjs';
import { detectPlace } from './gazetteer.mjs';
import { RULES, checkLink, goodOutcome, runRules, sourceLink } from './filter.mjs';
import { groupStories } from './group.mjs';
import { updateToday } from './today.mjs';
import { dropRemoved } from './removed.mjs';
import { sentences, wholeSentences } from './text.mjs';
import { loadFixes, translateStories } from './translate.mjs';

const DAY = 864e5;
export const KEEP_DAYS = 60;
export const LEAD = 12;
const LEAD_PER_SOURCE = 2;
const LEAD_REGIONS = 4;
const STORIES = new URL('../data/stories.json', import.meta.url);
const REJECTED = new URL('../data/rejected.json', import.meta.url);
const TRANSLATIONS = new URL('../data/translations.json', import.meta.url);
const TODAY = new URL('../data/today.json', import.meta.url);
const REMOVED = new URL('../data/removed.json', import.meta.url);

// Shares whole sentences between two captions, as evenly as they allow. One sentence stays one caption.
function share(text) {
  const all = sentences(text);
  let best = [text], cost = Infinity;
  for (let i = 1; i < all.length; i++) {
    const parts = [all.slice(0, i).join(' '), all.slice(i).join(' ')], c = Math.abs(parts[0].length - parts[1].length);
    if (c < cost) { best = parts; cost = c; }
  }
  return best;
}

/**
 * HOOK. Returns the 2 or 3 silent captions the TV shows for a story: the headline, then the summary.
 * Only the publisher's own title and summary are used, or their translation once it has been reviewed. Nothing is added,
 * and a sentence is never cut. Without a whole sentence, the second caption names who reported it.
 */
export function captionsFor(story) {
  const { title, excerpt } = story.translation?.reviewed ? story.translation : story;
  const text = wholeSentences(excerpt, 400);
  return [title, ...(text ? share(text) : [`Reported by ${story.source}`])];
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

// The English words are the better guide to the topic, reviewed or not.
const withTopic = (s) => (s.translation ? { ...s, topic: detectTopic(s.translation.title, s.translation.excerpt) } : s);

/**
 * Stories already on the TV follow the current rules for what the headline can tell: whether something went right, the
 * region and the topic. The stored summary is shorter than the one first read, so the other rules are not run again.
 */
export function recheck(stories, sources) {
  const byName = new Map(sources.map((s) => [s.name, s]));
  const kept = [], dropped = [];
  for (const story of stories) {
    const source = byName.get(story.source);
    if (!source) { kept.push(story); continue; }
    const { label } = RULES.find((r) => r.id === 'good-outcome');
    const check = { rule: 'good-outcome', label, ...goodOutcome(story, { mixed: source.mixed }) };
    if (!check.pass) { dropped.push({ story, check }); continue; }
    const named = detectPlace(story.title);
    // A headline without a topic word says nothing new: the longer summary decided it before.
    const topic = detectTopic(story.title, '') === 'community' ? story.topic : detectTopic(story.title, story.excerpt ?? '');
    const next = { ...story, topic, checks: story.checks.map((c) => (c.rule === 'good-outcome' ? check : c)) };
    if (named?.region && !source.homeOnly && (named.region !== story.region || story.regionFrom === 'source')) {
      Object.assign(next, { region: named.region, regionFrom: 'story', place: named.place, country: named.country, lat: named.lat, lon: named.lon });
    } else if (story.regionFrom === 'source') next.region = source.region;
    kept.push(next);
  }
  return { kept, dropped };
}

// Pure apart from fetchImpl, so tests can run it end to end.
export async function refresh({ sources, stories: existing = [], rejected: oldRejected = [], translations = {}, fixes = {}, engine, today = null, removed = [], fetchImpl = fetch, now = new Date(), pauseMs = 400, log }) {
  const results = await fetchAll(sources, fetchImpl);
  const mixed = new Map(sources.map((s) => [s.name, s.mixed]));
  const { kept, dropped } = recheck(dropRemoved(mergeStories(existing, [], now), removed), sources);
  const known = new Set(existing.map((s) => s.id));
  const seen = new Set();
  let passed = [];
  const rejected = dropped.map(({ story, check }) => rejection(story, [check], now));
  // Oldest first: when two headlines match, the one published first stays.
  const items = dropRemoved(results.flatMap((r) => r.stories), removed).sort((a, b) => (a.published ?? '').localeCompare(b.published ?? ''));
  for (const story of items) {
    if (known.has(story.id) || seen.has(story.id)) continue;
    seen.add(story.id);
    const { lead, ...stored } = story;
    const { pass, checks } = runRules(story, { now, mixed: mixed.get(story.source), others: [...kept, ...passed] });
    if (pass) passed.push({ ...stored, checks }); else rejected.push(rejection(story, checks.filter((c) => !c.pass), now));
  }
  const links = await checkLinks(passed, fetchImpl, pauseMs);
  const { label } = RULES.find((r) => r.id === 'source-link');
  passed = passed.flatMap((s) => {
    const check = { rule: 'source-link', label, ...sourceLink(s, { link: links.get(s.id) }) };
    if (!check.pass) { rejected.push(rejection(s, [check], now)); return []; }
    const checked = { ...s, addedAt: now.toISOString(), checks: s.checks.map((c) => (c.rule === 'source-link' ? check : c)) };
    return [checked];
  });

  const translated = await translateStories(mergeStories(kept, passed, now), { cache: translations, fixes, engine, log, keep: new Set(sources.filter((s) => s.translate === false).map((s) => s.name)) });
  const { stories: shown, grouped } = groupStories(translated.stories.map(withTopic));
  const stories = balance(shown.map((s) => ({ ...s, captions: captionsFor(s) })));
  const live = new Set([...stories, ...grouped].map((s) => s.id));
  const old = new Map(oldRejected.map((r) => [r.id, r]));
  const sameReasons = (a, b) => JSON.stringify(a?.reasons) === JSON.stringify(b.reasons);
  const byId = new Map(rejected.map((r) => [r.id, sameReasons(old.get(r.id), r) ? old.get(r.id) : r]));
  for (const r of dropRemoved(oldRejected, removed)) if (!byId.has(r.id) && !live.has(r.id) && now - Date.parse(r.rejectedAt) <= KEEP_DAYS * DAY) byId.set(r.id, r);
  const allRejected = [...byId.values()].sort((a, b) => (b.published ?? '').localeCompare(a.published ?? '') || a.id.localeCompare(b.id));
  const feeds = results.map(({ status }) => ({ ...status, inBox: stories.filter((s) => s.source === status.name).length }));
  return { stories, grouped, rejected: allRejected, feeds, added: passed.length, translations: translated.cache, today: updateToday(today, stories, now) };
}

const readJson = async (url, fallback) => {
  try { return JSON.parse(await readFile(url, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
};
async function writeJson(url, data) { // write then rename, so a crash never leaves half a file
  const tmp = new URL(`${url.href}.tmp`);
  await writeFile(tmp, JSON.stringify(data, null, 1) + '\n');
  await rename(tmp, url);
}

/** What a visitor would notice, as text to compare. `today` changes every day, so every day counts as a change. */
export const storyData = ({ stories = [], grouped = [] }, today) => JSON.stringify([stories, grouped, today?.date, today?.ids]);

async function main() {
  const sources = await loadSources();
  const before = await readJson(STORIES, { stories: [], feeds: [] });
  const beforeRejected = await readJson(REJECTED, { rejected: [] });
  const translations = await readJson(TRANSLATIONS, {});
  const today = await readJson(TODAY, null);
  const { removed } = await readJson(REMOVED, { removed: [] });
  const out = await refresh({ sources, stories: [...before.stories, ...(before.grouped ?? [])], rejected: beforeRejected.rejected, translations, fixes: await loadFixes(), today, removed, log: console.log });
  for (const f of out.feeds) console.log(`${f.ok ? 'ok  ' : 'FAIL'} ${f.name}: ${f.ok ? `${f.items} items, ${f.inBox} in the box` : f.error}`);
  if (!out.feeds.some((f) => f.ok)) throw new Error('Every feed failed. Nothing written.');

  // Only the stories and today's seven count. Times, feed counts and newly rejected items wait for the next real change.
  const changed = storyData(out, out.today) !== storyData(before, today);
  const count = (key) => Object.entries(Object.groupBy ? Object.groupBy(out.stories, (s) => s[key]) : {}).map(([k, v]) => `${k} ${v.length}`).join(', ');
  console.log(`\n${out.stories.length} stories, ${out.grouped.length} more grouped with them (${out.added} new), ${out.rejected.length} rejected\nRegions: ${count('region')}`);
  if (!changed) return console.log('Nothing changed, files left as they were.');
  const generatedAt = new Date().toISOString();
  await writeJson(STORIES, { generatedAt, feeds: out.feeds, stories: out.stories, grouped: out.grouped });
  await writeJson(TRANSLATIONS, out.translations);
  await writeJson(TODAY, out.today);
  await writeJson(REJECTED, { generatedAt, rejected: out.rejected });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
