// Maze generation and pathfinding for Maze Lantern.
//
// A maze is grown on a cell lattice with a recursive backtracker, then a few
// walls are braided open so the garden has loops to dodge wisps through
// instead of one fragile perfect-maze thread. The lattice is expanded into a
// tile grid (wall tiles and floor tiles) that movement, rendering and the
// minimap all share: tile (2x+1, 2y+1) is cell (x, y).

import { Rng } from './random.js';

export const LEVELS = [
  { name: 'The Outer Hedge', cellsX: 13, cellsY: 9, keys: 1, wisps: 1, fireflies: 10, par: 55 },
  { name: 'The Firefly Rows', cellsX: 16, cellsY: 11, keys: 2, wisps: 2, fireflies: 14, par: 85 },
  { name: 'The Drowned Court', cellsX: 19, cellsY: 12, keys: 2, wisps: 3, fireflies: 16, par: 115 },
  { name: 'The Thorn Spiral', cellsX: 22, cellsY: 14, keys: 3, wisps: 4, fireflies: 20, par: 150 },
  { name: 'The Heart of the Garden', cellsX: 25, cellsY: 15, keys: 3, wisps: 5, fireflies: 24, par: 190 },
];

export function levelSpec(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const extra = level - LEVELS.length;
  const base = LEVELS[LEVELS.length - 1];
  return {
    name: `The Deep Garden ${extra}`,
    cellsX: Math.min(31, base.cellsX + extra * 2),
    cellsY: Math.min(19, base.cellsY + extra),
    keys: 3,
    wisps: Math.min(8, base.wisps + extra),
    fireflies: base.fireflies + extra * 2,
    par: base.par + extra * 35,
  };
}

const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

function growCells(rng, cellsX, cellsY) {
  const cells = [];
  for (let y = 0; y < cellsY; y++) {
    const row = [];
    for (let x = 0; x < cellsX; x++) {
      row.push({ x, y, n: true, e: true, s: true, w: true, seen: false });
    }
    cells.push(row);
  }
  const stack = [cells[0][0]];
  cells[0][0].seen = true;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (nx >= 0 && ny >= 0 && nx < cellsX && ny < cellsY && !cells[ny][nx].seen) {
        options.push({ dir, next: cells[ny][nx] });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, next } = rng.pick(options);
    cell[dir.wall] = false;
    next[dir.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  // Braid: knock through some dead-end walls so chases have escape loops.
  for (let y = 0; y < cellsY; y++) {
    for (let x = 0; x < cellsX; x++) {
      const cell = cells[y][x];
      const walls = DIRS.filter((d) => cell[d.wall]);
      if (walls.length === 3 && rng.chance(0.55)) {
        const inner = walls.filter((d) => {
          const nx = x + d.dx;
          const ny = y + d.dy;
          return nx >= 0 && ny >= 0 && nx < cellsX && ny < cellsY;
        });
        if (inner.length > 0) {
          const dir = rng.pick(inner);
          cell[dir.wall] = false;
          cells[y + dir.dy][x + dir.dx][dir.opposite] = false;
        }
      }
    }
  }
  return cells;
}

function cellsToTiles(cells, cellsX, cellsY) {
  const width = cellsX * 2 + 1;
  const height = cellsY * 2 + 1;
  const tiles = new Uint8Array(width * height).fill(1); // 1 = hedge, 0 = floor
  for (let y = 0; y < cellsY; y++) {
    for (let x = 0; x < cellsX; x++) {
      const cell = cells[y][x];
      const tx = x * 2 + 1;
      const ty = y * 2 + 1;
      tiles[ty * width + tx] = 0;
      if (!cell.n) tiles[(ty - 1) * width + tx] = 0;
      if (!cell.s) tiles[(ty + 1) * width + tx] = 0;
      if (!cell.w) tiles[ty * width + tx - 1] = 0;
      if (!cell.e) tiles[ty * width + tx + 1] = 0;
    }
  }
  return { tiles, width, height };
}

// Breadth-first distances over floor tiles from a start tile.
export function distances(maze, sx, sy) {
  const { tiles, width, height } = maze;
  const dist = new Int32Array(width * height).fill(-1);
  const queue = [sy * width + sx];
  dist[sy * width + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head];
    const x = idx % width;
    const y = (idx / width) | 0;
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nidx = ny * width + nx;
      if (tiles[nidx] === 1 || dist[nidx] !== -1) continue;
      dist[nidx] = dist[idx] + 1;
      queue.push(nidx);
    }
  }
  return dist;
}

// Shortest tile path (inclusive of both ends), or null when unreachable.
export function findPath(maze, sx, sy, tx, ty) {
  const { tiles, width, height } = maze;
  const prev = new Int32Array(width * height).fill(-2);
  const queue = [sy * width + sx];
  prev[sy * width + sx] = -1;
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head];
    if (idx === ty * width + tx) break;
    const x = idx % width;
    const y = (idx / width) | 0;
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nidx = ny * width + nx;
      if (tiles[nidx] === 1 || prev[nidx] !== -2) continue;
      prev[nidx] = idx;
      queue.push(nidx);
    }
  }
  const target = ty * width + tx;
  if (prev[target] === -2) return null;
  const path = [];
  for (let idx = target; idx !== -1; idx = prev[idx]) {
    path.push({ x: idx % width, y: (idx / width) | 0 });
  }
  return path.reverse();
}

export function isFloor(maze, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= maze.width || ty >= maze.height) return false;
  return maze.tiles[ty * maze.width + tx] === 0;
}

// Build one level: hedge tiles, start, gate, brass keys, fireflies, wisps.
// Keys sit on far dead ends, the gate on the farthest cell from the start,
// so a run always asks you to read the whole garden, not hug one wall.
export function buildLevel(seed, level) {
  const spec = levelSpec(level);
  const rng = new Rng(`${seed}:${level}`);
  const cells = growCells(rng, spec.cellsX, spec.cellsY);
  const { tiles, width, height } = cellsToTiles(cells, spec.cellsX, spec.cellsY);
  const maze = { tiles, width, height, spec, level };

  const start = { x: 1, y: 1 };
  const fromStart = distances(maze, start.x, start.y);

  // Gate: the reachable cell-centre tile farthest from the start.
  let gate = { x: width - 2, y: height - 2 };
  let gateDist = -1;
  for (let y = 1; y < height; y += 2) {
    for (let x = 1; x < width; x += 2) {
      const d = fromStart[y * width + x];
      if (d > gateDist) {
        gateDist = d;
        gate = { x, y };
      }
    }
  }

  // Dead ends (floor tiles with one floor neighbour), far ones first.
  const deadEnds = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (tiles[y * width + x] !== 0) continue;
      let open = 0;
      for (const dir of DIRS) if (isFloor(maze, x + dir.dx, y + dir.dy)) open++;
      if (open === 1 && !(x === start.x && y === start.y) && !(x === gate.x && y === gate.y)) {
        deadEnds.push({ x, y, d: fromStart[y * width + x] });
      }
    }
  }
  deadEnds.sort((a, b) => b.d - a.d);

  const used = new Set([`${start.x},${start.y}`, `${gate.x},${gate.y}`]);
  const keys = [];
  for (const spot of deadEnds) {
    if (keys.length >= spec.keys) break;
    if (spot.d < gateDist * 0.35) continue;
    const id = `${spot.x},${spot.y}`;
    if (used.has(id)) continue;
    // Keep keys spread apart so each one is its own expedition.
    if (keys.some((k) => Math.abs(k.x - spot.x) + Math.abs(k.y - spot.y) < 8)) continue;
    keys.push({ x: spot.x, y: spot.y, taken: false });
    used.add(id);
  }
  // Fallback if braiding ate the dead ends: far random floor tiles.
  let guard = 0;
  while (keys.length < spec.keys && guard++ < 400) {
    const x = rng.int(1, width - 2);
    const y = rng.int(1, height - 2);
    const id = `${x},${y}`;
    if (!isFloor(maze, x, y) || used.has(id)) continue;
    if (fromStart[y * width + x] < gateDist * 0.4) continue;
    keys.push({ x, y, taken: false });
    used.add(id);
  }

  const fireflies = [];
  guard = 0;
  while (fireflies.length < spec.fireflies && guard++ < 600) {
    const x = rng.int(1, width - 2);
    const y = rng.int(1, height - 2);
    const id = `${x},${y}`;
    if (!isFloor(maze, x, y) || used.has(id)) continue;
    if (fromStart[y * width + x] < 4) continue;
    fireflies.push({ x, y, taken: false, phase: rng.range(0, Math.PI * 2) });
    used.add(id);
  }

  // Wisps patrol between two distant floor tiles; they never spawn near start.
  const wisps = [];
  guard = 0;
  while (wisps.length < spec.wisps && guard++ < 400) {
    const x = rng.int(1, width - 2);
    const y = rng.int(1, height - 2);
    if (!isFloor(maze, x, y)) continue;
    if (fromStart[y * width + x] < gateDist * 0.45) continue;
    if (wisps.some((w) => Math.abs(w.x - x) + Math.abs(w.y - y) < 7)) continue;
    wisps.push({
      x: x + 0.5, y: y + 0.5, homeX: x, homeY: y,
      path: null, pathIndex: 0, speed: rng.range(1.15, 1.55) + level * 0.05,
      phase: rng.range(0, Math.PI * 2),
    });
  }

  maze.start = start;
  maze.gate = gate;
  maze.gateDist = gateDist;
  maze.keys = keys;
  maze.fireflies = fireflies;
  maze.wisps = wisps;
  maze.rng = rng;
  return maze;
}

// A fresh patrol route for a wisp: wander to a far floor tile and back.
export function wispRoute(maze, wisp) {
  const rng = maze.rng;
  for (let tries = 0; tries < 24; tries++) {
    const x = rng.int(1, maze.width - 2);
    const y = rng.int(1, maze.height - 2);
    if (!isFloor(maze, x, y)) continue;
    const path = findPath(maze, Math.floor(wisp.x), Math.floor(wisp.y), x, y);
    if (path && path.length > 10) return path;
  }
  return null;
}
