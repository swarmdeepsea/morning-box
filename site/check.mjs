// Opens the built site in a real browser under a subpath and tries everything a visitor can do.
// Run: npm run check (Chromium), npm run check:webkit (the engine of Safari)
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';
import { serve } from './serve.mjs';

const { server, url } = await serve();
const stories = JSON.parse(await readFile(new URL('../dist/stories.json', import.meta.url), 'utf8'));
const isWebkit = process.argv.includes('webkit');
const browser = await (isWebkit ? webkit : chromium).launch();
const results = [];
const ok = (name, pass, detail = '') => results.push({ name, pass: !!pass, detail });
const longest = [...stories].sort((a, b) => (b.translation?.title ?? b.title).length - (a.translation?.title ?? a.title).length).slice(0, 5);
const SIZES = [[1440, 900], [390, 844], [360, 740]];

async function open([width, height], options = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 800, ...(!isWebkit && { permissions: ['clipboard-read', 'clipboard-write'] }), ...options });
  const page = await ctx.newPage(), bad = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('requestfailed', (r) => !/ERR_ABORTED|cancell?ed/i.test(r.failure()?.errorText ?? '') && bad.push(`failed ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`));
  page.on('request', (r) => !r.url().startsWith(url) && !r.url().startsWith('data:') && bad.push(`outside request ${r.url()}`));
  return { ctx, page, bad };
}
/** Does every visible piece of text sit inside the TV screen? */
const spills = (page) => page.evaluate(() => {
  const box = document.querySelector('.screen').getBoundingClientRect(), out = [];
  const face = document.querySelector('.text-on') ? '.text' : '.tube';
  for (const el of document.querySelectorAll(`${face} :is(.osd, .osd-place, .caption span, .foot-note, .foot-source, .ending p, .ending .do, .keep, .tt-head, .tt-body, .tt-keys button)`)) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const r = document.createRange(); r.selectNodeContents(el);
    const t = el.matches('.tt-body, .osd-place, .foot-note, .foot-source') ? el.getBoundingClientRect() : r.getBoundingClientRect();
    const cap = el.closest('.captions')?.getBoundingClientRect() ?? box;
    if (el.matches('.foot-note, .foot-source') && el.scrollWidth > el.clientWidth + 1) out.push(`cut off: ${el.textContent}`);
    if (t.width && (t.left < box.left + 2 || t.right > box.right - 2 || t.top < cap.top - 3 || t.bottom > cap.bottom + 3)) out.push(`${el.className || el.tagName} ${el.textContent.slice(0, 40)}`);
  }
  return out;
});
const channel = (page) => page.locator('.osd-ch').innerText();
const caption = (page) => page.evaluate(() => [...document.querySelectorAll('.caption')].findIndex((c) => c.classList.contains('on')));

async function home(size) {
  const at = size.join('x'), { ctx, page, bad } = await open(size);
  await page.goto(url, { waitUntil: 'networkidle' });
  const first = stories[0];
  ok(`${at} on at first paint with a real story`, (await page.locator('.headline span').innerText()) === first.captions[0]);
  ok(`${at} no sideways scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const cue = await page.locator('a:text("See TV Guide"):visible').first().boundingBox();
  ok(`${at} guide cue in the first screen`, cue && cue.y + cue.height <= size[1]);
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a.btn, .tt-link a, .row a, .good a, .footer a')].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => [e.textContent.trim().slice(0, 20) || e.className, e.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5 || r.width < 43.5).map(([n, r]) => `${n} ${r.width | 0}x${r.height | 0}`));
  ok(`${at} touch targets at least 44 px`, !small.length, small.join('; '));
  await page.waitForTimeout(3700);
  ok(`${at} captions move on by themselves`, (await caption(page)) === 1);

  await page.locator('.knob').click();
  ok(`${at} knob click changes channel`, (await channel(page)) === 'CH 02');
  ok(`${at} knob turned`, /rotate\(30deg\)/.test(await page.locator('.knob img').getAttribute('style')));
  await page.locator('.knob').hover();
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(100);
  ok(`${at} wheel on the knob`, (await channel(page)) === 'CH 03' && (await page.evaluate(() => scrollY)) === 0);
  await page.keyboard.press('ArrowLeft');
  ok(`${at} arrow keys`, (await channel(page)) === 'CH 02');
  const s = await page.locator('.screen').boundingBox(), y = s.y + s.height / 2;
  if (size[0] < 800 && !isWebkit) { // a real touch swipe, through the browser's own touch handling
    const cdp = await ctx.newCDPSession(page), point = (x) => [{ x, y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(s.x + s.width * 0.8) });
    for (const k of [0.6, 0.4, 0.2]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(s.x + s.width * k) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else { await page.mouse.move(s.x + s.width * 0.8, y); await page.mouse.down(); await page.mouse.move(s.x + s.width * 0.2, y, { steps: 4 }); await page.mouse.up(); }
  await page.waitForTimeout(60);
  ok(`${at} swipe`, (await channel(page)) === 'CH 03', await channel(page));

  await page.locator('.txt').click();
  await page.waitForTimeout(750);
  ok(`${at} TXT button opens the text page`, (await page.locator('[data-page=source]').isVisible()) && (await page.locator('.tt-link a').getAttribute('href')) === stories[2].url);
  ok(`${at} TXT text inside the screen`, !(await spills(page)).length, (await spills(page)).join('; '));
  await page.locator('[data-tt=checks]').click();
  let listed = 0;
  for (let i = 0, n = await sheetCount(page); i < n; i++) { listed += await page.locator('.tt-checks li:visible').count(); await page.locator('[data-tt=checks]').click(); }
  ok(`${at} TXT lists every check`, listed === stories[2].checks.length, `${listed}`);
  const keys = await page.locator('.tt-keys').boundingBox();
  ok(`${at} TXT page fits the window`, keys.x >= 0 && keys.x + keys.width <= size[0] && keys.y + keys.height <= size[1]);
  await page.keyboard.press('t');
  ok(`${at} T key closes it`, (await page.locator('.txt').getAttribute('aria-pressed')) === 'false');
  await page.locator('.pause').click();
  const held = await caption(page);
  await page.waitForTimeout(3900);
  ok(`${at} pause holds the caption`, (await caption(page)) === held && (await page.locator('.pause').innerText()) === 'Play');
  await page.locator('.pause').click();
  await page.waitForTimeout(3900);
  ok(`${at} play carries on`, (await caption(page)) === held + 1);

  // Shortcuts keep out of the way of other controls.
  const before = await channel(page);
  for (const sel of ['.next', '.pill', '.row a']) { await page.locator(sel).first().focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('t'); }
  await page.evaluate(() => { const i = document.createElement('input'); i.id = 'probe'; document.body.append(i); i.focus(); });
  await page.keyboard.type('t t');
  await page.keyboard.press('ArrowLeft');
  ok(`${at} shortcuts are quiet on other controls and while typing`, (await channel(page)) === before && (await page.locator('.txt').getAttribute('aria-pressed')) === 'false' && (await page.locator('#probe').inputValue()) === 't t');
  await page.evaluate(() => { document.querySelector('#probe').remove(); document.activeElement.blur(); scrollTo(0, 0); });

  await page.locator('.tv .save').click();
  const keptTitle = await page.locator('.headline span').textContent();
  await page.locator('.saved-only').click();
  ok(`${at} save and the Saved filter`, (await page.locator('.row:visible').count()) === 1 && (await page.locator('.row:visible .row-title').innerText()) === keptTitle);
  await page.reload({ waitUntil: 'networkidle' });
  ok(`${at} saved stories are remembered`, (await page.locator('.saved-only').innerText()) === 'Saved (1)');
  await page.locator('.saved-only').click();
  await page.evaluate(() => { document.querySelector('.guide-reset').click(); localStorage.removeItem('morning-box:saved'); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.saved-only').click();
  ok(`${at} Saved explains itself when empty`, /Nothing saved yet/.test(await page.locator('.guide-none p').innerText()));
  await page.evaluate(() => { document.querySelector('.guide-reset').click(); scrollTo(0, 0); });
  if (size[0] < 700) {
    const edge = () => page.locator('.filters div').first().getAttribute('class');
    const start = await edge();
    await page.evaluate(() => { const r = document.querySelector('.filters div'); r.scrollLeft = r.scrollWidth; });
    await page.waitForTimeout(150);
    ok(`${at} filter row fades where there is more`, /more-right/.test(start) && !/more-right/.test(await edge()) && /more-left/.test(await edge()));
  }
  await page.locator('.sound').click();
  ok(`${at} sound switches on`, (await page.locator('.sound').getAttribute('aria-pressed')) === 'true');

  for (let i = 0; i < 12 && !(await page.locator('.ending').isVisible()); i++) { await page.locator('.next').click(); await page.waitForTimeout(40); }
  await page.waitForTimeout(500);
  ok(`${at} ending after seven`, (await page.locator('.ending').isVisible()) && (await page.locator('.count-text').innerText()) === '7 of 7 watched', await page.locator('.count-text').innerText());
  const lastTopic = stories.slice(0, 7).map((s) => s.topic);
  ok(`${at} ending offers something to do`, (await page.locator('.do:visible').count()) === 1 && lastTopic.includes(await page.locator('.do:visible').getAttribute('data-topic')));
  ok(`${at} ending inside the screen`, !(await spills(page)).length);
  await page.reload({ waitUntil: 'networkidle' });
  ok(`${at} count is remembered`, (await page.locator('.count-text').innerText()) === '7 of 7 watched');
  for (let i = 0; i < 12 && !(await page.locator('.ending').isVisible()); i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(30); }
  await page.locator('.keep').click();
  await page.waitForTimeout(500);
  ok(`${at} keep watching goes to channel 8`, (await channel(page)) === 'CH 08', await channel(page));

  // Every channel after that, checking that no text leaves the screen.
  const out = [];
  for (let i = 7; i < stories.length; i++) {
    for (let c = 0; c < stories[i].captions.length; c++) {
      const bits = await spills(page);
      if (bits.length) out.push(`CH ${i + 1}.${c}: ${bits}`);
      if (c < stories[i].captions.length - 1) await page.evaluate(() => { const t = document.querySelector('.touch'), o = { clientX: 5, clientY: 5, bubbles: true }; t.dispatchEvent(new PointerEvent('pointerdown', o)); t.dispatchEvent(new PointerEvent('pointerup', o)); document.getAnimations().forEach((a) => a.finish?.()); });
    }
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => document.getAnimations().forEach((a) => a.finish?.()));
  }
  ok(`${at} text stays inside on all ${stories.length - 7} later channels`, !out.length, out.slice(0, 4).join(' | '));

  const at0 = await channel(page);
  await page.locator('.surprise').click();
  await page.waitForTimeout(500);
  ok(`${at} surprise me goes to another channel`, (await channel(page)) !== at0 && !(await spills(page)).length);

  await page.locator('[data-filter=topic][data-value=science]').click();
  await page.locator('[data-filter=region][data-value=Africa]').click();
  const shown = await page.evaluate(() => [...document.querySelectorAll('.row:not([hidden])')].map((r) => `${r.dataset.topic}/${r.dataset.region}`));
  ok(`${at} filters`, shown.every((x) => x === 'science/Africa') && (shown.length > 0 || (await page.locator('.guide-none').isVisible())), `${shown.length} rows`);
  await page.evaluate(() => document.querySelector('.guide-reset').click());
  await page.locator('.more').click();
  ok(`${at} show all`, (await page.locator('.row:visible').count()) === stories.length);
  ok(`${at} still no sideways scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  ok(`${at} no errors or failed requests`, !bad.length, bad.join('; '));
  await ctx.close();
}

async function storyPages(size) {
  const at = size.join('x'), { ctx, page, bad } = await open(size), out = [];
  for (const s of longest) {
    await page.goto(`${url}s/${s.slug}/`, { waitUntil: 'networkidle' });
    out.push(...(await spills(page)));
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) out.push(`sideways ${s.slug}`);
    await page.keyboard.press('t');
    await page.waitForTimeout(700);
    const [link, body] = await page.evaluate(() => ['.tt-link a', '.tt-body'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.top, r.bottom]; }));
    if (link[0] < body[0] - 1 || link[1] > body[1] + 1 || link[1] > size[1]) out.push(`source link needs scrolling ${s.slug}`);
    await page.keyboard.press('Escape');
  }
  ok(`${at} five longest titles stay inside, source link in view on TXT`, !out.length, out.join('; '));
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
  await page.locator('.share').click();
  if (isWebkit) await page.waitForTimeout(300);
  await page.waitForFunction(() => document.querySelector('.share-said').textContent, null, { timeout: 3000 }).catch(() => {});
  ok(`${at} share copies the link`, (await page.locator('.share-said').innerText()) === 'Link copied' && (isWebkit || (await page.evaluate(() => navigator.clipboard.readText())).includes('/s/')), await page.locator('.share-said').innerText());
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: async (d) => { window.shared = d; }, configurable: true }); });
  await page.locator('.share').click();
  ok(`${at} share uses the phone's share sheet`, await page.evaluate(() => !!window.shared?.url && !!window.shared.title));
  ok(`${at} story page offers something to do`, await page.locator('.do-good a').isVisible());
  const before = page.url();
  await page.locator('.knob').click();
  await page.waitForURL((u) => String(u) !== before);
  ok(`${at} story knob opens the next story`, page.url().includes('/s/'));
  const here = page.url();
  await page.locator('.surprise').click();
  await page.waitForURL((u) => String(u) !== here);
  ok(`${at} surprise me opens another story page`, page.url().includes('/s/'));
  for (const p of ['cutting-room/', 'how/']) {
    await page.goto(url + p, { waitUntil: 'networkidle' });
    ok(`${at} ${p} no sideways scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.goto(`${url}cutting-room/`);
  await page.locator('.total').last().click();
  ok(`${at} cutting-room filter`, (await page.locator('.cut:visible').count()) === Number(await page.locator('.total span').last().innerText()));
  ok(`${at} story and other pages without errors`, !bad.length, bad.join('; '));
  await ctx.close();
}

const sheetCount = async (page) => Number((await page.locator('.tt-count').textContent()).split('/')[1] ?? 1);
/** What is wrong with the text page on show, and which of its rows are visible. */
const readSheet = (page, name) => page.evaluate((n) => {
  const body = document.querySelector(`[data-page=${n}]`), b = body.getBoundingClientRect(), keys = document.querySelector('.tt-keys').getBoundingClientRect();
  const bad = [], shown = [], rows = [...body.querySelectorAll('.tt-u')];
  rows.forEach((row, i) => {
    if (!row.checkVisibility()) return;
    shown.push(i);
    const words = document.createRange();
    words.selectNodeContents(row);
    const t = words.getBoundingClientRect(), box = row.getBoundingClientRect(), what = row.textContent.slice(0, 30);
    if (Math.max(t.bottom, box.bottom) > Math.min(keys.top, b.bottom) + 0.5) bad.push(`under the buttons: ${what}`);
    if (t.top < b.top - 1 || t.right > b.right + 1) bad.push(`cut off: ${what}`);
    if ([row, ...row.querySelectorAll('*')].some((e) => parseFloat(getComputedStyle(e).fontSize) < 12)) bad.push(`under 12 px: ${what}`);
  });
  for (const k of document.querySelectorAll('.tt-keys button')) if (k.scrollWidth > k.clientWidth + 1) bad.push(`button too narrow: ${k.textContent}`);
  return { bad, shown, total: rows.length, cue: document.querySelector(`[data-tt=${n}]`).textContent };
}, name);

// Today's seven and the longest headlines: every text row is whole, clear of the buttons, and on some sheet.
async function teletext(size) {
  const at = size.join('x'), { ctx, page } = await open(size), out = [], most = { source: 1, checks: 1 };
  for (const s of new Set([...stories.slice(0, 7), ...longest])) {
    await page.goto(`${url}s/${s.slug}/`, { waitUntil: 'networkidle' });
    await page.keyboard.press('t');
    await page.waitForTimeout(700);
    for (const name of ['source', 'checks']) {
      if (name === 'checks') await page.locator('[data-tt=checks]').click();
      const sheets = await sheetCount(page), seen = new Set(), where = `${s.slug.slice(0, 24)} ${name}`;
      most[name] = Math.max(most[name], sheets);
      let total = 0;
      for (let i = 1; i <= sheets; i++) {
        const r = await readSheet(page, name);
        total = r.total;
        for (const row of r.shown) seen.add(row);
        if (r.bad.length) out.push(`${where} ${i}: ${r.bad.join(', ')}`);
        if (sheets > 1 && !r.cue.endsWith(` ${i}/${sheets}`)) out.push(`${where}: no page cue`);
        if (sheets > 1) await page.locator(`[data-tt=${name}]`).click();
      }
      if (seen.size !== total) out.push(`${where}: ${seen.size} of ${total} rows shown`);
    }
  }
  ok(`${at} TXT rows are whole and clear of the buttons`, !out.length, out.slice(0, 5).join(' | '));
  console.log(`${at} TXT pages at most: Source ${most.source}, Checks ${most.checks}`);
  await ctx.close();
}

async function quiet(size) {
  const at = size.join('x'), a = await open(size, { reducedMotion: 'reduce' });
  await a.page.goto(url, { waitUntil: 'networkidle' });
  const visible = () => a.page.locator('.caption').evaluateAll((l) => l.filter((c) => c.checkVisibility({ opacityProperty: true, visibilityProperty: true })).length);
  ok(`${at} reduced motion shows all captions`, (await visible()) === stories[0].captions.length);
  await a.page.locator('.knob').click();
  ok(`${at} reduced motion: no animation`, (await a.page.evaluate(() => document.getAnimations().length)) === 0 && (await channel(a.page)) === 'CH 02');
  await a.ctx.close();
  const b = await open(size, { javaScriptEnabled: false });
  await b.page.goto(url);
  ok(`${at} without JavaScript: story and guide are there`, (await b.page.locator('.headline').isVisible()) && (await b.page.locator('.row').count()) === stories.length);
  await b.ctx.close();
  const c = await open(size);
  await c.ctx.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
  await c.page.goto(url, { waitUntil: 'networkidle' });
  await c.page.keyboard.press('ArrowRight');
  ok(`${at} works with storage blocked`, (await channel(c.page)) === 'CH 02' && !c.bad.length, c.bad.join('; '));
  await c.ctx.close();
}

async function weight(size) {
  const { ctx, page } = await open(size), cdp = await ctx.newCDPSession(page);
  let bytes = 0, count = 0;
  await cdp.send('Network.enable');
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; count++; });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 94_000 }); // about 1.6 Mbit/s, "slow 4G"
  await page.goto(url, { waitUntil: 'load' });
  const t = await page.evaluate(() => new Promise((done) => new PerformanceObserver((l) => { const n = performance.getEntriesByType('navigation')[0]; done({ load: n.loadEventEnd, fcp: performance.getEntriesByName('first-contentful-paint')[0].startTime, lcp: l.getEntries().at(-1).startTime }); }).observe({ type: 'largest-contentful-paint', buffered: true })));
  await page.waitForLoadState('networkidle');
  console.log(`${size.join('x')} first view: ${(bytes / 1024).toFixed(0)} KB in ${count} requests; at 1.6 Mbit/s first paint ${(t.fcp / 1000).toFixed(2)} s, largest ${(t.lcp / 1000).toFixed(2)} s, loaded ${(t.load / 1000).toFixed(2)} s`);
  await ctx.close();
}

const run = (fn, size) => fn(size).catch((e) => ok(`${size.join('x')} ${fn.name} stopped early`, false, e.message.split('\n')[0]));
await Promise.all(SIZES.flatMap((s) => [run(home, s), run(storyPages, s), run(teletext, s), run(quiet, s)]));
if (!isWebkit) for (const s of SIZES.slice(0, 2)) await weight(s);
await browser.close();
server.close();
const failed = results.filter((r) => !r.pass);
for (const f of failed) console.log(`FAIL ${f.name}${f.detail ? `: ${f.detail}` : ''}`);
console.log(`${results.length - failed.length} of ${results.length} ${isWebkit ? 'WebKit' : 'Chromium'} checks pass`);
process.exitCode = failed.length ? 1 : 0;
