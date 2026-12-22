import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupStories } from '../group.mjs';
import { items, real } from './helpers.mjs';

const at = (title, source, n, extra = {}) => ({ ...real(title, `https://example.org/${n}`), id: `id${n}`, source, language: 'en', published: '2026-12-18T08:00:00.000Z', ...extra });
const dingo = [
  at('Mother Dingo Flags Down Motorist to Help Rescue Her Pup, Buried Alive', 'Good News Network', 1, { excerpt: 'In order to save her pup from being buried alive, a mother dingo in an Australian desert' }),
  at('Mother Dingo Leads Stranger To Her Trapped Puppy In The Australian Desert', 'Sunny Skyz', 2),
  at('Filhote de dingo fica soterrado em toca, em deserto da Austrália, e é salvo após uivos da mãe', 'Conexão Planeta', 3, { language: 'pt', translation: { title: "Dingo pup buried in its den in Australian desert is saved after its mother's howls", excerpt: '', from: 'pt' } }),
];
const others = items.filter((i) => !/dingo/i.test(i.title));

test('one event from three outlets, one of them translated, becomes one story', () => {
  const { stories, grouped } = groupStories([...others, ...dingo]);
  const lead = stories.find((s) => /dingo/i.test(s.title));
  assert.equal(lead.source, 'Good News Network');
  assert.deepEqual(lead.alsoReportedBy.map((a) => a.source).sort(), ['Conexão Planeta', 'Sunny Skyz']);
  assert.deepEqual(grouped.filter((g) => g.groupedInto === lead.id).map((g) => g.id).sort(), ['id2', 'id3']);
  assert.equal(stories.length + grouped.length, others.length + 3, 'nothing lost');
});

test('grouping again changes nothing, and the lead story keeps its place', () => {
  const one = groupStories([...others, ...dingo.slice(0, 2)]);
  const again = groupStories([...one.stories, ...one.grouped]);
  assert.deepEqual(again.stories, one.stories);
  const later = groupStories([dingo[2], ...one.grouped, ...one.stories]);
  assert.equal(later.stories.find((s) => /dingo/i.test(s.title)).id, 'id1');
});

test('different events stay apart, and so do reports more than 5 days apart', () => {
  const far = { ...dingo[1], published: '2026-12-10T08:00:00.000Z' };
  assert.equal(groupStories([dingo[0], far, ...others]).stories.filter((s) => /dingo/i.test(s.title)).length, 2);
  const elephants = [at('Elephants Using Medicinal Plants on Kenya’s Mount Elgon May Treat Illness and Dose Their Calves, Local Experts Say', 'Happy Eco News', 8), at('In the Peruvian Andes, women farmers protect medicinal plants from mining', 'Mongabay', 9)];
  assert.equal(groupStories([...others.filter((o) => !/medicinal/i.test(o.title)), ...elephants]).stories.filter((s) => /medicinal/i.test(s.title)).length, 2);
});

test('a bill’s votes in the Chamber and in the Senate stay two stories, even if they were grouped before', () => {
  const chamber = at('Brigadista florestal: projeto que regulamenta profissão é aprovado na Câmara dos Deputados', 'Conexão Planeta', 11, { language: 'pt', published: '2026-12-18T15:54:24.000Z', translation: { title: 'Forest firefighters: bill regulating the profession is approved in the Chamber of Deputies', excerpt: '', from: 'pt' } });
  const senate = at('Senado aprova regulamentação da profissão de brigadistas florestais; vai para sanção de Lula', 'Só Notícia Boa', 12, { language: 'pt', published: '2026-12-22T10:00:00.000Z', translation: { title: 'Senate approves regulation of the forest firefighter profession; bill goes to Lula for signature', excerpt: '', from: 'pt' } });
  for (const pair of [[chamber, senate], [{ ...chamber, alsoReportedBy: [{ source: senate.source, title: senate.title, url: senate.url, language: 'pt' }] }, { ...senate, groupedInto: chamber.id }]]) {
    const { stories, grouped } = groupStories([...others, ...pair]);
    assert.equal(grouped.length, 0);
    assert.deepEqual(stories.filter((s) => ['id11', 'id12'].includes(s.id)).map((s) => s.alsoReportedBy), [undefined, undefined]);
  }
});

test('one snowplow driver, one story: the same figure in both headlines', () => {
  const at = (title, source, id) => ({ id, title, source, url: `https://x.test/${id}`, excerpt: '', language: 'en', published: '2026-12-15T13:00:00.000Z' });
  const a = at('Snowplow Driver Clears 50 Miles Through Blizzard to Get Newborn Baby to Hospital', 'Sunny Skyz', 'a');
  const b = at('Off-Duty Plow Driver Leads Ambulance Carrying Newborn 50 Miles Through Idaho Snowstorm (WATCH)', 'Good News Network', 'b');
  const rest = items.filter((s) => !/plow/i.test(s.title));
  const out = groupStories([...rest, a, b]);
  assert.equal(out.grouped.filter((s) => s.id === 'a' || s.id === 'b').length, 1);
});
