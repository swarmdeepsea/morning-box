// Prints who would open the next 7 mornings if no new story came in. Run: npm run openers
import { readFile } from 'node:fs/promises';
import { scoreOf, updateToday } from './today.mjs';

const read = async (f) => JSON.parse(await readFile(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const { stories } = await read('stories.json');
const title = (s) => (s.translation?.reviewed ? s.translation.title : s.title);
let state = await read('today.json');
const first = new Date(`${state.date}T06:00:00Z`);
for (let i = 0; i < 7; i++) {
  const day = new Date(+first + i * 864e5);
  state = updateToday(state, stories, day);
  const seven = state.ids.map((id) => stories.find((s) => s.id === id));
  const { score, why } = scoreOf(seven[0], state.date);
  console.log(`${state.date}  ${title(seven[0])}\n            ${seven[0].source}, ${seven[0].place ?? seven[0].region}. Score ${score}: ${why.map(([p, r]) => `${p > 0 ? '+' : ''}${p} ${r}`).join(', ')}`);
  if (process.argv.includes('--all')) for (const s of seven.slice(1)) console.log(`              ${scoreOf(s, state.date).score}  ${title(s)} (${s.source}, ${s.region})`);
}
