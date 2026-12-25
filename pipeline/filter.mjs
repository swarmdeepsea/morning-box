// Plain, named rules. Each returns { pass, reason }. A story is accepted only if every rule passes.
// Rejections are saved with their reasons in data/rejected.json, which the site shows openly.
import { USER_AGENT, canonicalUrl, words } from './fetch.mjs';

const DAY = 864e5;
export const MAX_AGE_DAYS = 14;
const ok = (reason) => ({ pass: true, reason });
const no = (reason) => ({ pass: false, reason });
const hit = (re, s) => s.match(re)?.[0]?.trim();
const both = (s) => `${s.title}. ${s.excerpt}`;
// The rules read more of the summary than is shown: `lead` is its start, and is not stored.
const lead = (s) => s.lead ?? s.excerpt;

// ---------- 1. fresh
export function fresh(story, { now = new Date() } = {}) {
  if (!story.published) return no('The feed gives no readable publication date');
  const day = story.published.slice(0, 10);
  const age = (now - Date.parse(story.published)) / DAY;
  if (age < -1) return no(`Dated in the future (${day})`);
  return age <= MAX_AGE_DAYS ? ok(`Published ${day}, within ${MAX_AGE_DAYS} days of being picked`) : no(`Published ${day}, more than ${MAX_AGE_DAYS} days before it was checked`);
}

// ---------- 2. source link
export function sourceLink(story, { link } = {}) {
  if (!/^https:\/\/[^/\s]+\.[^/\s]+\//.test(story.url)) return no('The source link is not a full https address');
  if (!link) return ok('Links to the original article over https');
  return link.ok ? ok(link.note) : no(link.note);
}

export async function checkLink(url, fetchImpl = fetch) {
  const day = new Date().toISOString().slice(0, 10);
  try {
    const res = await fetchImpl(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(10_000) });
    await res.body?.cancel();
    if (res.ok) return { ok: true, note: `Source page opened (HTTP ${res.status}) on ${day}` };
    // These mean the server is there but refuses automated visits. Say so instead of claiming it opened.
    if ([401, 403, 429].includes(res.status)) return { ok: true, note: `Source site answered on ${day} but blocks automated checks (HTTP ${res.status})` };
    return { ok: false, retry: res.status >= 500, note: `Source page did not open (HTTP ${res.status})` };
  } catch (e) {
    return { ok: false, retry: true, note: `Source page did not open (${e.name === 'TimeoutError' ? 'timed out' : e.cause?.code || e.message})` };
  }
}

// ---------- 3. not a duplicate
const STOP = new Set('a an the of in on at to for and or with by from is are was were be as it its this that after into over how o os as e de da do das dos em no na um uma para por com que el la los las y del en un una con se su al'.split(' '));
export const titleKey = (title) => new Set(title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter((w) => !STOP.has(w)) ?? []);
export function similarTitles(a, b) {
  const [x, y] = [titleKey(a), titleKey(b)];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared >= 3 && shared / (x.size + y.size - shared) >= 0.7;
}
export function notDuplicate(story, { others = [] } = {}) {
  const url = canonicalUrl(story.url);
  const same = others.find((o) => canonicalUrl(o.url) === url);
  if (same) return no('Same link as a story already in the box');
  const near = others.find((o) => similarTitles(o.title, story.title));
  return near ? no(`Nearly the same headline as "${near.title}" (${near.source})`) : ok('No other story has the same link or headline');
}

// ---------- 4. no bait
const BAIT = words([
  "you won['’]t believe", "won['’]t believe", 'will (?:melt|warm|break|restore|make you|bring you|leave you|give you|blow)', '(?:melt|melts|melting|warm|warms) (?:your|our|hearts?)',
  'heart-?melting', 'restore[sd]? (?:your |our |my )?faith', 'renovaram nossa fé', 'what happen(?:s|ed) next', 'what (?:they|he|she) did next', 'this is why', 'jaw-?dropping', 'mind-?blowing',
  'internet (?:is|in tears|loses)', 'goes? viral', 'in tears', 'grab (?:the|your) tissues', 'number \\d+ will', 'wait (?:until|till) you', 'no vas a creer', 'não vai acreditar', 'vai te emocionar', 'te hará llorar',
].join('|'));
export function noBait(story) {
  const t = story.title;
  const phrase = hit(BAIT, t);
  if (phrase) return no(`Bait wording: "${phrase}"`);
  if (/[!?]{2,}/.test(t) || (t.match(/!/g)?.length ?? 0) > 1) return no('Repeated exclamation or question marks');
  const letters = t.match(/\p{L}/gu) ?? [];
  const caps = t.match(/\p{Lu}/gu) ?? [];
  if (letters.length > 12 && caps.length / letters.length > 0.7) return no('Headline is all capitals');
  if (/(?:\b[A-Z]{4,}\b[\s,]*){3,}/.test(t)) return no('Several words shouted in capitals');
  return ok('Headline is free of bait wording and shouting');
}

// ---------- 5. no advert or appeal
const PROMO = words([
  'sponsored(?: content| post)?(?= by|:|$)', 'advertorial', 'paid (?:post|partnership|content)', 'in partnership with', 'partner content', 'promo code', 'discount', 'coupon', 'black friday', 'cyber monday', 'gift guide', 'gift ideas', 'host gifts',
  'shop (?:now|the)', 'buy now', 'use code', 'giveaway', 'best deals', 'casino', 'betting', 'patrocinado', 'publieditorial', 'contenido patrocinado', 'conteúdo de marca', 'cupom', 'press release',
  '(?:please )?donate (?:now|today|here)', 'support our', 'all in one place', 'integration launch', '\\p{L}+ series to cover', 'outdoor gear', 'help us (?:reach|raise|keep|fund|continue)', 'make a donation', 'give today', 'matching gift', 'end-of-year appeal', 'vakinha', 'faça uma doação', 'haz una donación',
  'join our', 'call for (?:applications|entries|papers|proposals)', 'apply (?:now|by)', 'register now', 'subscribe', 'subscribers', 'we(?:’|\')re hiring', 'job opening', 'inscrições abertas', 'webinar',
].join('|'));
export function noAdvert(story) {
  // An outlet writing about itself: its web name appears in its own headline.
  const self = new URL(story.url).hostname.split('.').reduce((a, b) => (b.length > a.length ? b : a));
  if (self.length >= 8 && story.title.toLowerCase().replace(/[^a-z0-9]/g, '').includes(self)) return no('The outlet is writing about itself');
  const phrase = hit(/^introducing\b/i, story.title) ?? hit(PROMO, both(story));
  return phrase ? no(`Reads as an advert, appeal or call to sign up: "${phrase}"`) : ok('Not an advert, sponsored post or appeal');
}

// ---------- 6. no promotion
// An organisation may be named, and often is: "Hospital saves...", "Startup's filter cleans 40 lakes". What is turned
// away is an announcement about the organisation itself, or a pitch for something nobody can point to a result of.
const RELEASE = [
  [/\bpartners? (?:with|up)\b|\b(?:signs?|signed|inks?) (?:an? )?(?:\p{L}+ )?(?:mou|memorandum|agreement|deal|partnership)\b|\bcollaboration agreements?\b/iu, 'announces a partnership'],
  [/\b(?:begins?|commences?|launch(?:es)?|starts?|breaks? ground on) (?:the )?construction\b|\bset to (?:build|open|launch|double)\b|\b(?:plans?|aims?|targets?|moves?|seeks?) to (?:build|launch|establish|open|double|become)\b/iu, 'announces a plan, not a result'],
  [/\b(?:awarded|wins?|won|secures?|receives?|gets?|raises?)\b.{0,60}\b(?:grants?|funding|investment|seed round|series [a-c])\b|\b(?:investment|funding)\b.{0,40}\b(?:boost|set to|doubles?)\b|\bfunding round\b/iu, 'announces money, not what it did'],
  [/\b(?:new members|appoints?|appointed|names? new (?:ceo|chair|director|head)|joins? the (?:board|network)|grand prize winner|annual membership|international visitors|access to international)\b/iu, 'organisation news'],
  [/\b(?:policy|practical|new) guide (?:at|for|to)\b|\b(?:launch(?:es|ed)?|unveils?|releases?) (?:an? |its |the )?(?:new )?(?:platform|app|portal|report|programme|program|initiative|campaign|strategy|hub|course|school)\b/iu, 'launch announcement'],
  [/\bsupport helps\b|\bleads? work on\b|\bhighlights? (?:the )?(?:importance|role)\b|\bmarks? .{0,30}\b(?:day|anniversary) (?:with|by)\b/iu, 'an organisation describing its own work'],
];
const PITCH = [
  [/^(?:this|these|a|the) (?:new |tiny |smart |portable |wearable |self-[\p{L}]+ |ai )*(?:[\p{L}-]+ ){0,2}?(?:packaging|device|gadget|film|wearable|material|fabric|platform|startup|start-up|product|chatbot)\b(?! (?:wins?|won|saves?|saved|helps?|helped))|^(?:this|a) new (?:app|tool)\b/iu, 'a product pitch'],
  [/\b(?:builds?|built|founded|founds|launch(?:es|ed)?|starts?|started|quits? .{3,30} to (?:build|start|launch)) (?:an? |his |her |their )(?:[\p{L}-]+ ){0,2}(?:start-?up|company|brand|business)\b/iu, 'a business profile'],
  [/\b(?:could|will) (?:soon )?(?:be|hit|arrive|reach) (?:on |in )?(?:[\p{L}-]+ )?(?:shelves|stores|market)\b|\bpre-?orders?\b|\bcrowdfund\p{L}*|\bkickstarter\b/iu, 'a product that is not out yet'],
  [/\b(?:her|his|their|my|the|a|new) (?:new |first |latest |debut )?(?:book|handbook|memoir|guidebook|course|album)\b(?! (?:club|drive|donation|bank|librar))/iu, 'promotes a book or course'],
  [/\b(?:become a member|membership|join (?:us|the club)|sign up|early access|waitlist|tickets? (?:on sale|available))\b/iu, 'asks people to join or buy'],
];
export function noPromo(story) {
  for (const [re, kind] of RELEASE) { const m = hit(re, story.title); if (m) return no(`Reads like a press release, ${kind}: "${m}"`); }
  // Some publishers name the thing being promoted only in the address.
  if (/[-/](?:handbook|guidebook|book-launch)(?:[-/]|$)/i.test(story.url)) return no('Reads like a promotion, promotes a book or course: named in the page address');
  for (const [re, kind] of PITCH) {
    const m = hit(re, story.title) ?? (/book|out yet|join or buy/.test(kind) ? hit(re, lead(story)) : undefined);
    if (m) return no(`Reads like a promotion, ${kind}: "${m}"`);
  }
  return ok('Not a press release, a product pitch or a business profile');
}

// ---------- 7. no roundup
const LIST = [
  [/^(?:the |our |top |os |as |las |los )*(?:\d{1,3}|two|three|four|five|six|seven|eight|nine|ten|cinco|seis|sete|siete|dez|diez)\s+(?:[\p{L}'’-]+\s+){0,4}?(?:things?|ways?|tips?|reasons?|facts?|ideas?|movies?|films?|books?|stories|photos|pictures|recipes|places|gifts?|quotes|moments|games|habits|lessons|foods?|plants|questions|changes|dicas|formas|maneiras|motivos|razones|ideias|consejos|livros|libros|filmes|lugares|ações|histórias|historias|notícias|noticias)(?!\p{L})/iu, 'Listicle'],
  [/(?:these|here are|top|best|estas?|estos|veja|confira)\s+(?:the\s+)?\d+/iu, 'Listicle'],
  [/\b\d{1,2} (?:\p{L}+ ){1,4}(?:who|that|we loved)\b/iu, 'Listicle'],
  [/\b\d+ (?:good news stories|notable books|best|things to|ways to|tips)\b/iu, 'Listicle'],
  [words('horoscopes?|horóscopo|zodiac|signos do zodíaco|astrolog\\p{L}+'), 'Horoscope'],
  [words('podcast|episode \\d+|episódio|episodio|transcript|listen now'), 'Podcast'],
  [words("newsletter|good news in history|good news (?:from )?this week|more good news|this week(?:['’]s)? (?:in|good)|week in|year in (?:review|photos|pictures)|weekly|round-?up|what we['’]re reading|most[- ]read|top stories|stories of the year|best of 20\\d\\d|retrospectiva|resumen (?:de|del)|as mais lidas|digest|quiz|los mejores|as melhores|os melhores|balance ambiental|pictures of|crossword|photo essay|in photos|photos of the"), 'Roundup or regular column'],
];
export function noRoundup(story) {
  for (const [re, kind] of LIST) { const m = hit(re, story.title); if (m) return no(`${kind}: "${m}"`); }
  const inText = hit(words('in this episode|this week on the podcast|listen to the episode|welcome to (?:our|the|this) (?:weekly|newsletter)|horoscope'), story.excerpt);
  return inText ? no(`Podcast or newsletter: "${inText}"`) : ok('A single story, not a list, podcast or newsletter');
}

// ---------- 8. no harm
// Lives saved and falling death rates are good news, so those phrases are removed before looking.
const LIFTED = new RegExp([
  "(?:cut|cuts|cutting|reduc\\p{L}+|lower\\p{L}*|slash\\p{L}*|prevent\\p{L}*|avert\\p{L}*|fewer|halv\\p{L}+|combat\\p{L}*|end|ending|ends|stop\\p{L}*|against|drop in|fall in|decline in|reduz\\p{L}*|evita\\p{L}*)\\s+(?:[\\p{L}\\d%’'-]+\\s+){0,5}?(?:deaths?|mortality|dying|violence|poaching|trafficking|mortes?|muertes?|mortalidade|violência|violencia|crime)",
  '(?:deaths?|mortality|crime|violence|poaching|mortes|muertes|mortalidade)(?: rates?)?\\s+(?:[\\p{L}\\d%-]+\\s+){0,2}?(?:falls?|fell|drops?|dropped|declin\\p{L}+|plummet\\p{L}*|down|cai|caem|baja\\p{L}*)',
  '(?:saved?|rescued?|salv\\p{L}+|resgat\\p{L}+) (?:[\\p{L}\\d-]+\\s+){0,4}?from (?:death|dying|drowning|slaughter|abuse)',
  '(?:war|army|navy|military|wwii|world war ii) (?:veterans?|hero(?:es)?)', 'near-death', 'sneak attack', 'escap\\p{L}+ (?:from )?(?:the |an? )?illegal', '(?:liberta\\p{L}*|frees?|freed|innocent|inocente).{0,40}(?:prison|prisão)', 'anti-poaching', 'ex-poachers?', 'former poachers?', 'post-war', 'cold war',
].join('|'), 'giu');
const HARM_TITLE = words([
  'dead', 'deaths?', 'dies', 'died', 'dying', 'die', 'kill(?:s|ed|ing|er)?', 'murder\\p{L}*', 'homicide', 'suicide', 'funeral', 'obituary', 'in memoriam', 'remembering', 'tribute to', 'passes away', 'mourn\\p{L}*', 'fatal\\p{L}*', 'corpse', 'grave',
  'war', 'wars', 'warfare', 'airstrikes?', 'bomb(?:s|ed|ing|ings)?', 'missiles?', 'drones? strikes?', 'genocide', 'massacre', 'terroris\\p{L}*', 'troops', 'militar(?:y|ized)', 'invasion', 'besieged?', 'armed',
  'crimes?', 'criminal\\p{L}*', 'arrest\\p{L}*', 'jailed', 'prison', 'trafficking', 'traffickers?', 'smuggl\\p{L}*', 'kidnap\\p{L}*', 'robbery', 'fraud', 'scam', 'poach(?:ing|ers?)', 'shooting', 'gun violence', 'stabbing', 'attacks?', 'illegal(?:ly)?',
  'abuse\\p{L}*', 'rape\\p{L}*', 'assault\\p{L}*', 'harass\\p{L}*', 'tortur\\p{L}*', 'violence', 'violent', 'exploitation', 'repression', 'persecut\\p{L}*',
  'mort[eo]s?', 'morta', 'morre\\p{L}*', 'morreu', 'matar', 'matou', 'assassin\\p{L}+', 'guerra', 'crimes?', 'criminos\\p{L}+', 'preso', 'prisão', 'tráfico', 'violência', 'estupro', 'abuso', 'ataque', 'atacad\\p{L}+', 'apreendid\\p{L}+', 'garimpo', 'luto', 'velório',
  'muert[eo]s?', 'muerta', 'muere\\p{L}*', 'murió', 'asesin\\p{L}+', 'crimen', 'narco\\p{L}*', 'violencia', 'desaparecid[oa]s', 'cárcel', 'ilegal\\p{L}*', 'guerrilla', 'minería ilegal', 'armad[oa]s?',
].join('|'));
const HARM_TEXT = words('were killed|was killed|have been killed|shot dead|murdered|death toll|died (?:at|in|on|after|from)|passed away|airstrikes?|genocide|massacre|sexual (?:abuse|assault|violence)|morreram|morreu|foi morto|foram mortos|fueron asesinad\\p{L}+|murieron|falleció|faleceu');
export function noHarm(story) {
  const title = story.title.replace(LIFTED, ' '), excerpt = lead(story).slice(0, 220).replace(LIFTED, ' ');
  const word = hit(HARM_TITLE, title) ?? hit(HARM_TEXT, excerpt);
  return word ? no(`Looks to be mainly about death, war, crime or abuse: "${word}"`) : ok('Not mainly about death, war, crime or abuse');
}

// ---------- 9. good outcome
// Problem headlines are turned away from every feed. Feeds that also carry ordinary news
// ("mixed" in sources.json) must also show something going right.
const PROBLEM = words([
  'exposes?', 'fault lines', 'scrutiny', 'gaps? persist\\p{L}*', 'broken promises', "won['’]t", 'threat(?:s|en|ens|ened|ening)?', 'under (?:threat|pressure|siege)', 'at risk', 'risks?', 'in danger', 'endangering', 'crisis', 'crises', 'collaps\\p{L}+', 'declin(?:e|es|ing)', 'disappear\\p{L}*', 'vanish\\p{L}*', 'loses?', 'losing', 'loss', 'worsen\\p{L}*', 'worst',
  'fear', 'fears', 'alarm\\p{L}*', 'warn(?:s|ed|ing|ings)?', 'conflicts?', 'controvers\\p{L}+', 'lawsuits?', 'sue[sd]?', 'protest\\p{L}*', 'opposition', 'oppose[sd]?', 'fail(?:s|ed|ure|ures|ing)?', 'hardships?', 'struggl\\p{L}+', 'suffer\\p{L}*', 'pollut\\p{L}+', 'contaminat\\p{L}+', 'toxic', 'deforestation', 'destr(?:oy|uct)\\p{L}*', 'damag\\p{L}+', 'drought', 'poor monsoon', 'floods?', 'wildfires?', 'outbreak',
  'delay(?:s|ed)?', 'stalled', 'backlash', 'anti-lgbtq\\+?', 'discriminat\\p{L}+', 'inequalit\\p{L}+', 'displac\\p{L}+', 'evict\\p{L}+', 'burden', 'shortages?', 'hunger', 'rotten', 'blocked', 'concerns?', 'hidden (?:cost|risk)', 'junk-food effect', 'not in my backyard', 'fall(?:s|ing)? short', 'needs? (?:long-term|urgent)', 'too late', 'must', 'should', 'without (?:water|power)', 'extinct(?:ion)?', 'invasive', 'outpaced', 'puts? .{3,40} to the test',
  'ameaça\\p{L}*', 'risco', 'crise', 'desmatamento', 'polêmica', 'alerta\\p{L}*', 'denúncia\\p{L}*', 'denuncia\\p{L}*', 'disputa', 'declínio', 'invasor\\p{L}*', 'contaminação', 'poluição', 'seca', 'enchente', 'investigação', 'perde\\p{L}*', 'deve(?:m)?', 'sumiram',
  'amenaza\\p{L}*', 'riesgo', 'crisis', 'deforestación', 'polémica', 'alarma', 'derrames?', 'mínimo histórico', 'contaminación', 'acciones judiciales', 'sequía', 'conflictos?', 'pérdida', 'perder', 'grietas', 'rechazo', 'sin control', 'asedio', 'expuls\\p{L}+', 'despojo', 'temor', 'vulner\\p{L}+', 'impactos?', 'debe(?:n)?', 'megaminer\\p{L}+',
].join('|'));
// Whole phrases that stay bad news whatever else the headline says: "help detect a disease, likely worsened by climate change".
// Single words such as "grim", "dire" or "worsening" are not enough: "beat dire prognosis" is good news.
const GRIM = words([
  '(?:paints?|painted) (?:an? )?(?:\\p{L}+ )?(?:grim|bleak|dire|dark|worrying) (?:picture|outlook)', '(?:grim|bleak|dire) (?:picture|outlook|warnings?|news|reality)', 'worsened by', 'gets? worse', 'seizures? (?:highlights?|exposes?|reveals?|shows?)',
  'how (?:pollution|climate change|deforestation|mining|drought) (?:changed (?:the )?li(?:fe|ves)|ruined|hurts?|threatens?)',
  'but (?:\\p{L}+ ){0,4}?(?:conflicts?|threats?|risks?|problems?|dangers?|hunting|poaching|pollution|losses) (?:continues?|persists?|remains?)',
].join('|'));
// A problem word next to one of these is usually a problem being solved.
const SOLVED = words([
  'protect\\p{L}*', 'sav(?:e|es|ed|ing)', 'restor\\p{L}+', 'rescu\\p{L}+', 'recover\\p{L}*', 'rebound\\p{L}*', 'revers(?:e|es|ed|ing)', 'reviv\\p{L}+', 'return(?:s|ed)?', 'reintroduc\\p{L}+', 'overcom\\p{L}+', 'defeat\\p{L}*', 'win(?:s|ning)?', 'won', 'solv\\p{L}+', 'cure[sd]?', 'treat(?:s|ed|ment)', 'clean(?:s|ed|ing)?', 'removes?', 'removed', 'reduc\\p{L}+', 'cuts?', 'curb\\p{L}*', 'ends?', 'ended', 'ban(?:s|ned)?', 'prevent\\p{L}*', 'reclaim\\p{L}*', 'combat\\p{L}*', 'beat(?:s|ing)?', 'hedge against', 'taking on', 'take on', 'helps?', 'helped', 'back from', 'no longer', 'despite', 'adopt\\p{L}*', 'refuse\\p{L}* to let', 'detect\\p{L}*', 'spots', 'lower\\p{L}*',
  'proteg\\p{L}+', 'salv\\p{L}+', 'resgat\\p{L}+', 'rescat\\p{L}+', 'recuper\\p{L}+', 'restaur\\p{L}+', 'reduz\\p{L}*', 'reduc\\p{L}+', 'combat\\p{L}+', 'conserva(?:m|n|r)?', 'enfrentar', 'vence\\p{L}*', 'cura', 'renasc\\p{L}+', 'volta(?:m)?', 'vuelve\\p{L}*',
].join('|'));
const POSITIVE = words([
  'launch\\p{L}*', 'open(?:s|ed)', 'approv(?:e|es|ed)', 'award(?:s|ed)?', 'prize', 'crown(?:s|ed)', 'first', 'new (?:[\\p{L}-]+ ){0,3}?(?:species|treatment|vaccine|therapy|school|park|reserve|hope|life|route|method|tool)', 'discover(?:s|ed)?', 'identified', 'named', 'breakthrough', 'record (?:high|number)', 'success\\p{L}*', 'thriv\\p{L}+', 'reborn', 'rebuild\\p{L}*', 'revitali[sz]\\p{L}+', 'improv\\p{L}+', 'train(?:s|ed)', 'empower\\p{L}*', 'teach(?:es)?', 'built', 'builds?', 'creat(?:e|es|ed)', 'plant(?:s|ed) ', 'grow(?:s|n)', 'celebrat\\p{L}+', 'donat\\p{L}+', 'free(?:s|d)', 'heal(?:s|ed|ing)', 'expand(?:s|ed)', 'secur(?:e|es|ed)', 'complete[sd]?', 'turn(?:s|ed) .{3,60} into', 'detects?', 'breath\\p{L}* new',
  'lança\\p{L}*', 'aprova\\p{L}*', 'prêmio', 'premi\\p{L}+', 'conquista\\p{L}*', 'primeir[oa]', 'nov[oa]s? (?:espécies?|plataforma|parque|reserva|tratamento|vacina)', 'descobr\\p{L}+', 'descobert\\p{L}+', 'emocion\\p{L}+', 'surpresa', 'adotad\\p{L}+', 'homenage\\p{L}+', 'gratuit\\p{L}+', 'doar', 'alegrar', 'sorrir', 'solidári\\p{L}+', 'ajud\\p{L}+', 'sobreviv\\p{L}+', 'supera', 'nota máxima', 'bolsa', 'sonho', 'mandou', 'costura', 'cria(?:m|ram|da|do)?', 'ganha\\p{L}*', 'une(?:m)?', 'inaugur\\p{L}+', 'nasce\\p{L}*', 'doa(?:m|ram|ção)?', 'aproxima', 'sem derrubar', 'comemora\\p{L}*', 'liberta\\p{L}*', 'solt[oa]s?',
  'lanza\\p{L}*', 'aprueba\\p{L}*', 'premio', 'logr\\p{L}+', 'primer[oa]?', 'nuev[oa]s? (?:especies?|parque|reserva|tratamiento|vacuna)', 'descubr\\p{L}+', 'descubiert\\p{L}+', 'crea(?:n|ron)?', 'gana\\p{L}*', 'nace\\p{L}*', 'renace\\p{L}*', 'transform\\p{L}+',
].join('|'));
export function goodOutcome(story, { mixed = false } = {}) {
  const grim = hit(GRIM, story.title);
  if (grim) return no(`Headline is mainly bad news: "${grim}"`);
  const problem = hit(PROBLEM, story.title);
  const solved = hit(SOLVED, story.title);
  if (problem && !solved) return no(`Headline is about a problem, with nothing solved: "${problem}"`);
  if (!mixed) return ok(solved ? `Headline shows something going right: "${solved}"` : 'From a dedicated good-news source, and the headline is not about a problem');
  const good = solved ?? hit(POSITIVE, story.title);
  return good ? ok(`Headline shows something going right: "${good}"`) : no('This source also carries ordinary news, and the headline shows no clear good outcome');
}

// ---------- 10. concrete event
const ADVICE = [
  [/^how to\b|\bhow to\b.*\b(?:your|you)\b|^cómo (?!.*\b(?:logr|recuper|salv|proteg))|^como (?:fazer|usar|escolher|evitar|cuidar)/iu, 'Advice'],
  [/^(?:why|when|what|which|who|where|is|are|can|could|do|does|should|will|qué|que|por qué|por que|quando|cuándo)\b(?!.*\b(?:rescued|saved)\b)/iu, 'Explainer or question'],
  [/\bhow (?:\p{L}+ ){1,5}(?:are|is|can|works?|powers?)\b(?! (?:winning|saving|helping|bringing|rescuing|protecting|turning|reviving|restoring))/iu, 'Explainer'],
  [/^[^:–—]*\b(?:could|might) (?:soon |help|become|be)\b/iu, 'Speculation'],
  [/^join\b/iu, 'Invitation'],
  [/\bwon['’]t\b/iu, 'Says what does not work'],
  [/\b1[5-9]\d\d\b/u, 'About the past'],
  [words('concurso|sorteio|apostas|mega da virada|inscrições|line-?up|se declara|marido|juros|imposto|superlua|horários|\\d+º salário|novo filme|completa \\d+ anos|a fazenda|bbb|red carpet|megashow|net worth'), 'Service notice or celebrity item'],
  [/^¿|\?\s*$/u, 'Question'],
  [/\b(?:you|your|you['’]re|yours|we['’](?:re|ve)|você|vocês|sua região|tu|tus|usted)\b/iu, 'Talks to the reader'],
  [words("tips|guide to|explained|explainer|things to know|here['’]s (?:how|why|what)|what to know|commentary|opinion|op-ed|editor['’]s review|editorial|opinião|opinión|comentario|comentário|q&a|interview|entrevista|review|analysis|recipe|receita|receta|facts|vs\\.?|a beginner|step[- ]by[- ]step|dicas|saiba|entenda|veja como|confira|curated conversations|the (?:magnificent )?history of|the science (?:of|behind)|the case for|the future of|inside (?:a|the)|in defen[cs]e of|report 20\\d\\d|workshop report"), 'Advice, opinion or background'],
];
const ACTION = words([
  // English, present and past
  '(?:re)?(?:launch|open|help|rescu|sav|protect|restor|donat|rais|build|creat|plant|train|teach|win|award|crown|approv|pass|ban|cut|reduc|discover|identif|nam|reveal|find|turn|transform|bring|giv|deliver|return|reunit|adopt|complet|finish|reach|break|set|develop|invent|design|test|treat|cur|heal|recycl|power|support|provid|offer|join|partner|commission|celebrat|recogni[sz]|honou?r|graduat|receiv|earn|clear|clean|remov|replac|expand|doubl|tripl|grow|releas|welcom|host|publish|record|spot|captur|track|map|detect|demonstrat|show|prov|swim|walk|run|cycl|kayak|climb|sing|perform|paint|knit|cook|feed|serv|collect|deploy|install|introduc|adapt|switch|mov|keep|recover|reviv|rebound|reclaim|secur|sign|agree|vot|elect|lift|surpris|thank|stop|rush|pull|carry|driv|lead|spend|pay|fund|invest|end|start|begin|becom|get|tak|mak|us|work|unit|hatch|breed|spawn|thriv|mark|reproduc|revitali[sz]|sell|craft|connect|empower|pioneer|achiev|beat|overcom|solv|convert|swap|volunteer|gather|team|fulfil|fulfill|mentor|share|solder|repair|fix|scale|free|light|cross)(?:e|es|s|ed|d|ied|ies|ning|ting|ing)?',
  'bans?', 'built', 'increas(?:e|es|ed)', 'fallen', 'fell', 'rise', 'rises', 'rose', 'outliv(?:e|es|ed)', 'flourish(?:es|ed)?', 'escaped?', 'refuses?', 'follow(?:s|ed)?', 'sees?', 'outsell(?:s|ing)?', 'taught', 'won', 'found', 'brought', 'gave', 'given', 'broke', 'grew', 'grown', 'led', 'became', 'become', 'got', 'took', 'made', 'kept', 'paid', 'ran', 'swam', 'sang', 'sold', 'fed', 'drove', 'began', 'reborn', 'beat', 'set', 'found', 'saving', 'have now', 'now ha(?:s|ve)', 'has been', 'have been', 'will',
  // Portuguese
  '(?:aprov|lanç|resgat|salv|cri|ajud|do|ganh|conquist|descobr|inaugur|plant|constr[uó]|transform|volt|receb|realiz|emocion|libert|proteg|recuper|vir|faz|fez|abr|oferec|oferecer|encontr|devolv|adot|un|lev|torn|reduz|desenvolv|consegu|venc|entreg|homenage|pag|form|celebr|compr|troc|limp|achar?|regist|cheg|segu|nasc|surpreend|mand|aproxim|prepar|costur|us|sobreviv|super|ampli|tir)(?:a|am|ou|aram|e|em|eu|eram|iu|iram|i|z|ou-se)',
  'vai', 'vão', 'fez', 'faz', 'fazem', 'viraliza', 'vira', 'acham', 'é', 'está', 'terá',
  // Spanish
  '(?:aprueb|lanz|rescat|salv|cre|ayud|don|gan|logr|descubr|inaugur|plant|constru|transform|vuelv|recib|proteg|conserv|recuper|restaur|abr|ofrec|encuentr|un|reduc|desarroll|entreg|celebr|identific|regres|nac|declar|renac)(?:a|an|ó|aron|e|en|ió|ieron|io|yó)',
].join('|'));
const ACTOR = words([
  '(?:wo)?m[ae]n', 'boys?', 'girls?', 'couple', 'mother', 'father', 'mom', 'dad', 'grandm\\p{L}+', 'grandfather', 'grandpa', 'sisters?', 'brothers?', 'famil(?:y|ies)', 'kids', 'child(?:ren)?', 'teens?', 'teenagers?', 'students?', 'teachers?', 'schools?', 'doctors?', 'nurses?', 'surgeons?', 'scientists?', 'researchers?', 'engineers?', 'farmers?', 'fishers?', 'villagers?', 'neighbou?rs', 'volunteers?', 'residents', 'officers?', 'drivers?', 'barber', 'firefighters?', 'communit(?:y|ies)', 'tribes?', 'village', 'city', 'town', 'company', 'startup', 'nonprofit', 'charity', 'university', 'hospital', 'museum', 'zoo', 'park', 'team', 'artists?', 'inventor', 'veterans?', 'inmates', 'dogs?', 'cats?', 'puppy', 'species', 'project', 'court', 'trial', 'government', 'council', 'group', 'network', 'app', 'fans?', 'strangers?', 'entrepreneurs?', 'she', '\\d+-(?:yo|year-old)',
  'cientistas', 'pesquisador\\p{L}*', 'indígenas', 'moradores', 'menin[oa]s?', 'mulher(?:es)?', 'homem', 'jovem', 'professor\\p{L}*', 'estudantes?', 'médic\\p{L}+', 'cachorr\\p{L}+', 'cadela', 'gat[oa]', 'família', 'casal', 'juiz', 'senado', 'câmara', 'brasileir\\p{L}+', 'crianças?', 'idos[oa]', 'mãe', 'pai',
  'científicos', 'comunidades?', 'mujer(?:es)?', 'hombres?', 'niñ[oa]s?', 'jóvenes', 'pueblo', 'campesin\\p{L}+', 'familias?',
].join('|'));
// A capitalised word in running text that is not the first word of a sentence.
const NAMED = /[\p{Ll},;:)’'”"] (?:the |a |an )?(?!(?:I|English|Christmas|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b)\p{Lu}[\p{L}.’'-]+/u;
export function concrete(story) {
  for (const [re, kind] of ADVICE) { const m = hit(re, story.title); if (m) return no(`${kind}, not a specific event: "${m}"`); }
  const act = hit(ACTION, story.title);
  if (!act) return no('Headline does not say what somebody did');
  const who = story.place ?? hit(ACTOR, story.title) ?? hit(NAMED, lead(story))?.replace(/^\S?\s*(?:the |an? )?/, '');
  return who ? ok(`Names who or where ("${who}") and what happened ("${act}")`) : no('Does not name who did it or where');
}

export const RULES = [
  { id: 'fresh', label: 'Recent', test: fresh },
  { id: 'source-link', label: 'Source page opens', test: sourceLink },
  { id: 'not-duplicate', label: 'Not a repeat', test: notDuplicate },
  { id: 'no-bait', label: 'No bait', test: noBait },
  { id: 'no-advert', label: 'Not an advert or appeal', test: noAdvert },
  { id: 'no-promo', label: 'Not a promotion', test: noPromo },
  { id: 'no-roundup', label: 'One story, not a list', test: noRoundup },
  { id: 'no-harm', label: 'Not about harm', test: noHarm },
  { id: 'good-outcome', label: 'Something went right', test: goodOutcome },
  { id: 'concrete', label: 'A real event', test: concrete },
];

export function runRules(story, ctx = {}) {
  const checks = RULES.map(({ id, label, test }) => ({ rule: id, label, ...test(story, ctx) }));
  return { pass: checks.every((c) => c.pass), checks };
}
