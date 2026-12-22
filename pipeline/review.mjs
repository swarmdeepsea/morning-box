// Lists translations nobody has read yet, and marks them as reviewed.
//   npm run review                 show what is waiting
//   npm run review -- ok <id> ...  mark as read and correct
// To correct one instead, add it to translation-fixes.json. The next refresh puts it on the TV.
import { readFile, writeFile } from 'node:fs/promises';
import { keysOf } from './translate.mjs';

const at = (f) => new URL(`../data/${f}`, import.meta.url);
const { stories, grouped = [] } = JSON.parse(await readFile(at('stories.json'), 'utf8'));
const cache = JSON.parse(await readFile(at('translations.json'), 'utf8'));
const waiting = [...stories, ...grouped].filter((s) => s.translation && !s.translation.corrected && !keysOf(s).every((k) => !cache[k]?.text || cache[k].reviewed));
const [command, ...ids] = process.argv.slice(2);
if (command === 'ok') {
  for (const id of ids) {
    const s = waiting.find((x) => x.id === id);
    if (!s) { console.log(`${id}: nothing waiting under this id`); continue; }
    for (const k of keysOf(s)) if (cache[k]?.text) cache[k].reviewed = true;
    console.log(`${id}: reviewed`);
  }
  await writeFile(at('translations.json'), JSON.stringify(cache, null, 1) + '\n');
} else {
  for (const s of waiting) console.log(`${s.id} (${s.language})\n  ${s.title}\n  ${s.excerpt}\n  => ${s.translation.title}\n  => ${s.translation.excerpt}\n`);
  console.log(`${waiting.length} translations waiting for review`);
}
