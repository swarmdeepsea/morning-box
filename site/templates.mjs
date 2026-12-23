// HTML for every page. No framework: plain functions that return strings. `base` is the relative path to the site root.
import { DISCLAIMER, LANGUAGES, TOPICS, esc, languageNote, longDate, pictureHtml, placeOf, reviewed, textHtml, titleOf } from './src/screen.js';

const FIELDS = ['id', 'slug', 'title', 'url', 'source', 'author', 'published', 'language', 'place', 'country', 'topic', 'captions'];
/** Only what the TV needs, so the page stays light. */
export const slim = (s) => ({
  ...Object.fromEntries(FIELDS.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])),
  checks: s.checks.map(({ label, pass, reason }) => ({ label, pass, reason })),
  ...(s.translation?.reviewed && { translation: { title: s.translation.title, reviewed: true, ...(s.translation.corrected && { corrected: true }) } }),
  ...(s.alsoReportedBy && { alsoReportedBy: s.alsoReportedBy.map(({ source, url }) => ({ source, url })) }),
});

export const REGIONS = ['Africa', 'Asia', 'Europe', 'Latin America', 'North America', 'Oceania', 'World'];
export const BOUNTY = 'https://poidh.xyz/base/bounty/1627';
const TAGLINE = 'Only good things. Real stories, linked to the source.';
const ENDING = 'That’s the good news for today. Go and have a lovely morning.';

// One real action per topic. Every link was opened and returned a page on 2026-12-22.
export const ACTIONS = [
  { topic: 'kindness', title: 'Do one small kind thing', text: 'Pick an idea from a long list and do it before lunch.', org: 'Random Acts of Kindness Foundation', url: 'https://www.randomactsofkindness.org/kindness-ideas' },
  { topic: 'nature', title: 'Count the birds you see', text: 'Your sightings go into a database that scientists use.', org: 'eBird, Cornell Lab of Ornithology', url: 'https://ebird.org/about' },
  { topic: 'science', title: 'Help with real research', text: 'Sort photos and recordings for a research team, from your sofa.', org: 'Zooniverse', url: 'https://www.zooniverse.org/projects' },
  { topic: 'health', title: 'Lend someone your eyes', text: 'Answer a video call from a blind or low-vision person who needs a quick look.', org: 'Be My Eyes', url: 'https://www.bemyeyes.com/' },
  { topic: 'community', title: 'Volunteer, even from home', text: 'Find an assignment that fits your skills, online or on site.', org: 'United Nations Volunteers', url: 'https://app.unv.org/' },
  { topic: 'culture', title: 'Type up old handwriting', text: 'Turn letters and field notes into text that anyone can search.', org: 'Smithsonian Transcription Center', url: 'https://transcription.si.edu/' },
];

const icon = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 4.5 8 12l7.5 7.5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 4.5 16 12l-7.5 7.5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 8.5 12 16l7.5-7.5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.500h12v17l-6-4.500-6 4.500z" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linejoin="round"/></svg>',
  pause: '<svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" fill="none" stroke="currentColor" stroke-width="4.500" stroke-linecap="round"/></svg><svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500v15l12-7.500z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5v5h4l5.500 4.500v-14L7 9.500z" fill="currentColor"/><path d="M16 8.500c2 2 2 5 0 7M18.800 5.800c3.500 3.500 3.500 9 0 12.400" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>',
};
const TALL = '(max-aspect-ratio: 17/25)';
const out = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;
const json = (data) => JSON.stringify(data).replace(/</g, '\\u003c');
export const correctionUrl = (repo) => `${repo}/issues/new?template=corrections.yml`;
export const issueUrl = (repo) => `${repo}/issues/new?template=good-news.yml&title=${encodeURIComponent('Good news: ')}`;

function page({ site, base, path, title, description, image, body, type = 'website', tv = false, canonical = path }) {
  const abs = (p) => `${site.url}${p}`;
  const seo = site.url ? `<link rel="canonical" href="${esc(abs(canonical))}">
<meta property="og:url" content="${esc(abs(canonical))}">
<meta property="og:image" content="${esc(abs(image))}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(`A clay television. ${title}`)}">
<meta name="twitter:card" content="summary_large_image">` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Morning Box">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${seo}
<meta name="theme-color" content="#A9D6E5">
<link rel="icon" href="${base}favicon.png" type="image/png">
<link rel="apple-touch-icon" href="${base}icon-180.png">
<link rel="preload" href="${base}fonts/dynapuff.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${base}fonts/atkinson-next.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}styles.css">
${tv ? `<noscript><link rel="stylesheet" href="${base}still.css"></noscript>` : ''}
<script type="module" src="${base}app.js"></script>
</head>
<body>
${body}
${footer({ site, base })}
</body>
</html>
`;
}

const footer = ({ site, base }) => `<footer class="footer"><div class="wrap">
<a class="wordmark" href="${base || './'}">Morning Box</a>
<a href="${base}how/">How it works</a>
<a href="${base}cutting-room/">The cutting-room floor</a>
${site.repo ? `<a href="${esc(site.repo)}">Source code</a>` : ''}
<a href="${BOUNTY}">Made for poidh bounty #1627</a>
<p>${DISCLAIMER}</p>
</div></footer>`;

const saveHtml = () => `<button type="button" class="btn save" aria-pressed="false">${icon.save}<span>Save</span></button>`;

/** The clay set. `mode` is "today" on the home page and "story" on a story page. */
function tvHtml({ base, mode, stories, story, channel, date, prev, next }) {
  const s = story ?? stories[0];
  const home = mode === 'today';
  const shown = (home ? stories : [s]).map(slim);
  return `<section class="tv" aria-label="Morning Box television">
<div class="panel top">${home ? '<h1 class="wordmark">Morning Box</h1>' : `<a class="wordmark" href="${base}">Morning Box</a>`}<a class="btn" href="${home ? '#guide' : '#story'}">${home ? 'See TV Guide' : 'Read it'}${icon.down}</a></div>
<div class="stage">
<picture><source media="${TALL}" srcset="${base}art/mobile-tall.webp" width="1200" height="1700"><img class="art" src="${base}art/desktop.webp" width="2400" height="1350" alt="" fetchpriority="high"></picture>
<div class="screen" data-topic="${esc(s.topic)}"><div class="touch">
<div class="face tube">
<div class="picture">${pictureHtml(s, channel, base)}</div>
<div class="ending" hidden><i class="sun" aria-hidden="true"></i><p>${ENDING}</p>${home ? `${ACTIONS.map((a) => `<a class="btn plain do" data-topic="${a.topic}" href="${esc(a.url)}" target="_blank" rel="noopener" hidden>${a.title}</a>`).join('')}<button type="button" class="btn dark keep">Keep watching</button>` : ''}</div>
<canvas class="snow" width="96" height="72" aria-hidden="true"></canvas><i class="flare" aria-hidden="true"></i>
</div>
<div class="face text">${textHtml(s, channel)}</div>
</div></div>
<button type="button" class="knob" aria-label="Channel knob, next channel"><img src="${base}art/knob.webp" alt="" width="512" height="512"></button>
<button type="button" class="txt" aria-pressed="false" aria-label="TXT: source and checks"><img src="${base}art/txt-up.webp" alt="" width="512" height="512"><span aria-hidden="true">TXT</span></button>
</div>
<div class="panel low">
<p class="tagline">${TAGLINE}</p>
<div class="steps"><button type="button" class="btn prev" aria-label="Previous channel">${icon.prev}</button><button type="button" class="btn surprise">Surprise me</button><button type="button" class="btn next" aria-label="Next channel">${icon.next}</button></div>
<div class="steps"><a class="btn plain read" href="${home ? `${base}s/${s.slug}/` : '#story'}">Read this story</a>${saveHtml()}</div>
<div class="meta">${home ? `<div class="count"><span class="dots" aria-hidden="true">${stories.map(() => '<i></i>').join('')}</span><span class="count-text">Today’s ${stories.length}</span></div>` : ''}
<div class="switches"><button type="button" class="switch pause">${icon.pause}<span>Pause</span></button><button type="button" class="switch sound" aria-pressed="false">${icon.sound}<span>Sound off</span></button></div></div>
</div>
<a class="btn plain cue" href="${home ? '#guide' : '#story'}">${home ? 'See TV Guide' : 'Read the story'}${icon.down}</a>
<p class="sr" id="tv-live" aria-live="polite"></p>
<script type="application/json" id="tv-data">${json({ mode, base, date, channel, prev, next, stories: shown })}</script>
</section>`;
}

const rowHtml = (s, base) => `<li class="row" data-id="${esc(s.id)}" data-topic="${esc(s.topic)}" data-region="${esc(s.region)}"><a href="${base}s/${s.slug}/"><img src="${base}art/${esc(s.topic)}.webp" alt="" width="512" height="512" loading="lazy"><span class="row-title"${!reviewed(s) && s.language !== 'en' ? ` lang="${esc(s.language)}"` : ''}>${esc(titleOf(s))}</span><span class="row-meta"><b>${esc(placeOf(s) || s.region)}</b><span class="dot"> · </span><span>${esc(s.source)}${languageNote(s) ? `. ${languageNote(s)}` : ''}</span><span class="dot"> · </span><time class="age" data-age datetime="${esc(s.published)}">${esc(longDate(s.published))}</time></span></a></li>`;

const pills = (filter, options) => options.map(([value, label], i) => `<button type="button" class="pill" data-filter="${filter}" data-value="${esc(value)}" aria-pressed="${i === 0}">${esc(label)}</button>`).join('');

function guideHtml(all, base) {
  const newest = [...all].sort((a, b) => b.published.localeCompare(a.published));
  const regions = [...new Set(all.map((s) => s.region))].sort((a, b) => REGIONS.indexOf(a) - REGIONS.indexOf(b));
  const topics = Object.entries(TOPICS).filter(([id]) => all.some((s) => s.topic === id));
  return `<main><section id="guide" class="wrap" aria-labelledby="guide-title">
<h2 id="guide-title">TV Guide</h2>
<div class="filters" hidden>
<div role="group" aria-label="Topic"><span class="label" aria-hidden="true">Topic</span>${pills('topic', [['', 'All'], ...topics])}</div>
<div role="group" aria-label="Region"><span class="label" aria-hidden="true">Region</span>${pills('region', [['', 'All'], ...regions.map((r) => [r, r])])}</div></div>
<div class="guide-bar"><p class="guide-count" aria-live="polite">${all.length} stories, newest first</p><button type="button" class="pill saved-only" aria-pressed="false" hidden>Saved</button></div>
<ul>${newest.map((s) => rowHtml(s, base)).join('\n')}</ul>
<div class="guide-none" hidden><p>Nothing here today. Try another topic or region.</p><button type="button" class="btn guide-reset">Show everything</button></div>
<button type="button" class="btn more" hidden>Show all</button>
</section>`;
}

const actionHtml = (a, base, tag) => `<${tag} class="action"><img src="${base}art/${a.topic}.webp" alt="" width="512" height="512" loading="lazy"><div><h3>${a.title}</h3><p>${a.text}</p>${out(a.url, a.org)}</div></${tag}>`;

const partHtml = (site, base) => `<section class="part"><div class="wrap">
<h2>Do some good</h2><p class="lede">One thing you can really do for each kind of story. Each link goes to the organisation that runs it.</p>
<ul class="good">${ACTIONS.map((a) => actionHtml(a, base, 'li')).join('')}</ul>
${site.repo ? `<div class="send"><h2>Send in good news</h2><p class="lede">Know a story we missed? Send the link, the place and why it is good. The form is on GitHub and needs a free account.</p><a class="btn dark" href="${esc(issueUrl(site.repo))}">Send in good news</a></div>` : ''}
</div></section></main>`;

export function homePage({ site, today, all, date }) {
  return page({
    site, base: '', path: '', title: 'Morning Box: only good things', description: `${TAGLINE} A little clay TV with ${all.length} channels of good news from around the world.`, image: 'og/home.jpg', tv: true,
    body: `<a class="skip" href="#guide">Skip to the TV Guide</a>${tvHtml({ base: '', mode: 'today', stories: today, channel: 1, date })}${guideHtml(all, '')}${partHtml(site, '')}`,
  });
}

export function storyPage({ site, story: s, channel, prev, next, path }) {
  const base = '../../', title = titleOf(s), note = languageNote(s), lang = LANGUAGES[s.language];
  const text = reviewed(s)?.excerpt ?? s.excerpt;
  const others = s.alsoReportedBy ?? [];
  const own = reviewed(s) || s.language === 'en' ? '' : ` lang="${esc(s.language)}"`;
  const body = `<a class="skip" href="#story">Skip to the story</a>${tvHtml({ base, mode: 'story', story: s, channel, prev, next })}
<main id="story" class="wrap story"><article>
<p class="where">${esc([placeOf(s) || s.region, TOPICS[s.topic]].join(' · '))}</p>
<h1${own}>${esc(title)}</h1>
${note ? `<p class="lang-note">${esc(note)}</p>` : ''}
${text ? `<p class="excerpt"${own}>${esc(text)}</p>` : ''}
<div class="actions"><a class="btn dark" href="${esc(s.url)}" target="_blank" rel="noopener">Read it at ${esc(s.source)}</a><button type="button" class="btn share" data-title="${esc(title)}" hidden>Share this story</button>${saveHtml()}<span class="share-said" role="status"></span></div>
${s.translation && !reviewed(s) ? `<section class="original rough"><h2>Rough machine translation</h2><p><b>${esc(s.translation.title)}</b></p>${s.translation.excerpt ? `<p>${esc(s.translation.excerpt)}</p>` : ''}<p>Nobody has checked this translation yet.</p></section>` : ''}
${reviewed(s) ? `<section class="original"><h2>The original, in ${lang}</h2><p lang="${esc(s.language)}"><b>${esc(s.title)}</b></p>${s.excerpt ? `<p lang="${esc(s.language)}">${esc(s.excerpt)}</p>` : ''}</section>` : ''}
<section class="do-good"><h2>Do some good</h2>${actionHtml(ACTIONS.find((a) => a.topic === s.topic), base, 'div')}</section>
<section class="about"><h2>Where it comes from</h2><dl><dt>Publisher</dt><dd>${esc(s.source)}</dd>${s.author ? `<dt>Author</dt><dd>${esc(s.author)}</dd>` : ''}<dt>Published</dt><dd><time datetime="${esc(s.published)}">${esc(longDate(s.published))}</time></dd><dt>Link</dt><dd>${out(s.url, s.url.replace(/^https:\/\/(www\.)?/, ''))}</dd></dl>
${others.length ? `<h3 style="margin-top:22px">Also reported by</h3><ul class="also">${others.map((o) => `<li>${out(o.url, o.source)}</li>`).join('')}</ul>` : ''}</section>
<section class="about"><h2>What we checked</h2><ul class="checks">${s.checks.map((c) => `<li><b>${esc(c.label)}: ${c.pass ? 'pass' : 'fail'}</b>${esc(c.reason)}</li>`).join('')}</ul><p>${DISCLAIMER}</p></section>
<div class="actions"><a class="btn" href="${base}s/${next}/">Next channel${icon.next}</a><a class="btn plain" href="${base}#guide">Back to the TV Guide</a></div>
</article></main>`;
  return page({ site, base, path, canonical: `s/${s.slug}/`, title: `${title} | Morning Box`, description: text || `Reported by ${s.source}. ${TAGLINE}`, image: `og/${s.slug}.jpg`, type: 'article', tv: true, body });
}

const head = (base, title, lede) => `<header class="page-head"><div class="wrap"><nav aria-label="Site"><a class="wordmark" href="${base}">Morning Box</a><a class="btn" href="${base}#guide">TV Guide</a></nav><h1>${title}</h1><p class="lede">${lede}</p></div></header>`;

export function cuttingPage({ site, rejected, rules, checkedAt }) {
  const base = '../';
  const items = rejected.filter((r) => !r.reasons.every((x) => x.rule === 'fresh')).map((r) => ({ ...r, reasons: r.reasons.filter((x) => x.rule !== 'fresh') }));
  const totals = rules.map(({ id, label }) => ({ id, label, n: items.filter((r) => r.reasons.some((x) => x.rule === id)).length })).filter((t) => t.n).sort((a, b) => b.n - a.n);
  const max = totals[0]?.n ?? 1;
  const body = `${head(base, 'Left on the cutting-room floor', `${items.length} recent items did not make it onto the TV, for the reasons below. Items that were only too old are left out. Being here does not mean a story is false or bad: the rules are blunt, and they miss good things too.`)}
<main class="wrap cuttings"><h2>Totals per rule</h2><p class="lede">Choose a rule to see only what it stopped. One item can fail several rules.</p>
<div class="totals">${totals.map((t) => `<button type="button" class="total" data-rule="${t.id}" aria-pressed="false" style="--share:${((t.n / max) * 100).toFixed(1)}%"><span>${esc(t.label)}</span><span>${t.n}</span></button>`).join('')}</div>
<ul>${items.sort((a, b) => (b.published ?? '').localeCompare(a.published ?? '')).map((r) => `<li class="cut" data-rules="${r.reasons.map((x) => x.rule).join(' ')}"><p class="why">${r.reasons.map((x) => esc(x.reason)).join('. ')}</p>${out(r.url, r.title)}<p class="from">${esc(r.source)}${r.published ? `, ${esc(longDate(r.published))}` : ''}</p></li>`).join('\n')}</ul></main>`;
  return page({ site, base, path: 'cutting-room/', title: 'Left on the cutting-room floor | Morning Box', description: `What the rules turned away, and why. Last checked ${longDate(checkedAt)}.`, image: 'og/home.jpg', body });
}

export function howPage({ site, data, rules, ruleText }) {
  const base = '../';
  const when = `${longDate(data.generatedAt)}, ${data.generatedAt.slice(11, 16)} UTC`;
  const good = data.feeds.filter((f) => f.ok).length;
  const body = `${head(base, 'How it works', 'A script reads news feeds, a set of plain rules picks the stories, and this page is rebuilt from the result. No outlet pays to be here.')}
<main class="wrap"><div class="prose">
<h2>About every hour</h2><p>The refresh runs about every hour; GitHub sometimes runs it late. The site is rebuilt when there is a new story, and at least once a day. The script reads ${data.feeds.length} public feeds. We keep only the title, the short summary from the feed, the author’s name and the link. The article stays with its publisher, and so do its photos.</p>
<p>Last change: <b>${when}</b>. ${good} of ${data.feeds.length} feeds answered.</p>
<h2>The rules</h2><p>A story gets a channel only if it passes all ${rules.length}.</p><ul>${rules.map((r) => `<li><b>${esc(r.label)}.</b> ${esc(ruleText[r.id])}</li>`).join('')}</ul>
<p>The rules read headlines and summaries, not whole articles. They can be wrong both ways. ${DISCLAIMER}</p><p class="plain-links"><a href="${base}cutting-room/">See what the rules turned away</a></p>
<h2>Today’s seven</h2><p>Each day seven stories are chosen by a simple score. It favours kindness, community and nature, a person or animal doing something, a named place, a short headline and a summary to go with it. It marks down policy, business, series titles and sad summaries. A good enough recent story from Africa and one from Asia get a place first. There are at least four regions, no more than two stories from one source, and no more than two in another language. Stories with adult themes, such as strippers, drugs or a beer festival, stay in the TV Guide but are never one of the seven. How many you have watched is kept in your own browser and goes nowhere.</p>
<h2>Translations</h2><p>Most stories in Portuguese and Spanish are translated into English by a small open model that runs inside the refresh. Mongabay’s Brazilian and Latin American editions do not allow changed versions of their work, so those stories stay in the original language. The TV and the guide show the English only after it has been reviewed, and say so when it was corrected. The review was done by an AI assistant, not by a native speaker. Until then you see the original headline, and a rough translation on the story page. The story page always has the original text.</p>
<h2 id="about">About and corrections</h2><p>For each story we show a headline, a short summary from the publisher’s own feed and a link to read it there. The words belong to the publisher, and so does the credit. Some of the outlets collect news from others, so the page we link to is not always where a story was first reported.</p>
<p>Publishers can ask us to correct or remove a story, and so can anyone in it. A removed story loses its page and its picture at the next refresh, and does not come back.</p>${site.repo ? `<p><a class="btn" href="${esc(correctionUrl(site.repo))}">Ask for a correction or removal</a></p><p>The form is on GitHub, is public and needs a free account.</p>` : ''}
<h2>Made with</h2><ul class="plain-links"><li>Clay scenes made for this project</li><li>Type: DynaPuff, Atkinson Hyperlegible Next and VT323, under the SIL Open Font License</li><li>Translation: OPUS-MT models by Helsinki-NLP</li></ul></div>
<h2 style="margin-top:56px">The feeds</h2><table class="feeds"><thead><tr><th scope="col">Source</th><th scope="col">Last refresh</th><th scope="col" class="n">On the TV</th></tr></thead><tbody>${data.feeds.map((f) => `<tr><td>${f.homepage ? out(f.homepage, f.name) : esc(f.name)}</td><td>${f.ok ? `Read ${f.items} items` : 'Did not answer'}</td><td class="n">${f.inBox ?? 0}</td></tr>`).join('')}</tbody></table></main>`;
  return page({ site, base, path: 'how/', title: 'How it works | Morning Box', description: 'The feeds, the rules and the last refresh behind Morning Box.', image: 'og/home.jpg', body });
}
