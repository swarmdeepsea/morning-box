// "Today's 7": seven stories for one date, kept for the whole day even when new stories arrive.
//
// Every story gets a score from its headline. The rules are below, and nothing else counts:
//   +3  topic is kindness            +2  topic is nature or community
//   +3  a person or an animal does something ("Barber ... Help")
//   +2  a named place                +2  90 characters or fewer
//   +1  full three captions
//   -4  a colon ("The Return: ..."), the mark of a series title
//   -4  policy, politics or public money
//   -4  business or a product launch
//   -3  opens like a feature ("How", "Meet", "This", "The Architect Who")
//   -3  alarming words ("fireball", "deadly"), even when it ends well
//   -3  a summary about loss or illness, which the TV would show next
//   -2  more than 7 days old
// Family-friendly: a story whose headline or summary has an adult theme (strippers, sex work, nudity, porn, drugs, events built
// around alcohol) is never one of the seven. It stays in the TV Guide. Whole words only, and words with an everyday meaning
// count only in company: "wine festival" but not "wine bottles", "drug dealer" but not "cancer drug", never "sex education".
// Only stories with a summary of 40 characters or more take part. At most 2 of the seven are shown in another language.
// Seven are then taken from the top, spread over regions, sources and topics. A story under 4 points gets in only
// if the day is too thin without it, and nothing repeats within 14 days while there are others.
// The best African and the best Asian story of the last 14 days get a place first, but only with 4 points or more.
// The opener is the best one in which a person or an animal does something.
import { createHash } from 'node:crypto';
import { words } from './fetch.mjs';

export const SEVEN = 7;
const RULES = 6, MIN_SUMMARY = 40, MAX_ORIGINALS = 2; // raise when the scoring changes, so that today is chosen again
const KEEP_DAYS = 14;
const luck = (date, id) => createHash('sha256').update(`${date}:${id}`).digest('hex');

const WHO = words(`man|men|woman|women|boy|boys|girl|girls|child|children|kid|kids|baby|babies|newborn|teen|teens|teenager|mom|mum|mother|dad|father|parents|grandmother|grandma|grandfather|grandson|granddaughter|couple|family|families|son|daughter|brother|sister|friend|friends|stranger|strangers|neighbor|neighbors|neighbour|neighbours|villagers|residents|volunteer|volunteers|student|students|teacher|nurse|doctor|doctors|driver|barber|farmer|farmers|firefighter|firefighters|responders|inmates|judge|singer|artist|fighter|fan|survivor|adventurer|officer|refugees|dog|dogs|puppy|puppies|pup|cat|cats|kitten|horse|cow|elephant|elephants|bear|bears|cub|koala|koalas|kangaroo|chimpanzee|dingo|whale|dolphin|turtle|turtles|bird|birds|owl|squirrel|lion|lions|tiger|tigers|penguin|penguins|otter|seal|olive ridley|\\d+-YO|indígenas|moradores|comunidades|comunidad|mulheres|mujeres|campesinas|crianças|niños|jaguar|yunco`, 'iu');
const DOES = words(`rescue|rescues|rescued|save|saves|saved|help|helps|helped|build|builds|built|give|gives|gave|donate|donates|donated|raise|raises|raised|adopt|adopts|adopted|free|frees|freed|teach|teaches|taught|sew|sews|sewed|find|finds|found|turn|turns|turned|plant|plants|planted|clear|clears|cleared|stop|stops|stopped|sing|sings|sang|surprise|surprises|surprised|swim|swims|swam|outlives|outlived|survives|survived|honour|honours|honor|honors|create|creates|created|lead|leads|led|carry|carries|carried|lift|lifts|lifted|return|returns|returned|protect|protects|protected|restore|restores|restored|bring|brings|brought|share|shares|shared|recycle|recycles|recycled|feed|feeds|fed|fly|flies|flew|rush|rushes|rushed|cheer|cheers|cheered|walks|walked|reunites|reunited|receives|received|gets|get|flags|unite|unites|learned|won|wins|is born|become|becomes|protege|protegem|protegen|proteger|conservan|salva|salvam|salvan|transformaron|unem|vence|ajudam|ayudan`, 'iu');
const POLICY = words(`policy|policies|law|bill|ban|bans|minister|ministry|government|governments|governor|senate|chamber|regulat\\p{L}*|court|framework|summit|COP\\d+|fund|funds|funding|funded|grant|grants|investment|invests|strategy|adaptation|resilience|resilient|SUS|runs for office|partners with|study|network`, 'iu');
const BUSINESS = words(`business|businesses|startup|start-up|company|companies|crore|market|sales|selling|outselling|app|AI|platform|launch|launches|launched|product|device|boss|brand|commerciali[sz]e|award-winning|economy|livelihood|livelihoods`, 'iu');
const ALARM = words(`fireball|explosion|trafficking|burning|deadly|deadliest|screams|killed|psychosis`, 'iu');
const SAD = words(`lost|losing|died|dies|dead|death|killed|crisis|COVID-19|coronavirus|risk of dying|suffered|suffers`, 'iu');
const ADULT = words([
  'strippers?', 'striptease', 'strip (?:clubs?|joints?|shows?)', 'pole danc(?:ers?|ing)', 'lap danc(?:es?|ers?|ing)', 'exotic dancers?', 'burlesque', 'tatas for toys',
  'sex (?:work|workers?|trade|industry|shops?|toys?|clubs?|part(?:y|ies)|tapes?|scenes?)', 'sexy', 'erotic\\p{L}*', 'orgasms?', 'brothels?', 'prostitut\\p{L}*', 'escort (?:service|agency)', 'onlyfans', 'playboy',
  'porn', 'porno\\p{L}*', 'pornô', 'nude', 'nudes', 'nudity', 'nudists?', 'nudism', 'nudez', 'naked (?:man|men|woman|women|people|body|bodies|cyclists?|swim\\p{L}*|run\\p{L}*|bike|calendar|photo\\p{L}*)', 'topless', 'lingerie',
  '(?:illegal|illicit|recreational|party|hard) drugs?', 'drug (?:dealers?|dealing|addict\\p{L}*|abuse|use|users?|traffick\\p{L}*|smuggl\\p{L}*|cartels?|lords?|busts?|overdoses?)', 'overdoses?', 'cocaine', 'heroin', 'meth', 'methamphetamines?', 'crack cocaine', 'fentanyl', 'opioids?', 'cannabis', 'marijuana', 'mdma', 'lsd', 'ketamine', 'magic mushrooms?', 'psilocybin', 'psychedelics?',
  '(?:beer|wine|whiske?y|vodka|gin|rum|tequila|cocktails?|alcohol) (?:festivals?|fests?|tastings?|part(?:y|ies)|crawls?|nights?|bars?|pong|run|mile|competitions?|contests?)', '(?:pub|bar) crawls?', 'happy hour', 'oktoberfest', 'binge[- ]drinking', 'drunk', 'drunken', 'booze', 'boozy', 'hangovers?', 'breweries', 'brewery', 'distillery',
  // Portuguese and Spanish
  '(?:profissionais|profissional|trabalhador(?:a|as|es)?) do sexo', 'trabajador(?:a|as|es)? sexual(?:es)?', 'prostíbulos?', 'desnud[oa]s?', 'desnudez', 'maconha', 'marihuana', 'cocaína', 'heroína (?:injetável|inyectable)', 'tráfico de drogas', 'narcotráfico', 'usuári[oa]s de drogas', '(?:festival|festa|fiesta|feria) (?:da|de|de la|do|del) (?:cerveja|cerveza|vinho|vino|cachaça|tequila)', 'bêbad[oa]s?', 'borrach[oa]s?',
].join('|'), 'iu');
/** The words that keep a story out of the seven, or null. Reads the original and the English. */
export const adultTheme = (s) => [s.title, s.excerpt, s.translation?.title, s.translation?.excerpt].filter(Boolean).join('. ').match(ADULT)?.[0] ?? null;
const ACTS = 'someone does something', GOOD = 4;

/** Shown in its own language: its publisher does not allow translations, or nobody has read the translation yet. */
export const isOriginal = (s) => s.language !== 'en' && !s.translation?.reviewed;
/** The headline that is scored. An unread translation is good enough to score by, though it is not shown. */
const headline = (s) => s.translation?.title ?? s.title;
const summary = (s) => (s.translation?.reviewed ? s.translation.excerpt : s.excerpt) ?? '';
export const eligible = (s) => summary(s).length >= MIN_SUMMARY && !adultTheme(s);

/** Returns { score, why }, so a choice can always be explained. */
export function scoreOf(s, date) {
  const h = headline(s), why = [];
  const add = (points, reason, yes) => { if (yes) why.push([points, reason]); };
  add(3, 'kindness', s.topic === 'kindness');
  add(2, s.topic, s.topic === 'nature' || s.topic === 'community');
  add(3, ACTS, WHO.test(h) && DOES.test(h));
  add(2, 'named place', !!s.place);
  add(2, 'short', h.length <= 90);
  add(1, 'three captions', s.captions?.length === 3);
  add(-4, 'colon title', /:\s/.test(h));
  add(-4, 'policy', POLICY.test(h));
  add(-4, 'business', BUSINESS.test(h));
  add(-3, 'feature', /^\W*(?:how|why|what|meet|see|this|these|inside|at \d+|for \d+ years|from|in the|the (?:\w+ ){1,2}who)\b/i.test(h));
  add(-3, 'alarming', ALARM.test(h));
  add(-3, 'sad summary', SAD.test(s.translation?.excerpt ?? s.excerpt ?? ''));
  add(-2, 'over a week old', (Date.parse(`${date}T23:59:59Z`) - Date.parse(s.published)) / 864e5 > 7);
  return { score: why.reduce((n, [p]) => n + p, 0), why };
}

/** Same date and same stories always give the same seven, best first. `keep` lists ids that have their place already. */
export function chooseToday(stories, date, avoid = new Set(), keep = []) {
  const pool = stories.filter(eligible).map((s) => { const { score, why } = scoreOf(s, date); return { s, score: score - (avoid.has(s.id) ? 100 : 0), acts: why.some(([, r]) => r === ACTS) }; })
    .sort((a, b) => b.score - a.score || luck(date, a.s.id).localeCompare(luck(date, b.s.id)));
  const picked = keep.map((id) => pool.find((p) => p.s.id === id)).filter(Boolean);
  const count = (key, value) => picked.filter(({ s }) => s[key] === value).length;
  for (const region of ['Africa', 'Asia']) {
    if (picked.length === SEVEN || count('region', region)) continue;
    const best = pool.find(({ s, score }) => s.region === region && score >= GOOD && (Date.parse(`${date}T23:59:59Z`) - Date.parse(s.published)) / 864e5 <= 14
      && !count('source', s.source) && !(isOriginal(s) && picked.some((p) => isOriginal(p.s))));
    if (best) picked.push(best);
  }
  // Strict first, then looser, so a thin day still gets seven. Never more than 2 from one source.
  for (const [perRegion, perSource, perTopic, least] of [[1, 1, 2, GOOD], [1, 1, 7, GOOD], [2, 1, 3, GOOD], [2, 2, 7, GOOD], [3, 2, 7, -50], [7, 2, 7, -Infinity]]) {
    for (const p of pool) {
      if (picked.length === SEVEN) break;
      if (isOriginal(p.s) && picked.filter(({ s }) => isOriginal(s)).length >= MAX_ORIGINALS) continue;
      if (picked.includes(p) || p.score < least || count('region', p.s.region) >= perRegion || count('source', p.s.source) >= perSource || count('topic', p.s.topic) >= perTopic) continue;
      picked.push(p);
    }
  }
  picked.sort((a, b) => pool.indexOf(a) - pool.indexOf(b));
  const opener = picked.find((p) => p.acts) ?? picked[0];
  return [opener, ...picked.filter((p) => p !== opener)].filter(Boolean).map(({ s }) => s.id);
}

/** `state` is data/today.json: { date, rules, ids, history: { date: ids } } */
export function updateToday(state, stories, now = new Date()) {
  const date = now.toISOString().slice(0, 10);
  const able = stories.filter(eligible), live = new Set(able.map((s) => s.id));
  if (state?.date === date && state.rules === RULES && state.ids.length === Math.min(SEVEN, able.length) && state.ids.every((id) => live.has(id))) return state;
  const sameDay = state?.date === date && state.rules === RULES;
  const history = Object.fromEntries(Object.entries({ ...state?.history, ...(state?.date && state.date !== date && { [state.date]: state.ids }) })
    .filter(([d]) => now - Date.parse(d) < KEEP_DAYS * 864e5));
  const avoid = new Set(Object.values(history).flat());
  const kept = sameDay ? state.ids.filter((id) => live.has(id)) : [];
  if (!kept.length) return { date, rules: RULES, ids: chooseToday(stories, date, avoid), history };
  // One of the seven has gone during the day: only its channel changes.
  const picks = chooseToday(stories, date, avoid, kept), fresh = picks.filter((id) => !kept.includes(id));
  const ids = state.ids.map((id) => (live.has(id) ? id : fresh.shift())).filter(Boolean);
  return { date, rules: RULES, ids: [...ids, ...fresh].slice(0, SEVEN), history };
}
