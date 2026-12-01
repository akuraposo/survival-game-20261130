// The screenshot scenes behind ?shot=day|night|gather|craft. Each one sets the
// real game state — clock, inventory, structures, wolves, a swing in flight —
// then lets the renderer paint it, so the frame is what the game really looks
// like and the same seed always gives the same frame.
import { DAY_SECONDS, NIGHT_SECONDS, TILE } from './config.js';
import { SCREEN_PLAY } from './render.js';

// Put the keeper somewhere with open ground, a path and the lighthouse in
// frame, and make sure the camera can show it.
function placeKeeper(world, player) {
  player.state.x = TILE * 24;
  player.state.y = TILE * 25.5;
  player.state.facing = 1;
}

function clearAround(world, cx, cy, rTiles) {
  // Remove nodes crowding the staged scene so the composition reads.
  world.state.nodes = world.state.nodes.filter((n) => {
    const d = Math.hypot(n.x - cx, n.y - cy);
    return d > rTiles * TILE;
  });
}

function addNode(world, kind, tx, ty) {
  const node = {
    id: world.state.nodes.length + 1,
    kind,
    x: tx * TILE,
    y: ty * TILE,
    hits: kind === 'bush' ? 1 : 3,
    maxHits: kind === 'bush' ? 1 : 3,
    alive: true,
    regrowAt: 0,
  };
  world.state.nodes.push(node);
  return node;
}

function addStructure(world, kind, tx, ty) {
  const recipeHp = kind === 'fence' ? 34 : 0;
  world.state.structures.push({
    id: world.state.structures.length + 1,
    kind,
    x: tx * TILE,
    y: ty * TILE,
    hp: recipeHp,
    maxHp: recipeHp,
    lit: kind === 'campfire',
    plantedDay: world.state.day,
  });
}

function setClock(world, secondsIntoCycle) {
  world.state.time = (world.state.day - 1) * (DAY_SECONDS + NIGHT_SECONDS) + secondsIntoCycle;
  world.state.isNight = secondsIntoCycle >= DAY_SECONDS;
  world.state.nightFactor = world.state.isNight ? 1 : 0;
}

function addWolf(world, tx, ty, health) {
  world.state.wolves.push({
    id: world.state.wolves.length + 1,
    x: tx * TILE,
    y: ty * TILE,
    vx: 0, vy: 0,
    health, maxHealth: 52,
    biteTimer: 0, chewTimer: 0,
    targetFence: null,
    fleeing: false,
    howled: false,
    phase: 0.4,
  });
}

/**
 * Set `world` and `player` to the named scene and return the screen to draw.
 * Scenes: day (cover — noon, camp built, full HUD), night (wolves closing in
 * on the firelight), gather (mid-swing on a tree, chips flying), craft (the
 * build bar open with a campfire ghost at dusk).
 */
export function stageShot(name, world, player) {
  world.state.structures = [];
  world.state.wolves = [];
  world.state.particles = [];
  world.state.floaters = [];
  world.state.toasts = [];
  player.reset();
  player.state.inventory = { wood: 12, stone: 8, berry: 5, meat: 2 };
  player.state.health = 82;
  player.state.hunger = 68;

  if (name === 'night') {
    world.state.day = 2;
    setClock(world, DAY_SECONDS + 26);
    world.state.rain = 0.35;
    placeKeeper(world, player);
    clearAround(world, TILE * 24, TILE * 25.5, 4);
    addStructure(world, 'campfire', 22.5, 24);
    addStructure(world, 'fence', 20.5, 26.5);
    addStructure(world, 'fence', 21.5, 26.5);
    addStructure(world, 'fence', 22.5, 26.5);
    addNode(world, 'tree', 27, 23);
    addNode(world, 'rock', 20, 22.5);
    addWolf(world, 27.5, 27.5, 52);
    addWolf(world, 29, 25, 26);
    addWolf(world, 26, 29.5, 52);
    addWolf(world, 19.5, 28.5, 52);
    world.state.wolvesToSpawn = 5;
    world.state.wolvesSpawnedTonight = 4;
    player.state.swingTimer = 0.2;
    player.state.swingAngle = 0.5;
    world.floater(TILE * 26, TILE * 24, '-26', '#ffd23e');
    world.addToast('Night 2 — the wolves are coming…');
    return { screen: SCREEN_PLAY };
  }

  if (name === 'gather') {
    world.state.day = 1;
    setClock(world, DAY_SECONDS * 0.45);
    placeKeeper(world, player);
    clearAround(world, TILE * 24, TILE * 25.5, 4);
    const tree = addNode(world, 'tree', 25.5, 24.5);
    addNode(world, 'tree', 27.5, 26.5);
    addNode(world, 'rock', 21, 24);
    addNode(world, 'bush', 28, 23.5);
    addNode(world, 'bush', 20.5, 27);
    player.state.x = TILE * 24.6;
    player.state.y = TILE * 25.2;
    player.state.chopTimer = 0.25;
    player.state.chopAngle = Math.atan2(TILE * 24.5 - player.state.y, TILE * 25.5 - player.state.x);
    player.state.gatherTarget = tree;
    world.burst(TILE * 25.5, TILE * 24.2, '#7a9a4a', 10, 120);
    world.floater(TILE * 25.5, TILE * 23.6, '+2 WOOD', '#ffd23e');
    tree.hits = 1;
    return { screen: SCREEN_PLAY };
  }

  if (name === 'craft') {
    world.state.day = 1;
    setClock(world, DAY_SECONDS * 0.82);
    placeKeeper(world, player);
    clearAround(world, TILE * 24, TILE * 25.5, 4);
    addStructure(world, 'campfire', 22, 24);
    addStructure(world, 'fence', 21, 26);
    addNode(world, 'tree', 27, 23);
    addNode(world, 'rock', 20, 22.5);
    addNode(world, 'bush', 28, 26.5);
    player.state.placing = 'campfire';
    player.state.inventory = { wood: 14, stone: 9, berry: 6, meat: 1 };
    world.addToast('Dusk — build before dark. Press 1 / 2 / 3, click to place.');
    return { screen: SCREEN_PLAY, ghostAt: { x: TILE * 26.5, y: TILE * 25.5 } };
  }

  // Default: day — the cover. Noon, a camp already built, the whole HUD.
  world.state.day = 2;
  setClock(world, DAY_SECONDS * 0.5);
  placeKeeper(world, player);
  clearAround(world, TILE * 24, TILE * 25.5, 4);
  addStructure(world, 'campfire', 22.5, 24);
  addStructure(world, 'fence', 20.5, 26.5);
  addStructure(world, 'fence', 21.5, 26.5);
  addStructure(world, 'fence', 22.5, 26.5);
  addStructure(world, 'patch', 26.5, 27);
  addNode(world, 'tree', 27.5, 23);
  addNode(world, 'tree', 19.5, 23.5);
  addNode(world, 'rock', 28.5, 26);
  addNode(world, 'bush', 20, 28.5);
  addNode(world, 'bush', 28, 28.5);
  player.state.inventory = { wood: 12, stone: 8, berry: 5, meat: 2 };
  world.addToast('Day 2 — gather wood and stone before dusk.');
  return { screen: SCREEN_PLAY };
}
