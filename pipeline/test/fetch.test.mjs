import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalUrl, cleanUrl, detectTopic, fetchFeed, loadSources, makeExcerpt, parseDate, parseFeed, slugify, storyId, stripHtml } from '../fetch.mjs';
import { detectPlace } from '../gazetteer.mjs';
import { authorName } from '../text.mjs';
import { items, rss } from './helpers.mjs';

const source = { name: 'Good News Network', url: 'https://www.goodnewsnetwork.org/feed/', region: 'North America', language: 'en' };

test('sources.json is complete and covers the regions the brief asks for', async () => {
  const s = await loadSources();
  assert.ok(s.length >= 12);
  for (const x of s) for (const k of ['name', 'url', 'homepage', 'region', 'language', 'trust']) assert.ok(x[k], `${x.name} ${k}`);
  const n = (r) => s.filter((x) => x.region === r).length;
  // Publishers based in North America cover the world, so their home region is Global; their stories get a region from the text.
  assert.deepEqual([...new Set(s.map((x) => x.region))].sort(), ['Africa', 'Asia', 'Europe', 'Global', 'Latin America']);
  for (const r of ['Asia', 'Africa', 'Latin America']) assert.ok(n(r) >= 2, r);
});

test('RSS items become normalised stories', () => {
  const [s] = parseFeed(rss([items[0]]), source);
  assert.deepEqual(Object.keys(s), ['id', 'slug', 'title', 'excerpt', 'lead', 'url', 'source', 'published', 'language', 'region', 'regionFrom', 'place', 'country', 'lat', 'lon', 'topic', 'checks']);
  assert.equal(s.title, items[0].title);
  assert.equal(s.id, items[0].id);
  assert.ok(s.excerpt.length <= 200);
});

test('Atom entries work too', () => {
  const i = items[0];
  const [s] = parseFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>${i.title}</title><link rel="self" href="https://www.goodnewsnetwork.org/self"/><link rel="alternate" href="${i.url}"/><updated>${i.published}</updated></entry></feed>`, source);
  assert.equal(s.url, i.url);
  assert.equal(s.published, i.published);
});

test('one failing feed never throws', async () => {
  for (const f of [async () => { throw new Error('ECONNRESET'); }, async () => new Response('', { status: 503 }), async () => new Response('<html></html>')]) {
    const { status, stories } = await fetchFeed(source, f);
    assert.equal(status.ok, false);
    assert.ok(status.error);
    assert.deepEqual(stories, []);
  }
});

test('ids survive tracking parameters, www, http and trailing slashes', () => {
  const u = items[0].url;
  assert.equal(storyId(u), storyId(`${u}?utm_source=rss&utm_medium=feed#top`));
  assert.equal(canonicalUrl('http://www.goodnewsnetwork.org/a/'), canonicalUrl('https://goodnewsnetwork.org/a'));
  assert.equal(cleanUrl('javascript:alert(1)').startsWith('https:'), false);
  assert.match(slugify('Só Notícia Boa: é', 'abcdef123456'), /^so-noticia-boa-e-abcdef$/);
});

test('summaries are plain text, 200 characters at most, without feed boilerplate', () => {
  assert.equal(stripHtml('<p>Team&#8217;s <b>win</b> &amp;amp; Teamand#039;s</p><script>x()</script>'), 'Team’s win & Team\'s');
  const title = 'Denmark Ending Mink Fur Farming Marks a Turning Point for Animal Welfare';
  assert.equal(makeExcerpt(`Happy Eco News ${title} Denmark ending mink fur farming shows how`, title, 'Happy Eco News'), '', 'a sentence cut by the feed is dropped');
  assert.equal(makeExcerpt(`Happy Eco News ${title} Denmark ending mink fur farming is a turning point.`, title, 'Happy Eco News'), 'Denmark ending mink fur farming is a turning point.');
  assert.equal(makeExcerpt('<p>Short.</p><p>The post <a href="#">X</a> appeared first on <a href="#">Y</a>.</p>', 'T'), 'Short.');
  assert.equal(makeExcerpt('Author Bio: A journalist and writer based in Bandhavgarh', 'T'), '');
  assert.equal(makeExcerpt('Climate funding gets a boost as the fund backs it', 'Climate funding gets a boost'), '');
  assert.ok(makeExcerpt('word '.repeat(200), 'T').length <= 200);
});

test('summaries: whole sentences only, never an email address or a date header', () => {
  const by = (t, title = 'T') => makeExcerpt(t, title, 'X');
  assert.equal(by('A boy walked home. He then went on to [&#8230;]'), 'A boy walked home.');
  assert.equal(by('A boy walked home. He then went on to...'), 'A boy walked home.');
  assert.equal(by(`One short sentence. ${'A much longer one '.repeat(15)}.`), 'One short sentence.');
  assert.equal(by(`${'A much longer one '.repeat(15)}.`), '');
  const title = 'Ghana trains 35 university students to assess yellow fever vaccination coverage';
  const who = by(`${title} someone@example.org Mon, 21/12/2026 - 14:01`, title);
  assert.equal(who, '');
  assert.doesNotMatch(by('Write to someone@example.org for more. The team planted trees.'), /@/);
});

test('author: a person, or nobody', () => {
  assert.equal(authorName('Andy Corbley', 'Good News Network'), 'Andy Corbley');
  for (const no of ['', 'admin', 'Mongabay Latam', 'Editorial Team', 'someone@example.org']) assert.equal(authorName(no, 'X'), null, no);
});

test('dates with Spanish month names', () => {
  assert.equal(parseDate('Lun, 21 Dic 2026 21:26:53 +0000'), '2026-12-21T21:26:53.000Z');
  assert.equal(parseDate('nonsense'), null);
});

test('place: only what the text says, otherwise null', () => {
  const place = (t, e = '') => detectPlace(t, e)?.place ?? null;
  assert.equal(place('Koalas Flourish in Brisbane Park Again'), 'Brisbane');
  assert.equal(place('El yunco vence al conejo europeo en la isla Choros de Chile'), 'Chile');
  assert.equal(place('Só em SP: cadela volta a São Paulo'), 'São Paulo');
  assert.equal(detectPlace('Koalas Flourish in Brisbane Park Again', '').country, 'Australia');
  // Not places of the story, or not certain
  assert.equal(place('Key ‘Missing Link’ Now Connects Belgium-Sized Area of Jaguar Habitat'), null);
  assert.equal(place('Vast Wildlife Sanctuary After UK-Based Family’s Donation'), null);
  assert.equal(place('Lebanon and Sierra Leone show how free care cuts maternal mortality'), null);
  assert.equal(place('A new park opens in Georgia'), null);
  assert.equal(place('Lutador abre mão de título e viagem à Espanha para homenagear seu mestre'), null);
  // The excerpt's place is dropped when the headline points elsewhere
  assert.equal(place('Australian Outback Ranch to Become Vast Wildlife Sanctuary After UK-Based Family’s Donation', 'The family from the United Kingdom'), null);
  assert.equal(place('Climate Adaptation Funding for East Africa Gets a $35 Million Boost', 'drought-resilient farming in Rwanda'), 'Rwanda');
  assert.equal(place('Gabriel Medina conquista tetracampeonato mundial de surfe no Havaí; vídeo', 'o Brasil voltou ao topo'), 'Hawaii');
  // Longer names win over the shorter names inside them
  assert.equal(detectPlace('Trail opens in New Mexico', '').country, 'United States');
  assert.equal(detectPlace('Maternal and Child Healthcare in Niger State', '').country, 'Nigeria');
  assert.equal(detectPlace('Forest saved in Papua New Guinea', '').region, 'Oceania');
});

test('region: the headline first, with continents, cities and nationalities', () => {
  const region = (t, e = '') => detectPlace(t, e)?.region ?? null;
  assert.equal(region('Caring for Ennals Pool: What a Former Cornish Clay Pit Taught Us About Helping Nature Recover'), 'Europe');
  assert.equal(region('From Shark Dives to Plastic Credits, Five Philippine Blue Economy Enterprises Prepare to Meet Investors'), 'Asia');
  assert.equal(region('New study finds that nearly 84 million Americans volunteered last year — a 24-year high'), 'North America');
  assert.equal(region('Lebanon and Sierra Leone show how free care cuts maternal mortality'), null, 'two regions: not known');
  assert.equal(region('Electric vehicles are now outselling gasoline cars in Europe'), 'Europe');
  assert.equal(region('Cientistas ajudam coalas a ter filhotes, repovoam parque e eles já são 25, após 20 anos'), 'Oceania');
  assert.equal(region('Growing Food Under Solar Panels: Swedish Broccoli Trial Shows Promise'), 'Europe');
  assert.equal(region('Restoring Forests in the Andes Mountains Brings Back Bears, Birds, and Water for Millions'), 'Latin America');
  assert.equal(region('Singing Amazon Driver Receives More than $5,000 After Viral Video'), null);
});

test('topic: wildlife is nature, giving is kindness, figures of speech are neither', () => {
  const is = (topic, title) => assert.equal(detectTopic(title, ''), topic, title);
  is('nature', 'Brazil protects another 44,000 hectares to conserve the jaguar in the Pantanal, the wetland with the highest density of these cats in the world');
  is('nature', 'Comunidades indígenas y campesinas conservan 2000 hectáreas de páramo para ayudar a enfrentar el cambio climático');
  is('kindness', 'They asked for 570 teddy bears for children without family at Christmas and the city sent 4,000');
  is('kindness', "Tennessee Fan Raises $21,000 to Fill Rival Team's Children's Hospital With Christmas Gifts");
});

test('topic: best keyword match, community by default', () => {
  assert.equal(detectTopic('Nerve implant restores bladder and bowel control in animals with spinal injury', ''), 'health');
  assert.equal(detectTopic('New flying frog species discovered at a lake high in Sulawesi’s rainforest mountains', ''), 'nature');
  assert.equal(detectTopic('Cadela Stella volta ao Recife pela Azul após tratamento contra câncer em SP', ''), 'health');
  assert.equal(detectTopic('Watershed moment', ''), 'community');
});
