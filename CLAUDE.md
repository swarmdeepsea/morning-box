# Morning Box

Read SPEC.md first: concept, hard rules, data fields, task queue.

- `npm test`, `npm run refresh` (live; about 30 s when the box is empty, faster after)
- `pipeline/fetch.mjs` feeds to stories; `gazetteer.mjs` places; `filter.mjs` rules; `build.mjs` merge, balance, write
- `pipeline/translate.mjs` Spanish and Portuguese to English on this machine; `translation-fixes.json` holds corrected translations by story id (`null` = show the original); a translation is shown only when `reviewed` (`npm run review`); `group.mjs` one event, one story; `today.mjs` Today's 7
- `npm run build` writes `dist/`; `npm run serve` shows it under a subpath; `npm run check` and `npm run check:webkit` try everything in a real browser
- `README.md`: links and counts between the markers are written by `npm run readme`; edit the rest by hand
- `site/src/screen.js` draws the TV screen for both the build and the browser; `templates.mjs` pages; `og.mjs` share images (raise `VERSION` when the design changes)
- `site/config.json` holds the published `SITE_URL` and `REPO_URL`; the environment wins over it
- `site/art/` are copies. Never edit the originals. Sizes come from `layout.json`.
- Scheduled runs publish only if `site/version.mjs` says the live `version.json` differs (stories, Today's 7 or code)
- `sources.json`: `translate: false` means the publisher's terms forbid it; `homeOnly: true` means it only covers its own region
- `sources.json`: `mixed: true` means the feed also carries ordinary news, so a headline must show a good outcome
- Accepted stories are checked again at each refresh for the good-outcome headline rule, the region and the topic only (`recheck` in `build.mjs`). To apply other changed rules to everything, delete `data/stories.json` and `data/rejected.json` and refresh. Never delete `data/removed.json`.
- Changing a rule: add the real headline that prompted it to `pipeline/test/filter.test.mjs`
- Real stories only, in tests too. No LLM calls or API keys in the pipeline.
- No AI attribution in commits. Never push, deploy or publish without being asked.
