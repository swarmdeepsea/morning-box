# Morning Box: spec

## Goal
A public web app that shows only good things happening in the world, entered in
[poidh bounty 1627](https://poidh.xyz/base/bounty/1627), "Build a social feed that only shows good
things happening in the world". Contributors to the bounty pick the most creative, uplifting and
well-executed app. Entry closes 28 Dec 2026, 13:29 IST.

## Concept
A chunky clay retro portable TV on a sunlit kitchen counter. Turning the channel knob shows a real
good story from a real place, told in 3 short silent captions. A TXT button flips the screen to a
teletext page with the source link and the checks the story passed. A plain "TV Guide" list of all
stories sits below. It must work fully on mute and on a phone.

## Bounty requirements
- [ ] Public web app
- [ ] Real, verifiable stories linked to original sources
- [ ] Automatic discovery of fresh content after the bounty ends
- [ ] Attractive, intuitive, mobile-friendly
- [ ] No account needed to browse
- [ ] Open source
- [ ] Polished OG image that references this poidh bounty
- [ ] Link back to the bounty on the site

Bonus:
- [ ] Creative discovery from different parts of the world
- [ ] Per-story URLs with their own OG previews
- [ ] Filtering of misinformation, engagement bait and manufactured positivity
- [ ] Ways for visitors to contribute or take part

Claim needs:
- [ ] A screenshot
- [ ] Live link and repo link
- [ ] Short note on how content is sourced and refreshed

A box is ticked only when the live site does it. T01 supplies the data for several of them.

## Hard rules
- Real stories only. No sample, mock or invented stories anywhere, including in data files.
- Never copy article bodies or publisher images. Title, short feed summary and link only.
- Dependencies: `fast-xml-parser` and `@huggingface/transformers` (translation) for the pipeline; `@resvg/resvg-js` and `sharp` for
  share images; `playwright` for browser checks only. Nothing is loaded from other sites at runtime.
- No GitHub repo creation, push, deploy or posting without the owner's say-so.
- If a step fails twice, stop that step and report it. No invented workarounds.

## Data
`data/stories.json`: `{ generatedAt, feeds[], stories[], grouped[] }`. The first 12 stories are the balanced
opening line-up (at most 2 per source, 4+ regions when available); the rest are newest first.
Stories stay for 60 days so their URLs keep working.

| Story field | Meaning |
| --- | --- |
| `id`, `slug` | Stable for the life of the story. Use `slug` in URLs. |
| `title`, `excerpt`, `url`, `source` | From the publisher's feed. Excerpt is whole sentences, 200 characters at most, and may be empty. |
| `author` | Only when the feed names a person |
| `published`, `addedAt`, `language` | ISO dates, language code (`en`, `es`, `pt`) |
| `place`, `country`, `lat`, `lon` | Only if named in the title or excerpt, otherwise `null`. It is the place mentioned. |
| `region`, `regionFrom` | `regionFrom: "story"` means from the place; `"source"` means no place was named: the publisher's home region, or `Global` for publishers that cover the world. |
| `topic` | kindness, nature, science, health, community or culture |
| `checks[]` | `{ rule, label, pass, reason }` for the teletext page |
| `translation` | `{ title, excerpt, from, reviewed, corrected? }`, English made by machine. Shown on the TV only when `reviewed`. The original stays in `title` and `excerpt`. |
| `alsoReportedBy[]` | Other outlets with the same event: `{ source, title, url, language }` |
| `captions[]` | 2 or 3 captions from `captionsFor(story)` in `pipeline/build.mjs` |

`grouped[]`: stories merged into another one. `slug` still has a page; `groupedInto` is the lead story.
`data/today.json`: `{ date, rules, ids[], history }`, the seven channels of the day.
`data/translations.json`: cache, so each story is translated once. `reviewed: true` means the text was read.

`data/removed.json`: `{ removed: [{ url or id or slug, date, reason }] }`, stories taken down on request.
`data/rejected.json`: `{ generatedAt, rejected[] }`, every rejection with its reasons.
All text is plain text from outside sources: escape it when rendering.

## Task queue
- **T01** Spec and story pipeline
- **T02** Clay art
- **T03** UI, story pages and OG images
- **T04** Review and deploy
