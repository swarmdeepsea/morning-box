// Test inputs are real items taken from the live feeds on 22 Dec 2026 (title, feed summary, link).
// Tests vary the clock and the server replies, never the stories.
import { readFileSync } from 'node:fs';
import { storyId } from '../fetch.mjs';

export const NOW = new Date('2026-12-22T14:00:00Z');
export const items = JSON.parse(readFileSync(new URL('./real-items.json', import.meta.url), 'utf8'));
export const real = (title, url = 'https://www.goodnewsnetwork.org/', excerpt = '', published = '2026-12-20T08:00:00.000Z') =>
  ({ id: storyId(url), title, excerpt, url, source: 'x', published, place: null });

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const rss = (list) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Feed</title>${list.map((i) =>
  `<item><title>${esc(i.title)}</title><link>${esc(i.url)}</link><description>${esc(i.excerpt)}</description><pubDate>${new Date(i.published).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
