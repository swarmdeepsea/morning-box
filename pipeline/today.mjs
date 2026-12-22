// "Today's 7": seven stories for one date, kept for the whole day even when new stories arrive.
import { createHash } from 'node:crypto';

export const SEVEN = 7;
const KEEP_DAYS = 14;
const luck = (date, id) => createHash('sha256').update(`${date}:${id}`).digest('hex');
// Worth a place in the guide, but not the warmest way to start a morning.
const DRY = /\b(?:invest\w*|fund(?:s|ing)?|framework|policy|regulat\w+|bill|COP\d+|grants?|summit|partners with|centres|adaptation|network|platform|strategy|resilien\w+|commissions?)\b/i;
const isFull = (s) => s.captions.length === 3;

/** Same date and same stories always give the same seven. */
export function chooseToday(stories, date, avoid = new Set()) {
  const age = (s) => (Date.parse(`${date}T23:59:59Z`) - Date.parse(s.published)) / 864e5;
  const rank = (s) => (avoid.has(s.id) ? 4 : 0) + (age(s) > 7 ? 2 : 0) + (isFull(s) ? 0 : 1) + (DRY.test(s.captions[0]) ? 2 : 0);
  const pool = [...stories].sort((a, b) => rank(a) - rank(b) || luck(date, a.id).localeCompare(luck(date, b.id)));
  const picked = [];
  const count = (key, value) => picked.filter((s) => s[key] === value).length;
  // Strict first, then looser, so a thin day still gets seven. Never more than 2 from one source.
  for (const [perRegion, perSource, perTopic] of [[1, 1, 2], [1, 1, 7], [2, 1, 3], [2, 2, 7], [7, 2, 7]]) {
    for (const s of pool) {
      if (picked.length === SEVEN) break;
      if (picked.includes(s) || count('region', s.region) >= perRegion || count('source', s.source) >= perSource || count('topic', s.topic) >= perTopic) continue;
      picked.push(s);
    }
  }
  // Open with a short headline from a named place: it is the first thing anybody sees.
  const opener = [...picked].sort((a, b) => (!!b.place - !!a.place) || a.captions[0].length - b.captions[0].length)[0];
  return opener ? [opener, ...picked.filter((s) => s !== opener)].map((s) => s.id) : [];
}

/** `state` is data/today.json: { date, ids, history: { date: ids } } */
export function updateToday(state, stories, now = new Date()) {
  const date = now.toISOString().slice(0, 10);
  const live = new Set(stories.map((s) => s.id));
  if (state?.date === date && state.ids.length === Math.min(SEVEN, stories.length) && state.ids.every((id) => live.has(id))) return state;
  const history = Object.fromEntries(Object.entries({ ...state?.history, ...(state?.date && state.date !== date && { [state.date]: state.ids }) })
    .filter(([d]) => now - Date.parse(d) < KEEP_DAYS * 864e5));
  return { date, ids: chooseToday(stories, date, new Set(Object.values(history).flat())), history };
}
