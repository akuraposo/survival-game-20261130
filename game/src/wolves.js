// The night's threat: grey wolves that slip in from the island's edge after
// dusk, circle the firelight, chew through spike fences, and bite the keeper.
// At dawn the survivors flee. One file, one job: wolf behaviour and combat.
import { TILE, WOLF, WORLD_PX } from './config.js';

export function createWolves(world, player, random) {
  function spawnCountForNight(day) {
    return Math.min(2 + day, 7);
  }

  function spawnOne() {
    // Wolves come from the shoreline, at a random edge point.
    const edge = random.int(0, 3);
    const m = TILE * 2;
    let x;
    let y;
    if (edge === 0) { x = random.range(m, WORLD_PX - m); y = m; }
    else if (edge === 1) { x = random.range(m, WORLD_PX - m); y = WORLD_PX - m; }
    else if (edge === 2) { x = m; y = random.range(m, WORLD_PX - m); }
    else { x = WORLD_PX - m; y = random.range(m, WORLD_PX - m); }
    // Land on grass or sand, never in the water.
    if (!world.isWalkablePx(x, y)) {
      x = WORLD_PX / 2 + random.range(-TILE * 6, TILE * 6);
      y = TILE * 4;
    }
    world.state.wolves.push({
      id: world.state.wolves.length + 1,
      x, y,
      vx: 0, vy: 0,
      health: WOLF.health,
      maxHealth: WOLF.health,
      biteTimer: random.range(0, 0.5),
      chewTimer: 0,
      targetFence: null,
      fleeing: false,
      howled: false,
      phase: random.range(0, Math.PI * 2),
    });
  }

  function beginNight() {
    world.state.wolvesToSpawn = spawnCountForNight(world.state.day);
    world.state.wolvesSpawnedTonight = 0;
    world.state.spawnTimer = 2;
  }

  function fleeAtDawn() {
    for (const w of world.state.wolves) w.fleeing = true;
  }

  function step(dt, onEvent) {
    const s = world.state;
    const p = player.state;
    // Trickle the night's wolves in, a few seconds apart.
    if (s.isNight && s.wolvesSpawnedTonight < s.wolvesToSpawn) {
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        spawnOne();
        s.wolvesSpawnedTonight += 1;
        s.spawnTimer = 3.5;
        onEvent?.('wolfSpawn');
      }
    }
    const swing = player.swingHitBox();
    for (let i = s.wolves.length - 1; i >= 0; i -= 1) {
      const w = s.wolves[i];
      w.phase += dt * 6;
      w.biteTimer = Math.max(0, w.biteTimer - dt);
      w.chewTimer = Math.max(0, w.chewTimer - dt);
      // The lantern swing connects: knockback, damage, a yelp.
      if (swing) {
        const d = Math.hypot(w.x - swing.x, w.y - swing.y);
        if (d < swing.r + WOLF.radius) {
          w.health -= 26;
          const a = Math.atan2(w.y - p.y, w.x - p.x);
          w.x += Math.cos(a) * 26;
          w.y += Math.sin(a) * 26;
          world.burst(w.x, w.y, '#ffd23e', 8, 130);
          world.floater(w.x, w.y - 24, '-26', '#ffd23e');
          onEvent?.('wolfHit', w);
          if (w.health <= 0) {
            player.state.inventory.meat = (player.state.inventory.meat ?? 0) + WOLF.meatDrop;
            s.wolvesDown += 1;
            world.floater(w.x, w.y - 30, `+${WOLF.meatDrop} MEAT`, '#8ae08a');
            world.burst(w.x, w.y, '#6d7280', 16, 150);
            onEvent?.('wolfDown', w);
            s.wolves.splice(i, 1);
            continue;
          }
        }
      }
      // Pick a heading: flee at dawn, else hunt the keeper.
      let tx;
      let ty;
      if (w.fleeing) {
        tx = w.x < WORLD_PX / 2 ? -TILE : WORLD_PX + TILE;
        ty = w.y;
      } else {
        tx = p.x;
        ty = p.y;
      }
      let dx = tx - w.x;
      let dy = ty - w.y;
      const dist = Math.hypot(dx, dy) || 1;
      dx /= dist;
      dy /= dist;
      // Firelight is a wall: a wolf will not cross a campfire's glow to reach
      // the keeper unless the keeper is standing in the glow itself — then
      // it circles just outside, waiting for the keeper to step out.
      const fire = world.lightAt(w.x, w.y);
      const keeperInFire = world.lightAt(p.x, p.y) > 0.25;
      if (!w.fleeing && fire > 0.05 && !keeperInFire) {
        // Slide around the fire's edge instead of charging through it.
        const fx = nearestFire(w.x, w.y);
        if (fx) {
          const fa = Math.atan2(w.y - fx.y, w.x - fx.x);
          const tangent = fa + Math.PI / 2;
          dx = Math.cos(tangent) * 0.9 + dx * 0.1;
          dy = Math.sin(tangent) * 0.9 + dy * 0.1;
        }
      }
      const speed = s.isNight ? WOLF.speedNight : WOLF.speed;
      // A fence in the way gets chewed, not walked through.
      const fence = world.structureAt(w.x + dx * (WOLF.radius + 6), w.y + dy * (WOLF.radius + 6), TILE * 0.8);
      if (fence && fence.kind === 'fence' && !w.fleeing) {
        if (w.chewTimer <= 0) {
          fence.hp -= 9;
          w.chewTimer = 0.9;
          world.burst(fence.x, fence.y, '#c98f2e', 6, 100);
          onEvent?.('fenceChew', fence);
          if (fence.hp <= 0) {
            const idx = s.structures.indexOf(fence);
            if (idx >= 0) s.structures.splice(idx, 1);
            world.burst(fence.x, fence.y, '#8a6a3a', 18, 160);
            onEvent?.('fenceDown', fence);
          }
        }
      } else {
        const nx = w.x + dx * speed * dt;
        const ny = w.y + dy * speed * dt;
        if (world.isWalkablePx(nx, ny)) {
          w.x = nx;
          w.y = ny;
        } else if (world.isWalkablePx(nx, w.y)) {
          w.x = nx;
        } else if (world.isWalkablePx(w.x, ny)) {
          w.y = ny;
        }
      }
      // Bite when close enough, unless the keeper just got hit.
      if (!w.fleeing && !p.dead) {
        const pd = Math.hypot(p.x - w.x, p.y - w.y);
        if (pd < WOLF.radius + 16 && w.biteTimer <= 0) {
          w.biteTimer = WOLF.biteCooldown;
          player.hurt(WOLF.biteDamage, onEvent);
        }
      }
      // A fleeing wolf that reaches the water's edge is gone.
      if (w.fleeing && (w.x < TILE || w.x > WORLD_PX - TILE || w.y < TILE || w.y > WORLD_PX - TILE)) {
        s.wolves.splice(i, 1);
      }
    }
  }

  function nearestFire(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const s of world.state.structures) {
      if (s.kind !== 'campfire') continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  return { beginNight, fleeAtDawn, step, spawnCountForNight };
}
