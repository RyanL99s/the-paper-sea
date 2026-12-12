# The Paper Sea

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/RyanL99s/the-paper-sea/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/RyanL99s/the-paper-sea/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**The Paper Sea — an origami maze.** Sail a paper boat through five seeded,
folded-paper charts. Fold three golden cranes to open the vermilion gate, ride
the currents, slip through whirlpools, and mind the ink koi. Unsailed water is
blank paper; the chart inks itself in as you explore, and every run is timed,
step-counted and scored.

## Play it

Open `game/index.html` in a desktop browser. That is all — static files, no
build step, no network request, works from `file://` offline.

Or serve it locally:

```sh
node serve.ts        # then open the printed address
```

- **WASD / arrow keys** sail (hold to keep going); **click** any channel to
  chart a course there and watch the dashed route unfold.
- **Space** is a gust of wind: a two-cell dash on a cooldown.
- **R** refolds the chart, **P** pauses, **M** toggles sound.
- `?seed=your-words` folds a different sea; the same seed always unfolds into
  the same five charts, so a seed is a challenge you can share.
- `?shot=cover|play|deep|win` stages the four screenshot scenes.

## The crossing

Each chart hides three paper cranes, spread off the direct route, and a
vermilion gate at the far end of the longest crossing. The gate opens only
with all three cranes folded. Currents carry you one cell onward, a whirlpool
pair swaps you across the chart, and ink koi patrol real maze routes — a touch
sends you back to harbour with +8 seconds. Charts grow from 15×11 to 27×17,
with quicker koi and more currents as you go. Score rewards cranes, gate
crossings, fast times and economical courses; your best crossing of a seed is
kept in the browser.

All art is drawn on canvas at runtime (ink-ridge walls, folded-paper water,
origami boat and cranes, a torii gate, koi) and all sound is synthesized with
WebAudio (pentatonic plucks, crane chimes, a gate gong, waves). No images, no
audio files, no libraries.

## Layout

- `game/index.html` + `game/style.css` — the page, HUD, chart panel, legend
- `game/src/rng.js` — seeded PRNG, maze generation (backtracker + braiding),
  BFS pathfinding, and chart furnishing (gate, cranes, currents, whirlpools, koi)
- `game/src/render.js` — all canvas painting, including the inking minimap
- `game/src/game.js` — state, sailing rules, input, scoring, screenshot scenes
- `game/src/audio.js` — synthesized sound, no audio files
- `main.ts` — the hand-in program (below)
- `serve.ts` — a tiny static server for local play
- `screenshots/` — four real renders of the game (`shots.json` maps them)
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged

## Handing it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22+, standard library only) validates the entry — game present,
3–4 screenshots under the size cap, no network references in the game files —
then copies `game/` and `screenshots/` into `$MAKEFUN_OUTPUT_DIR` (default
`/output`) and writes `dossier.json` there with `buildDossier` from
`vendor/makefun-game.ts`, under the bounty's caps. It is deterministic: the
same repository always produces the same dossier, byte for byte.

## Run it

```sh
node serve.ts   # or open game/index.html in a desktop browser
```

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
