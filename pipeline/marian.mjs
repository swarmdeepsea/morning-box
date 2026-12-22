// Runs an OPUS-MT model with the word pieces it was trained on.
//
// The ready-made JavaScript tokenizers for these models merge the English word pieces into the source side.
// The encoder never saw those, so names come out as nonsense ("Medina" became "modelling").
// Here the text is split with the model's own source.spm, and the merged list is used only to read the answer.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const CACHE = new URL('../.cache/models/', import.meta.url);

async function cached(name, url) {
  const file = new URL(name, CACHE);
  try { return await readFile(file); } catch { /* first run */ }
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  await mkdir(new URL('.', file), { recursive: true });
  await writeFile(file, data);
  return data;
}

// Minimal reader for a SentencePiece model: field 1 is a piece, holding its text (1) and score (2).
export function readPieces(buf) {
  const pieces = new Map();
  let i = 0;
  const varint = () => { let r = 0, s = 0, x; do { x = buf[i++]; r += (x & 127) * 2 ** s; s += 7; } while (x & 128); return r; };
  const skip = (wire) => { if (wire === 0) varint(); else if (wire === 1) i += 8; else if (wire === 5) i += 4; else { const n = varint(); i += n; } };
  while (i < buf.length) {
    const tag = varint();
    if (tag >> 3 !== 1 || (tag & 7) !== 2) { skip(tag & 7); continue; }
    const length = varint();
    const end = i + length;
    let text = '', score = 0;
    while (i < end) {
      const t = varint();
      if (t >> 3 === 1) { const n = varint(); text = buf.toString('utf8', i, i + n); i += n; }
      else if (t >> 3 === 2) { score = buf.readFloatLE(i); i += 4; }
      else skip(t & 7);
    }
    pieces.set(text, score);
  }
  return pieces;
}

export async function loadMarian({ id, revision, original }) {
  const { AutoModelForSeq2SeqLM, AutoTokenizer, MarianTokenizer, env } = await import('@huggingface/transformers');
  env.cacheDir = CACHE.pathname;
  const hub = (repo, rev, file) => `https://huggingface.co/${repo}/resolve/${rev}/${file}`;
  const [model, reader, spm, json, config] = await Promise.all([
    AutoModelForSeq2SeqLM.from_pretrained(id, { dtype: 'q8', revision }),
    AutoTokenizer.from_pretrained(id, { revision }),
    cached(`${original}/source.spm`, hub(original, 'main', 'source.spm')),
    cached(`${id}/writer-tokenizer.json`, hub(id, revision, 'tokenizer.json')),
    cached(`${id}/writer-config.json`, hub(id, revision, 'tokenizer_config.json')),
  ]);
  const source = readPieces(spm);
  const own = JSON.parse(json);
  // Same positions, because positions are the token ids. Pieces the encoder never saw become unmatchable.
  own.model.vocab = own.model.vocab.map(([piece, score], i) =>
    (/^<.*>$/.test(piece) ? [piece, score] : source.has(piece) ? [piece, source.get(piece)] : [`\uE000${i}`, -1000]));
  const writer = new MarianTokenizer(own, JSON.parse(config));
  return async (text) => {
    const out = await model.generate({ ...writer(text), max_new_tokens: 200 });
    return reader.decode(out[0], { skip_special_tokens: true }).trim();
  };
}
