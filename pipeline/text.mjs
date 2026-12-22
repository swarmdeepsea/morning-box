// Whole sentences only. A summary is never shown with a sentence cut in half.
const ABBREVIATION = /(?:^|[\s(“"])(?:Dr|Mr|Mrs|Ms|St|Sr|Sra|Dra|Prof|Gen|Gov|Sen|Rev|Lt|Col|Mt|Ft|No|Nos|vs|etc|approx|Inc|Ltd|Co|Corp|Jr|Jan|Feb|Mar|Apr|Aug|Sept?|Oct|Nov|Dec|e\.g|i\.e|a\.m|p\.m|\p{Lu}|(?:\p{Lu}\.)+\p{Lu})\.$/u;
const END = /[.!?]["”’»)\]]*$/;

/** Splits running text into sentences. "Dr. Rao", "U.S. forests" and "$1.5 million" stay in one piece. */
export function sentences(text) {
  const out = [];
  let from = 0;
  for (const m of text.matchAll(/(?<=[.!?…]["”’»)\]]*)\s+(?=["“‘«¡¿(]?[\p{Lu}\d])/gu)) {
    const piece = text.slice(from, m.index);
    if (ABBREVIATION.test(piece)) continue;
    out.push(piece.trim());
    from = m.index + m[0].length;
  }
  out.push(text.slice(from).trim());
  return out.filter((s) => /\p{L}/u.test(s));
}

const pairs = (s) => (s.match(/[“«(]/g)?.length ?? 0) === (s.match(/[”»)]/g)?.length ?? 0) && (s.match(/"/g)?.length ?? 0) % 2 === 0;
/** A sentence the publisher finished: it ends properly, is not trailing off, and its quotes are closed. */
export const isWhole = (s) => END.test(s) && !/(?:…|\.\.\.)["”’»)\]]*$/.test(s) && pairs(s);

/** The first whole sentences that fit in `max` characters. Stops at the first one that does not. May be empty. */
export function wholeSentences(text, max) {
  const out = [];
  let open = ''; // a quotation can run over several sentences: keep them together
  for (const s of sentences(text)) {
    const next = open ? `${open} ${s}` : s;
    if (!pairs(next) && END.test(s) && !/(?:…|\.\.\.)$/.test(s)) { open = next; continue; }
    if (!isWhole(next) || [...out, next].join(' ').length > max) break;
    out.push(next);
    open = '';
  }
  return out.join(' ');
}

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
export const withoutEmails = (s) => s.replace(EMAIL, ' ').replace(/\s+/g, ' ').trim();

/** The author, when the feed names a person. Team names, logins and addresses are not shown. */
export function authorName(raw, source = '') {
  const inBrackets = /@/.test(raw) ? raw.match(/\(([^)]+)\)/)?.[1] ?? '' : raw;
  const name = withoutEmails(inBrackets).replace(/^by\s+/i, '').trim();
  if (!/^\p{Lu}[\p{L}.'’-]*(?:\s+[\p{L}.'’&,-]+){1,7}$/u.test(name) || name.length > 60) return null;
  if (/\b(?:team|staff|editor\w*|admin\w*|desk|redação|redacción|newsroom|contributors?|anonymous|network|news|foundation|mongabay)\b/i.test(name)) return null;
  return name.toLowerCase() === source.toLowerCase() ? null : name;
}
