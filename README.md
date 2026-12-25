# Morning Box

A little clay TV that shows only good things happening in the world, each one a real story linked to its source.

<!-- links:start -->
- **Live site:** <https://swarmdeepsea.github.io/morning-box/>
- **Code:** <https://github.com/swarmdeepsea/morning-box>
<!-- links:end -->

Turn the knob to change channel. Press TXT to see where a story comes from and every check it passed.
"Today's 7" is a short morning's worth. "Surprise me" jumps anywhere, and "Save" keeps a story in your own browser.
The TV Guide below the set lists everything. No account, no cookies, no trackers.

## How stories are found

1. About every hour a GitHub Action reads the public RSS feeds in `pipeline/sources.json`; GitHub sometimes runs it late. Feeds whose `robots.txt` did not allow it were left out when the list was made.
2. Ten plain rules decide what gets on the TV. A story must pass all of them, and its source page must open, or at least answer: a few publishers block automated visits, and TXT says so on their stories.
3. Reports of the same event become one story with "Also reported by". Votes in two houses of a parliament stay separate.
4. Most Spanish and Portuguese stories are translated on the machine that runs the refresh (see [Translations](#translations)).
5. "Today's 7" is picked by a score written out at the top of `pipeline/today.mjs`. `npm run openers` shows the next 7 mornings.
   Stories with adult themes (strippers, sex work, nudity, drugs, events built around alcohol) stay in the TV Guide but are never one of the seven.
6. The site is rebuilt as plain HTML and published on GitHub Pages when a story or Today's 7 has changed, so at least once a day.

Only the headline, the short feed summary (whole sentences, 200 characters at most), the author's name and the link are kept. Articles and photos stay with their publishers.
No paid service, API key or large language model runs in this process.

<!-- counts:start -->
## The rules

At the refresh of 2026-12-25, 11:01 UTC there were **184 stories** from 24 of 27 feeds on the TV, and **604 items** turned away. One item can fail several rules.

| Rule | In plain words | Turned away |
| --- | --- | --- |
| Recent | Published in the last 14 days when it was picked. | 236 |
| Source page opens | Links to the story at its publisher. That page opened when we checked, or the site answered but blocks automated visits. | 0 |
| Not a repeat | No other story has the same link or headline. The same event from several outlets becomes one story. | 0 |
| No bait | No “you won’t believe” and no headline in capitals. | 4 |
| Not an advert or appeal | No sponsored posts, sales or appeals for money. | 11 |
| Not a promotion | Not a press release, a product pitch or a business profile. Naming an organisation is fine when it got something done. | 24 |
| One story, not a list | One story, not a list, podcast or newsletter. | 54 |
| Not about harm | Not mainly about death, war, crime or abuse. | 36 |
| Something went right | The headline says that something went right. | 303 |
| A real event | It says who or where, and what happened. No opinion or plans in general. | 360 |

6 more reports of the same events are listed under those stories.
37 stories are in Spanish or Portuguese: 24 translations reviewed (23 of them corrected), 13 shown in the original.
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

Region and topic were checked the same way on 50 random stories before and after the last change to those rules:
regions went from 4 wrong to 0, topics from 8 wrong to 1. That one was then fixed too.

**That sample was too kind.** On 25 December 2026 a second AI reviewer read the live site. After its report, all 189
headlines were read again: 6 stories were mainly bad news (such as a report that "paints grim picture"), and more regions were
wrong, mostly because a story without a named place was given its publisher's home region. Three things changed:
headlines that are mainly bad news are turned away even when they contain a good word, publishers that cover the world
now count as "Global", and stories already on the TV are checked again at every refresh for bad news in the headline, region and topic.

## Translations

A small open model turns Spanish and Portuguese into English. It makes real mistakes: "570 teddy bears" became
"570 bear", and comfort toys became "nannies". So:

- **Mongabay's Brazilian and Latin American editions are not translated.** Their terms do not allow derivative works, so
  those stories stay in Portuguese or Spanish. The same goes for a Mongabay article that another site republishes. Só Notícia Boa and Conexão Planeta publish no reuse terms that we could find.
- A new translation is **not** shown on the TV, in the guide, in Today's 7 or on a share image. Those keep the original
  headline, marked "In Portuguese" or "In Spanish". The English is on the story page only, marked "Rough machine translation".
- After review the English is shown as "Machine translation from Portuguese", with ", corrected" if anything was changed.
- **The review and the corrections were done by an AI assistant, not by a native speaker.** Corrections are welcome in
  `pipeline/translation-fixes.json`.
- `npm run review` lists what is waiting, and `npm run review -- ok <id>` marks a translation as read.

## Corrections and removals

A reader or publisher can use the "Correction or removal" issue form. To take a story down, add it to `data/removed.json`:

```json
{ "removed": [{ "url": "https://publisher.example/story", "date": "2026-12-22", "reason": "Asked by the publisher" }] }
```

`id` or `slug` work as well as `url`. At the next refresh the story, its page and its image are gone, and it does not return.

## Known limits

- The rules read headlines and summaries, not whole articles. Passing them is not proof. Read the source.
- They are blunt, and good stories get turned away. The cutting-room floor page shows which ones and why.
- The place is the one named in the text, and can be incidental. Without one, the publisher's home region is used, or "Global" for publishers that cover the world.
- Two reports of one event stay separate when their headlines share few words.
- Most feeds are in English, and many of them are based in North America.
- New Spanish and Portuguese stories stay in the original language until someone reviews them.
- Many summaries are missing: a feed gives none, or its first sentence is too long to show whole. The TV then shows the headline and the publisher.
- Checked in Chromium and in WebKit, the engine of Safari, but not yet on a real phone.

## Run it in 3 steps

You need Node 20 or newer.

```sh
npm install
npm run build
npm run serve     # http://127.0.0.1:4173/morning-box/
```

Other commands: `npm run refresh` reads the feeds (the first run downloads the translation models into `.cache/`),
`npm test` runs the tests, and `npm run check` and `npm run check:webkit` try the site in real browsers (once: `npx playwright install chromium webkit`).

**Putting it online:** set *Settings > Pages > Source* to *GitHub Actions*. `.github/workflows/refresh.yml` does the
rest. The addresses are in `site/config.json`. If you run your own copy, change them there, or set `SITE_URL` and
`REPO_URL` as repository variables or in the environment.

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
