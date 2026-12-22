import { pictureHtml, textHtml } from './screen.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const CAPTION_MS = 3500;

// Private browsing and blocked storage must never break the TV.
const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not remembered, that is all */ } },
};

// Stories kept for later, by id. Only in this browser.
const SAVED = 'morning-box:saved';
const saved = new Set([store.get(SAVED) ?? []].flat());
function toggleSaved(id) {
  if (!saved.delete(id)) saved.add(id);
  store.set(SAVED, [...saved]);
  dispatchEvent(new Event('saved'));
}

function startTv(tv) {
  const boot = JSON.parse($('#tv-data').textContent);
  const base = boot.base;
  const screen = $('.screen', tv), picture = $('.picture', tv), text = $('.text', tv), end = $('.ending', tv);
  const knob = $('.knob', tv), knobArt = $('.knob img', tv), txt = $('.txt', tv), live = $('#tv-live');
  const state = { list: boot.stories, at: 0, mode: boot.mode, caption: 0, timer: 0, turn: 0, textOn: false, ended: false, paused: false, sheet: 0 };
  const dayKey = `morning-box:${boot.date}`;
  const watched = new Set((store.get(dayKey) ?? []).filter((id) => boot.stories.some((s) => s.id === id)));
  const story = () => state.list[state.at];
  const channelOf = (i) => (state.mode === 'story' ? boot.channel : i + 1);

  // --- captions
  // Shrinks type until it fits its box. The size from the build is nearly always right already.
  function fit() {
    if (still.matches) return;
    for (const li of $$('.caption', picture)) {
      let size = parseFloat(li.style.getPropertyValue('--fs'));
      for (let n = 0; n < 24 && size > 3.4 && (li.scrollHeight > li.clientHeight + 1 || li.scrollWidth > li.clientWidth + 1); n++) {
        size *= 0.96;
        li.style.setProperty('--fs', size.toFixed(2));
      }
    }
  }
  function showCaption(n) {
    state.caption = n;
    $$('.caption', picture).forEach((c, i) => c.classList.toggle('on', i === n));
    $$('.ticks i', picture).forEach((t, i) => { t.className = i < n ? 'done' : i === n ? 'now' : ''; });
    clearTimeout(state.timer);
    const last = n >= story().captions.length - 1;
    if (last) markWatched();
    screen.classList.toggle('resting', last);
    if (!last && !still.matches && !state.paused) state.timer = setTimeout(tick, CAPTION_MS);
  }
  function tick() {
    if (state.textOn || document.hidden) { state.timer = setTimeout(tick, 600); return; }
    showCaption(state.caption + 1);
  }

  const pause = $('.pause', tv);
  pause.addEventListener('click', () => {
    state.paused = !state.paused;
    screen.classList.toggle('paused', state.paused);
    pause.classList.toggle('on', state.paused);
    $('span', pause).textContent = state.paused ? 'Play' : 'Pause';
    clearTimeout(state.timer);
    if (state.paused || state.ended) return;
    showCaption(state.caption >= story().captions.length - 1 ? 0 : state.caption); // at the end, play starts again
  });

  // --- the morning count
  function markWatched() {
    if (state.mode === 'story' || state.ended || !boot.stories.some((s) => s.id === story().id)) return;
    watched.add(story().id);
    store.set(dayKey, [...watched]);
    drawCount();
  }
  function drawCount() {
    const box = $('.count', tv);
    if (!box || boot.mode !== 'today') return;
    $('.count-text', box).textContent = state.mode === 'today' ? `${watched.size} of ${boot.stories.length} watched` : `Channel ${state.at + 1} of ${state.list.length}`;
    $('.dots', box).hidden = state.mode !== 'today';
    $$('.dots i', box).forEach((d, i) => { d.className = `${watched.has(boot.stories[i].id) ? 'seen' : ''}${i === state.at && !state.ended ? ' here' : ''}`; });
  }

  // --- changing channel
  function flash() {
    if (still.matches) return;
    screen.classList.remove('zap');
    void screen.offsetWidth; // restart the animation
    screen.classList.add('zap');
    snow($('.snow', tv));
  }
  function turnKnob(steps) {
    state.turn += steps * 30;
    knobArt.style.transform = `rotate(${state.turn}deg)`;
    click();
  }
  function draw() {
    const s = story(), ch = channelOf(state.at);
    end.hidden = true;
    state.ended = false;
    screen.dataset.topic = s.topic;
    picture.hidden = false;
    picture.innerHTML = pictureHtml(s, ch, base);
    text.innerHTML = textHtml(s, ch);
    const read = $('.read', tv);
    if (read) { read.href = state.mode === 'story' ? '#story' : `${base}s/${s.slug}/`; read.textContent = 'Read this story'; }
    drawSave();
    live.textContent = `Channel ${ch}. ${s.captions.join(' ')}`;
    fit();
    showCaption(0);
    drawCount();
  }
  function showEnding() {
    const { topic } = story();
    for (const a of $$('.do', end)) a.hidden = a.dataset.topic !== topic;
    state.ended = true;
    clearTimeout(state.timer);
    setText(false);
    picture.hidden = true;
    end.hidden = false;
    screen.dataset.topic = 'end';
    const read = $('.read', tv);
    read.href = '#guide';
    read.textContent = 'See TV Guide';
    drawSave();
    live.textContent = $('.ending p', tv).textContent;
    drawCount();
  }
  async function allStories() {
    const res = await fetch(`${base}stories.json`);
    if (!res.ok) throw new Error(`stories.json ${res.status}`);
    return res.json();
  }
  async function keepWatching() {
    try {
      if (state.mode === 'today') { state.list = await allStories(); state.mode = 'all'; state.at = boot.stories.length % state.list.length; }
      flash(); turnKnob(1); draw();
      picture.focus?.();
    } catch { location.hash = 'guide'; }
  }
  async function surprise() {
    try {
      const here = state.mode === 'story' ? boot.stories[0].id : story().id;
      const list = state.mode === 'all' ? state.list : await allStories();
      const others = list.map((_, i) => i).filter((i) => list[i].id !== here);
      const at = others[Math.floor(Math.random() * others.length)];
      turnKnob(1); flash();
      if (state.mode === 'story') { setTimeout(() => { location.href = `${base}s/${list[at].slug}/`; }, still.matches ? 0 : 240); return; }
      if (state.textOn) setText(false);
      Object.assign(state, { list, mode: 'all', at });
      draw();
    } catch { location.hash = 'guide'; }
  }
  $('.surprise', tv).addEventListener('click', surprise);

  // --- saving
  const saves = $$('.save');
  function drawSave() {
    const on = saved.has(story().id);
    for (const b of saves) { b.disabled = state.ended; b.setAttribute('aria-pressed', String(on)); $('span', b).textContent = on ? 'Saved' : 'Save'; }
  }
  for (const b of saves) b.addEventListener('click', () => { toggleSaved(story().id); drawSave(); });

  function go(step) {
    if (state.mode === 'story') { // each story has its own page, so the text below always matches the TV
      turnKnob(step); flash();
      const to = step > 0 ? boot.next : boot.prev;
      setTimeout(() => { location.href = `${base}s/${to}/`; }, still.matches ? 0 : 240);
      return;
    }
    if (state.ended) { if (step > 0) { keepWatching(); return; } turnKnob(step); flash(); state.at = state.list.length - 1; draw(); return; }
    markWatched(); // turning past a story counts as having seen it
    turnKnob(step); flash();
    if (state.mode === 'today' && step > 0 && state.at === state.list.length - 1) {
      const missed = state.list.findIndex((s) => !watched.has(s.id));
      if (missed < 0) { showEnding(); return; }
      state.at = missed;
    } else state.at = (state.at + step + state.list.length) % state.list.length;
    draw();
  }

  // --- teletext
  function setText(on) {
    state.textOn = on;
    tv.classList.toggle('text-on', on);
    txt.setAttribute('aria-pressed', String(on));
    $('img', txt).src = `${base}art/txt-${on ? 'down' : 'up'}.webp`;
    text.inert = !on;
    picture.inert = on;
    if (on) page('source');
  }
  // Shares the rows of a text page over as many sheets as it takes to show each one whole.
  function sheetsOf(body) {
    const rows = $$('.tt-u', body), out = [];
    for (const r of rows) r.hidden = false;
    const spots = rows.map((r) => [r.offsetTop, r.offsetTop + r.offsetHeight]);
    let top = 0;
    rows.forEach((r, i) => {
      if (!out.length || spots[i][1] - top > body.clientHeight - 2) { out.push([]); top = spots[i][0]; }
      out.at(-1).push(r);
    });
    return out;
  }
  function page(name, sheet = 0, keepFocus = false) {
    for (const p of $$('.tt-body', text)) p.hidden = p.dataset.page !== name;
    const shown = $(`[data-page="${name}"]`, text), sheets = sheetsOf(shown);
    state.sheet = sheet % sheets.length;
    sheets.forEach((rows, i) => { for (const r of rows) r.hidden = i !== state.sheet; });
    const count = sheets.length > 1 ? ` ${state.sheet + 1}/${sheets.length}` : '';
    $('.tt-count', text).textContent = count;
    for (const b of $$('[data-tt]', text)) {
      if (b.dataset.tt === 'back') continue;
      const here = b.dataset.tt === name, label = b.dataset.tt === 'source' ? 'Source' : 'Checks';
      b.setAttribute('aria-pressed', String(here));
      b.textContent = here ? label + count : label;
      if (here && count) b.setAttribute('aria-label', `${label}${count}, show the next page`); else b.removeAttribute('aria-label');
    }
    shown.scrollTop = 0;
    if (state.textOn && !keepFocus) shown.focus({ preventScroll: true });
  }
  let cameFrom = null; // where the keyboard was before the text page opened
  const toggleText = () => {
    if (state.ended) return;
    click();
    if (!state.textOn) cameFrom = document.activeElement;
    setText(!state.textOn);
    if (state.textOn) return;
    if (cameFrom && cameFrom !== document.body) cameFrom.focus({ preventScroll: true }); else document.activeElement?.blur();
  };
  txt.addEventListener('click', toggleText);
  text.addEventListener('click', (e) => {
    const key = e.target.closest('[data-tt]')?.dataset.tt;
    if (key === 'back') toggleText();
    else if (key) {
      const again = !$(`[data-page="${key}"]`, text).hidden; // the same key again turns the page
      page(key, again ? state.sheet + 1 : 0, again && e.detail === 0); // from the keyboard, stay on the key
    }
  });

  // --- hands on the set
  knob.addEventListener('click', () => go(1));
  $('.prev', tv)?.addEventListener('click', () => go(-1));
  $('.next', tv)?.addEventListener('click', () => go(1));
  $('.keep', tv)?.addEventListener('click', keepWatching);
  let wheel = 0, wheelAt = 0;
  knob.addEventListener('wheel', (e) => {
    e.preventDefault();
    wheel += e.deltaY || e.deltaX;
    if (Math.abs(wheel) < 40 || Date.now() - wheelAt < 280) return;
    wheelAt = Date.now();
    go(wheel > 0 ? 1 : -1);
    wheel = 0;
  }, { passive: false });
  let touch = null;
  const surface = $('.touch', tv);
  surface.addEventListener('pointerdown', (e) => { touch = { x: e.clientX, y: e.clientY }; });
  surface.addEventListener('pointercancel', () => { touch = null; });
  surface.addEventListener('pointerup', (e) => {
    if (!touch) return;
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) { if (state.textOn) setText(false); go(dx < 0 ? 1 : -1); return; }
    // A plain tap on the picture moves to the next caption, and round again.
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && !state.textOn && !state.ended && !e.target.closest('a,button')) showCaption((state.caption + 1) % story().captions.length);
  });
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && state.textOn) { toggleText(); e.preventDefault(); return; }
    // Shortcuts belong to the page itself and the knob. On any other control the keys keep their usual meaning.
    const onKnob = e.target === knob;
    if (!onKnob && e.target.closest?.('a,button,input,select,textarea,summary,[contenteditable]')) return;
    if (e.key === 'ArrowRight' || (onKnob && e.key === 'ArrowUp')) go(1);
    else if (e.key === 'ArrowLeft' || (onKnob && e.key === 'ArrowDown')) go(-1);
    else if (e.key === 't' || e.key === 'T') toggleText();
    else return;
    e.preventDefault();
  });

  // --- sound, off until asked for
  let audio = null, soundOn = false;
  function click() {
    if (!soundOn || !audio) return;
    const t = audio.currentTime;
    const hit = (freq, at, gain) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, t + at);
      o.frequency.exponentialRampToValueAtTime(freq / 3, t + at + 0.04);
      g.gain.setValueAtTime(gain, t + at);
      g.gain.exponentialRampToValueAtTime(0.001, t + at + 0.06);
      o.connect(g).connect(audio.destination);
      o.start(t + at);
      o.stop(t + at + 0.07);
    };
    hit(900, 0, 0.25);
    hit(260, 0.025, 0.35);
  }
  const sound = $('.sound', tv);
  sound?.addEventListener('click', () => {
    soundOn = !soundOn;
    try { audio ??= new AudioContext(); audio.resume(); } catch { soundOn = false; }
    sound.setAttribute('aria-pressed', String(soundOn));
    $('span', sound).textContent = soundOn ? 'Sound on' : 'Sound off';
    click();
  });

  still.addEventListener('change', draw);
  const refit = () => { fit(); if (state.textOn) page($('.tt-body:not([hidden])', text).dataset.page, state.sheet); };
  addEventListener('resize', refit);
  document.fonts?.ready.then(refit);
  setText(false);
  fit();
  showCaption(0);
  drawCount();
  drawSave();
  tv.classList.add('ready');
}

function snow(canvas) {
  const c = canvas.getContext('2d'), { width: w, height: h } = canvas;
  const img = c.createImageData(w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 120 + Math.random() * 135;
    img.data[i] = v; img.data[i + 1] = v * 0.93; img.data[i + 2] = v * 0.78; img.data[i + 3] = Math.random() * 230;
  }
  c.putImageData(img, 0, 0);
}

function startGuide(guide) {
  const FIRST = 24;
  const rows = $$('.row', guide), more = $('.more', guide), count = $('.guide-count', guide), none = $('.guide-none', guide);
  const pick = { topic: '', region: '' }, only = $('.saved-only', guide);
  let mine = false;
  let open = false;
  const ages = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const t of $$('time[data-age]', guide)) {
    const hours = (Date.now() - Date.parse(t.dateTime)) / 36e5;
    t.textContent = hours < 1 ? 'just now' : hours < 24 ? ages.format(-Math.floor(hours), 'hour') : ages.format(-Math.floor(hours / 24), 'day');
  }
  function draw() {
    const kept = rows.filter((r) => saved.has(r.dataset.id)).length;
    only.textContent = `Saved (${kept})`;
    only.setAttribute('aria-pressed', String(mine));
    $('p', none).textContent = mine && !kept ? 'Nothing saved yet. Press Save under the TV and the story stays here, in this browser.' : 'Nothing here today. Try another topic or region.';
    const hits = rows.filter((r) => (!mine || saved.has(r.dataset.id)) && (!pick.topic || r.dataset.topic === pick.topic) && (!pick.region || r.dataset.region === pick.region));
    const shown = new Set(open ? hits : hits.slice(0, FIRST));
    for (const r of rows) r.hidden = !shown.has(r);
    count.textContent = hits.length === rows.length ? `${rows.length} stories, newest first` : `${hits.length} of ${rows.length} stories`;
    more.hidden = open || hits.length <= FIRST;
    more.textContent = `Show all ${hits.length}`;
    none.hidden = hits.length > 0;
  }
  for (const b of $$('[data-filter]', guide)) {
    b.addEventListener('click', () => {
      const { filter, value } = b.dataset;
      pick[filter] = value;
      open = false;
      for (const o of $$(`[data-filter="${filter}"]`, guide)) o.setAttribute('aria-pressed', String(o === b));
      draw();
    });
  }
  only.addEventListener('click', () => { mine = !mine; open = false; draw(); });
  addEventListener('saved', draw);
  // Fade the side of a filter row that has more to show.
  for (const row of $$('.filters div', guide)) {
    const edges = () => { row.classList.toggle('more-left', row.scrollLeft > 4); row.classList.toggle('more-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 4); };
    row.addEventListener('scroll', edges, { passive: true });
    new ResizeObserver(edges).observe(row);
  }
  $('.guide-reset', guide).addEventListener('click', () => { mine = false; for (const b of $$('[data-value=""]', guide)) b.click(); });
  more.addEventListener('click', () => {
    open = true;
    draw();
    rows.filter((r) => !r.hidden)[FIRST]?.querySelector('a').focus({ preventScroll: true });
  });
  $('.filters', guide).hidden = false;
  only.hidden = false;
  draw();
}

function startShare(button) {
  const say = $('.share-said');
  button.hidden = false;
  button.addEventListener('click', async () => {
    const url = $('link[rel=canonical]')?.href.startsWith('http') && !/^(localhost|127\.)/.test(location.hostname) ? $('link[rel=canonical]').href : location.href.split('#')[0];
    try {
      if (navigator.share) { await navigator.share({ title: button.dataset.title, url }); return; }
      await navigator.clipboard.writeText(url);
      say.textContent = 'Link copied';
    } catch (e) {
      if (e.name === 'AbortError') return; // closed the share sheet
      say.textContent = `Copy this link: ${url}`;
    }
  });
}

function startCuttings(root) {
  for (const b of $$('[data-rule]', root)) {
    b.addEventListener('click', () => {
      const rule = b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.rule;
      for (const o of $$('[data-rule]', root)) o.setAttribute('aria-pressed', String(o.dataset.rule === rule));
      for (const r of $$('.cut', root)) r.hidden = !!rule && !r.dataset.rules.split(' ').includes(rule);
    });
  }
}

const tv = $('.tv'); if (tv) startTv(tv);
const guide = $('#guide'); if (guide) startGuide(guide);
const share = $('.share'); if (share) startShare(share);
const cuts = $('.cuttings'); if (cuts) startCuttings(cuts);
