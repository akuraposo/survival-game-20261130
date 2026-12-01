// The keeper: Wren, who walks the island, swings the lantern to gather and
// to fight, eats to stay alive, and raises campfires and fences from what
// the island gives. One object, one job: what the player is and does.
import { FOOD, NODE, PLAYER, RECIPES, TILE } from './config.js';

export function createPlayer(world) {
  const state = {
    x: TILE * 24,
    y: TILE * 26,
    vx: 0,
    vy: 0,
    facing: 1, // -1 left, 1 right; the sprite mirrors on it
    moving: false,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    inventory: { wood: 0, stone: 0, berry: 0, meat: 0 },
    swingTimer: 0, // counts down while the lantern swing (combat) is out
    swingAngle: 0,
    chopTimer: 0, // counts down while the chop/gather animation is out
    chopAngle: 0,
    gatherTimer: 0,
    hurtTimer: 0, // brief invulnerability flash after a bite
    eatTimer: 0,
    placing: null, // recipe id being placed, or null
    gatherTarget: null,
    dead: false,
  };

  function reset() {
    state.x = TILE * 24;
    state.y = TILE * 26;
    state.vx = 0;
    state.vy = 0;
    state.facing = 1;
    state.moving = false;
    state.health = PLAYER.maxHealth;
    state.hunger = PLAYER.maxHunger;
    state.inventory = { wood: 0, stone: 0, berry: 0, meat: 0 };
    state.swingTimer = 0;
    state.chopTimer = 0;
    state.gatherTimer = 0;
    state.hurtTimer = 0;
    state.eatTimer = 0;
    state.placing = null;
    state.gatherTarget = null;
    state.dead = false;
  }

  function move(dx, dy, dt) {
    if (state.dead) return;
    const len = Math.hypot(dx, dy);
    state.moving = len > 0;
    if (len === 0) {
      state.vx = 0;
      state.vy = 0;
      return;
    }
    const nx = dx / len;
    const ny = dy / len;
    state.vx = nx * PLAYER.speed;
    state.vy = ny * PLAYER.speed;
    if (Math.abs(nx) > 0.2) state.facing = nx > 0 ? 1 : -1;
    // Slide along walls: try the full step, then each axis alone.
    const tryX = state.x + state.vx * dt;
    const tryY = state.y + state.vy * dt;
    const r = PLAYER.radius;
    // All four corners must be on walkable ground.
    const clear = (x, y) =>
      world.isWalkablePx(x - r, y - r) && world.isWalkablePx(x + r, y - r)
      && world.isWalkablePx(x - r, y + r) && world.isWalkablePx(x + r, y + r);
    const fenceAt = (x, y) => {
      const s = world.structureAt(x, y, TILE * 0.8);
      return s && s.kind === 'fence';
    };
    const ok = (x, y) => clear(x, y) && !fenceAt(x, y);
    if (ok(tryX, tryY)) {
      state.x = tryX;
      state.y = tryY;
    } else if (ok(tryX, state.y)) {
      state.x = tryX;
    } else if (ok(state.x, tryY)) {
      state.y = tryY;
    }
    // The lighthouse is solid: push the keeper out of its footprint.
    const lh = world.state.lighthouse;
    const dl = Math.hypot(state.x - lh.x, state.y - lh.y);
    if (dl < TILE * 1.6 && dl > 0) {
      state.x = lh.x + ((state.x - lh.x) / dl) * TILE * 1.6;
      state.y = lh.y + ((state.y - lh.y) / dl) * TILE * 1.6;
    }
  }

  function nearestNode() {
    let best = null;
    let bestD = PLAYER.gatherRange;
    for (const n of world.state.nodes) {
      if (!n.alive) continue;
      const d = Math.hypot(n.x - state.x, n.y - state.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  function gather(onEvent) {
    if (state.dead || state.gatherTimer > 0) return;
    const node = nearestNode();
    if (!node) return;
    state.gatherTimer = PLAYER.gatherCooldown;
    state.gatherTarget = node;
    state.chopTimer = PLAYER.swingCooldown;
    state.chopAngle = Math.atan2(node.y - state.y, node.x - state.x);
    node.hits -= 1;
    const colors = { tree: '#7a9a4a', rock: '#9a9da4', bush: '#d94f6a' };
    world.burst(node.x, node.y - 10, colors[node.kind] ?? '#fff', 8, 120);
    onEvent?.('chop', node);
    if (node.hits <= 0) {
      node.alive = false;
      node.regrowAt = world.state.day + NODE[node.kind].regrowDays;
      for (const [k, v] of Object.entries(NODE[node.kind].yield)) {
        state.inventory[k] = (state.inventory[k] ?? 0) + v;
        world.floater(node.x, node.y - 24, `+${v} ${k.toUpperCase()}`, '#ffd23e');
      }
      onEvent?.('gathered', node);
    }
  }

  function swing(onEvent) {
    if (state.dead || state.swingTimer > 0) return;
    state.swingTimer = PLAYER.swingCooldown;
    state.swingAngle = Math.atan2(
      (world.state.mouseY ?? state.y + 1) - state.y,
      (world.state.mouseX ?? state.x + 1) - state.x,
    );
    onEvent?.('swing');
  }

  // The swing's arc, used by the wolf module to test hits.
  function swingHitBox() {
    if (state.swingTimer <= 0) return null;
    return {
      x: state.x + Math.cos(state.swingAngle) * 42,
      y: state.y + Math.sin(state.swingAngle) * 42,
      r: 46,
    };
  }

  // The arc the renderer draws: a combat swing wins over a chop.
  function swingArc() {
    if (state.swingTimer > 0) return { angle: state.swingAngle, timer: state.swingTimer };
    if (state.chopTimer > 0) return { angle: state.chopAngle, timer: state.chopTimer };
    return null;
  }

  function eat(kind, onEvent) {
    if (state.dead || state.eatTimer > 0) return false;
    if ((state.inventory[kind] ?? 0) <= 0) return false;
    if (state.hunger >= PLAYER.maxHunger && FOOD[kind].health <= 0) return false;
    state.inventory[kind] -= 1;
    state.hunger = Math.min(PLAYER.maxHunger, state.hunger + FOOD[kind].hunger);
    state.health = Math.min(PLAYER.maxHealth, state.health + FOOD[kind].health);
    state.eatTimer = 0.5;
    world.floater(state.x, state.y - 30, kind === 'berry' ? '+BERRY' : '+MEAT', '#8ae08a');
    onEvent?.('eat', kind);
    return true;
  }

  function hurt(amount, onEvent) {
    if (state.dead || state.hurtTimer > 0) return;
    state.health -= amount;
    state.hurtTimer = 0.8;
    world.burst(state.x, state.y, '#e5534b', 10, 140);
    onEvent?.('hurt');
    if (state.health <= 0) {
      state.health = 0;
      state.dead = true;
      onEvent?.('died');
    }
  }

  function startPlacing(recipeId) {
    state.placing = state.placing === recipeId ? null : recipeId;
  }

  function tryPlace(wx, wy, onEvent) {
    if (!state.placing) return false;
    const built = world.buildStructure(state.placing, wx, wy, state.inventory);
    if (built) {
      world.burst(wx, wy, '#ffd23e', 14, 130);
      world.floater(wx, wy - 20, `${RECIPES.find((r) => r.id === state.placing).name.toUpperCase()} BUILT`, '#ffd23e');
      onEvent?.('build', built);
      state.placing = null;
      return true;
    }
    world.addToast('Cannot build there — need room and resources.');
    onEvent?.('buildFail');
    return false;
  }

  function step(dt, onEvent) {
    if (state.dead) return;
    state.swingTimer = Math.max(0, state.swingTimer - dt);
    state.chopTimer = Math.max(0, state.chopTimer - dt);
    state.gatherTimer = Math.max(0, state.gatherTimer - dt);
    state.hurtTimer = Math.max(0, state.hurtTimer - dt);
    state.eatTimer = Math.max(0, state.eatTimer - dt);
    state.hunger = Math.max(0, state.hunger - PLAYER.hungerDrain * dt);
    if (state.hunger <= 0) {
      state.health -= PLAYER.starveDamage * dt;
      if (state.health <= 0) {
        state.health = 0;
        state.dead = true;
        onEvent?.('died');
        return;
      }
    }
    // Firelight mends the keeper: standing in a campfire's glow heals.
    if (world.lightAt(state.x, state.y) > 0.25 && state.health < PLAYER.maxHealth) {
      state.health = Math.min(PLAYER.maxHealth, state.health + PLAYER.fireHeal * dt);
    }
  }

  return {
    state,
    reset,
    move,
    gather,
    swing,
    swingHitBox,
    swingArc,
    eat,
    hurt,
    startPlacing,
    tryPlace,
    nearestNode,
    step,
  };
}
