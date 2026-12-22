# Morning Box

A little clay TV that shows only good things happening in the world, each one a real story linked to its source.

<!-- links:start -->
- **Live site:** `SITE_URL` (not published yet)
- **Code:** `REPO_URL` (not published yet)
<!-- links:end -->

Turn the knob to change channel. Press TXT to see where a story comes from and every check it passed.
"Today's 7" is a short morning's worth. The TV Guide below the set lists everything. No account, no
cookies, no trackers.

## How stories are found

1. Every 3 hours a GitHub Action reads the public RSS feeds in `pipeline/sources.json`. Feeds whose `robots.txt` did not allow it were left out when the list was made.
2. Nine plain rules decide what gets on the TV. A story must pass all of them, and its source page must open.
3. Reports of the same event become one story with "Also reported by". Votes in two houses of a parliament stay separate.
4. Spanish and Portuguese stories are translated on the machine that runs the refresh (see [Translations](#translations)).
5. "Today's 7" is picked by a score written out at the top of `pipeline/today.mjs`. `npm run openers` shows the next 7 mornings.
6. The site is rebuilt as plain HTML and published on GitHub Pages.

Only the headline, the short feed summary and the link are kept. Articles and photos stay with their publishers.
No paid service, API key or large language model runs in this process.

<!-- counts:start -->
## The rules

At the refresh of 2026-12-22, 13:47 UTC there were **161 stories** from 27 of 27 feeds on the TV, and **485 items** turned away. One item can fail several rules.

| Rule | In plain words | Turned away |
| --- | --- | --- |
| Recent | Published in the last 14 days when it was picked. | 217 |
| Original source | Links to the original article, and that page opened when we checked. | 0 |
| Not a repeat | No other story has the same link or headline. The same event from several outlets becomes one story. | 0 |
| No bait | No “you won’t believe” and no shouting. | 4 |
| Not an advert or appeal | No sponsored posts, sales or appeals for money. | 9 |
| One story, not a list | One story, not a list, podcast or newsletter. | 49 |
| Not about harm | Not mainly about death, war, crime or abuse. | 24 |
| Something went right | The headline says that something went right. | 230 |
| A real event | It says who or where, and what happened. No opinion or plans in general. | 290 |

30 stories are in Spanish or Portuguese: 30 translations reviewed (28 of them corrected), 0 shown in the original.
<!-- counts:end -->

## How often the rules are wrong

The AI assistant that built this read 30 accepted and 30 rejected stories in each of three rounds, with a new random
sample each time. Items rejected only for age were left out.

| Round | Wrongly accepted | Wrongly rejected |
| --- | --- | --- |
| Before fixes | 3 of 30 | 6 of 30 |
| After the first fixes | 2 of 30 | 1 of 30 |
| After the second fixes | 0 of 30 | 2 of 30 |

The last two were fixed as well, but no fourth sample was read. The check was made with the first 20 feeds; more were
added later. These are judgement calls, and nobody outside the project has repeated them.

## Translations

A small open model turns Spanish and Portuguese into English. It makes real mistakes: "570 teddy bears" became
"570 bear", and comfort toys became "nannies". So:

- A new translation is **not** shown on the TV, in the guide, in Today's 7 or on a share image. Those keep the original
  headline, marked "In Portuguese" or "In Spanish". The English is on the story page only, marked "Rough machine translation".
- After review the English is shown as "Machine translation from Portuguese", with ", corrected" if anything was changed.
- **The review and the corrections were done by an AI assistant, not by a native speaker.** Corrections are welcome in
  `pipeline/translation-fixes.json`.
- `npm run review` lists what is waiting, and `npm run review -- ok <id>` marks a translation as read.

## Known limits

- The rules read headlines and summaries, not whole articles. Passing them is not proof. Read the source.
- They are blunt, and good stories get turned away. The cutting-room floor page shows which ones and why.
- The place is the one named in the text, and can be incidental. Without one, the publisher's home region is used.
- Two reports of one event stay separate when their headlines share few words.
- Most feeds are in English, and North America is over-represented.
- New Spanish and Portuguese stories stay in the original language until someone reviews them.
- Checked in Chromium only, not yet in Safari or on a real phone.

## Run it in 3 steps

You need Node 20 or newer.

```sh
npm install
npm run build
npm run serve     # http://127.0.0.1:4173/morning-box/
```

Other commands: `npm run refresh` reads the feeds (the first run downloads the translation models into `.cache/`),
`npm test` runs the tests, and `npm run check` tries the site in a real browser (once: `npx playwright install chromium`).

**Putting it online:** set *Settings > Pages > Source* to *GitHub Actions*. `.github/workflows/refresh.yml` does the
rest and finds the addresses itself. For your own domain, add a repository variable called `SITE_URL`. Locally, set
`SITE_URL` and `REPO_URL` in the environment or in `site/config.json`.

## Credits and licences

The code is under the [MIT licence](LICENSE). AI tools helped build it: an AI assistant wrote most of the code and
the text, checked the stories and corrected the translations. The clay scenes were made for this project
with a script in Blender, without outside models, textures or images.

| What | Licence |
| --- | --- |
| Fonts: DynaPuff, Atkinson Hyperlegible Next, VT323 | SIL Open Font License 1.1 (texts in `site/fonts`) |
| Translation models: OPUS-MT `es-en` and `ROMANCE-en` by Helsinki-NLP, in the ONNX versions by Xenova | Apache-2.0 (originals; the ONNX copies state none of their own) |
| `@huggingface/transformers`, `sharp`, `playwright` | Apache-2.0 (sharp uses libvips, LGPL-3.0-or-later) |
| `@resvg/resvg-js` | MPL-2.0 |
| `fast-xml-parser` | MIT |

Headlines and summaries belong to their publishers. Made for [poidh bounty 1627](https://poidh.xyz/base/bounty/1627).
