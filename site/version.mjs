// Is the live site out of date? Run in the workflow after the refresh: prints publish=true or publish=false.
// The live site carries version.json, a fingerprint of its stories, Today's 7 and code. Comparing with that, and not with the
// last commit, means a publish that failed is tried again by the next run.
import { createHash } from 'node:crypto';
import { appendFile, readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { storyData } from '../pipeline/build.mjs';

const root = new URL('../', import.meta.url);
const read = (f) => readFile(new URL(f, root));

export async function versionOf(data, today) {
  data ??= JSON.parse(await read('data/stories.json'));
  today ??= JSON.parse(await read('data/today.json'));
  const hash = createHash('sha256').update(storyData(data, today));
  for (const dir of ['site', 'pipeline']) {
    for (const f of (await readdir(new URL(dir, root), { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => `${f.parentPath}/${f.name}`).sort()) {
      hash.update(await readFile(f));
    }
  }
  return hash.digest('hex').slice(0, 20);
}

/** Only a scheduled run may skip. If the live version cannot be read, publish. */
export async function shouldPublish({ event, url, version, fetchImpl = fetch }) {
  if (event !== 'schedule') return { publish: true, why: `started by ${event ?? 'hand'}` };
  try {
    const res = await fetchImpl(`${url}version.json?now=${Date.now()}`, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return { publish: true, why: `live version not readable (HTTP ${res.status})` };
    const live = (await res.json()).version;
    return live === version ? { publish: false, why: 'the live site already has these stories' } : { publish: true, why: 'stories, Today\u2019s 7 or the code changed' };
  } catch (e) { return { publish: true, why: `live version not readable (${e.message})` }; }
}

async function main() {
  const { settings } = await import('./build.mjs');
  const { publish, why } = await shouldPublish({ event: process.env.GITHUB_EVENT_NAME, url: (await settings()).url, version: await versionOf() });
  console.log(`publish=${publish}: ${why}`);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `publish=${publish}\n`);
}
// Not awaited here: build.mjs imports this file, and the two would wait for each other.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
