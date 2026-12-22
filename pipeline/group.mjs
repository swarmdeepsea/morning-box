// The same event told by several outlets becomes one story with "Also reported by".
import { words } from './fetch.mjs';

const WINDOW = 5 * 864e5;
const COMMON = words(`the|and|for|from|with|that|this|their|have|has|are|was|were|will|after|into|over|more|than|who|her|his|its|they|she|new|first|one|two|three|year|years|old|world|people|just|about|been|being|when|where|while|which|what|how|can|could|help|helps|helped|make|makes|made|get|gets|set|now|out|off|all|also|other|others|says|said|day|days|week|back|between|through|under|during|before|like|many|some|every|each|three|four|five|million|billion|record|group|project|country|national|community|communities`, 'iu');

const stem = (w) => w.replace(/(?:ies)$/, 'y').replace(/(?:ations?|ions?|ing|ed|es|s)$/, '').replace(/at$/, '').slice(0, 9);
export function keywords(text) {
  const list = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]{3,}/g) ?? [];
  return new Set(list.filter((w) => !COMMON.test(w)).map(stem).filter((w) => w.length > 2));
}
const english = (s) => ({ title: s.translation?.title ?? s.title, excerpt: s.translation?.excerpt ?? s.excerpt });

// Rare words matter most: "dingo" says far more than "rescue".
function weigher(stories) {
  const seen = new Map();
  for (const s of stories) for (const w of s.words) seen.set(w, (seen.get(w) ?? 0) + 1);
  return (w) => Math.log((stories.length + 20) / (seen.get(w) ?? 1));
}

// "50 miles" in both headlines: a figure two outlets share says a lot. Years and single digits do not.
const figures = (title) => (title.match(/\d[\d.,]*/g) ?? []).map((n) => n.replace(/\D/g, '')).filter((n) => n.length > 1 && !/^(?:19|20)\d\d$/.test(n));

export function sameEvent(a, b, weight) {
  if (a.story.source === b.story.source || Math.abs(Date.parse(a.story.published) - Date.parse(b.story.published)) > WINDOW) return false;
  const shared = [...a.title].filter((w) => b.title.has(w));
  if (shared.length < 2) return false;
  const sum = (set) => [...set].reduce((n, w) => n + weight(w), 0);
  const inTitles = sum(shared) / Math.min(sum(a.title), sum(b.title));
  const all = [...a.words].filter((w) => b.words.has(w));
  // Two rare title words in common, and a good share of the shorter headline.
  const rare = shared.filter((w) => weight(w) > 2.8).length, theirs = figures(english(b.story).title);
  if (rare >= 3 && figures(english(a.story).title).some((n) => theirs.includes(n))) return true;
  return rare >= 2 && (inTitles >= 0.42 || (inTitles >= 0.24 && all.length >= 5));
}

// A bill's votes in two houses are two events, however alike the reports are.
const HOUSES = [/\b(?:C[âa]mara|Chamber of Deputies|House of (?:Representatives|Commons)|lower house)\b/iu, /\b(?:Senado|Senate|upper house|House of Lords)(?![\p{L}])/iu];
const housesOf = (s) => HOUSES.map((re) => re.test(s.title) || re.test(s.translation?.title ?? ''));
export function differentVotes(a, b) {
  const [x, y] = [housesOf(a), housesOf(b)];
  return (x[0] && !x[1] && y[1] && !y[0]) || (x[1] && !x[0] && y[0] && !y[1]);
}

/**
 * Returns { stories, grouped }. `grouped` holds the stories folded into another one, so their old
 * addresses keep working: each has `groupedInto`, the id of the story shown instead.
 */
export function groupStories(all) {
  const index = all.map((story) => { const e = english(story); const title = keywords(e.title); return { story, title, words: new Set([...title, ...keywords(e.excerpt)]) }; });
  const weight = weigher(index);
  const parent = new Map(all.map((s) => [s.id, s.id]));
  const root = (id) => { while (parent.get(id) !== id) id = parent.get(id); return id; };
  const members = (id) => all.filter((s) => root(s.id) === root(id));
  const unite = (a, b) => { if (!members(a).some((x) => members(b).some((y) => differentVotes(x, y)))) parent.set(root(a), root(b)); };
  for (const s of all) if (s.groupedInto && parent.has(s.groupedInto)) unite(s.id, s.groupedInto); // once grouped, always grouped
  for (let i = 0; i < index.length; i++) for (let j = i + 1; j < index.length; j++) {
    if (root(index[i].story.id) !== root(index[j].story.id) && sameEvent(index[i], index[j], weight)) unite(index[i].story.id, index[j].story.id);
  }
  const groups = new Map();
  for (const s of all) groups.set(root(s.id), [...(groups.get(root(s.id)) ?? []), s]);
  // The story already on show stays on show. Otherwise: English, then the fuller summary, then the earlier one.
  const lead = (a, b) => (!!b.alsoReportedBy?.length - !!a.alsoReportedBy?.length) || (!!a.groupedInto - !!b.groupedInto)
    || ((b.language === 'en') - (a.language === 'en')) || (Math.min(b.excerpt.length, 120) - Math.min(a.excerpt.length, 120)) || a.published.localeCompare(b.published) || a.id.localeCompare(b.id);
  const stories = [], grouped = [];
  for (const members of groups.values()) {
    const [first, ...rest] = [...members].sort(lead);
    const { groupedInto, alsoReportedBy, ...main } = first;
    stories.push(rest.length ? { ...main, alsoReportedBy: rest.map(({ source, title, url, language }) => ({ source, title, url, language })) } : main);
    for (const r of rest) { const { alsoReportedBy: _, ...s } = r; grouped.push({ ...s, groupedInto: first.id }); }
  }
  return { stories, grouped };
}
