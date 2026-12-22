# Morning Box

Read SPEC.md first: concept, hard rules, data fields, task queue.

- `npm test`, `npm run refresh` (live; about 30 s when the box is empty, faster after)
- `pipeline/fetch.mjs` feeds to stories; `gazetteer.mjs` places; `filter.mjs` rules; `build.mjs` merge, balance, write
- `sources.json`: `mixed: true` means the feed also carries ordinary news, so a headline must show a good outcome
- Accepted stories are never re-filtered. To apply changed rules to everything, delete `data/*.json` and refresh.
- Changing a rule: add the real headline that prompted it to `pipeline/test/filter.test.mjs`
- Real stories only, in tests too. No LLM calls or API keys in the pipeline.
- No AI attribution in commits. Never push, deploy or publish without being asked.
