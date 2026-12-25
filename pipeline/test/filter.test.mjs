import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULES, checkLink, concrete, fresh, goodOutcome, noAdvert, noBait, noHarm, noPromo, noRoundup, notDuplicate, runRules, similarTitles, sourceLink } from '../filter.mjs';
import { NOW, items, real } from './helpers.mjs';

// Runs one rule over real headlines that must pass and must fail.
function headlines(name, rule, { pass = [], fail = [] }, ctx) {
  test(name, () => {
    for (const t of pass) { const r = rule(real(t), ctx); assert.ok(r.pass, `should pass: ${t}\n  ${r.reason}`); assert.ok(r.reason); }
    for (const t of fail) { const r = rule(real(t), ctx); assert.ok(!r.pass, `should fail: ${t}`); assert.ok(r.reason); }
  });
}

test('fresh: 14 days or less, with a readable date', () => {
  const s = items.find((i) => i.title.startsWith('New York Becomes'));
  const at = (days) => ({ now: new Date(Date.parse(s.published) + days * 864e5) });
  assert.ok(fresh(s, at(0)).pass);
  assert.ok(fresh(s, at(14)).pass);
  assert.ok(!fresh(s, at(14.1)).pass);
  assert.ok(!fresh(s, at(-3)).pass, 'future date');
  assert.ok(!fresh({ ...s, published: null }, at(0)).pass, 'no date');
});

test('source-link: https only, and the page must answer', () => {
  const s = items[0];
  assert.ok(sourceLink(s).pass);
  assert.ok(!sourceLink({ ...s, url: s.url.replace('https:', 'http:') }).pass);
  assert.ok(!sourceLink({ ...s, url: '' }).pass);
  assert.ok(!sourceLink(s, { link: { ok: false, note: 'Source page did not open (HTTP 404)' } }).pass);
});

test('checkLink reports honestly what the server said', async () => {
  const reply = (status) => async () => new Response('', { status });
  assert.equal((await checkLink(items[0].url, reply(200))).ok, true);
  assert.equal((await checkLink(items[0].url, reply(404))).ok, false);
  const blocked = await checkLink(items[0].url, reply(403));
  assert.equal(blocked.ok, true);
  assert.match(blocked.note, /blocks automated checks/);
  assert.equal((await checkLink(items[0].url, async () => { throw new Error('ENOTFOUND'); })).ok, false);
});

test('not-duplicate: same link or nearly the same headline', () => {
  const a = items.find((i) => i.title.includes('Flying frog') || i.title.includes('flying frog'));
  assert.ok(notDuplicate(a, { others: items.filter((i) => i !== a) }).pass);
  assert.ok(!notDuplicate({ ...a, title: 'x', url: `${a.url}?utm_source=rss` }, { others: [a] }).pass, 'same link with tracking');
  assert.ok(!notDuplicate({ ...a, url: 'https://www.goodnewsnetwork.org/other/' }, { others: [a] }).pass, 'same headline elsewhere');
  assert.ok(similarTitles(a.title, a.title.toUpperCase() + '!'));
  assert.ok(!similarTitles('Mother Dingo Leads Stranger To Her Trapped Puppy In The Australian Desert', 'Three Kentucky Inmates Rush Into Burning Home to Save Grandmother and Two Young Children'));
});

headlines('no-bait', noBait, {
  pass: ['Tiny Colorado shrew is the first new US land mammal named in 88 years', 'EIB Climate Adaptation Investment in Europe Set to Double by 2030'],
  fail: ['Two Delivery Drivers Discovered a Bedridden Woman Living Alone. What They Did Next Changed Her Life', '20 boas ações que renovaram nossa fé na humanidade: Retrospectiva do bem 2026'],
});
test('no-bait: shouting and the phrases named in the brief', () => {
  const t = 'Tiny Colorado shrew is the first new US land mammal named in 88 years';
  for (const bad of [t.toUpperCase(), `${t}!!!`, "You won't believe this", 'This will melt your heart']) assert.ok(!noBait(real(bad)).pass, bad);
});

headlines('no-advert', noAdvert, {
  pass: ['Non-Verbal Autistic Man Recycles 1 Million Cans and Bottles, Raising $32K for Charity', 'MacKenzie Scott Donates Record $1 Billion to Feeding America', 'Seasons Greetings, Earthlings! NASA Unveils Reindeer, Angel, and Christmas Tree Made of Stars'],
  fail: ['Host gifts, decoded: gifts to bring and gifts to ditch this season', 'What to look for in a trusted casino before you start playing', 'Hot stuff: The best outdoor gear of 2026', 'Into the heat: Kathmandu expands its XT Series to cover all-year hiking'],
});
headlines('no-promo: press releases, pitches and business profiles', noPromo, {
  pass: ['Cadela Stella volta ao Recife pela Azul após tratamento contra câncer em SP', 'Delacour’s Langur Conservation Gets a Boost as One Vietnamese Forest Wins Protection', '49-YO Bihar Woman Turns Traditional Thekua & Gujiya Into a Rs 75 Crore Business', 'Bihar’s Valmiki Tiger Reserve Earns National Recognition as Tiger Numbers Rise From 10 to 54',
    'This Apple Award-winning app creates ‘real-life subtitles.’ The inventor was inspired by her own hearing loss', 'This AI Model Spots Hidden Risk Of Disability In Older Heart Failure Patients', 'Solar Panels Power Ohio Water Treatment Plant While Floating on its Reservoir', 'MacKenzie Scott Donates Record $1 Billion to Feeding America'],
  fail: ['Inspired by the 2001 Gujarat Earthquake, He Built a Startup to Strengthen India’s Space Capabilities', 'Uganda launches construction of FMD vaccine plant, targets 45 million doses annually', 'SCIDAR Partners with Three State Governments to Revitalise Six Primary Healthcare Centres, Commissions First Two Facilities',
    'This food packaging breaks down like an orange peel, and it’s made from seaweed', 'SANBI opens year-round garden and zoo access to international visitors', 'Cambridge researchers awarded European Research Council mid-career grants', 'EIB Climate Adaptation Investment in Europe Set to Double by 2030'],
});
test('no-promo: a plug named only in the page address', () => {
  assert.ok(!noPromo(real('At 22, She Learned to Stop Laughing Loudly in Uniform. At 57, This IPS Officer Wants No Woman to Shrink', 'https://thebetterindia.com/governance/ips-charu-sinha-spot-it-stop-it-workplace-handbook-working-wom-12933779')).pass);
});
test('no-advert: an outlet writing about itself, and donation appeals in the summary', () => {
  const t = 'Mongabay conquista Prêmio ARI/Banrisul com série sobre mercúrio na Amazônia';
  assert.ok(!noAdvert(real(t, 'https://brasil.mongabay.com/2026/12/x/')).pass);
  assert.ok(noAdvert(real(t, 'https://conexaoplaneta.com.br/x/')).pass);
  assert.ok(!noAdvert({ ...items[0], excerpt: 'Please donate today to support our work.' }).pass);
  assert.ok(noAdvert(real('Food Allergy Rates Have Fallen by One-Third 10 Years After New Infant Guidelines', undefined, 'new guidelines on introducing peanuts')).pass);
  assert.ok(!noAdvert(real('Introducing Breathe Easy, India: Solutions for Cleaner Air, All in One Place')).pass);
  assert.ok(!noAdvert({ ...items[0], title: `Sponsored: ${items[0].title}` }).pass);
});

headlines('no-roundup: listicles, horoscopes, podcasts, newsletters', noRoundup, {
  pass: ['Three Kentucky Inmates Rush Into Burning Home to Save Grandmother and Two Young Children', 'New Marine Species Discovered in Argentina: 57 Deep-Sea Finds in Just Two Weeks', 'Barber’s Custom Hairpieces Help Over 200 Kids Reclaim Confidence After Injuries'],
  fail: ['30 Feel-Good Movies to Watch Over and Over Again', '10 notable books on conservation and the environment published in 2026', '11 Indian Films That Told Stories of Courage, Culture & Communities This Year', 'Your Positive Weekly Horoscope: ‘Free Will Astrology’ by Rob Brezsny',
    'Podcast Transcript December 18th, 2026— Free birth care, safer social feeds and fewer oil imports: our last roundup of 2026', 'Safe water saved 3.8 million lives — and more good news from this week: December 19, 2026', 'Good News in History, December 22', 'What We’re Reading: Fog to the Rescue'],
});

headlines('no-harm: not mainly death, war, crime or abuse', noHarm, {
  pass: ['Lebanon and Sierra Leone show how free care cuts maternal mortality', 'Combatting trafficking: Giant African rats demonstrate scent detection skills at California zoo', 'How an Ex-IIT Bombay Researcher’s 26 Paintings Got 200+ Students Talking About Climate Change',
    'Bombas movidas a energia solar levam água limpa ao interior de Moçambique', 'Juiz se emociona ao libertar inocente após 19 anos de prisão nos EUA', 'A kangaroo escaped the illegal pet trade in Canada. Wildlife experts gave him a new start on 1,400 acres'],
  fail: ['Dozens of workers die in West Bengal coal mine explosion', 'Morte de bebê atacado por guaxinim reacende debate sobre domesticação de animais silvestres nos EUA', 'In memoriam: 94 lives devoted to nature', 'Más de mil personas reportadas como desaparecidas han sido halladas en cárceles del país', 'Armed drones could prolong Africa’s wars – and spark new ones'],
});

headlines('good-outcome: problem headlines fail everywhere', goodOutcome, {
  pass: ['After Losing Their Son, Couple in Their 70s Adopt Four Young Children Who Needed a Family', 'Rohingya refugees in Bangladesh use traditional agroforestry to restore degraded landscapes', 'This AI Model Spots Hidden Risk Of Disability In Older Heart Failure Patients'],
  fail: ['Cashew boom puts sacred forests under pressure', 'A tiger’s capture exposes fault lines in wildlife conservation and communication', 'Mínimo histórico: en el Arrecife Mesoamericano la cobertura de coral se redujo al 9 %', 'Declínio da pesca ornamental expõe disputa pelos igarapés do rio Negro'],
});
headlines('good-outcome: mixed sources must show something going right', goodOutcome, {
  pass: ['New flying frog species discovered at a lake high in Sulawesi’s rainforest mountains', 'Nova plataforma aproxima ciência e conservação de quase 190 mil espécies brasileiras', 'Indígenas e fazendeiros se unem para proteger corredor ecológico em MS'],
  fail: ['A human resource specialist in China admits men are prioritized in hiring decisions', 'Casi la mitad de los acuerdos mundiales sobre minerales críticos son secretos', 'Gatinha viajante dorme em rede no painel do caminhão e viraliza; vídeo'],
}, { mixed: true });

// Found on the live TV on 25 Dec 2026: a good word in the headline let bad news through.
headlines('good-outcome: mainly bad news fails, whatever else the headline says', goodOutcome, {
  pass: ['A traditional Sri Lankan salt pot may hold clues to reducing microplastics, study reveals', 'Freshwater Fish Populations Increased Over Last 1/4 Century, ‘Encouraging’ Numbers From England’s Rivers', 'Indigenous Climate Resilience Takes Root as Salish and Kootenai Tribes Piece Together Solutions Amid Funding Cuts', 'She Planted a Front-Yard Garden and Ended Up Growing a Community'],
  fail: ['First ‘state of the Arctic’ report published without NOAA support paints grim picture', 'Sri Lanka seizure highlights growing trade in unprotected insects and invertebrates', 'Indigenous hunters in Canada help scientists detect caribou disease, likely worsened by climate change', 'Dove population in Bangladesh grows after air rifle ban, but hunting and conflict continue', 'From fishing to cleaning rivers: How pollution changed lives of Pune fisherfolk'],
});
headlines('good-outcome: on mixed sources, "growing" alone is not a good outcome', goodOutcome, {
  fail: ['More swamp deer but fewer fawns in Manas’ growing population'],
}, { mixed: true });
// Made-up wording, to keep the pattern narrow.
test('good-outcome: a grim word that is overcome is not bad news', () => {
  for (const t of ['Toddler beats dire prognosis and walks again', 'New treatment reverses grim prognosis for rare cancer', 'Neighbours turn bleak lot into garden', 'Mangroves protect coast from worsening storms', 'Storm hits village, but hope remains as volunteers rebuild homes', 'Hospital sees more births but fewer deaths']) assert.ok(goodOutcome({ title: t }).pass, t);
});

headlines('concrete: advice, questions, opinion and service items fail', concrete, {
  pass: ['Both she and her street dog now have jobs', '17-YO Maharashtra Boy Builds Scrap Robot to Make Farming Easier', 'After 7 Nights of Searching in Assam’s Hills, Researchers Discover a New Gecko Species on a Roadside Wall', 'Menino que passou 6 anos à espera de adoção é adotado e terá família neste Natal; vídeo'].map(String),
  fail: ['Simply restoring biodiversity won’t make ecosystems healthier, say researchers', 'Nature Has Been Talking All Along. We’re Finally Learning to Listen.', 'Vovó Xuxa emociona gerações no Maracanã com megashow e pede “por um mundo melhor”', 'Your Summer Gardening Routine May Not Work in Winter. 5 Things to Change', 'Why Do Fresh Winter Peas Taste Sweeter? The Science Behind Every Little Pod', 'Fermented foods vs. probiotics: what your gut gets from each', 'Caribbean fish conservation must look beyond reefs (commentary)',
    'Can lab-grown coral save threatened reefs?', 'Concurso da ANPD abre 50 vagas com salário de R$ 17,7 mil em Brasília', 'Watershed moment', 'Improved weather monitoring could help mitigate cloudburst damage', '‘Designing Vaccines Takes Time’: The 1947 Discovery of Zika and India’s Race Towards a Vaccine'],
});
test('concrete: a who or where can come from the summary', () => {
  const s = items.find((i) => i.title.startsWith('This Apple Award-winning app'));
  assert.ok(concrete(s).pass);
});

test('runRules returns one named check per rule and needs all of them', () => {
  const good = runRules(items.find((i) => i.title.startsWith('New flying frog')), { now: NOW, mixed: true });
  assert.ok(good.pass);
  assert.deepEqual(good.checks.map((c) => c.rule), RULES.map((r) => r.id));
  assert.ok(good.checks.every((c) => c.label && c.reason));
  assert.ok(!runRules(real('Good News in History, December 22'), { now: NOW }).pass);
});
