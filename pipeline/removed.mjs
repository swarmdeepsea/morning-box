// data/removed.json: stories taken down on request. { "removed": [ { "url" or "id" or "slug": "...", "date": "...", "reason": "..." } ] }
// At the next refresh the story, its page, its image and its mention under other stories are gone, and it does not come back.
import { canonicalUrl } from './fetch.mjs';

const matches = (s, r) => (r.id && r.id === s.id) || (r.slug && r.slug === s.slug) || (r.url && canonicalUrl(r.url) === canonicalUrl(s.url));
export function dropRemoved(stories, removed = []) {
  if (!removed.length) return stories;
  const gone = (s) => removed.some((r) => matches(s, r));
  return stories.filter((s) => !gone(s)).map((s) => (s.alsoReportedBy?.some(gone) ? { ...s, alsoReportedBy: s.alsoReportedBy.filter((o) => !gone(o)) } : s));
}
