// Loads the translation models on this machine and translates one sentence from each language. Run: npm run test:model
import assert from 'node:assert/strict';
import { localEngine } from './translate.mjs';

const engine = localEngine();
for (const [language, text, expect] of [['pt', 'Moradores salvam um cachorro durante a enchente.', /dog/i], ['es', 'Los vecinos plantaron mil árboles en el parque.', /trees/i]]) {
  const english = await engine(text, language, 0);
  console.log(`${language}: ${english}`);
  assert.match(english, expect);
}
