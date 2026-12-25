// Reads the feeds in sources.json and turns every item into one plain story shape.
// Only title, short feed summary and link are kept. Never article bodies or images.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { XMLParser } from 'fast-xml-parser';
import { detectPlace } from './gazetteer.mjs';
import { authorName, wholeSentences, withoutEmails } from './text.mjs';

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

const flat = (s) => s.replace(/\s+/g, ' ').trim();
/** The feed's own summary without the things that are not summary: "The post ... appeared first on", names, dates, addresses. */
export function cleanSummary(html, title, sourceName = '') {
  let s = flat(stripHtml(html)
    .replace(/\s*(?:The post|El artículo|La entrada|O post|O conteúdo|Esta notícia)\b.{0,400}?\b(?:appeared first on|first appeared on|apareció primero en|se publicó primero en|apareceu primeiro em|foi publicado primeiro).*$/i, '')
    .replace(/\s*(?:\[(?:…|\.\.\.|&hellip;)\]|Continue reading.*|Read more\.*|Leia mais.*)$/i, '…')
    // Drupal feeds (WHO, Cambridge) print a header: login or address, "Tue, 22/12/2026 - 14:01", and the date again.
    .replace(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2}\/\d{2}\/\d{4} - \d{2}:\d{2}\b/g, '\u0000')
    .replace(/\u0000\s*\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4}\b/g, '\u0000')
    .replace(/\s+([,.;:!?])/g, '$1'));
  const header = s.lastIndexOf('\u0000');
  if (header >= 0) s = s.slice(header + 1).trim() || s.slice(0, header).replace(/\S+\s*$/, '').replaceAll('\u0000', ' ');
  s = withoutEmails(s);
  // Some feeds repeat their own name, the headline or a team byline before the summary starts.
  for (let before; before !== s;) {
    before = s;
    for (const p of [sourceName, title]) {
      if (!p || !s.toLowerCase().startsWith(p.toLowerCase())) continue;
      const rest = s.slice(p.length).trim();
      if (!/^\p{Ll}/u.test(rest)) s = rest; // lower case next: the summary's own first sentence starts this way
    }
    s = s.replace(/^BY THE [A-Z ]+ TEAM\s+/, '').replace(/^[\p{Lu}\d\s,.'’-]{3,60}(?:, \p{L}+)? — /u, ''); // "JAKARTA — "
  }
  s = s.replace(/^This (?:article|story|piece) (?:was|is) (?:originally |co-)?(?:produced|published|written|reported)\b[^.]*\.\s*/i, ''); // a credit line
  return /^(?:Author Bio|About the author|This video was)\b/i.test(s) ? '' : s; // credits, not a summary
}
/** What we show: whole sentences only, 200 characters at most, or nothing. */
export const makeExcerpt = (html, title, sourceName = '') => wholeSentences(cleanSummary(html, title, sourceName), EXCERPT_MAX);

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

// Topic. Wild animals and habitats in the headline settle it: nature. Otherwise count keywords, headline double.
const WILD = words('wildlife|species|rainforests?|forests?|groves?|woodlands?|wetlands?|mangroves?|grasslands?|rivers?|reefs?|corals?|oceans?|habitats?|biodiversity|rewild\\p{L}*|reforest\\p{L}*|ecosystems?|ecological|conservation(?:ists?)?|national park|trees|birds?|eagles?|owls?|flycatchers?|hornbills?|condors?|penguins?|whales?|dolphins?|sharks?|fish|turtles?|olive ridley|frogs?|geckos?|snakes?|crocodiles?|elephants?|rhinos?|lions?|tigers?|jaguars?|leopards?|bears?|wol(?:f|ves)|deer|bison|kangaroos?|koalas?|dingos?|monkeys?|apes?|langurs?|gorillas?|chimpanzees?|orangutans?|squirrels?|shrews?|otters?|seals?|bees?|butterfl(?:y|ies)|medicinal plants|native plants|climate|especies?|espécies?|bosques?|florestas?|selva|humedal(?:es)?|páramos?|fauna|aves|océanos?|oceanos?|jaguares?|onças?|gatos?-do-mato|ursos?|coalas?|chimpanzés?|cangurus?|dingos?|araras?|tartarugas?|yuncos?|corredor ecológico|biodiversidad(?:e)?|conservación|conservação|conservar|animais silvestres|dog fur|mink|agroforestry|marine|mining|oro|oncilla|acueductos?', 'giu');
const TOPICS = {
  health: words('health\\p{L}*|hospitals?|patients?|cancer|vaccin\\p{L}*|diseases?|treatment|therapy|doctors?|nurses?|medical|medicine|malaria|polio|surgery|surgeons?|clinics?|maternal|mothers and babies|pacemaker|allerg\\p{L}+|psychosis|mental|implants?|spinal|salud|cáncer|vacunas?|saúde|câncer|vacinas?|tratamento|pacientes?|médic\\p{L}+|doença|cirurgia|SUS', 'giu'),
  science: words('scien\\p{L}+|research\\p{L}*|study|discover\\p{L}*|space|nasa|physics|astronom\\p{L}+|cosmolog\\p{L}+|telescope|technolog\\p{L}+|engineers?|invent\\p{L}*|robots?|battery|ai|model|fossils?|arch(?:a)?eolog\\p{L}+|estudio|científic\\p{L}+|ciencia|descubr\\p{L}+|estudo|cientistas?|ciência|descobr\\p{L}+|pesquisador\\p{L}*|tecnologia|física', 'giu'),
  nature: words('nature|natural|park|animals?|zoo|solar|renewables?|garden\\p{L}*|plants?|fossil fuels?|electric vehicles|recycl\\p{L}+|solar panels|natureza|animal|animais|árvores|parque', 'giu'),
  culture: words('art|artists?|music\\p{L}*|museums?|films?|books?|librar\\p{L}+|festivals?|dance\\p{L}*|theat\\p{L}+|heritage|languages?|songs?|sing\\p{L}*|singer|paint\\p{L}*|murals?|crafts?|handicrafts?|poet\\p{L}*|concerts?|traditions?|traditional|cultura\\p{L}*|cultural|música|cantora?|arte|artistas?|libros?|livros?|museu|museo|cinema|lengua', 'giu'),
  kindness: words('kind|kindness|strangers?|donat\\p{L}+|donor|rescu\\p{L}+|volunteer\\p{L}*|generous|generosity|hero(?:es)?|surpris\\p{L}+|gifts?|gives? (?:away|up)|helps?|helped|reunit\\p{L}+|saved|save|adopt\\p{L}*|charity|toys?|solidari\\p{L}+|voluntári\\p{L}+|voluntari\\p{L}+|doa\\p{L}*|doação|ajuda|ajudar|resgat\\p{L}+|emociona\\p{L}*|homenage\\p{L}+', 'giu'),
};
// Words that look like wildlife or illness but are not, and what outranks what in a headline.
const NOT_WILD = words('teddy bears?|life-size elephants|bears? the|ocean crossings|gone fishing', 'giu');
const GIVING = words('fundrais\\p{L}*|rais(?:e|es|ed|ing) (?:more than |over |nearly )?[$£€r][\\d.,$]\\p{L}*|gifts?|gives? (?:away|up)|donates?|donated|toys?|teddy bears?|free (?:air )?tickets|new car|rescues?|rescued|stops to (?:help|rescue)|newborn baby|carrying newborn|adopts?|adopted|strangers?', 'giu');
export function detectTopic(rawTitle, rawExcerpt) {
  const giving = rawTitle.match(GIVING), title = rawTitle.replace(NOT_WILD, ' '), excerpt = rawExcerpt.replace(NOT_WILD, ' ');
  const wild = title.match(WILD);
  if (giving && (!wild || /rais|\$/i.test(giving[0]))) return 'kindness';
  if (wild) return 'nature';
  let best = 'community', top = 0;
  for (const [topic, re] of Object.entries(TOPICS)) {
    const n = 2 * (title.match(re)?.length ?? 0) + (excerpt.match(re)?.length ?? 0) + (topic === 'nature' ? excerpt.match(WILD)?.length ?? 0 : 0);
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
  const html = text(item.description ?? item.summary);
  const summary = cleanSummary(html, title, source.name), excerpt = wholeSentences(summary, EXCERPT_MAX);
  // Places are looked for in the whole summary, also in the part too long to show.
  const found = detectPlace(title, summary.slice(0, 700));
  // A source that only covers its own country: another place in the text is background.
  const where = source.homeOnly && found?.region !== source.region ? null : found;
  const author = authorName(flat(stripHtml(text(item['dc:creator'] ?? item.author?.name ?? item.author))), source.name);
  return {
    id, slug: slugify(title, id), title, excerpt, lead: summary.slice(0, 400), url,
    source: source.name, ...(author && { author }),
    published: parseDate(item.pubDate ?? item.published ?? item['dc:date'] ?? item.updated),
    language: source.language,
    region: where?.region ?? source.region,
    regionFrom: where ? 'story' : 'source',
    place: where?.place ?? null, country: where?.country ?? null, lat: where?.lat ?? null, lon: where?.lon ?? null,
    topic: detectTopic(title, summary.slice(0, 400)),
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
