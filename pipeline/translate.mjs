// Free, local machine translation of Spanish and Portuguese headlines and summaries into English.
// Models: Helsinki-NLP OPUS-MT (Apache-2.0), run on the CPU. No API keys, nothing leaves the machine.
//
// These small models sometimes garble names and numbers, so nothing is trusted blindly: every number and
// name in the original must survive. If one does not, the original text is shown instead.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { countries, entries } from './gazetteer.mjs';
import { sentences, wholeSentences } from './text.mjs';
import { loadMarian } from './marian.mjs';

export const LANGUAGES = { es: 'Spanish', pt: 'Portuguese' };
const ROMANCE = { id: 'Xenova/opus-mt-ROMANCE-en', revision: 'main', original: 'Helsinki-NLP/opus-mt-ROMANCE-en' };
const SPANISH = { id: 'Xenova/opus-mt-es-en', revision: 'main', original: 'Helsinki-NLP/opus-mt-es-en' };
// Tried in order until one passes the gate.
const MODELS = { es: [SPANISH, ROMANCE], pt: [ROMANCE] };

export const cacheKey = (language, text) => createHash('sha256').update(`${language}\n${text}`).digest('hex').slice(0, 16);

const plain = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// "44 mil" and "44 thousand" both mean 44000.
const digits = (s) => (s.replace(/(\d+)\s+(?:mil(?![\p{L}])|thousand)/giu, '$1000').match(/\d+(?:[.,:]\d+)*/g) ?? []).map((n) => n.replace(/\D/g, '')).sort();

// Names that are meant to change in English.
const ENGLISH = {
  natal: ['christmas'], navidad: ['christmas'], amazonia: ['amazon'], andes: ['andes'], atlantico: ['atlantic'], pacifico: ['pacific'], africa: ['africa'], europa: ['europe'], asia: ['asia'], ocidental: ['west'],
  senado: ['senate'], camara: ['chamber', 'house'], deputados: ['deputies', 'representatives'], suprema: ['supreme'], corte: ['court'], ministerio: ['ministry'], estado: ['state'], universidad: ['university'], universidade: ['university'],
  deserto: ['desert'], oceano: ['ocean'], papai: ['santa', 'father'], noel: ['claus', 'noel', 'christmas'], dona: ['dona', 'mrs', 'lady'], fisica: ['physics'], instituto: ['institute'], parque: ['park'], nacional: ['national'], lei: ['law'], pais: ['country'], congresso: ['congress'], mundial: ['world'],
  provincia: ['province'], fundacion: ['foundation'], museu: ['museum'], zoologico: ['zoo'], municipal: ['municipal'], brasileira: ['brazilian'], brasileiro: ['brazilian'], reportaje: ['report'], arrecife: ['reef'], mexico: ['mexico'], deus: ['god'], rio: ['river', 'rio'], ilha: ['island'], isla: ['island'],
};
for (const c of countries.values()) for (const n of c.names) for (const part of n.split(/\s+/)) (ENGLISH[plain(part)] ??= []).push(...c.names.map(plain), ...(c.code === 'US' ? ['us', 'usa', 'u.s.', 'united states'] : []));

for (const e of entries) if (!e.isCountry) (ENGLISH[plain(e.match)] ??= []).push(plain(e.place));

// Capitalised words that do not open a sentence.
export function namesIn(text) {
  const out = [];
  for (const m of text.matchAll(/(?<!\p{L})\p{Lu}[\p{L}'’]*(?:-\p{Lu}\p{L}+)*/gu)) {
    if (/(?:^|[.!?:;“"«‘'(¡¿…—–|-])\s*$/u.test(text.slice(0, m.index))) continue;
    out.push(m[0]);
  }
  return out;
}

/** Returns null when the translation is safe to show, otherwise the reason it is not. */
export function problemWith(original, english) {
  if (!english?.trim()) return 'empty';
  const [a, b] = [digits(original), digits(english)];
  if (a.join() !== b.join()) return `numbers changed (${a.join(' ') || 'none'} became ${b.join(' ') || 'none'})`;
  const out = ` ${plain(english)} `;
  for (const name of namesIn(original)) {
    const n = plain(name);
    if (!out.includes(n) && !ENGLISH[n]?.some((e) => new RegExp(`(?<![a-z])${e.replace(/\./g, '\\.')}`).test(out))) return `name lost ("${name}")`;
  }
  const ratio = english.length / original.length;
  if (original.length > 30 && (ratio < 0.5 || ratio > 1.8)) return 'length is off';
  if (/(\b\w{3,}\b)(?:\W+\1\b){2}/i.test(english)) return 'repeats itself';
  return null;
}

// "; vídeo" only tells the reader the publisher's page has a clip.
const tidy = (s) => s.replace(/;\s*v[ií]deo\s*$/i, '').replace(/\s*\|\s*[^|]{3,40}$/, '').trim();
export { sentences };

/** The default engine. Models load only when there is something new to translate. */
export function localEngine() {
  const loaded = new Map();
  return async (text, language, attempt) => {
    const model = MODELS[language]?.[attempt];
    if (!model) return null;
    if (!loaded.has(model.id)) loaded.set(model.id, loadMarian(model));
    return (await loaded.get(model.id))(text);
  };
}

/**
 * Adds story.translation = { title, excerpt, from, reviewed } to stories that need one.
 * `reviewed` is true only when every part was read and marked with `npm run review`, or corrected in `fixes`.
 * Until then the site shows the original headline, and the English only as a rough translation on the story page.
 * `cache` maps cacheKey -> { text, reviewed? } or { text: null, problem }. Each text is translated once, pass or fail.
 * `keep` holds the names of sources whose terms forbid translations: their stories stay as published.
 * `fixes` maps story ids to corrected translations written after reading them, or to null to show the original.
 */
export async function translateStories(stories, { cache = {}, fixes = {}, keep = new Set(), engine = localEngine(), log = () => {} } = {}) {
  const next = { ...cache };
  const one = async (text, language) => {
    const key = cacheKey(language, text);
    if (next[key]) return next[key].text;
    let problem = 'no model';
    for (let attempt = 0; attempt < 2; attempt++) {
      const english = await engine(text, language, attempt);
      if (english == null) break;
      problem = problemWith(text, english);
      if (!problem) { next[key] = { text: english }; return english; }
    }
    next[key] = { text: null, problem };
    log(`not translated: ${problem}: ${text.slice(0, 70)}`);
    return null;
  };
  // Sentences that failed are left out; the original summary is always on the story page.
  const summary = async (s, used) => {
    const parts = [];
    for (const p of sentences(s.excerpt)) {
      let english = await one(p, s.language);
      if (!english) continue;
      const key = cacheKey(s.language, p);
      parts.push(english);
      used.push(key);
    }
    return parts.join(' ');
  };
  const out = [];
  for (const s of stories) {
    if (!LANGUAGES[s.language]) { out.push(s); continue; }
    const { translation, ...rest } = s;
    if (keep.has(s.source)) { out.push(rest); continue; }
    try {
      const fix = fixes[s.id];
      const title = fix === null ? null : fix?.title ?? await one(tidy(s.title), s.language);
      if (!title) { out.push(rest); continue; }
      // What a correction covers has been read. Anything else counts only once it is marked as read.
      const used = fix?.title ? [] : [cacheKey(s.language, tidy(s.title))];
      const written = fix?.excerpt === undefined ? await summary(s, used) : wholeSentences(fix.excerpt, 400);
      // The English never says more than the original shows.
      const excerpt = sentences(written).slice(0, s.excerpt ? sentences(s.excerpt).length : 0).join(' ');
      const reviewed = used.every((k) => next[k].reviewed);
      out.push({ ...rest, translation: { title, excerpt, from: s.language, reviewed, ...(fix && { corrected: true }) } });
    } catch (e) { // the model could not be loaded: keep the original, try again next time
      log(`translation unavailable: ${e.message}`);
      out.push(s);
    }
  }
  return { stories: out, cache: next };
}

/** The cache keys behind one story's translation: its headline and each sentence of its summary. */
export const keysOf = (s) => [tidy(s.title), ...sentences(s.excerpt)].map((t) => cacheKey(s.language, t));

export const loadFixes = async () => JSON.parse(await readFile(new URL('./translation-fixes.json', import.meta.url), 'utf8'));
