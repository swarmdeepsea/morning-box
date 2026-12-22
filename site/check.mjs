// Opens the built site in a real browser under a subpath and tries everything a visitor can do. Run: npm run check
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const { server, url } = await serve();
const stories = JSON.parse(await readFile(new URL('../dist/stories.json', import.meta.url), 'utf8'));
const browser = await chromium.launch();
const results = [];
const ok = (name, pass, detail = '') => results.push({ name, pass: !!pass, detail });
const longest = [...stories].sort((a, b) => (b.translation?.title ?? b.title).length - (a.translation?.title ?? a.title).length).slice(0, 5);
const SIZES = [[1440, 900], [390, 844], [360, 740]];

async function open([width, height], options = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 800, permissions: ['clipboard-read', 'clipboard-write'], ...options });
  const page = await ctx.newPage(), bad = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('requestfailed', (r) => r.failure()?.errorText !== 'net::ERR_ABORTED' && bad.push(`failed ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`));
  page.on('request', (r) => !r.url().startsWith(url) && !r.url().startsWith('data:') && bad.push(`outside request ${r.url()}`));
  return { ctx, page, bad };
}
/** Does every visible piece of text sit inside the TV screen? */
const spills = (page) => page.evaluate(() => {
  const box = document.querySelector('.screen').getBoundingClientRect(), out = [];
  const face = document.querySelector('.text-on') ? '.text' : '.tube';
  for (const el of document.querySelectorAll(`${face} :is(.osd, .osd-place, .caption span, .foot-note, .ending p, .keep, .tt-head, .tt-body, .tt-keys button)`)) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const r = document.createRange(); r.selectNodeContents(el);
    const t = el.matches('.tt-body, .osd-place, .foot-note') ? el.getBoundingClientRect() : r.getBoundingClientRect();
    const cap = el.closest('.captions')?.getBoundingClientRect() ?? box;
    if (el.matches('.foot-note') && el.scrollWidth > el.clientWidth + 1) out.push(`cut off: ${el.textContent}`);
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
  if (size[0] < 800) { // a real touch swipe, through the browser's own touch handling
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
  ok(`${at} TXT lists every check`, (await page.locator('.tt-checks li:visible').count()) === stories[2].checks.length);
  const keys = await page.locator('.tt-keys').boundingBox();
  ok(`${at} TXT page fits the window`, keys.x >= 0 && keys.x + keys.width <= size[0] && keys.y + keys.height <= size[1]);
  await page.keyboard.press('t');
  ok(`${at} T key closes it`, (await page.locator('.txt').getAttribute('aria-pressed')) === 'false');
  await page.locator('.sound').click();
  ok(`${at} sound switches on`, (await page.locator('.sound').getAttribute('aria-pressed')) === 'true');

  for (let i = 0; i < 12 && !(await page.locator('.ending').isVisible()); i++) { await page.locator('.next').click(); await page.waitForTimeout(40); }
  await page.waitForTimeout(500);
  ok(`${at} ending after seven`, (await page.locator('.ending').isVisible()) && (await page.locator('.count-text').innerText()) === '7 of 7 watched', await page.locator('.count-text').innerText());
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
  }
  ok(`${at} five longest titles stay inside`, !out.length, out.join('; '));
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
  await page.locator('.share').click();
  await page.waitForFunction(() => document.querySelector('.share-said').textContent, null, { timeout: 3000 }).catch(() => {});
  ok(`${at} share copies the link`, (await page.locator('.share-said').innerText()) === 'Link copied' && (await page.evaluate(() => navigator.clipboard.readText())).includes('/s/'), await page.locator('.share-said').innerText());
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: async (d) => { window.shared = d; }, configurable: true }); });
  await page.locator('.share').click();
  ok(`${at} share uses the phone's share sheet`, await page.evaluate(() => !!window.shared?.url && !!window.shared.title));
  const before = page.url();
  await page.locator('.knob').click();
  await page.waitForURL((u) => String(u) !== before);
  ok(`${at} story knob opens the next story`, page.url().includes('/s/'));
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
await Promise.all(SIZES.flatMap((s) => [run(home, s), run(storyPages, s), run(quiet, s)]));
for (const s of SIZES.slice(0, 2)) await weight(s);
await browser.close();
server.close();
const failed = results.filter((r) => !r.pass);
for (const f of failed) console.log(`FAIL ${f.name}${f.detail ? `: ${f.detail}` : ''}`);
console.log(`${results.length - failed.length} of ${results.length} browser checks pass`);
process.exitCode = failed.length ? 1 : 0;
