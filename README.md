# Lantern of Gull Rock

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/akuraposo/survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/akuraposo/survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

An original top-down survival game for the [make.fun](https://make.fun)
**best-survival-game-20261130-2200** bounty. You are **Wren**, keeper of the
lighthouse on Gull Rock, a small island off a grey northern sea. Gather wood,
stone and berries by day, raise campfires and spike fences before dark, and
hold off the night wolves with your lantern. Survive until dawn of Day 6.

## How to play

Serve `game/` with any static server, or run `node serve.ts` and open
http://localhost:8080 in desktop Chrome. No network request, no build step.

- **WASD / Arrows** — walk the island.
- **Click** — chop a tree, mine a rock, pick berries, swing the lantern at a
  wolf, or place the selected build. Hold to keep gathering.
- **1 / 2 / 3** — pick a build, then click the ground to place it
  (Campfire · Spike Fence · Berry Patch). Right-click cancels. You can also
  click the build bar itself.
- **Q** eat a berry · **E** eat meat · **M** mute · **P** pause · **R** restart
  after the run ends.

## The survival loop

- **Day (96 s):** the island is safe. Trees give wood, rocks give stone,
  berry bushes give food. Nodes regrow by the next dawn.
- **Night (64 s):** wolves slip in from the shoreline — more each night, up
  to seven. A campfire's glow keeps them circling outside it; a spike fence
  blocks them until they chew through it; standing in firelight slowly heals
  you. A wolf you drive off with the lantern drops meat.
- **Hunger** drains steadily; eat berries or meat, or starve and lose health.
  Berries can also be planted as a Berry Patch, which sprouts a new bush by
  the next dawn — spend food now to grow food later.
- **Win** by surviving five nights; **lose** when your health reaches zero.
  The lighthouse beam sweeps the dark, and rain comes some nights.

## Sound

Every effect and the wind/fire beds are synthesized live with WebAudio — no
audio files, no network. Chops, pickups, wolf howls, the dawn chime and the
dusk drone are all generated in code.

## Layout

- `main.ts` — the hand-in program (Node 22): copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/index.html` + `game/style.css` — the page.
- `game/src/config.js` — all tunable numbers, recipes and the palette.
- `game/src/random.js` — the seeded island generator's dice.
- `game/src/world.js` — the island, its nodes and structures, the day/night clock.
- `game/src/player.js` — the keeper: walking, gathering, eating, building.
- `game/src/wolves.js` — wolf behaviour: hunting, fire avoidance, fence chewing.
- `game/src/craft.js` — the builder's palette: recipes, costs, placement rules.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesized WebAudio sound effects and ambience.
- `game/src/render.js` — canvas drawing: island, creatures, firelight, HUD.
- `game/src/shots.js` — deterministic screenshot staging (`?shot=day|night|gather|craft`).
- `game/src/main.js` — game loop and screen state machine.
- `screenshots/` — four real renders of the game's own code.

## Screenshots

1. `1-day.jpg` — Day 2 at noon: the keeper, a lit campfire, spike fences and
   a berry patch, full HUD (health, hunger, day/clock, inventory, build bar).
2. `2-night.jpg` — Night 2 in the rain: four wolves closing in on the
   firelight, lantern swing mid-hit.
3. `3-gather.jpg` — Mid-chop on a tree: swing arc, wood chips, `+2 WOOD`.
4. `4-craft.jpg` — Dusk: the campfire build selected, ghost preview on the
   ground, campfire and fence already standing.

## License

MIT — see [LICENSE](LICENSE).
