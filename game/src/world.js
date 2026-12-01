// The island itself: its ground tiles, the gatherable nodes that grow on it,
// the structures the player builds, the day/night clock, and the little
// particles and floating labels that make a hit or a pickup read instantly.
import { CYCLE_SECONDS, DAY_SECONDS, NODE, NIGHTS_TO_WIN, RECIPES, TILE, WORLD_PX, WORLD_TILES } from './config.js';

export const TILE_GRASS = 0;
export const TILE_SAND = 1;
export const TILE_WATER = 2;
export const TILE_PATH = 3;

export const EVENT_NONE = 0;
export const EVENT_DAWN = 1; // a new day began (wolves flee, nodes regrow)
export const EVENT_DUSK = 2; // night fell (wolves arrive)
export const EVENT_WIN = 4; // dawn of day NIGHTS_TO_WIN + 1: survived
export const EVENT_GAMEOVER = 8;

export function createWorld(random) {
  const state = {
    seed: 0,
    tiles: new Uint8Array(WORLD_TILES * WORLD_TILES),
    // Per-tile deterministic decoration (grass tuft variant, pebble, flower).
    decor: new Uint8Array(WORLD_TILES * WORLD_TILES),
    nodes: [], // { id, kind, x, y, hits, maxHits, alive, regrowAt }
    structures: [], // { id, kind, x, y, hp, maxHp, lit, plantedDay }
    wolves: [],
    particles: [], // { x, y, vx, vy, life, maxLife, size, color, gravity }
    floaters: [], // { x, y, text, color, life }
    player: null, // filled in by the player module via world.attachPlayer
    time: 0, // seconds since the run began
    day: 1,
    isNight: false,
    nightFactor: 0, // 0 = full day, 1 = full night (smooth at the edges)
    rain: 0, // 0..1 rain strength, only ever rises at night
    wolvesSpawnedTonight: 0,
    wolvesToSpawn: 0,
    wolvesDown: 0,
    spawnTimer: 0,
    toasts: [], // { text, life } shown under the HUD
    log: [],
    over: false,
    won: false,
    lighthouse: { x: 0, y: 0 },
    pond: { x: 0, y: 0, r: 0 },
  };

  function tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= WORLD_TILES || ty >= WORLD_TILES) return TILE_WATER;
    return state.tiles[ty * WORLD_TILES + tx];
  }

  function isWalkablePx(x, y) {
    const t = tileAt(Math.floor(x / TILE), Math.floor(y / TILE));
    return t === TILE_GRASS || t === TILE_SAND || t === TILE_PATH;
  }

  function nodeAt(x, y, radius) {
    for (const n of state.nodes) {
      if (!n.alive) continue;
      const dx = n.x - x;
      const dy = n.y - y;
      if (dx * dx + dy * dy < radius * radius) return n;
    }
    return null;
  }

  function structureAt(x, y, radius) {
    for (const s of state.structures) {
      const dx = s.x - x;
      const dy = s.y - y;
      if (dx * dx + dy * dy < radius * radius) return s;
    }
    return null;
  }

  function addNode(kind, x, y) {
    state.nodes.push({
      id: state.nodes.length + 1,
      kind,
      x,
      y,
      hits: NODE[kind].hits,
      maxHits: NODE[kind].hits,
      alive: true,
      regrowAt: 0,
    });
  }

  function generate(seed) {
    state.seed = seed;
    const rng = random;
    // Re-seed the shared generator from the seed so the island is stable.
    // (createRandom is seeded once per run; generate is called once per run.)
    const cx = WORLD_TILES / 2;
    const cy = WORLD_TILES / 2;
    for (let ty = 0; ty < WORLD_TILES; ty += 1) {
      for (let tx = 0; tx < WORLD_TILES; tx += 1) {
        const dx = (tx - cx) / cx;
        const dy = (ty - cy) / cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const wobble = Math.sin(tx * 0.7 + seed) * 0.05 + Math.cos(ty * 0.5 - seed) * 0.05;
        let tile = TILE_GRASS;
        if (dist + wobble > 0.98) tile = TILE_WATER;
        else if (dist + wobble > 0.86) tile = TILE_SAND;
        state.tiles[ty * WORLD_TILES + tx] = tile;
        state.decor[ty * WORLD_TILES + tx] = Math.floor(rng.next() * 4);
      }
    }
    // A pond in the south-west meadow, and the lighthouse on the north cliff.
    state.pond = { x: TILE * 13, y: TILE * 33, r: TILE * 3.4 };
    for (let ty = 0; ty < WORLD_TILES; ty += 1) {
      for (let tx = 0; tx < WORLD_TILES; tx += 1) {
        const px = tx * TILE + TILE / 2;
        const py = ty * TILE + TILE / 2;
        const d = Math.hypot(px - state.pond.x, py - state.pond.y);
        if (d < state.pond.r) state.tiles[ty * WORLD_TILES + tx] = TILE_WATER;
      }
    }
    state.lighthouse = { x: TILE * 24, y: TILE * 6.5 };
    // A worn path from the lighthouse door down to the camp clearing.
    for (let ty = 7; ty <= 22; ty += 1) {
      const tx = 24 + Math.round(Math.sin(ty * 0.6) * 1.2);
      state.tiles[ty * WORLD_TILES + tx] = TILE_PATH;
      if (ty % 3 === 0) state.tiles[ty * WORLD_TILES + tx + 1] = TILE_PATH;
    }
    // Scatter the island's living things, keeping the camp clearing open.
    const clear = (x, y) => Math.hypot(x - TILE * 24, y - TILE * 24) < TILE * 5;
    const place = (kind, count, minDist) => {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard < count * 40) {
        guard += 1;
        const x = rng.range(TILE * 4, WORLD_PX - TILE * 4);
        const y = rng.range(TILE * 4, WORLD_PX - TILE * 4);
        const t = tileAt(Math.floor(x / TILE), Math.floor(y / TILE));
        if (t !== TILE_GRASS) continue;
        if (clear(x, y)) continue;
        if (Math.hypot(x - state.lighthouse.x, y - state.lighthouse.y) < TILE * 3) continue;
        if (Math.hypot(x - state.pond.x, y - state.pond.y) < state.pond.r + TILE) continue;
        if (nodeAt(x, y, minDist)) continue;
        addNode(kind, x, y);
        placed += 1;
      }
    };
    place('tree', 46, TILE * 1.6);
    place('rock', 26, TILE * 1.6);
    place('bush', 22, TILE * 1.6);
  }

  function reset(seed) {
    state.nodes = [];
    state.structures = [];
    state.wolves = [];
    state.particles = [];
    state.floaters = [];
    state.time = 0;
    state.day = 1;
    state.isNight = false;
    state.nightFactor = 0;
    state.rain = 0;
    state.wolvesSpawnedTonight = 0;
    state.wolvesToSpawn = 0;
    state.wolvesDown = 0;
    state.spawnTimer = 0;
    state.toasts = [];
    state.log = [];
    state.over = false;
    state.won = false;
    generate(seed);
  }

  function addToast(text) {
    state.toasts.push({ text, life: 3.2 });
    if (state.toasts.length > 3) state.toasts.shift();
    state.log.push(text);
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random.range(0, Math.PI * 2);
      const v = random.range(speed * 0.3, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        life: random.range(0.35, 0.7),
        maxLife: 0.7,
        size: random.range(2, 4.5),
        color,
        gravity: 220,
      });
    }
  }

  function floater(x, y, text, color) {
    state.floaters.push({ x, y, text, color, life: 1.1 });
  }

  function dayProgress() {
    return (state.time % CYCLE_SECONDS) / CYCLE_SECONDS;
  }

  function updateClock(dt) {
    const before = state.isNight;
    const t = state.time % CYCLE_SECONDS;
    state.isNight = t >= DAY_SECONDS;
    // Smooth the light: full dark 12 s into the night, full day 12 s after dawn.
    const target = state.isNight ? 1 : 0;
    const rate = dt / 12;
    state.nightFactor += Math.max(-rate, Math.min(rate, target - state.nightFactor));
    if (state.isNight && !before) return EVENT_DUSK;
    if (!state.isNight && before) return EVENT_DAWN;
    return EVENT_NONE;
  }

  function regrowNodes() {
    for (const n of state.nodes) {
      if (!n.alive && state.day >= n.regrowAt) {
        n.alive = true;
        n.hits = n.maxHits;
      }
    }
  }

  function step(dt) {
    state.time += dt;
    let event = updateClock(dt);
    // Day rollover happens when the cycle wraps.
    const day = Math.floor(state.time / CYCLE_SECONDS) + 1;
    if (day !== state.day) {
      state.day = day;
      if (day > NIGHTS_TO_WIN) {
        state.won = true;
        state.over = true;
        return EVENT_WIN;
      }
      regrowNodes();
      event |= EVENT_DAWN;
    }
    // Rain comes and goes at night, never by day.
    const rainTarget = state.isNight ? (state.day % 2 === 0 ? 0.7 : 0) : 0;
    state.rain += Math.max(-dt * 0.2, Math.min(dt * 0.2, rainTarget - state.rain));
    // Particles and floaters age out.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const f = state.floaters[i];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) state.floaters.splice(i, 1);
    }
    for (let i = state.toasts.length - 1; i >= 0; i -= 1) {
      state.toasts[i].life -= dt;
      if (state.toasts[i].life <= 0) state.toasts.splice(i, 1);
    }
    return event;
  }

  function recipeById(id) {
    return RECIPES.find((r) => r.id === id);
  }

  function canAfford(inventory, recipe) {
    return Object.entries(recipe.cost).every(([k, v]) => (inventory[k] ?? 0) >= v);
  }

  function buildStructure(kind, x, y, inventory) {
    const recipe = recipeById(kind);
    if (!recipe || !canAfford(inventory, recipe)) return null;
    if (!isWalkablePx(x, y)) return null;
    if (structureAt(x, y, TILE * 0.9) || nodeAt(x, y, TILE * 0.9)) return null;
    if (Math.hypot(x - state.lighthouse.x, y - state.lighthouse.y) < TILE * 2.4) return null;
    for (const [k, v] of Object.entries(recipe.cost)) inventory[k] -= v;
    const s = {
      id: state.structures.length + 1,
      kind,
      x,
      y,
      hp: recipe.hp,
      maxHp: recipe.hp,
      lit: kind === 'campfire',
      plantedDay: state.day,
    };
    state.structures.push(s);
    if (kind === 'patch') {
      // A planted patch sprouts a berry bush by next dawn.
      addNode('bush', x, y);
      const n = state.nodes[state.nodes.length - 1];
      n.alive = false;
      n.regrowAt = state.day + 1;
    }
    return s;
  }

  function lightAt(x, y) {
    // How much firelight reaches a point: campfires and the player's lantern.
    let light = 0;
    for (const s of state.structures) {
      if (s.kind !== 'campfire') continue;
      const d = Math.hypot(x - s.x, y - s.y);
      if (d < 210) light = Math.max(light, 1 - d / 210);
    }
    return light;
  }

  return {
    state,
    tileAt,
    isWalkablePx,
    nodeAt,
    structureAt,
    reset,
    step,
    addToast,
    burst,
    floater,
    dayProgress,
    canAfford,
    buildStructure,
    lightAt,
    recipeById,
  };
}
