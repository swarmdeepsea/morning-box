// What the TV shows. Used by the build (first paint, no JavaScript needed) and by the browser (channel changes).
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const TOPICS = {
  kindness: 'Kindness', nature: 'Nature', science: 'Science', health: 'Health', community: 'Community', culture: 'Culture',
};
export const LANGUAGES = { es: 'Spanish', pt: 'Portuguese' };
export const DISCLAIMER = 'Checks are rules, not proof. Read the source.';

// The English version counts only once it has been read and marked as reviewed.
export const reviewed = (s) => (s.translation?.reviewed ? s.translation : null);
export const titleOf = (s) => reviewed(s)?.title ?? s.title;
export const placeOf = (s) => (!s.place ? '' : !s.country || s.place === s.country ? s.place : `${s.place}, ${s.country}`);
export const languageNote = (s) => (!LANGUAGES[s.language] ? '' : reviewed(s) ? `Machine translation from ${LANGUAGES[s.language]}${s.translation.corrected ? ', corrected' : ''}` : `In ${LANGUAGES[s.language]}`);
export const longDate = (iso) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
export const shortDate = (iso) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso));

// Type size in % of the screen width, so that `length` characters fill the space without spilling.
// The browser still measures, and shrinks further if a font or a very long word needs it.
export const typeSize = (length, room = 4300, max = 9.6) => Math.min(max, Math.sqrt(room / Math.max(length, 1))).toFixed(2);

const lang = (s) => (reviewed(s) || s.language === 'en' ? '' : ` lang="${esc(s.language)}"`);

/** The picture side. `base` is the relative path to the site root. */
export function pictureHtml(s, channel, base) {
  const note = languageNote(s);
  return `<div class="osd"><span class="osd-ch">CH ${String(channel).padStart(2, '0')}</span><span class="osd-place">${esc(placeOf(s) || TOPICS[s.topic])}</span><span class="ticks" aria-hidden="true">${s.captions.map((_, i) => `<i${i ? '' : ' class="now"'}></i>`).join('')}</span></div>
<ol class="captions${note.length > 34 ? ' noted' : ''}"${lang(s)}>${s.captions.map((c, i) =>
    `<li class="caption${i ? '' : ' on'}${i ? ' said' : ' headline'}" style="--fs:${typeSize(c.length, i ? 4600 : c.length > 80 ? 3900 : 3400, i ? 8 : 9.6)}">${i ? '' : `<img class="prop" draggable="false" src="${base}art/${esc(s.topic)}.webp" alt="" width="512" height="512">`}<span>${esc(c)}</span></li>`).join('')}</ol>
<div class="foot"><span class="foot-source">${esc(s.source)}</span>${note ? `<span class="foot-note">${esc(note)}</span>` : ''}</div>`;
}

/** The teletext side: two pages, Source and Checks. */
export function textHtml(s, channel) {
  const others = s.alsoReportedBy ?? [];
  const note = languageNote(s);
  const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;
  return `<div class="tt-head"><span class="tt-page">P${100 + channel}</span><span class="tt-name">MORNING BOX</span><span class="tt-date">${esc(shortDate(s.published))}</span></div>
<div class="tt-body" data-page="source" tabindex="0" role="region" aria-label="Source">
<p class="tt-link">${link(s.url, `Read it at ${s.source}`)}</p>
<p class="tt-title"${s.language !== 'en' ? ` lang="${esc(s.language)}"` : ''}>${esc(s.title)}</p>
<dl><dt>Source</dt><dd>${esc(s.source)}</dd>${s.author ? `<dt>Author</dt><dd>${esc(s.author)}</dd>` : ''}<dt>Published</dt><dd>${esc(longDate(s.published))}</dd>${s.place ? `<dt>Place</dt><dd>${esc(placeOf(s))}</dd>` : ''}${note ? `<dt>Language</dt><dd>${esc(note)}</dd>` : ''}</dl>
${others.length ? `<p class="tt-sub">Also reported by</p><ul class="tt-others">${others.map((o) => `<li>${link(o.url, o.source)}</li>`).join('')}</ul>` : ''}
<p class="tt-warn">${DISCLAIMER}</p></div>
<div class="tt-body" data-page="checks" tabindex="0" role="region" aria-label="Checks" hidden>
<ul class="tt-checks">${s.checks.map((c) => `<li><b>${c.pass ? 'PASS' : 'FAIL'}</b> <span><em>${esc(c.label)}</em> ${esc(c.reason)}</span></li>`).join('')}</ul>
<p class="tt-warn">${DISCLAIMER}</p></div>
<div class="tt-keys"><button type="button" class="k-red" data-tt="back">Story</button><button type="button" class="k-green" data-tt="source" aria-pressed="true">Source</button><button type="button" class="k-yellow" data-tt="checks" aria-pressed="false">Checks</button></div>`;
}
