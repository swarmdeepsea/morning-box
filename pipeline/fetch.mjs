// Reads the feeds in sources.json and turns every item into one plain story shape.
// Only title, short feed summary and link are kept. Never article bodies or images.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { XMLParser } from 'fast-xml-parser';
import { detectPlace, regionOfPeople } from './gazetteer.mjs';

export const USER_AGENT = 'MorningBoxBot/0.1 (good-news feed reader; reads RSS only)';
const TIMEOUT_MS = 10_000;
const MAX_FEED_BYTES = 8_000_000;
const EXCERPT_MAX = 200;

// Entities are decoded by decode() below, in one place, for XML and HTML alike.
const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: '@_', parseTagValue: false, processEntities: false,
  isArray: (name) => ['item', 'entry', 'link'].includes(name),
});

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', eacute: 'é', aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', ccedil: 'ç', atilde: 'ã', otilde: 'õ', ecirc: 'ê', acirc: 'â', ocirc: 'ô', agrave: 'à', euro: '€', pound: '£', deg: '°' };
export const decode = (s) => String(s).replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return NAMED[e] ?? NAMED[e.toLowerCase()] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});

const text = (v) => (v == null ? '' : Array.isArray(v) ? text(v[0]) : typeof v === 'object' ? text(v['#text']) : String(v));

// Whole-word, accent-aware matcher (plain \b breaks on words such as "árvores").
export const words = (alternatives, flags = 'iu') => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, flags);

// One feed prints "and#039;" where it means an apostrophe.
export const stripHtml = (html) => decode(decode(String(html).replace(/and#(\d+);/g, '&#$1;'))
  .replace(/<(script|style|figcaption|figure)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<\/?[a-z][^>]*>/gi, ' '))
  .replace(/\s+/g, ' ').trim();

export function shorten(s, max = EXCERPT_MAX) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(' ') > max / 2 ? cut.lastIndexOf(' ') : cut.length).replace(/[\s,;:.–—-]+$/, '') + '…';
}

export function makeExcerpt(html, title, sourceName = '') {
  let s = stripHtml(html)
    .replace(/\s*(The post|El artículo|La entrada|O post|O conteúdo|Esta notícia)\b.{0,300}?\b(appeared first on|first appeared on|apareció primero en|se publicó primero en|apareceu primeiro em|foi publicado primeiro).*$/i, '')
    .replace(/\s*(\[(…|\.\.\.|&hellip;)\]|Continue reading.*|Read more\.*|Leia mais.*)$/i, '…')
    .replace(/\s+([,.;:!?])/g, '$1').trim();
  // Some feeds repeat their own name, the headline or a team byline before the summary starts.
  for (let before; before !== s;) {
    before = s;
    for (const p of [sourceName, title]) {
      if (!p || !s.toLowerCase().startsWith(p.toLowerCase())) continue;
      const rest = s.slice(p.length).trim();
      if (!/^\p{Ll}/u.test(rest)) s = rest; // lower case next: the summary's own first sentence starts this way
    }
    s = s.replace(/^BY THE [A-Z ]+ TEAM\s+/, '');
  }
  if (/^(?:Author Bio|About the author|This video was)\b/i.test(s)) return ''; // credits, not a summary
  return shorten(s);
}

// Drops tracking parameters and fragments. This is the link we show.
export function cleanUrl(raw) {
  try {
    const u = new URL(decode(raw).trim());
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_|ref$|source$|cmp$)/i.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch { return ''; }
}
// Used only to compare and hash: ignores http/https, www and trailing slash.
export const canonicalUrl = (raw) => cleanUrl(raw).replace(/^https?:\/\/(www\.)?/, '').replace(/\/(?=$|\?)/, '');
export const storyId = (url) => createHash('sha256').update(canonicalUrl(url)).digest('hex').slice(0, 12);
export function slugify(title, id) {
  const base = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’‘]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${base.slice(0, 70).replace(/-[^-]*$/, (m) => (base.length > 70 ? '' : m)) || 'story'}-${id.slice(0, 6)}`;
}

// Some WordPress feeds print month names in Spanish or Portuguese.
const MONTHS = { ene: 'Jan', fev: 'Feb', abr: 'Apr', mai: 'May', ago: 'Aug', set: 'Sep', out: 'Oct', dic: 'Dec', dez: 'Dec' };
export function parseDate(raw) {
  const s = text(raw).trim().replace(/^\p{L}{3,},\s*/u, '').replace(/\b(\p{L}{3})\b/gu, (m) => MONTHS[m.toLowerCase()] ?? m);
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

// Topic: count keyword hits, title counts double. No clear hit means "community".
const TOPICS = {
  nature: words('wildlife|species|forests?|rainforest|conservation|rewild\\p{L}*|ocean|coral|reefs?|birds?|whales?|turtles?|trees?|rivers?|wetlands?|mangroves?|animals?|nature|biodiversity|habitats?|park|elephants?|tigers?|bees?|dogs?|cats?|puppy|climate|solar|renewables?|especies?|bosques?|selva|fauna|aves|océano|conservación|floresta|espécies?|animais|animal|natureza|oceano|cachorr\\p{L}*|onças?|tartarugas?|árvores|biodiversidad\\p{L}*', 'giu'),
  health: words('health\\p{L}*|hospitals?|patients?|cancer|vaccin\\p{L}*|disease|treatment|therapy|doctors?|nurses?|medical|medicine|malaria|surgery|clinics?|maternal|salud|cáncer|vacunas?|saúde|câncer|vacinas?|tratamento|pacientes?|médic\\p{L}+|doença|cirurgia|SUS', 'giu'),
  science: words('scien\\p{L}+|research\\p{L}*|study|discover\\p{L}*|space|nasa|physics|astronom\\p{L}+|telescope|technolog\\p{L}+|engineers?|invent\\p{L}*|robots?|battery|ai|fossils?|archaeolog\\p{L}+|estudio|científic\\p{L}+|ciencia|descubr\\p{L}+|estudo|cientistas?|ciência|descobr\\p{L}+|pesquisador\\p{L}*|tecnologia', 'giu'),
  culture: words('art|artists?|music\\p{L}*|museums?|films?|books?|librar\\p{L}+|festivals?|dance\\p{L}*|theat\\p{L}+|heritage|languages?|songs?|paint\\p{L}*|crafts?|poet\\p{L}*|concerts?|cultura\\p{L}*|cultural|música|arte|artistas?|libros?|livros?|museu|museo|cinema|lengua', 'giu'),
  kindness: words('kind\\p{L}*|strangers?|donat\\p{L}+|rescu\\p{L}+|volunteer\\p{L}*|generous|generosity|hero(es)?|surpris\\p{L}+|gifts?|helps?|helped|reunit\\p{L}+|saved|adopt\\p{L}*|solidari\\p{L}+|voluntári\\p{L}+|voluntari\\p{L}+|doa\\p{L}*|doação|ajuda|ajudar|resgat\\p{L}+|emociona\\p{L}*|homenage\\p{L}+', 'giu'),
};
export function detectTopic(title, excerpt) {
  let best = 'community', top = 0;
  for (const [topic, re] of Object.entries(TOPICS)) {
    const n = 2 * (title.match(re)?.length ?? 0) + (excerpt.match(re)?.length ?? 0);
    if (n > top) { best = topic; top = n; }
  }
  return best;
}

function itemLink(item) {
  const links = item.link ?? [];
  const atom = links.find((l) => l?.['@_href'] && (l['@_rel'] ?? 'alternate') === 'alternate');
  return atom?.['@_href'] || text(links.find((l) => text(l))) || (/^https?:/.test(text(item.guid)) ? text(item.guid) : '');
}

export function normalise(item, source) {
  const title = stripHtml(text(item.title));
  const url = cleanUrl(itemLink(item));
  if (!title || !url) return null;
  const id = storyId(url);
  const excerpt = makeExcerpt(text(item.description ?? item.summary), title, source.name);
  const where = detectPlace(title, excerpt);
  const people = where ? null : regionOfPeople(title);
  return {
    id, slug: slugify(title, id), title, excerpt, url,
    source: source.name,
    published: parseDate(item.pubDate ?? item.published ?? item['dc:date'] ?? item.updated),
    language: source.language,
    region: where?.region ?? people ?? source.region,
    regionFrom: where || people ? 'story' : 'source',
    place: where?.place ?? null, country: where?.country ?? null, lat: where?.lat ?? null, lon: where?.lon ?? null,
    topic: detectTopic(title, excerpt),
    checks: [],
  };
}

export function parseFeed(xml, source) {
  const doc = parser.parse(xml);
  const items = doc.rss?.channel?.item ?? doc.feed?.entry ?? doc['rdf:RDF']?.item;
  if (!items) throw new Error('No RSS or Atom items found');
  return items.map((i) => normalise(i, source)).filter(Boolean);
}

export async function fetchFeed(source, fetchImpl = fetch) {
  const status = { name: source.name, url: source.url, ok: false, items: 0, error: null };
  try {
    const res = await fetchImpl(source.url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    if (xml.length > MAX_FEED_BYTES) throw new Error('Feed too large');
    const stories = parseFeed(xml, source);
    return { status: { ...status, ok: true, items: stories.length }, stories };
  } catch (e) {
    const error = e.name === 'TimeoutError' ? `Timed out after ${TIMEOUT_MS / 1000} s` : e.cause?.code || e.message;
    return { status: { ...status, error }, stories: [] };
  }
}

export const loadSources = async () => JSON.parse(await readFile(new URL('./sources.json', import.meta.url), 'utf8'));
export const fetchAll = (sources, fetchImpl) => Promise.all(sources.map((s) => fetchFeed(s, fetchImpl)));
