// Maze Lantern — game logic and input.
//
// Walk a moonlit hedge maze with a lantern: the parchment map fills in as
// you explore, brass keys unlock the golden EXIT gate, fireflies are worth
// points, and patrolling wisps sting hearts and seconds away. Every run is
// timed and every tile-step counted; levels grow larger and wispier.
//
// Controls: WASD / arrows, hold the mouse to walk toward it, Shift to hurry,
// R restart, P pause, M mute, Enter to start / continue.
// URL: ?seed=7 picks a garden, ?level=2 a depth, ?shot=start|play|end
// stages a deterministic screenshot state.

import { buildLevel, findPath, isFloor, wispRoute } from './maze.js';
import { draw, formatTime } from './render.js';
import { LanternAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new LanternAudio();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = params.get('seed');
const baseSeed = seedParam !== null && seedParam !== '' ? Number(seedParam) || 1 : Math.floor(Math.random() * 90000) + 1;
const startLevel = Math.max(1, Math.min(9, Number(params.get('level')) || 1));

let W = 1280;
let H = 800;
let dpr = 1;

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
}
window.addEventListener('resize', resize);
resize();

const keysDown = new Set();
const mouse = { x: 0, y: 0, down: false };

function freshState(seed, level, screen) {
  const maze = buildLevel(seed, level);
  const state = {
    screen,
    seed,
    level,
    maze,
    player: {
      x: maze.start.x + 0.5,
      y: maze.start.y + 0.5,
      face: 1,
      walk: 0,
      moving: false,
    },
    explored: new Uint8Array(maze.width * maze.height),
    time: 0,
    steps: 0,
    lastTile: `${maze.start.x},${maze.start.y}`,
    score: 0,
    hearts: 3,
    keysHeld: 0,
    firefliesGot: 0,
    combo: 0,
    comboT: 0,
    invuln: 0,
    shake: 0,
    message: '',
    messageT: 0,
    particles: [],
    buttons: [],
    layout: null,
    announced: false,
  };
  revealAround(state);
  return state;
}

let state = freshState(baseSeed, startLevel, 'start');

function say(text, seconds = 3.2) {
  state.message = text;
  state.messageT = seconds;
  statusEl.textContent = text;
}

// Chart every tile the lantern light touches; the map fills from this.
function revealAround(s) {
  const { maze, player, explored } = s;
  const r = 3.4;
  const x0 = Math.max(0, Math.floor(player.x - r - 1));
  const x1 = Math.min(maze.width - 1, Math.ceil(player.x + r + 1));
  const y0 = Math.max(0, Math.floor(player.y - r - 1));
  const y1 = Math.min(maze.height - 1, Math.ceil(player.y + r + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y) <= r) {
        explored[y * maze.width + x] = 1;
      }
    }
  }
}

function burst(x, y, color, count = 16, speed = 2.2) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 0.6,
      life: 0.55 + Math.random() * 0.5,
      maxLife: 1.05,
      color,
    });
  }
}

// Circle-vs-hedge collision, resolved one axis at a time so the keeper
// slides along hedge walls instead of sticking to corners.
function tryMove(dx, dy) {
  const p = state.player;
  const radius = 0.3;
  const blocked = (x, y) => {
    const corners = [
      [x - radius, y - radius], [x + radius, y - radius],
      [x - radius, y + radius], [x + radius, y + radius],
    ];
    return corners.some(([cx, cy]) => !isFloor(state.maze, Math.floor(cx), Math.floor(cy)));
  };
  if (dx !== 0 && !blocked(p.x + dx, p.y)) p.x += dx;
  if (dy !== 0 && !blocked(p.x, p.y + dy)) p.y += dy;
}

function inputVector() {
  let dx = 0;
  let dy = 0;
  if (keysDown.has('arrowleft') || keysDown.has('a')) dx -= 1;
  if (keysDown.has('arrowright') || keysDown.has('d')) dx += 1;
  if (keysDown.has('arrowup') || keysDown.has('w')) dy -= 1;
  if (keysDown.has('arrowdown') || keysDown.has('s')) dy += 1;
  if (dx === 0 && dy === 0 && mouse.down && state.layout) {
    const lay = state.layout;
    const tx = (mouse.x - lay.ox) / lay.tile;
    const ty = (mouse.y - lay.oy) / lay.tile;
    const vx = tx - state.player.x;
    const vy = ty - state.player.y;
    const dist = Math.hypot(vx, vy);
    if (dist > 0.35) {
      dx = vx / dist;
      dy = vy / dist;
    }
  }
  const len = Math.hypot(dx, dy);
  if (len > 0) {
    dx /= len;
    dy /= len;
  }
  return { dx, dy };
}

function collect() {
  const { maze, player } = state;
  for (const fly of maze.fireflies) {
    if (fly.taken) continue;
    if (Math.hypot(fly.x + 0.5 - player.x, fly.y + 0.5 - player.y) < 0.62) {
      fly.taken = true;
      state.firefliesGot++;
      state.combo = state.comboT > 0 ? state.combo + 1 : 0;
      state.comboT = 4;
      const points = 50 + state.combo * 10;
      state.score += points;
      audio.firefly(state.combo);
      burst(fly.x + 0.5, fly.y + 0.5, 'rgba(255, 240, 170, A)', 12, 1.6);
      say(`Firefly gathered (+${points}) — ${state.firefliesGot}/${maze.fireflies.length}`);
    }
  }
  for (const key of maze.keys) {
    if (key.taken) continue;
    if (Math.hypot(key.x + 0.5 - player.x, key.y + 0.5 - player.y) < 0.68) {
      key.taken = true;
      state.keysHeld++;
      state.score += 200;
      burst(key.x + 0.5, key.y + 0.5, 'rgba(242, 193, 78, A)', 26, 2.6);
      if (state.keysHeld >= maze.keys.length) {
        audio.unlock();
        say('Every brass key found — the EXIT gate is OPEN! Follow the golden light.');
      } else {
        audio.key();
        say(`Brass key ${state.keysHeld}/${maze.keys.length} — the gate still holds ${maze.keys.length - state.keysHeld} lock(s).`);
      }
    }
  }
  const gateDist = Math.hypot(maze.gate.x + 0.5 - player.x, maze.gate.y + 0.5 - player.y);
  if (gateDist < 0.72) {
    if (state.keysHeld >= maze.keys.length) {
      winLevel();
    } else if (state.messageT <= 0) {
      audio.locked();
      say(`The gate is chained — ${maze.keys.length - state.keysHeld} brass key(s) still hide in the hedges.`);
    }
  }
}

function winLevel() {
  const par = state.maze.spec.par;
  const timeBonus = Math.max(0, Math.round((par - state.time) * 6));
  const heartBonus = state.hearts * 150;
  const stepBonus = Math.max(0, Math.round((state.maze.gateDist * 2.2 - state.steps) * 2));
  state.score += 500 + timeBonus + heartBonus + stepBonus;
  state.screen = 'win';
  audio.win();
  burst(state.maze.gate.x + 0.5, state.maze.gate.y + 0.5, 'rgba(255, 220, 130, A)', 60, 3.4);
  statusEl.textContent = `Level cleared in ${formatTime(state.time)} with ${state.steps} steps. Score ${state.score}.`;
}

function loseRun() {
  state.screen = 'lose';
  audio.lose();
  statusEl.textContent = `The lantern went out after ${formatTime(state.time)} and ${state.steps} steps.`;
}

function updateWisps(dt) {
  const { maze, player } = state;
  for (const wisp of maze.wisps) {
    if (!wisp.path || wisp.pathIndex >= wisp.path.length) {
      wisp.path = wispRoute(maze, wisp);
      wisp.pathIndex = 0;
      if (!wisp.path) continue;
    }
    // A wisp that can see the lantern drifts toward it — break line of sight.
    const distToPlayer = Math.hypot(player.x - wisp.x, player.y - wisp.y);
    let target = null;
    if (distToPlayer < 3.1 && state.screen === 'play') {
      const chase = findPath(maze, Math.floor(wisp.x), Math.floor(wisp.y), Math.floor(player.x), Math.floor(player.y));
      if (chase && chase.length > 1) target = { x: chase[1].x + 0.5, y: chase[1].y + 0.5 };
    }
    if (!target) {
      const node = wisp.path[wisp.pathIndex];
      target = { x: node.x + 0.5, y: node.y + 0.5 };
      if (Math.hypot(target.x - wisp.x, target.y - wisp.y) < 0.12) {
        wisp.pathIndex++;
        continue;
      }
    }
    const vx = target.x - wisp.x;
    const vy = target.y - wisp.y;
    const len = Math.hypot(vx, vy) || 1;
    const speed = wisp.speed * (distToPlayer < 3.1 ? 1.22 : 1);
    wisp.x += (vx / len) * speed * dt;
    wisp.y += (vy / len) * speed * dt;

    if (state.screen === 'play' && state.invuln <= 0 && distToPlayer < 0.58) {
      state.hearts--;
      state.invuln = 2.2;
      state.shake = 1;
      state.time += 8;
      state.combo = 0;
      audio.sting();
      burst(player.x, player.y, 'rgba(125, 211, 252, A)', 30, 2.8);
      // The sting throws the keeper back and the wisp home.
      tryMove((player.x - wisp.x) * 0.9, (player.y - wisp.y) * 0.9);
      wisp.x = wisp.homeX + 0.5;
      wisp.y = wisp.homeY + 0.5;
      wisp.path = null;
      if (state.hearts <= 0) loseRun();
      else say(`A wisp stung the lantern! −1 heart, +8s. ${state.hearts} heart(s) left.`);
    }
  }
}

function update(dt) {
  if (state.messageT > 0) state.messageT -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
  if (state.comboT > 0) state.comboT -= dt;
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 1.4 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  if (state.screen !== 'play') {
    state.player.moving = false;
    if (state.screen === 'start' || state.screen === 'win' || state.screen === 'lose') updateWisps(dt * 0.55);
    return;
  }

  state.time += dt;
  if (state.invuln > 0) state.invuln -= dt;
  const { dx, dy } = inputVector();
  const hurrying = keysDown.has('shift');
  const speed = hurrying ? 6.1 : 4.3;
  state.player.moving = dx !== 0 || dy !== 0;
  if (state.player.moving) {
    const beforeX = state.player.x;
    const beforeY = state.player.y;
    tryMove(dx * speed * dt, dy * speed * dt);
    const moved = Math.hypot(state.player.x - beforeX, state.player.y - beforeY);
    state.player.walk += moved;
    if (dx !== 0) state.player.face = dx > 0 ? 1 : -1;
    if (moved > 0.001 && Math.floor(state.player.walk * 2.2) !== Math.floor((state.player.walk - moved) * 2.2)) {
      audio.step();
    }
    const tileId = `${Math.floor(state.player.x)},${Math.floor(state.player.y)}`;
    if (tileId !== state.lastTile) {
      state.lastTile = tileId;
      state.steps++;
    }
    revealAround(state);
  }
  collect();
  if (state.screen === 'play') updateWisps(dt);
}

function startRun() {
  audio.wake();
  audio.click();
  state = freshState(state.seed, state.level, 'play');
  say(`Find ${state.maze.keys.length} brass key(s), then reach the golden EXIT. The map fills as you walk.`, 4.5);
}

function nextLevel() {
  audio.wake();
  audio.click();
  state = freshState(state.seed, state.level + 1, 'play');
  say(`Level ${state.level} — ${state.maze.spec.name}. Bigger hedges, bolder wisps.`, 4.5);
}

function newGarden() {
  audio.wake();
  audio.click();
  state = freshState(Math.floor(Math.random() * 90000) + 1, 1, 'start');
}

function pressButton(id) {
  if (id === 'start' || id === 'retry' || id === 'restart') startRun();
  else if (id === 'next') nextLevel();
  else if (id === 'newseed') newGarden();
  else if (id === 'resume') {
    audio.wake();
    state.screen = 'play';
  }
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  keysDown.add(key);
  audio.wake();
  if (key === 'enter' || key === ' ') {
    if (state.screen === 'start' || state.screen === 'lose') startRun();
    else if (state.screen === 'win') nextLevel();
    else if (state.screen === 'pause') state.screen = 'play';
  } else if (key === 'r' && state.screen !== 'start') {
    startRun();
  } else if (key === 'p' || key === 'escape') {
    if (state.screen === 'play') state.screen = 'pause';
    else if (state.screen === 'pause') state.screen = 'play';
  } else if (key === 'm') {
    audio.muted = !audio.muted;
    say(audio.muted ? 'Sound off.' : 'Sound on.', 1.6);
  } else if (key === 'n' && state.screen === 'win') {
    nextLevel();
  }
});
window.addEventListener('keyup', (event) => keysDown.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => {
  keysDown.clear();
  mouse.down = false;
});

canvas.addEventListener('pointerdown', (event) => {
  audio.wake();
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  const hit = state.buttons.find(
    (b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h,
  );
  if (hit) pressButton(hit.id);
  else mouse.down = true;
});
canvas.addEventListener('pointermove', (event) => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
});
window.addEventListener('pointerup', () => {
  mouse.down = false;
});

// ---- Deterministic screenshot staging (?shot=start|play|end) ----
// Play walks the real shortest route toward the first key, charting the map
// and gathering what it passes, so the cover shows an honest mid-run garden.
function stageShot(kind) {
  if (kind === 'start') {
    state = freshState(baseSeed, startLevel, 'start');
    return;
  }
  state = freshState(baseSeed, startLevel, 'play');
  const { maze } = state;
  const firstKey = maze.keys[0];
  const route = findPath(maze, maze.start.x, maze.start.y, firstKey.x, firstKey.y)
    || findPath(maze, maze.start.x, maze.start.y, maze.gate.x, maze.gate.y);
  const fraction = kind === 'end' ? 1 : 0.52;
  const upto = Math.max(2, Math.floor(route.length * fraction));
  for (let i = 0; i < upto; i++) {
    state.player.x = route[i].x + 0.5;
    state.player.y = route[i].y + 0.5;
    revealAround(state);
    state.steps++;
  }
  state.player.face = route[upto - 1].x >= route[upto - 2].x ? 1 : -1;
  state.player.moving = kind !== 'end';
  state.player.walk = upto * 0.9;
  // Gather a few of the fireflies the staged walk charted along the way.
  for (const fly of maze.fireflies) {
    if (state.firefliesGot >= 3) break;
    if (state.explored[fly.y * maze.width + fly.x]) {
      fly.taken = true;
      state.firefliesGot++;
      state.score += 50;
    }
  }
  if (kind === 'end') {
    for (const key of maze.keys) key.taken = true;
    state.keysHeld = maze.keys.length;
    state.score += 200 * maze.keys.length;
    state.player.x = maze.gate.x + 0.5;
    state.player.y = maze.gate.y + 0.5;
    revealAround(state);
    state.time = 74;
    state.steps = Math.round(maze.gateDist * 1.7);
    state.hearts = 2;
    winLevel();
  } else {
    state.time = 47;
    state.score += 0;
    say('Brass keys unlock the gate — the parchment map fills as you walk.', 30);
  }
}

if (shot === 'start' || shot === 'play' || shot === 'end') stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  else {
    // Keep staged shots alive (fireflies drift, gate pulses) but frozen in play.
    for (const p of state.particles) p.life -= dt;
    state.particles = state.particles.filter((p) => p.life > 0);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw(ctx, W, H, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
