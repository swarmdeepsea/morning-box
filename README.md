# Morning Box

A little clay TV that only shows good things happening in the world. Built for
[poidh bounty 1627](https://poidh.xyz/base/bounty/1627).

Stories come from public RSS feeds. Each one links to its original source and must pass nine plain
rules. Turned-away stories are listed with the reason on the cutting-room floor page.

```sh
npm install
npm test
npm run refresh   # reads the feeds, translates and updates data/
npm run build     # writes the site to dist/
npm run serve     # shows it at http://127.0.0.1:4173/morning-box/
npm run check     # opens it in a real browser and tries everything
```

The first refresh downloads two open translation models (OPUS-MT) into `.cache/`. No API keys are needed.

## Putting it online

`.github/workflows/refresh.yml` refreshes, builds and deploys to GitHub Pages every 3 hours. In the
repository, set **Settings > Pages > Source** to **GitHub Actions**. The site address and repository
link are found automatically; to use your own domain, add a repository variable called `SITE_URL`.

For a local build with share-image tags: `SITE_URL=https://... REPO_URL=https://... npm run build`.

Needs Node 20 or newer. See [SPEC.md](SPEC.md) for the plan. MIT licensed.
Fonts in `site/fonts` are under the SIL Open Font License; the licence texts are next to them.
