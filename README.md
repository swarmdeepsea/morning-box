# Morning Box

A little clay TV that only shows good things happening in the world. Built for
[poidh bounty 1627](https://poidh.xyz/base/bounty/1627).

Stories come from public RSS feeds. Each one links to its original source and must pass nine plain
rules. Turned-away stories are listed with the reason in `data/rejected.json`.

```sh
npm install
npm test
npm run refresh   # reads the feeds and updates data/
```

Needs Node 20 or newer. See [SPEC.md](SPEC.md) for the plan. MIT licensed.
