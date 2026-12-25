// Fills in the parts of README.md that change: the links and the counts. Run: npm run readme
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { RULES } from '../pipeline/filter.mjs';
import { RULE_TEXT, settings } from './build.mjs';

const root = new URL('../', import.meta.url);
const read = async (f) => JSON.parse(await readFile(new URL(f, root), 'utf8'));

export function fill(text, { site, data, rejected }) {
  const block = (name, body) => {
    const re = new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`);
    if (!re.test(text)) throw new Error(`README.md has no ${name} block`);
    text = text.replace(re, (_, a, b) => `${a}\n${body}\n${b}`);
  };
  block('links', `- **Live site:** ${site.url ? `<${site.url}>` : '`SITE_URL` (not published yet)'}\n- **Code:** ${site.repo ? `<${site.repo}>` : '`REPO_URL` (not published yet)'}`);
  const hits = (id) => rejected.rejected.filter((r) => r.reasons.some((x) => x.rule === id)).length;
  const foreign = data.stories.filter((s) => s.language !== 'en'), done = foreign.filter((s) => s.translation?.reviewed), fixed = done.filter((s) => s.translation.corrected);
  block('counts', `## The rules

At the refresh of ${data.generatedAt.slice(0, 16).replace('T', ', ')} UTC there were **${data.stories.length} stories** from ${data.feeds.filter((f) => f.inBox).length} of ${data.feeds.length} feeds on the TV, and **${rejected.rejected.length} items** turned away. One item can fail several rules.

| Rule | In plain words | Turned away |
| --- | --- | --- |
${RULES.map(({ id, label }) => `| ${label} | ${RULE_TEXT[id]} | ${hits(id)} |`).join('\n')}

${data.grouped?.length ?? 0} more reports of the same events are listed under those stories.
${foreign.length} stories are in Spanish or Portuguese: ${done.length} translations reviewed (${fixed.length} of them corrected), ${foreign.length - done.length} shown in the original.`);
  return text;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = new URL('README.md', root), before = await readFile(file, 'utf8');
  const after = fill(before, { site: await settings(), data: await read('data/stories.json'), rejected: await read('data/rejected.json') });
  if (after !== before) await writeFile(file, after);
  console.log(after === before ? 'README.md is up to date' : 'README.md updated');
}
