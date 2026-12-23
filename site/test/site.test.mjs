import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build, channels, settings } from '../build.mjs';
import { fitText, widthOf, wrap } from '../og.mjs';
import { esc, languageNote, pictureHtml, textHtml, titleOf } from '../src/screen.js';
import { homePage, storyPage } from '../templates.mjs';
import { fill } from '../readme.mjs';
import { shouldPublish, versionOf } from '../version.mjs';

const read = async (f) => JSON.parse(await readFile(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
const site = { url: 'https://example.org/morning-box/', repo: 'https://github.com/example/morning-box' };
const data = await read('stories.json');
let dir;
before(async () => { dir = await mkdtemp(path.join(os.tmpdir(), 'morning-box-')); await build({ outDir: dir, site, og: false }); });
after(() => rm(dir, { recursive: true, force: true }));
const page = (f) => readFile(path.join(dir, f), 'utf8');
const exists = (f) => access(path.join(dir, f)).then(() => true, () => false);

test('slugs: every story has its own safe address and page', async () => {
  const slugs = [...data.stories, ...data.grouped].map((s) => s.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const slug of slugs) {
    assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(await exists(`s/${slug}/index.html`), slug);
  }
});

test('slugs: a merged story keeps its old address and shows the lead story', async () => {
  for (const g of data.grouped) {
    const lead = data.stories.find((s) => s.id === g.groupedInto), html = await page(`s/${g.slug}/index.html`);
    assert.ok(html.includes(`<link rel="canonical" href="${site.url}s/${lead.slug}/">`));
    assert.ok(html.includes(esc(g.url)), 'links to the merged outlet');
  }
});

test('story pages read without JavaScript and link to the source', async () => {
  for (const s of data.stories) {
    const html = (await page(`s/${s.slug}/index.html`)).replace(/<script[\s\S]*?<\/script>/g, '');
    const main = html.slice(html.indexOf('<main'));
    assert.ok(main.includes(esc(s.title)), `original title: ${s.title}`);
    assert.ok(main.includes(`href="${esc(s.url)}"`));
    if (s.translation?.reviewed) assert.ok(main.includes(`${languageNote(s)}</p>`) && main.includes(esc(s.translation.title)));
    assert.ok(html.includes(`<meta property="og:image" content="${site.url}og/${s.slug}.jpg">`));
  }
});

test('all links inside the site are relative and lead to a real file', async () => {
  const files = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith('.html'));
  assert.equal(files.length, data.stories.length + data.grouped.length + 3);
  const missing = new Set();
  for (const f of files) {
    const html = await page(f);
    for (const [, url] of html.matchAll(/(?:href|src|srcset)="([^"]*)"/g)) {
      if (/^(https?:|#)/.test(url)) continue;
      assert.ok(!url.startsWith('/'), `${f}: ${url} would break under a subpath`);
      const to = path.join(path.dirname(f), url.split('#')[0]);
      if (!(await exists(url.split('#')[0].endsWith('/') || url.startsWith('#') ? path.join(to, 'index.html') : to))) missing.add(`${f}: ${url}`);
    }
  }
  assert.deepEqual([...missing], []);
});

test('nothing is loaded from another site', async () => {
  for (const f of ['index.html', 'how/index.html', 'cutting-room/index.html', `s/${data.stories[0].slug}/index.html`]) {
    const html = await page(f);
    assert.doesNotMatch(html, /<(script|img|source|iframe|video)[^>]+(src|srcset)="https?:/);
    assert.doesNotMatch(html, /<link[^>]+rel="(stylesheet|preload|icon)"[^>]+href="https?:/);
  }
  assert.doesNotMatch(await page('styles.css'), /url\(["']?https?:/);
  assert.doesNotMatch((await page('app.js')) + (await page('screen.js')), /https?:\/\/|document\.cookie/);
});

test('channel order: today first, then every other story once', async () => {
  const today = await read('today.json'), { today: seven, all } = channels(data.stories, today.ids);
  assert.equal(seven.length, 7);
  assert.deepEqual(all.slice(0, 7).map((s) => s.id), today.ids);
  assert.equal(new Set(all.map((s) => s.id)).size, data.stories.length);
});

test('cutting-room floor leaves out items that were only too old', async () => {
  const { rejected } = await read('rejected.json'), html = await page('cutting-room/index.html');
  const old = rejected.filter((r) => r.reasons.every((x) => x.rule === 'fresh'));
  assert.equal((html.match(/class="cut"/g) ?? []).length, rejected.length - old.length);
});

test('settings: environment first, then what GitHub knows, and nothing invented', async () => {
  assert.deepEqual(await settings({ SITE_URL: 'https://a.b/c', REPO_URL: 'https://github.com/x/y/' }), { url: 'https://a.b/c/', repo: 'https://github.com/x/y' });
  assert.deepEqual(await settings({ GITHUB_REPOSITORY: 'x/y' }), { url: 'https://swarmdeepsea.github.io/morning-box/', repo: 'https://github.com/swarmdeepsea/morning-box' });
  await assert.rejects(settings({ SITE_URL: 'javascript:alert(1)' }));
});

test('publishing: every page has absolute share tags, a canonical link and the source code link', async () => {
  const pub = await mkdtemp(path.join(os.tmpdir(), 'morning-box-pub-')), live = await settings({});
  try {
    await build({ outDir: pub, site: live, og: false });
    const files = (await readdir(pub, { recursive: true })).filter((f) => f.endsWith('.html'));
    for (const f of files) {
      const html = await readFile(path.join(pub, f), 'utf8');
      assert.match(html, /<meta property="og:image" content="https:\/\/swarmdeepsea\.github\.io\/morning-box\/og\/[^"]+\.jpg">/, f);
      assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, f);
      assert.match(html, /<link rel="canonical" href="https:\/\/swarmdeepsea\.github\.io\/morning-box\/[^"]*">/, f);
      assert.ok(html.includes('<a href="https://github.com/swarmdeepsea/morning-box">Source code</a>'), f);
    }
  } finally { await rm(pub, { recursive: true, force: true }); }
});

test('the publisher is always named on the TV, and nobody is called the original source', async () => {
  for (const s of data.stories) {
    assert.ok(pictureHtml(s, 1, '').includes(`<span class="foot-source">${esc(s.source)}</span>`));
    assert.ok(textHtml(s, 1).includes(`Read it at ${esc(s.source)}`));
    if (s.author) assert.ok(textHtml(s, 1).includes(esc(s.author)));
  }
  for (const f of ['index.html', 'how/index.html', `s/${data.stories[0].slug}/index.html`]) assert.doesNotMatch(await page(f), /original (source|article)/i);
  const how = await page('how/index.html');
  assert.ok(how.includes('About and corrections') && how.includes('template=corrections.yml'));
});

test('no email address from a feed is published', async () => {
  for (const f of ['index.html', 'stories.json', 'cutting-room/index.html', 'how/index.html']) assert.doesNotMatch(await page(f), /[\w.+-]+@[\w-]+\.\w+/, f);
});

test('text from feeds is escaped', () => {
  const s = { ...data.stories[0], captions: ['<img src=x onerror=alert(1)>', 'b'], source: '"><script>' };
  assert.doesNotMatch(pictureHtml(s, 1, ''), /<img src=x|<script>/);
});

test('share images: every headline fits its screen', () => {
  const box = { width: 540, height: 279, max: 54, notch: { width: 124, height: 96 } };
  for (const s of data.stories) {
    const { size, lines, lead } = fitText(titleOf(s), box);
    assert.ok(size > 20 && lines.length * size * lead <= box.height, s.title);
    assert.ok(lines.every((l) => widthOf(l, size) <= box.width), s.title);
  }
  assert.deepEqual(wrap('São Paulo amanhece', 10, () => 60), ['São Paulo', 'amanhece']);
});

test('labels: corrected, reviewed and unreviewed translations each say what they are', () => {
  const s = data.stories.find((x) => x.language === 'pt' && x.translation), as = (t) => ({ ...s, translation: { title: 'English title', excerpt: 'English text.', from: 'pt', ...t } });
  assert.equal(languageNote(as({ reviewed: true, corrected: true })), 'Machine translation from Portuguese, corrected');
  assert.equal(languageNote(as({ reviewed: true })), 'Machine translation from Portuguese');
  assert.equal(languageNote(as({ reviewed: false })), 'In Portuguese');
  assert.equal(languageNote({ ...s, translation: undefined }), 'In Portuguese');
  assert.equal(titleOf(as({ reviewed: true })), 'English title');
  assert.equal(titleOf(as({ reviewed: false })), s.title);
});

test('an unreviewed translation is only on its story page, marked as rough', () => {
  const s = data.stories.find((x) => x.language === 'pt' && x.translation);
  const raw = { ...s, translation: { title: 'Unread English title', excerpt: 'Unread English text.', from: 'pt', reviewed: false }, captions: [s.title, s.excerpt] };
  const home = homePage({ site, today: [raw], all: [raw], date: '2026-12-22' });
  assert.ok(!home.includes('Unread English'), 'not even in the page data');
  assert.ok(home.includes('In Portuguese') && home.includes(esc(s.title)));
  assert.ok(!(pictureHtml(raw, 1, '') + textHtml(raw, 1)).includes('Unread English'));
  const html = storyPage({ site, story: raw, channel: 1, prev: 'a', next: 'b', path: 's/x/' });
  assert.ok(html.slice(0, html.indexOf('</head>')).includes(esc(s.title)) && !html.slice(0, html.indexOf('Rough machine translation')).includes('Unread English'));
  assert.match(html, /Rough machine translation<\/h2><p><b>Unread English title/);
});

test('README: links come from the settings, counts from the data', async () => {
  const text = await readFile(new URL('../../README.md', import.meta.url), 'utf8'), rejected = await read('rejected.json');
  const out = fill(text, { site, data, rejected });
  assert.ok(out.includes(`<${site.url}>`) && out.includes(`<${site.repo}>`) && out.includes(`**${data.stories.length} stories**`));
  assert.ok(fill(text, { site: { url: '', repo: '' }, data, rejected }).includes('not published yet'));
});

test('scheduled runs publish only when the live site is out of date', async () => {
  const today = await read('today.json'), version = await versionOf(data, today);
  assert.equal(version, JSON.parse(await page('version.json')).version);
  assert.equal(await versionOf({ ...data, generatedAt: 'other', feeds: [] }, today), version, 'times and feeds do not count');
  assert.notEqual(await versionOf(data, { ...today, date: '2027-01-01' }), version, 'a new day does');
  const ask = (event, reply) => shouldPublish({ event, url: 'https://a.b/', version, fetchImpl: async () => reply }).then((r) => r.publish);
  const says = (v) => new Response(JSON.stringify({ version: v }));
  assert.equal(await ask('schedule', says(version)), false);
  assert.equal(await ask('schedule', says('older')), true);
  assert.equal(await ask('schedule', new Response('', { status: 404 })), true);
  assert.equal(await ask('push', says(version)), true);
  assert.equal(await ask('workflow_dispatch', says(version)), true);
});

test('the publish check runs as a script and hands its answer to the workflow', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'publish-')), out = path.join(dir, 'out');
  await writeFile(out, '');
  const run = spawnSync(process.execPath, [new URL('../version.mjs', import.meta.url).pathname], { env: { ...process.env, GITHUB_EVENT_NAME: 'push', GITHUB_OUTPUT: out }, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(await readFile(out, 'utf8'), 'publish=true\n');
});
