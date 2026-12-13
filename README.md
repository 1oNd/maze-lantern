# maze-lantern

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/1oNd/maze-lantern/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/1oNd/maze-lantern/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Owner: 1oNd
Repo: maze-lantern

**Maze Lantern** — an original moonlit hedge-maze game for the desktop
browser. You are the keeper of a garden that rearranges itself by moonlight:
seeded procedural mazes (braided, so there are loops to dodge through) hide
brass keys on far dead ends, and the golden EXIT gate stays chained until
every key is found. Your lantern lights a warm circle; explored hedges stay
as dim memory and the parchment map in the side panel fills in as you walk.
Fireflies are worth points with a combo bonus, patrolling wisps chase when
they see your light and sting away a heart and eight seconds, and every run
is timed and every tile-step counted against a par. Five named levels grow
from The Outer Hedge to The Heart of the Garden, then the Deep Garden keeps
growing. Original art, code and synthesized WebAudio sound; no asset pack,
no library, no network.

## Run it

Play locally (Node 22):

```sh
node serve.ts
# open http://localhost:8080  (add ?seed=7 for a chosen garden, ?level=3 to start deeper)
```

Hand in / verify the dossier:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`
via `buildDossier` from the vendored `vendor/makefun-game.ts`, unchanged.

## Controls

WASD / arrows walk · hold the mouse to walk toward it · Shift hurries ·
`R` restart · `P` pause · `M` mute. Enter starts, retries, and descends to
the next level. Find every brass key, then reach the golden EXIT gate.

---

Built for [make.fun](https://make.fun/?ref=nw0cdpft) — referral code `nw0cdpft`.
