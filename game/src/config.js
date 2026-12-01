// Lantern of Gull Rock — every tuning number and colour in one place.
// A top-down survival game on a small island: gather by day, build before
// dark, hold off the night wolves with your lantern. Survive 5 nights.
export const TILE = 32;
export const WORLD_TILES = 48; // the island is 48x48 tiles, 1536x1536 px
export const WORLD_PX = TILE * WORLD_TILES;

export const STEP = 1 / 60; // fixed simulation step, in seconds

// One full day: 96 s of daylight, then 64 s of night. Dawn of day 6 wins.
export const DAY_SECONDS = 96;
export const NIGHT_SECONDS = 64;
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
export const NIGHTS_TO_WIN = 5;

export const PLAYER = {
  radius: 14,
  speed: 185,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains this much per second; a full belly lasts ~4 minutes.
  hungerDrain: 0.42,
  starveDamage: 2.5, // health lost per second while hunger is empty
  fireHeal: 1.6, // health regained per second while standing in firelight
  swingRange: 78,
  swingDamage: 26,
  swingCooldown: 0.38,
  gatherRange: 92,
  gatherCooldown: 0.42,
};

export const WOLF = {
  radius: 15,
  health: 52,
  speed: 118,
  speedNight: 132,
  biteDamage: 9,
  biteCooldown: 1.1,
  // Wolves will not step inside a lit campfire's glow unless the player is
  // standing in it too; then they circle just outside it.
  fireKeepOut: 150,
  meatDrop: 2,
};

// What the island grows: how many hits a node takes, what it yields.
export const NODE = {
  tree: { hits: 3, yield: { wood: 2 }, regrowDays: 1 },
  rock: { hits: 3, yield: { stone: 2 }, regrowDays: 2 },
  bush: { hits: 1, yield: { berry: 3 }, regrowDays: 1 },
};

// Build recipes: key, name, cost, what it does. Fences have hit points.
export const RECIPES = [
  {
    key: '1', id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 },
    desc: 'Warm light. Wolves keep away. Heals you nearby.',
    lightRadius: 210, hp: 0,
  },
  {
    key: '2', id: 'fence', name: 'Spike Fence', cost: { wood: 4 },
    desc: 'Spiked barricade. Blocks wolves until they chew through it.',
    lightRadius: 0, hp: 34,
  },
  {
    key: '3', id: 'patch', name: 'Berry Patch', cost: { berry: 2, wood: 1 },
    desc: 'Plant berries. A bush grows here by next dawn.',
    lightRadius: 0, hp: 0,
  },
];

export const FOOD = {
  berry: { hunger: 26, health: 0 },
  meat: { hunger: 48, health: 6 },
};

export const PALETTE = {
  grassDay: '#5d8a46',
  grassDry: '#7d9a4a',
  sand: '#d9c184',
  waterDeep: '#1e4d6b',
  waterShallow: '#2f6f8f',
  treeTrunk: '#6b4a2f',
  treeLeaf: '#2f6b2f',
  treeLeafLight: '#4a8a3a',
  rock: '#8a8d94',
  rockDark: '#5f6268',
  berryBush: '#3d7a35',
  berry: '#d94f6a',
  playerCoat: '#c98f2e',
  playerSkin: '#e8b98a',
  lanternGlow: '#ffcf6e',
  wolfGrey: '#6d7280',
  wolfDark: '#4a4d57',
  wolfEyes: '#ffd23e',
  fireOrange: '#ff8c2e',
  fireYellow: '#ffd23e',
  hudPanel: 'rgba(20, 26, 20, 0.78)',
  hudBorder: '#c9a86a',
  text: '#f2ead8',
  muted: '#b8ac8e',
  danger: '#e5534b',
  nightTint: 'rgba(8, 14, 42, 0.55)',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const BEST_KEY = 'lantern-gull-rock.best-days';
