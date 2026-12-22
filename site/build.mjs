// Builds the whole site into dist/. Run: npm run build
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import { RULES } from '../pipeline/filter.mjs';
import { buildOg } from './og.mjs';
import { cuttingPage, homePage, howPage, storyPage } from './templates.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..');
const read = async (file) => JSON.parse(await readFile(path.join(root, file), 'utf8'));

const RULE_TEXT = {
  fresh: 'Published in the last 14 days when it was picked.',
  'source-link': 'Links to the original article, and that page opened when we checked.',
  'not-duplicate': 'No other story has the same link or headline. The same event from several outlets becomes one story.',
  'no-bait': 'No “you won’t believe” and no shouting.',
  'no-advert': 'No sponsored posts, sales or appeals for money.',
  'no-roundup': 'One story, not a list, podcast or newsletter.',
  'no-harm': 'Not mainly about death, war, crime or abuse.',
  'good-outcome': 'The headline says that something went right.',
  concrete: 'It says who or where, and what happened. No opinion or plans in general.',
};

/** SITE_URL and REPO_URL: environment first, then site/config.json, then what GitHub Actions knows. */
export async function settings(env = process.env) {
  const file = await read('site/config.json');
  const clean = (u, slash) => {
    if (!u) return '';
    if (!/^https?:\/\//.test(u)) throw new Error(`Not a web address: ${u}`);
    return u.replace(/\/+$/, '') + slash;
  };
  return {
    url: clean(env.SITE_URL || file.SITE_URL, '/'),
    repo: clean(env.REPO_URL || file.REPO_URL || (env.GITHUB_REPOSITORY && `https://github.com/${env.GITHUB_REPOSITORY}`), ''),
  };
}

/** Channel order: today's seven, then everything else, newest first. */
export function channels(stories, ids) {
  const today = ids.map((id) => stories.find((s) => s.id === id)).filter(Boolean);
  const rest = stories.filter((s) => !today.includes(s)).sort((a, b) => b.published.localeCompare(a.published));
  return { today, all: [...today, ...rest] };
}

const FIELDS = ['id', 'slug', 'title', 'url', 'source', 'published', 'language', 'place', 'country', 'topic', 'captions'];
/** Only what the TV needs, so the page stays light. */
export const slim = (s) => ({
  ...Object.fromEntries(FIELDS.map((k) => [k, s[k]])),
  checks: s.checks.map(({ label, pass, reason }) => ({ label, pass, reason })),
  ...(s.translation && { translation: { title: s.translation.title } }),
  ...(s.alsoReportedBy && { alsoReportedBy: s.alsoReportedBy.map(({ source, url }) => ({ source, url })) }),
});

/** layout.json as simple boxes: the screen by its corner, the knob and button by their centres. */
export function scenes(layout) {
  const box = ({ screen, knob, txt, width, height }) => {
    const [x, y] = screen.topLeft, [x2, y2] = screen.bottomRight;
    const part = (p) => ({ x: p.center[0], y: p.center[1], ...p.image });
    return { ratio: `${width} / ${height}`, screen: { x, y, width: x2 - x, height: y2 - y }, knob: part(knob), txt: part(txt) };
  };
  return Object.fromEntries(['desktop', 'mobile-tall', 'og-base'].map((k) => [k, box(layout[k])]));
}
function layoutCss(sc) {
  const vars = ({ ratio, screen: s, knob: k, txt: t }) => {
    const pc = (o) => Object.entries(o).map(([n, v]) => `--${n}: ${+v.toFixed(3)}%`).join('; ');
    return `--ratio: ${ratio}; ${pc({ sx: s.x, sy: s.y, sw: s.width, sh: s.height, kx: k.x, ky: k.y, kw: k.width, kh: k.height, tx: t.x, ty: t.y, tw: t.width, th: t.height })}`;
  };
  // Between phone and desktop shapes the wide scene is enlarged and centred on the set.
  return `:root { ${vars(sc.desktop)}; --stage: 178vw; --stage-w: 178vw; --label: 0.0135; --shift: -38.4vw; --tt: 4.4cqw; }
@media (max-aspect-ratio: 17/25) { :root { ${vars(sc['mobile-tall'])}; --stage: 100%; --stage-w: 100vw; --label: 0.05; --shift: 0; --tt: 5.6cqw; } }
@media (min-aspect-ratio: 4/3) { :root { --stage-w: max(100vw, 177.8svh); } }`;
}

export async function build({ outDir = path.join(root, 'dist'), site, og = true } = {}) {
  site ??= await settings();
  const [data, rejected, today, rawLayout, sources] = await Promise.all(['data/stories.json', 'data/rejected.json', 'data/today.json', 'site/art/layout.json', 'pipeline/sources.json'].map(read));
  const layout = scenes(rawLayout);
  const { today: seven, all } = channels(data.stories, today.ids);
  if (!seven.length) throw new Error('No stories for today: run npm run refresh first');
  const homes = new Map((sources.sources ?? sources).map((s) => [s.name, s.homepage]));
  data.feeds = data.feeds.map((f) => ({ ...f, homepage: homes.get(f.name) }));

  await rm(outDir, { recursive: true, force: true });
  const put = async (file, text) => { const to = path.join(outDir, file); await mkdir(path.dirname(to), { recursive: true }); await writeFile(to, text); };

  // art, fonts, styles, script
  for (const f of ['desktop', 'mobile-tall', 'knob', 'txt-up', 'txt-down', 'kindness', 'nature', 'science', 'health', 'community', 'culture']) await cp(path.join(here, `art/${f}.webp`), path.join(outDir, `art/${f}.webp`), { recursive: true });
  for (const f of ['dynapuff.woff2', 'atkinson-next.woff2', 'vt323.woff2', 'DynaPuff-OFL.txt', 'AtkinsonHyperlegibleNext-OFL.txt', 'VT323-OFL.txt']) await cp(path.join(here, 'fonts', f), path.join(outDir, 'fonts', f), { recursive: true });
  await scenery(outDir);
  const still = await readFile(path.join(here, 'src/still.css'), 'utf8');
  await put('still.css', still);
  await put('styles.css', (await readFile(path.join(here, 'src/styles.css'), 'utf8')).replace('/*LAYOUT*/', () => layoutCss(layout)).replace('/*STILL*/', () => still));
  for (const f of ['app.js', 'screen.js']) await cp(path.join(here, 'src', f), path.join(outDir, f));

  // pages
  await put('stories.json', JSON.stringify(all.map(slim)));
  await put('index.html', homePage({ site, today: seven.map(slim), all, date: today.date }));
  const seen = new Set();
  for (const [i, story] of all.entries()) {
    const at = { site, story, channel: i + 1, prev: all.at(i - 1).slug, next: all[(i + 1) % all.length].slug };
    // Stories that were merged into this one keep their old address.
    for (const slug of [story.slug, ...(data.grouped ?? []).filter((g) => g.groupedInto === story.id).map((g) => g.slug)]) {
      if (seen.has(slug)) throw new Error(`Two stories share the address ${slug}`);
      seen.add(slug);
      await put(`s/${slug}/index.html`, storyPage({ ...at, path: `s/${slug}/` }));
    }
  }
  await put('cutting-room/index.html', cuttingPage({ site, rejected: rejected.rejected, rules: RULES, checkedAt: rejected.generatedAt }));
  await put('how/index.html', howPage({ site, data, rules: RULES, ruleText: RULE_TEXT }));
  await put('.nojekyll', '');
  const images = og ? await buildOg({ stories: all, layout, outDir: path.join(outDir, 'og'), cacheDir: path.join(root, '.cache/og') }) : null;
  return { stories: all.length, pages: seen.size + 3, images, site };
}

// Small pictures cut from the art: the wall and counter that continue past the phone scene, and the icon.
async function scenery(outDir) {
  const art = (f) => sharp(path.join(here, 'art', f));
  const to = (f) => path.join(outDir, f);
  // The top row of the phone scene, stretched upwards, so the light and shadow on the wall carry on.
  await art('mobile-tall.webp').extract({ left: 0, top: 0, width: 1200, height: 10 }).resize(600, 300, { fit: 'fill' }).blur(4).webp({ quality: 70 }).toFile(to('art/wall.webp'));
  await art('desktop.webp').extract({ left: 1524, top: 0, width: 876, height: 520 }).resize(1400).webp({ quality: 72 }).toFile(to('art/wallpaper.webp'));
  const plank = await art('desktop.webp').extract({ left: 400, top: 1254, width: 1200, height: 92 }).toBuffer();
  const flip = await sharp(plank).flip().toBuffer();
  await sharp({ create: { width: 1200, height: 184, channels: 3, background: '#cf7d45' } }).composite([{ input: plank, top: 0, left: 0 }, { input: flip, top: 92, left: 0 }]).webp({ quality: 72 }).toFile(to('art/wood.webp'));
  // The set itself, cut out as a rounded square with a lit screen.
  const box = { left: 560, top: 330, width: 1280, height: 830 }, size = 512;
  const L = scenes(await read('site/art/layout.json')).desktop;
  const at = (p) => Math.round((p / 100) * 2400), up = (p) => Math.round((p / 100) * 1350);
  const knob = await art('knob.webp').resize(at(L.knob.width)).toBuffer(), txt = await art('txt-up.webp').resize(at(L.txt.width)).toBuffer();
  const lit = Buffer.from(`<svg width="${at(L.screen.width)}" height="${up(L.screen.height)}"><rect width="100%" height="100%" rx="52" fill="#FFD166"/><circle cx="50%" cy="50%" r="130" fill="#E4572E"/></svg>`);
  const set = await art('desktop.webp').composite([
    { input: lit, left: at(L.screen.x), top: up(L.screen.y) },
    { input: knob, left: at(L.knob.x - L.knob.width / 2), top: up(L.knob.y) - Math.round(at(L.knob.width) / 2) },
    { input: txt, left: at(L.txt.x - L.txt.width / 2), top: up(L.txt.y) - Math.round(at(L.txt.width) / 2) },
  ]).png().toBuffer();
  const h = Math.round((size * box.height) / box.width);
  const mask = Buffer.from(`<svg width="${size}" height="${h}"><rect x="6" y="6" width="${size - 12}" height="${h - 12}" rx="84"/></svg>`);
  const cut = await sharp(await sharp(set).extract(box).resize(size, h).ensureAlpha().toBuffer()).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const square = await sharp({ create: { width: size, height: size, channels: 4, background: '#0000' } }).composite([{ input: cut, left: 0, top: Math.round((size - h) / 2) }]).png().toBuffer();
  await sharp(square).resize(64).png().toFile(to('favicon.png'));
  await sharp(square).resize(180).flatten({ background: '#A9D6E5' }).png().toFile(to('icon-180.png'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const started = Date.now();
  const done = await build();
  if (!done.site.url) console.warn('SITE_URL is not set: pages have no canonical link or share image tags.');
  if (!done.site.repo) console.warn('REPO_URL is not set: "Send in good news" and the source code link are left out.');
  console.log(`Built ${done.pages} pages for ${done.stories} stories, drew ${done.images.drawn} of ${done.images.total} share images, in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
