// Everything the eye sees: the island, its trees and rocks, the lighthouse,
// the keeper and the wolves, firelight and night, rain and weather, and the
// HUD — health, hunger, day and clock, inventory, build bar — drawn in the
// same hand-painted style as the world. One file, one job: painting.
import {
  CYCLE_SECONDS, DAY_SECONDS, FONT, PALETTE, RECIPES, TILE,
  WORLD_PX, WORLD_TILES,
} from './config.js';
import { TILE_GRASS, TILE_PATH, TILE_SAND, TILE_WATER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const VIEW_W = 1280;
const VIEW_H = 720;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // Night is painted on its own canvas, holes punched for the lights, then
  // composited over the world — cutting holes straight in the main canvas
  // would erase the world underneath the light.
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW_W;
  lightCanvas.height = VIEW_H;
  const lightCtx = lightCanvas.getContext('2d');
  let camera = { x: 0, y: 0 };
  let shake = 0;
  let time = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(VIEW_W * dpr);
    canvas.height = Math.round(VIEW_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function addShake(amount) {
    shake = Math.min(10, shake + amount);
  }

  function worldToScreen(wx, wy) {
    return { x: wx - camera.x, y: wy - camera.y };
  }

  function screenToWorld(sx, sy) {
    return { x: sx + camera.x, y: sy + camera.y };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(str, x, y, size, color, align = 'left', weight = 'bold') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawTiles(world, frame) {
    const s = world.state;
    const x0 = Math.max(0, Math.floor(camera.x / TILE) - 1);
    const y0 = Math.max(0, Math.floor(camera.y / TILE) - 1);
    const x1 = Math.min(WORLD_TILES - 1, Math.ceil((camera.x + VIEW_W) / TILE) + 1);
    const y1 = Math.min(WORLD_TILES - 1, Math.ceil((camera.y + VIEW_H) / TILE) + 1);
    for (let ty = y0; ty <= y1; ty += 1) {
      for (let tx = x0; tx <= x1; tx += 1) {
        const t = s.tiles[ty * WORLD_TILES + tx];
        const px = tx * TILE - camera.x;
        const py = ty * TILE - camera.y;
        const decor = s.decor[ty * WORLD_TILES + tx];
        if (t === TILE_WATER) {
          const wave = Math.sin((tx + ty) * 0.8 + frame * 0.03) * 6;
          ctx.fillStyle = decor % 2 === 0 ? PALETTE.waterDeep : PALETTE.waterShallow;
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = 'rgba(255,255,255,0.10)';
          ctx.fillRect(px + 4 + wave, py + 8, 14, 2);
          ctx.fillRect(px + 12 - wave, py + 22, 10, 2);
          continue;
        }
        if (t === TILE_SAND) {
          ctx.fillStyle = PALETTE.sand;
          ctx.fillRect(px, py, TILE, TILE);
          if (decor === 1) {
            ctx.fillStyle = 'rgba(120,90,40,0.5)';
            ctx.beginPath();
            ctx.arc(px + 10, py + 20, 2, 0, Math.PI * 2);
            ctx.arc(px + 22, py + 10, 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }
        // Grass: two greens checker-softened, tufts and the odd flower.
        ctx.fillStyle = (tx + ty) % 2 === 0 ? PALETTE.grassDay : PALETTE.grassDry;
        ctx.fillRect(px, py, TILE, TILE);
        if (t === TILE_PATH) {
          ctx.fillStyle = '#b59a68';
          ctx.fillRect(px + 3, py, TILE - 6, TILE);
        }
        ctx.strokeStyle = 'rgba(30,60,25,0.55)';
        ctx.lineWidth = 1.5;
        if (decor === 1) {
          ctx.beginPath();
          ctx.moveTo(px + 8, py + 22); ctx.lineTo(px + 10, py + 14);
          ctx.moveTo(px + 14, py + 24); ctx.lineTo(px + 14, py + 15);
          ctx.moveTo(px + 20, py + 22); ctx.lineTo(px + 22, py + 14);
          ctx.stroke();
        } else if (decor === 2) {
          ctx.fillStyle = '#e8a2b8';
          ctx.beginPath();
          ctx.arc(px + 16, py + 16, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff3c9';
          ctx.beginPath();
          ctx.arc(px + 16, py + 16, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // The pond: a soft ellipse of still water over the tiles.
    const pond = s.pond;
    const pp = worldToScreen(pond.x, pond.y);
    ctx.fillStyle = PALETTE.waterShallow;
    ctx.beginPath();
    ctx.ellipse(pp.x, pp.y, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.ellipse(pp.x - 18, pp.y - 8, 26, 5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLighthouse(world, frame) {
    const s = world.state;
    const p = worldToScreen(s.lighthouse.x, s.lighthouse.y);
    if (p.x < -120 || p.x > VIEW_W + 120 || p.y < -160 || p.y > VIEW_H + 120) return;
    // Stone base, striped tower, lamp room, and the beam that sweeps at night.
    ctx.fillStyle = '#8d8578';
    ctx.fillRect(p.x - 34, p.y + 26, 68, 16);
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(p.x - 22, p.y - 58, 44, 86);
    ctx.fillStyle = '#c9563c';
    ctx.fillRect(p.x - 22, p.y - 40, 44, 14);
    ctx.fillRect(p.x - 22, p.y - 8, 44, 14);
    ctx.fillStyle = '#3c3a44';
    ctx.fillRect(p.x - 26, p.y - 76, 52, 20);
    const lampOn = s.nightFactor > 0.4;
    ctx.fillStyle = lampOn ? '#ffe9a8' : '#9aa0a8';
    ctx.fillRect(p.x - 18, p.y - 72, 36, 13);
    ctx.fillStyle = '#3c3a44';
    ctx.beginPath();
    ctx.moveTo(p.x - 28, p.y - 76);
    ctx.lineTo(p.x, p.y - 96);
    ctx.lineTo(p.x + 28, p.y - 76);
    ctx.closePath();
    ctx.fill();
    if (lampOn) {
      const ang = frame * 0.008;
      const beamLen = 420;
      const grad = ctx.createLinearGradient(p.x, p.y - 66, p.x + Math.cos(ang) * beamLen, p.y - 66 + Math.sin(ang) * beamLen);
      grad.addColorStop(0, 'rgba(255,233,168,0.35)');
      grad.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 66);
      ctx.lineTo(p.x + Math.cos(ang - 0.12) * beamLen, p.y - 66 + Math.sin(ang - 0.12) * beamLen);
      ctx.lineTo(p.x + Math.cos(ang + 0.12) * beamLen, p.y - 66 + Math.sin(ang + 0.12) * beamLen);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawNode(node) {
    const p = worldToScreen(node.x, node.y);
    if (p.x < -60 || p.x > VIEW_W + 60 || p.y < -80 || p.y > VIEW_H + 60) return;
    const wobble = node.hits < node.maxHits ? (node.maxHits - node.hits) * 0.06 : 0;
    if (node.kind === 'tree') {
      ctx.fillStyle = PALETTE.treeTrunk;
      ctx.fillRect(p.x - 4, p.y - 6, 8, 22);
      ctx.fillStyle = PALETTE.treeLeaf;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 22, 20 - wobble * 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.treeLeafLight;
      ctx.beginPath();
      ctx.arc(p.x - 8, p.y - 30, 12 - wobble * 12, 0, Math.PI * 2);
      ctx.arc(p.x + 9, p.y - 28, 10 - wobble * 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 8, 20, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(p.x - 16, p.y + 8);
      ctx.lineTo(p.x - 8, p.y - 14);
      ctx.lineTo(p.x + 6, p.y - 18);
      ctx.lineTo(p.x + 17, p.y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.moveTo(p.x - 8, p.y - 14);
      ctx.lineTo(p.x + 6, p.y - 18);
      ctx.lineTo(p.x + 2, p.y - 6);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === 'bush') {
      ctx.fillStyle = PALETTE.berryBush;
      ctx.beginPath();
      ctx.arc(p.x - 9, p.y, 11, 0, Math.PI * 2);
      ctx.arc(p.x + 9, p.y, 11, 0, Math.PI * 2);
      ctx.arc(p.x, p.y - 8, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.berry;
      const berries = [[-9, -4], [4, -10], [10, 2], [-2, 4]];
      for (const [bx, by] of berries) {
        ctx.beginPath();
        ctx.arc(p.x + bx, p.y + by, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Hit marks: a node that has been worked shows its wear.
    if (node.hits < node.maxHits) {
      text(`${node.hits}/${node.maxHits}`, p.x, p.y + 30, 11, 'rgba(255,255,255,0.85)', 'center');
    }
  }

  function drawStructure(s, frame) {
    const p = worldToScreen(s.x, s.y);
    if (p.x < -80 || p.x > VIEW_W + 80 || p.y < -80 || p.y > VIEW_H + 80) return;
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#6b6f75';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 8, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a6a3a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x - 14, p.y + 2); ctx.lineTo(p.x + 14, p.y + 10);
      ctx.moveTo(p.x + 14, p.y + 2); ctx.lineTo(p.x - 14, p.y + 10);
      ctx.stroke();
      const flick = 1 + Math.sin(frame * 0.35 + s.id) * 0.12 + Math.sin(frame * 0.9) * 0.06;
      ctx.fillStyle = PALETTE.fireOrange;
      ctx.beginPath();
      ctx.moveTo(p.x - 11 * flick, p.y + 6);
      ctx.quadraticCurveTo(p.x - 8, p.y - 22 * flick, p.x, p.y - 28 * flick);
      ctx.quadraticCurveTo(p.x + 8, p.y - 22 * flick, p.x + 11 * flick, p.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireYellow;
      ctx.beginPath();
      ctx.moveTo(p.x - 6 * flick, p.y + 6);
      ctx.quadraticCurveTo(p.x - 4, p.y - 12 * flick, p.x, p.y - 16 * flick);
      ctx.quadraticCurveTo(p.x + 4, p.y - 12 * flick, p.x + 6 * flick, p.y + 6);
      ctx.closePath();
      ctx.fill();
    } else if (s.kind === 'fence') {
      ctx.strokeStyle = '#7a5a34';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p.x - 16, p.y + 10);
      ctx.lineTo(p.x - 16, p.y - 14);
      ctx.moveTo(p.x, p.y + 10);
      ctx.lineTo(p.x, p.y - 18);
      ctx.moveTo(p.x + 16, p.y + 10);
      ctx.lineTo(p.x + 16, p.y - 14);
      ctx.stroke();
      ctx.strokeStyle = '#5d4423';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x - 20, p.y - 6);
      ctx.lineTo(p.x + 20, p.y - 6);
      ctx.moveTo(p.x - 20, p.y + 6);
      ctx.lineTo(p.x + 20, p.y + 6);
      ctx.stroke();
      // Spikes.
      ctx.fillStyle = '#d9d4c5';
      for (const sx of [-16, 0, 16]) {
        ctx.beginPath();
        ctx.moveTo(p.x + sx - 3, p.y - 16);
        ctx.lineTo(p.x + sx, p.y - 26);
        ctx.lineTo(p.x + sx + 3, p.y - 16);
        ctx.closePath();
        ctx.fill();
      }
      if (s.maxHp > 0 && s.hp < s.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(p.x - 20, p.y - 34, 40, 5);
        ctx.fillStyle = '#e5534b';
        ctx.fillRect(p.x - 20, p.y - 34, 40 * (s.hp / s.maxHp), 5);
      }
    } else if (s.kind === 'patch') {
      ctx.fillStyle = '#6b4a2f';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 20, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5da34a';
      ctx.lineWidth = 2.5;
      for (const [ox, oy] of [[-10, -4], [0, -10], [10, -4]]) {
        ctx.beginPath();
        ctx.moveTo(p.x + ox, p.y + 4);
        ctx.lineTo(p.x + ox, p.y + oy - 8);
        ctx.stroke();
      }
      ctx.fillStyle = '#d94f6a';
      ctx.beginPath();
      ctx.arc(p.x - 10, p.y - 12, 2.6, 0, Math.PI * 2);
      ctx.arc(p.x + 10, p.y - 12, 2.6, 0, Math.PI * 2);
      ctx.arc(p.x, p.y - 18, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(player, frame) {
    const p = player.state;
    const sp = worldToScreen(p.x, p.y);
    const bob = p.moving ? Math.sin(frame * 0.35) * 2 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 14, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hurt flash.
    const flash = p.hurtTimer > 0.55 ? (Math.floor(frame / 3) % 2 === 0) : false;
    const coat = flash ? '#e5534b' : PALETTE.playerCoat;
    // Legs, coat, head, hat — a keeper in a yellow oilskin coat and sou'wester.
    ctx.fillStyle = '#3c3a44';
    ctx.fillRect(sp.x - 7, sp.y + 2 + bob * 0.3, 5, 12);
    ctx.fillRect(sp.x + 2, sp.y + 2 - bob * 0.3, 5, 12);
    ctx.fillStyle = coat;
    roundRect(sp.x - 11, sp.y - 12, 22, 18, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y - 18, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c98f2e';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y - 20, 9.5, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(sp.x - 12, sp.y - 22, 24, 3);
    // The lantern swings from the keeper's hand, in the facing direction.
    const arc = player.swingArc();
    const swing = arc !== null;
    const ang = swing ? arc.angle : (p.facing > 0 ? 0.3 : Math.PI - 0.3);
    const handX = sp.x + Math.cos(ang) * 16;
    const handY = sp.y - 4 + Math.sin(ang) * 8;
    ctx.strokeStyle = '#3c3a44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sp.x + p.facing * 8, sp.y - 6);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.fillStyle = '#3c3a44';
    ctx.fillRect(handX - 4, handY - 2, 8, 10);
    ctx.fillStyle = PALETTE.lanternGlow;
    ctx.fillRect(handX - 2.5, handY, 5, 6);
    if (swing) {
      // The swing arc: a bright crescent that reads as a hit.
      ctx.strokeStyle = 'rgba(255,207,110,0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y - 6, 40, arc.angle - 0.9, arc.angle + 0.9);
      ctx.stroke();
    }
  }

  function drawWolf(w, frame) {
    const p = worldToScreen(w.x, w.y);
    const run = Math.sin(w.phase) * 2.5;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 12, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    const dir = w.vx >= 0 ? 1 : -1;
    ctx.fillStyle = PALETTE.wolfGrey;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head, snout, ears, tail.
    ctx.beginPath();
    ctx.arc(p.x + dir * 15, p.y - 4, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.moveTo(p.x + dir * 13, p.y - 12);
    ctx.lineTo(p.x + dir * 9, p.y - 20);
    ctx.lineTo(p.x + dir * 17, p.y - 12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x - dir * 16, p.y - 2);
    ctx.quadraticCurveTo(p.x - dir * 26, p.y - 6 + run, p.x - dir * 24, p.y + 4);
    ctx.quadraticCurveTo(p.x - dir * 18, p.y + 4, p.x - dir * 16, p.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfEyes;
    ctx.beginPath();
    ctx.arc(p.x + dir * 17, p.y - 6, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Health pips above a hurt wolf.
    if (w.health < w.maxHealth) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(p.x - 16, p.y - 26, 32, 4);
      ctx.fillStyle = '#e5534b';
      ctx.fillRect(p.x - 16, p.y - 26, 32 * (w.health / w.maxHealth), 4);
    }
  }

  function drawLighting(world, player) {
    const s = world.state;
    if (s.nightFactor <= 0.02 && s.rain <= 0.02) return;
    // Night falls as a dark veil with holes cut for every light.
    lightCtx.clearRect(0, 0, VIEW_W, VIEW_H);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.fillStyle = `rgba(6, 10, 34, ${0.62 * s.nightFactor})`;
    lightCtx.fillRect(0, 0, VIEW_W, VIEW_H);
    lightCtx.globalCompositeOperation = 'destination-out';
    const cut = (x, y, r, a) => {
      const g = lightCtx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(x, y, r, 0, Math.PI * 2);
      lightCtx.fill();
    };
    const pp = worldToScreen(player.state.x, player.state.y);
    cut(pp.x, pp.y - 6, 150, 0.95);
    for (const st of s.structures) {
      if (st.kind !== 'campfire') continue;
      const sp = worldToScreen(st.x, st.y);
      const flick = 200 + Math.sin(time * 6 + st.id) * 12;
      cut(sp.x, sp.y, flick, 0.95);
    }
    const lh = worldToScreen(s.lighthouse.x, s.lighthouse.y - 66);
    cut(lh.x, lh.y, 90, 0.7);
    ctx.drawImage(lightCanvas, 0, 0);
    // Warm tint where the firelight falls.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const st of s.structures) {
      if (st.kind !== 'campfire') continue;
      const sp = worldToScreen(st.x, st.y);
      const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, 200);
      g.addColorStop(0, `rgba(255,150,50,${0.20 * (1 - s.nightFactor * 0.4)})`);
      g.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 200, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRain(world) {
    const s = world.state;
    if (s.rain <= 0.02) return;
    ctx.strokeStyle = `rgba(180,200,230,${0.35 * s.rain})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 137.5 + time * 420) % (VIEW_W + 40)) - 20;
      const y = ((i * 89.3 + time * 900) % (VIEW_H + 40)) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 14);
    }
    ctx.stroke();
  }

  function drawParticles(world) {
    for (const p of world.state.particles) {
      const sp = worldToScreen(p.x, p.y);
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of world.state.floaters) {
      const sp = worldToScreen(f.x, f.y);
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      text(f.text, sp.x, sp.y, 14, f.color, 'center');
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost(world, craft, mouseWorld) {
    const recipe = craft.selectedRecipe();
    if (!recipe) return;
    const place = craft.placementAt(mouseWorld.x, mouseWorld.y);
    const sp = worldToScreen(mouseWorld.x, mouseWorld.y);
    // A ghost of the thing itself: a little campfire, fence or sprout, tinted
    // green where it fits and red where it does not.
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = place.ok ? '#8ae08a' : '#e5534b';
    if (recipe.id === 'campfire') {
      ctx.beginPath();
      ctx.moveTo(sp.x - 10, sp.y + 8);
      ctx.quadraticCurveTo(sp.x - 7, sp.y - 14, sp.x, sp.y - 20);
      ctx.quadraticCurveTo(sp.x + 7, sp.y - 14, sp.x + 10, sp.y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(sp.x - 12, sp.y + 6, 24, 4);
    } else if (recipe.id === 'fence') {
      ctx.fillRect(sp.x - 16, sp.y - 18, 4, 28);
      ctx.fillRect(sp.x - 2, sp.y - 22, 4, 32);
      ctx.fillRect(sp.x + 12, sp.y - 18, 4, 28);
      ctx.fillRect(sp.x - 18, sp.y - 4, 36, 4);
      for (const sx of [-14, 0, 14]) {
        ctx.beginPath();
        ctx.moveTo(sp.x + sx - 3, sp.y - 16);
        ctx.lineTo(sp.x + sx, sp.y - 26);
        ctx.lineTo(sp.x + sx + 3, sp.y - 16);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(sp.x - 8, sp.y, 9, 0, Math.PI * 2);
      ctx.arc(sp.x + 8, sp.y, 9, 0, Math.PI * 2);
      ctx.arc(sp.x, sp.y - 7, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    text(recipe.name, sp.x, sp.y - 32, 13, place.ok ? '#8ae08a' : '#e5534b', 'center');
    if (!place.ok && place.reason) text(place.reason, sp.x, sp.y + 40, 12, '#e5534b', 'center');
  }

  function bar(x, y, w, h, frac, fill, label, icon) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.fillStyle = fill;
    if (frac > 0) {
      roundRect(x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4, 4);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    roundRect(x, y, w, h, 6);
    ctx.stroke();
    text(icon, x + 8, y + h - 6, 14, '#fff', 'left');
    text(label, x + 30, y + h - 6, 13, '#fff', 'left');
  }

  function drawHud(world, player, craft, frame) {
    const s = world.state;
    const p = player.state;
    // Top-left panel: health, hunger, day and the sun/moon clock.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(12, 12, 300, 108, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.5;
    roundRect(12, 12, 300, 108, 10);
    ctx.stroke();
    bar(24, 24, 220, 22, p.health / 100, '#d94f4f', `${Math.ceil(p.health)} / 100`, '♥');
    bar(24, 52, 220, 22, p.hunger / 100, '#e08a2e', `${Math.ceil(p.hunger)} / 100`, '🍖');
    // Day + clock dial, tucked in the panel's top-right corner.
    text(`DAY ${s.day} / ${5}`, 24, 100, 15, PALETTE.text, 'left');
    const cx = 276;
    const cy = 34;
    const isNight = s.isNight;
    ctx.fillStyle = isNight ? '#e8e4c8' : '#f2d98a';
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    if (isNight) {
      // Carve a crescent out of the pale moon.
      ctx.fillStyle = '#141a14';
      ctx.beginPath();
      ctx.arc(cx - 6, cy - 3, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2ead8';
      ctx.beginPath();
      ctx.arc(cx + 6, cy - 8, 1.4, 0, Math.PI * 2);
      ctx.arc(cx - 1, cy + 8, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Clock arc showing the day's progress.
    const prog = (s.time % CYCLE_SECONDS) / CYCLE_SECONDS;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
    ctx.stroke();
    text(isNight ? 'NIGHT' : 'DAY', cx, cy + 32, 11, isNight ? '#9fb4ff' : '#ffd23e', 'center');
    // Objective line under the panel.
    const objective = s.day > 5
      ? 'You survived Gull Rock!'
      : `Survive ${5 - s.day + 1} more night${5 - s.day + 1 === 1 ? '' : 's'} — dawn of Day 6 wins`;
    ctx.fillStyle = 'rgba(20,26,20,0.6)';
    const ow = ctx.measureText(objective).width + 24;
    roundRect(12, 126, Math.max(ow, 300), 26, 8);
    ctx.fill();
    text(objective, 24, 144, 13, PALETTE.text, 'left');

    // Top-right: inventory slots.
    const slots = [
      { key: 'wood', icon: '🪵', label: 'Wood' },
      { key: 'stone', icon: '🪨', label: 'Stone' },
      { key: 'berry', icon: '🫐', label: 'Berry' },
      { key: 'meat', icon: '🍖', label: 'Meat' },
    ];
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(VIEW_W - 12 - 4 * 72, 12, 4 * 72, 64, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    roundRect(VIEW_W - 12 - 4 * 72, 12, 4 * 72, 64, 10);
    ctx.stroke();
    slots.forEach((slot, i) => {
      const x = VIEW_W - 12 - 4 * 72 + i * 72 + 8;
      text(slot.icon, x + 28, 40, 22, '#fff', 'center');
      text(`${p.inventory[slot.key] ?? 0}`, x + 28, 64, 15, PALETTE.text, 'center');
      text(slot.label, x + 28, 78, 9, PALETTE.muted, 'center');
    });

    // Bottom-centre: build bar with costs, and eat hints.
    const bw = 3 * 150 + 16;
    const bx = (VIEW_W - bw) / 2;
    const by = VIEW_H - 58;
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(bx, by, bw, 46, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    roundRect(bx, by, bw, 46, 10);
    ctx.stroke();
    RECIPES.forEach((r, i) => {
      const x = bx + 8 + i * 150;
      const selected = player.state.placing === r.id;
      const afford = craft.canAfford(r);
      if (selected) {
        ctx.fillStyle = 'rgba(255,210,62,0.25)';
        roundRect(x - 4, by + 4, 142, 38, 6);
        ctx.fill();
      }
      text(`[${r.key}] ${r.name}`, x + 4, by + 20, 13, afford ? PALETTE.text : '#8a8070', 'left');
      text(craft.costText(r), x + 4, by + 36, 11, afford ? '#ffd23e' : '#8a8070', 'left');
    });
    text('Click: gather / attack / place   •   Q eat berry   •   E eat meat   •   M mute   •   P pause', VIEW_W / 2, by - 8, 12, PALETTE.muted, 'center');

    // Toasts, clear of the objective pill.
    s.toasts.forEach((t, i) => {
      ctx.globalAlpha = Math.min(1, t.life);
      text(t.text, 24, 190 + i * 20, 13, '#ffd23e', 'left');
    });
    ctx.globalAlpha = 1;

    // Night warning banner.
    if (s.isNight && s.wolves.length === 0 && s.wolvesSpawnedTonight < s.wolvesToSpawn) {
      text('🌙 Night falls — the wolves are coming…', VIEW_W / 2, 150, 16, '#9fb4ff', 'center');
    }
    if (s.wolves.length > 0) {
      text(`🐺 ${s.wolves.length} wolf${s.wolves.length === 1 ? '' : 'ves'} near`, VIEW_W / 2, 150, 16, '#ff9a8a', 'center');
    }
  }

  function drawTitle(world) {
    ctx.fillStyle = '#0e1a24';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // A painted backdrop: the island at dusk behind the title.
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, '#2a3a5e');
    g.addColorStop(0.6, '#c96a3c');
    g.addColorStop(1, '#1a2a1a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f2d98a';
    ctx.beginPath();
    ctx.arc(VIEW_W - 220, 140, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a2a1a';
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    ctx.lineTo(0, 520);
    ctx.quadraticCurveTo(320, 430, 640, 500);
    ctx.quadraticCurveTo(960, 570, VIEW_W, 480);
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.closePath();
    ctx.fill();
    // The lighthouse silhouette.
    ctx.fillStyle = '#0c1410';
    ctx.fillRect(180, 300, 46, 200);
    ctx.beginPath();
    ctx.moveTo(172, 300);
    ctx.lineTo(203, 262);
    ctx.lineTo(234, 300);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,233,168,0.5)';
    ctx.beginPath();
    ctx.moveTo(226, 280);
    ctx.lineTo(560, 230);
    ctx.lineTo(560, 300);
    ctx.lineTo(226, 300);
    ctx.closePath();
    ctx.fill();
    text('LANTERN OF', VIEW_W / 2, 180, 30, '#ffd23e', 'center');
    text('GULL ROCK', VIEW_W / 2, 250, 64, PALETTE.text, 'center');
    text('Keep the light. Survive 5 nights.', VIEW_W / 2, 300, 18, '#ffd9a8', 'center');
    const lines = [
      'WASD / Arrows — walk      Click — chop, mine, pick, swing the lantern',
      '1 / 2 / 3 — pick a build, then click to place it (Campfire · Spike Fence · Berry Patch)',
      'Gather wood, stone and berries by day. Wolves hunt at night — fire keeps them back.',
      'Q eat a berry · E eat meat · M mute · P pause',
      '',
      'Press ENTER or click to begin — survive until dawn of Day 6.',
    ];
    lines.forEach((line, i) => text(line, VIEW_W / 2, 360 + i * 28, 15, PALETTE.text, 'center', 'normal'));
  }

  function drawEnd(world, player, won) {
    const s = world.state;
    ctx.fillStyle = won ? 'rgba(10,30,16,0.82)' : 'rgba(24,10,10,0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(won ? '☀️ DAWN OF DAY 6' : 'THE LIGHT GOES OUT', VIEW_W / 2, 260, 44, won ? '#ffd23e' : '#ff9a8a', 'center');
    text(
      won
        ? 'You kept the lantern lit through five nights. Gull Rock is yours.'
        : `Wren fell on Day ${s.day}, ${s.isNight ? 'at night' : 'in daylight'} — the wolves keep the rock tonight.`,
      VIEW_W / 2, 310, 18, PALETTE.text, 'center', 'normal',
    );
    text(`Days survived: ${won ? 5 : s.day - 1}   •   Wolves driven off: ${s.wolvesDown}   •   Structures standing: ${s.structures.length}`, VIEW_W / 2, 350, 15, PALETTE.muted, 'center', 'normal');
    text('Press R to play again', VIEW_W / 2, 410, 16, '#ffd23e', 'center');
  }

  function draw(world, player, wolves, craft, screen, frame, mouseWorld) {
    time = frame / 60;
    resize();
    const s = world.state;
    const p = player.state;
    // Camera follows the keeper, clamped to the island.
    const tx = Math.max(0, Math.min(WORLD_PX - VIEW_W, p.x - VIEW_W / 2));
    const ty = Math.max(0, Math.min(WORLD_PX - VIEW_H, p.y - VIEW_H / 2));
    camera.x += (tx - camera.x) * 0.2;
    camera.y += (ty - camera.y) * 0.2;
    if (shake > 0) {
      camera.x += (Math.random() - 0.5) * shake;
      camera.y += (Math.random() - 0.5) * shake;
      shake *= 0.85;
      if (shake < 0.3) shake = 0;
    }
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (screen === SCREEN_TITLE) {
      drawTitle(world);
      return;
    }
    drawTiles(world, frame);
    drawLighthouse(world, frame);
    // Depth order: structures and nodes sorted by y, then creatures.
    const drawables = [];
    for (const n of s.nodes) if (n.alive) drawables.push({ y: n.y, draw: () => drawNode(n) });
    for (const st of s.structures) drawables.push({ y: st.y, draw: () => drawStructure(st, frame) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    const creatures = [{ y: p.y, draw: () => drawPlayer(player, frame) }];
    for (const w of s.wolves) creatures.push({ y: w.y, draw: () => drawWolf(w, frame) });
    creatures.sort((a, b) => a.y - b.y);
    for (const c of creatures) c.draw();
    drawParticles(world);
    drawGhost(world, craft, mouseWorld);
    drawLighting(world, player);
    drawRain(world);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(world, player, craft, frame);
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(10,14,10,0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      text('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10, 40, PALETTE.text, 'center');
      text('Press P to keep playing', VIEW_W / 2, VIEW_H / 2 + 30, 16, PALETTE.muted, 'center');
    }
    if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      drawEnd(world, player, screen === SCREEN_WIN);
    }
    void wolves;
  }

  return {
    draw, resize, addShake, worldToScreen, screenToWorld,
    get viewWidth() { return VIEW_W; },
    get viewHeight() { return VIEW_H; },
  };
}
