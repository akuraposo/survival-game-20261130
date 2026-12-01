// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the island. ?shot=day|night|gather|craft (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DAWN, EVENT_DUSK, EVENT_WIN } from './world.js';
import { createPlayer } from './player.js';
import { createWolves } from './wolves.js';
import { createCraft } from './craft.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const player = createPlayer(world);
const wolves = createWolves(world, player, random);
const craft = createCraft(world, player);
const audio = createAudio();
const renderer = createRenderer(canvas);

world.reset(seed);
player.reset();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

// One funnel for every game event: sounds, toasts, shake, announcements.
function onEvent(name, data) {
  switch (name) {
    case 'chop':
      audio.play(data?.kind === 'rock' ? 'stone' : 'chop');
      break;
    case 'gathered':
      audio.play('pickup');
      break;
    case 'swing':
      audio.play('swing');
      break;
    case 'wolfHit':
      audio.play('wolfHit');
      renderer.addShake(3);
      break;
    case 'wolfDown':
      audio.play('wolfDown');
      world.addToast('Wolf driven off — +2 meat.');
      break;
    case 'wolfSpawn':
      audio.play('howl');
      break;
    case 'fenceChew':
      audio.play('chop');
      break;
    case 'fenceDown':
      world.addToast('A spike fence was chewed through!');
      audio.play('hurt');
      break;
    case 'hurt':
      audio.play('hurt');
      renderer.addShake(5);
      status.textContent = `Hurt! Health ${Math.ceil(player.state.health)}.`;
      break;
    case 'eat':
      audio.play('eat');
      break;
    case 'build':
      audio.play('build');
      world.addToast(`${data.kind === 'campfire' ? 'Campfire' : data.kind === 'fence' ? 'Spike fence' : 'Berry patch'} built.`);
      break;
    case 'buildFail':
      audio.play('buildFail');
      break;
    case 'died':
      audio.play('lose');
      saveBest(Math.max(readBest(), world.state.day - 1));
      break;
    default:
      break;
  }
}

function runShot(name) {
  const scene = stageShot(name, world, player);
  // Let the camera settle on the keeper before painting for real.
  let painted = 0;
  function paint() {
    const mouseWorld = scene.ghostAt ?? { x: player.state.x + 80, y: player.state.y };
    renderer.draw(world, player, wolves, craft, scene.screen, painted * 10 + 30, mouseWorld);
    painted += 1;
    if (painted < 6) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let frame = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset(seed);
    player.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.ensure();
    announce('Playing. Gather by day, survive the night. Dawn of day 6 wins.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.day - 1 > best) {
      best = world.state.day - 1;
      saveBest(best);
    }
    announce(won ? 'You survived Gull Rock!' : `Game over. Survived ${world.state.day - 1} day${world.state.day - 1 === 1 ? '' : 's'}.`);
  }

  function mouseWorld() {
    const scaleX = renderer.viewWidth / canvas.getBoundingClientRect().width;
    const scaleY = renderer.viewHeight / canvas.getBoundingClientRect().height;
    return renderer.screenToWorld(input.state.mouseX * scaleX, input.state.mouseY * scaleY);
  }

  function stepGame(dt) {
    const event = world.step(dt);
    if (event & EVENT_DUSK) {
      wolves.beginNight();
      audio.play('dusk');
      world.addToast(`Night ${world.state.day} — the wolves are coming…`);
      announce(`Night ${world.state.day}. Wolves hunt.`);
    }
    if (event & EVENT_DAWN) {
      wolves.fleeAtDawn();
      audio.play('dawn');
      world.addToast(`Day ${world.state.day} — the wolves flee. Gather and rebuild.`);
      announce(`Day ${world.state.day}.`);
    }
    if (event & EVENT_WIN) {
      audio.play('win');
      endGame(true);
      return;
    }
    player.step(dt, onEvent);
    wolves.step(dt, onEvent);
    if (player.state.dead) {
      endGame(false);
      return;
    }
    // The fire crackle follows the nearest campfire.
    let nearest = Infinity;
    for (const s of world.state.structures) {
      if (s.kind !== 'campfire') continue;
      nearest = Math.min(nearest, Math.hypot(s.x - player.state.x, s.y - player.state.y));
    }
    audio.setFireLevel(nearest === Infinity ? 0 : Math.max(0, 1 - nearest / 320));
    audio.setNightBed(world.state.nightFactor);
  }

  function handleInput(dt) {
    const mv = input.moveVector();
    player.move(mv.x, mv.y, dt);
    const mw = mouseWorld();
    world.state.mouseX = mw.x;
    world.state.mouseY = mw.y;

    // Number keys pick a build; clicking the build bar does the same.
    for (const key of ['1', '2', '3']) {
      if (input.wasPressed(key)) {
        const recipe = craft.selectByKey(key);
        if (recipe) world.addToast(`${recipe.name} selected — click the ground to place. Right-click to cancel.`);
      }
    }
    if (input.wasPressed('q')) player.eat('berry', onEvent);
    if (input.wasPressed('e')) player.eat('meat', onEvent);
    if (input.wasPressed('m')) {
      const muted = audio.toggleMute();
      world.addToast(muted ? 'Sound off.' : 'Sound on.');
    }
    if (input.wasPressed('p')) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
    if (input.state.rightClicked) {
      player.state.placing = null;
    }
    if (input.state.clicked) {
      // A click on the build bar selects that recipe instead of acting.
      const rect = canvas.getBoundingClientRect();
      const sx = input.state.mouseX * (renderer.viewWidth / rect.width);
      const sy = input.state.mouseY * (renderer.viewHeight / rect.height);
      const bw = 3 * 150 + 16;
      const bx = (renderer.viewWidth - bw) / 2;
      const by = renderer.viewHeight - 58;
      if (sy >= by && sy <= by + 46 && sx >= bx && sx <= bx + bw) {
        const idx = Math.floor((sx - bx - 8) / 150);
        const recipe = craft.selectByIndex(idx);
        if (recipe) world.addToast(`${recipe.name} selected — click the ground to place.`);
      } else if (player.state.placing) {
        player.tryPlace(mw.x, mw.y, onEvent);
      } else {
        // Click on a wolf to swing the lantern at it; click on a node to
        // gather from it. The click's own target decides, so a wolf beside a
        // tree is fought, not chopped at by mistake.
        const node = player.nearestNode();
        const nodeD = node ? Math.hypot(node.x - mw.x, node.y - mw.y) : Infinity;
        let wolfD = Infinity;
        for (const w of world.state.wolves) {
          wolfD = Math.min(wolfD, Math.hypot(w.x - mw.x, w.y - mw.y));
        }
        if (wolfD < 90 && wolfD <= nodeD) {
          player.swing(onEvent);
        } else {
          player.gather(onEvent);
        }
      }
    }
    if (input.state.mouseDown) {
      // Hold to keep gathering when a node is in reach.
      player.gather(onEvent);
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    frame += 1;
    if (screen === SCREEN_TITLE) {
      if (input.wasPressed('enter') || input.state.clicked) startGame();
    } else if (screen === SCREEN_PLAY) {
      handleInput(dt);
      let steps = 0;
      accumulator += dt;
      while (accumulator >= STEP && steps < 8) {
        stepGame(STEP);
        accumulator -= STEP;
        steps += 1;
        if (screen !== SCREEN_PLAY) break;
      }
    } else if (screen === SCREEN_PAUSED) {
      if (input.wasPressed('p') || input.wasPressed('enter')) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if (input.wasPressed('r') || input.wasPressed('enter')) startGame();
    }
    const mw = mouseWorld();
    renderer.draw(world, player, wolves, craft, screen, frame, mw);
    input.endFrame();
  }

  announce('Lantern of Gull Rock. Press Enter to begin.');
  requestAnimationFrame(loop);
}

if (shot) runShot(shot);
else runGame();

// A test hook, only when the page is opened with ?debug: lets an automated
// play-test read the live state without touching the shipped game.
if (params.get('debug')) {
  window.__game = { world, player, wolves, craft };
}
