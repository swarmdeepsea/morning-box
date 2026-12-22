// Share images, 1200x630. Text is drawn by resvg with our own font files, then laid over the clay art by sharp.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, rm, copyFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { esc, titleOf, placeOf, languageNote, TOPICS } from './src/screen.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const VERSION = 5; // raise when the design changes, so every image is drawn again
const W = 1200, H = 630;
const INK = '#1E1B18', CREAM = '#FFF3DC';
const LIT = { kindness: '#FFD166', nature: '#A9D6E5', science: '#FFE3A0', health: '#FFF3DC', community: '#9CC48F', culture: '#E8B78D' };
const FONTS = ['DynaPuff-600', 'Atkinson-600'].map((f) => path.join(here, 'fonts/og', `${f}.ttf`));
const HEAD = 'font-family="DynaPuff" font-weight="600"', TEXT = 'font-family="Atkinson Hyperlegible Next" font-weight="600"';
const widths = JSON.parse(await readFile(path.join(here, 'fonts/og/widths.json'), 'utf8'));

export const widthOf = (text, size, font = 'DynaPuff-600') => [...text].reduce((sum, c) => sum + (widths[font][c] ?? 0.6), 0) * size;

/** Breaks text into lines. `room(i)` is the width allowed for line i. */
export function wrap(text, size, room, font) {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const line = lines.at(-1), next = line ? `${line} ${word}` : word;
    if (line && widthOf(next, size, font) > room(lines.length - 1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}
export function fitText(text, { width, height, max, min = 20, lead = 1.14, notch = { width: 0, height: 0 } }) {
  for (let size = max; ; size -= 1) {
    const room = (i) => (i * size * lead < notch.height ? width - notch.width : width);
    const lines = wrap(text, size, room);
    if (size <= min || (lines.length * size * lead <= height && lines.every((l, i) => widthOf(l, size) <= room(i)))) return { size, lines, lead };
  }
}
const cut = (text, size, width) => {
  if (widthOf(text, size, 'Atkinson-600') <= width) return text;
  while (widthOf(`${text}…`, size, 'Atkinson-600') > width) text = text.slice(0, -1);
  return `${text.trimEnd()}…`;
};
const draw = (body) => new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body}</svg>`, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Atkinson Hyperlegible Next' } }).render().asPng();
const jpeg = (base, layers) => sharp(base).composite(layers).jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();

// A close-up of the set, cut once from the desktop art with the knob and button put on.
async function closeUp(layout) {
  const { width, height } = await sharp(path.join(here, 'art/desktop.webp')).metadata();
  const crop = { left: 545, top: 392, width: 1400, height: 735 }, k = W / crop.width;
  const L = layout.desktop;
  const part = async (file, box) => {
    const w = Math.round((box.width / 100) * width), h = Math.round((box.height / 100) * height);
    return { input: await sharp(path.join(here, 'art', file)).resize(w, h).toBuffer(), left: Math.round((box.x / 100) * width - w / 2), top: Math.round((box.y / 100) * height - h / 2) };
  };
  const full = await sharp(path.join(here, 'art/desktop.webp')).composite([await part('knob.webp', L.knob), await part('txt-up.webp', L.txt)]).png().toBuffer();
  const base = await sharp(full).extract(crop).resize(W, H).png().toBuffer();
  const s = L.screen;
  const px = { x: ((s.x / 100) * width - crop.left) * k, y: ((s.y / 100) * height - crop.top) * k, w: (s.width / 100) * width * k, h: (s.height / 100) * height * k };
  const label = txtLabel(((L.txt.x / 100) * width - crop.left) * k, ((L.txt.y / 100) * height - crop.top) * k, (L.txt.width / 100) * width * k);
  return { base, px, label };
}
// The word on the green button, at the same share of the button as on the site.
const txtLabel = (x, y, buttonWidth) => { const size = buttonWidth * 0.206; return `<text x="${x}" y="${y + size * 0.36}" text-anchor="middle" letter-spacing="${size * 0.05}" ${HEAD} font-size="${size}" fill="#FFFAF0">TXT</text>`; };
const glass = (box, fill, r) => { const [x, y, w, h] = [box.x - 4, box.y - 4, box.w + 8, box.h + 8]; return `<defs><radialGradient id="g" cx=".4" cy=".3" r="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity=".17"/></radialGradient></defs>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#g)"/>`; };

async function storyImage(s, { base, px, label }) {
  const { x, y, w, h } = px, pad = 34, left = x + pad, width = w - pad * 2, prop = 118;
  const top = y + 82, room = h - 82 - 96;
  const { size, lines, lead } = fitText(titleOf(s), { width, height: room, max: 54, notch: { width: prop + 6, height: prop - 22 } });
  // With a translation label there are three facts for two lines: place and source share the first.
  const place = placeOf(s) || TOPICS[s.topic], note = languageNote(s);
  const [upper, lower] = note ? [`${place} · ${s.source}`, note] : [place, s.source];
  const text = lines.map((l, i) => `<text x="${left}" y="${top + size * (0.86 + i * lead)}" ${HEAD} font-size="${size}">${esc(l)}</text>`).join('');
  const svg = `${glass(px, LIT[s.topic], 40)}<g fill="${INK}">
<text x="${left}" y="${y + 52}" ${HEAD} font-size="27">Morning Box</text><text x="${x + w - pad}" y="${y + 51}" text-anchor="end" ${TEXT} font-size="20">poidh #1627</text>
${text}
<text x="${left}" y="${y + h - 55}" ${TEXT} font-size="25">${esc(cut(upper, 25, width))}</text>
<text x="${left}" y="${y + h - 26}" ${TEXT} font-size="21">${esc(cut(lower, 21, width))}</text></g>${label}`;
  const art = await sharp(path.join(here, `art/${s.topic}.webp`)).resize(prop, prop).toBuffer();
  return jpeg(base, [{ input: draw(svg), left: 0, top: 0 }, { input: art, left: Math.round(x + w - pad - prop + 10), top: Math.round(top - 16) }]);
}

async function homeImage(layout) {
  const { screen: s, txt: b } = layout['og-base'];
  const px = { x: (s.x / 100) * W, y: (s.y / 100) * H, w: (s.width / 100) * W, h: (s.height / 100) * H };
  const cx = px.x + px.w / 2, cy = px.y + 62, tx = 740;
  const line = (t, y, size, font) => `<text x="${tx}" y="${y}" ${font} font-size="${size}">${t}</text>`;
  const svg = `${glass(px, '#FFD166', 24)}<circle cx="${cx}" cy="${cy}" r="38" fill="#E4572E" opacity=".2"/><circle cx="${cx}" cy="${cy}" r="25" fill="#E4572E"/>
<g fill="${INK}"><g text-anchor="middle" ${HEAD} font-size="56"><text x="${cx}" y="${px.y + 158}">Good news</text><text x="${cx}" y="${px.y + 218}">is on.</text></g>${line('Morning', 142, 108, HEAD)}${line('Box', 242, 108, HEAD)}${line('Only good things.', 302, 35, TEXT)}${line('Real stories, linked', 345, 35, TEXT)}${line('to the source.', 388, 35, TEXT)}${line('poidh bounty #1627', 440, 26, TEXT)}</g>${txtLabel((b.x / 100) * W, (b.y / 100) * H, (b.width / 100) * W)}`;
  return jpeg(path.join(here, 'art/og-base.png'), [{ input: draw(svg), left: 0, top: 0 }]);
}

/** Draws only the images that are not in the cache yet. Returns how many were drawn. */
export async function buildOg({ stories, layout, outDir, cacheDir }) {
  await mkdir(cacheDir, { recursive: true });
  await mkdir(outDir, { recursive: true });
  const hash = (x) => createHash('sha256').update(JSON.stringify([VERSION, x])).digest('hex').slice(0, 20);
  const jobs = [
    { name: 'home', key: hash('home'), make: () => homeImage(layout) },
    ...stories.map((s) => ({ name: s.slug, key: hash([titleOf(s), placeOf(s), s.source, s.topic, languageNote(s)]), make: async () => storyImage(s, await (scene ??= closeUp(layout))) })),
  ];
  let scene, drawn = 0;
  const work = [...jobs];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job; (job = work.shift());) {
      const cached = path.join(cacheDir, `${job.key}.jpg`);
      try { await access(cached); } catch { await writeFile(cached, await job.make()); drawn++; }
      await copyFile(cached, path.join(outDir, `${job.name}.jpg`));
    }
  }));
  const keep = new Set(jobs.map((j) => `${j.key}.jpg`));
  for (const f of await readdir(cacheDir)) if (!keep.has(f)) await rm(path.join(cacheDir, f));
  return { drawn, total: jobs.length };
}
