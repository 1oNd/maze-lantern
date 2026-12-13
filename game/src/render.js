// Canvas rendering for Maze Lantern: a moonlit hedge garden seen from above.
// The keeper's lantern is the light source — tiles near it are warm and clear,
// explored tiles stay as dim memory, and the rest is night. The side panel
// holds the parchment map that fills in as you walk, plus the run's ledger.

import { tileHash } from './random.js';

export const INK = '#e8f1e9';
export const GOLD = '#f2c14e';
export const SERIF = 'Georgia, "Times New Roman", serif';
export const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${String(rest).padStart(2, '0')}`;
}

// Where the maze and the side panel sit for a given canvas size.
export function layout(W, H, maze) {
  const panelW = Math.min(300, Math.max(230, W * 0.235));
  const hudH = 64;
  const margin = 26;
  const availW = W - panelW - margin * 3;
  const availH = H - hudH - margin * 1.6;
  const tile = Math.max(8, Math.floor(Math.min(availW / maze.width, availH / maze.height)));
  const mazeW = tile * maze.width;
  const mazeH = tile * maze.height;
  const ox = margin + Math.max(0, (availW - mazeW) / 2);
  const oy = hudH + Math.max(0, (availH - mazeH) / 2);
  return {
    tile, ox, oy, mazeW, mazeH, hudH, margin,
    panelX: W - panelW - margin,
    panelY: hudH,
    panelW,
    panelH: H - hudH - margin,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function pill(ctx, x, y, label, value, accent = GOLD) {
  ctx.font = `600 11px ${SANS}`;
  const lw = ctx.measureText(label).width;
  ctx.font = `700 17px ${SANS}`;
  const vw = ctx.measureText(value).width;
  const w = lw + vw + 34;
  roundRect(ctx, x, y, w, 36, 18);
  ctx.fillStyle = 'rgba(10, 32, 40, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 210, 189, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x + 15, y + 18, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `600 11px ${SANS}`;
  ctx.fillStyle = 'rgba(207, 230, 216, 0.72)';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 26, y + 19);
  ctx.font = `700 17px ${SANS}`;
  ctx.fillStyle = INK;
  ctx.fillText(value, x + 30 + lw, y + 19);
  return w + 10;
}

function drawBackdrop(ctx, W, H, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#081a26');
  grad.addColorStop(0.55, '#07131a');
  grad.addColorStop(1, '#0a2018');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Moon and a scatter of slow stars above the garden wall.
  const mx = W - 92;
  const my = 34;
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 64);
  halo.addColorStop(0, 'rgba(246, 231, 184, 0.5)');
  halo.addColorStop(1, 'rgba(246, 231, 184, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(mx - 64, my - 64, 128, 128);
  ctx.fillStyle = '#f6e7b8';
  ctx.beginPath();
  ctx.arc(mx, my, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#081a26';
  ctx.beginPath();
  ctx.arc(mx + 7, my - 4, 13, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 90; i++) {
    const x = tileHash(i, 3, 11) * W;
    const y = tileHash(i, 7, 13) * H * 0.5;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.0006 + i));
    ctx.fillStyle = `rgba(220, 238, 255, ${0.16 * tw})`;
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawFloorTile(ctx, px, py, tile, x, y) {
  const checker = (x + y) % 2 === 0;
  ctx.fillStyle = checker ? '#2e554e' : '#274a45';
  ctx.fillRect(px, py, tile, tile);
  const h = tileHash(x, y, 21);
  ctx.fillStyle = h > 0.5 ? 'rgba(214, 196, 150, 0.10)' : 'rgba(10, 24, 24, 0.16)';
  const inset = tile * 0.14;
  roundRect(ctx, px + inset, py + inset, tile - inset * 2, tile - inset * 2, tile * 0.16);
  ctx.fill();
  if (h > 0.86) {
    // A stray pale pebble or fallen petal on the path.
    ctx.fillStyle = 'rgba(242, 220, 170, 0.35)';
    ctx.beginPath();
    ctx.ellipse(px + tile * (0.3 + h * 0.4), py + tile * 0.62, tile * 0.07, tile * 0.045, h * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHedgeTile(ctx, px, py, tile, x, y, maze) {
  const t = tile;
  ctx.fillStyle = '#143a26';
  ctx.fillRect(px, py, t, t);
  // Rounded leafy mass, slightly overhanging so hedges read as one thicket.
  const h = tileHash(x, y, 31);
  const cx = px + t / 2;
  const cy = py + t / 2;
  const blobs = [
    [0, 0, 0.56], [-0.3, -0.22, 0.4], [0.3, -0.2, 0.42],
    [-0.28, 0.26, 0.4], [0.3, 0.28, 0.38], [0, -0.36, 0.36],
  ];
  for (let i = 0; i < blobs.length; i++) {
    const [bx, by, br] = blobs[i];
    const shade = 0.9 + tileHash(x * 3 + i, y * 5, 37) * 0.55;
    const g = Math.round(96 * shade);
    ctx.fillStyle = `rgb(${Math.round(28 * shade)}, ${g}, ${Math.round(56 * shade)})`;
    ctx.beginPath();
    ctx.arc(cx + bx * t, cy + by * t, br * t, 0, Math.PI * 2);
    ctx.fill();
  }
  // Leaf speckle and the odd moonlit blossom.
  for (let i = 0; i < 5; i++) {
    const lx = px + tileHash(x, y, 40 + i) * t;
    const ly = py + tileHash(y, x, 50 + i) * t;
    ctx.fillStyle = i === 0 && h > 0.78 ? 'rgba(247, 201, 216, 0.85)' : 'rgba(150, 220, 160, 0.28)';
    ctx.beginPath();
    ctx.arc(lx, ly, Math.max(1.1, t * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
  // A soft rim where hedge meets path, so corridors stay legible in the dark.
  ctx.fillStyle = 'rgba(190, 235, 190, 0.10)';
  if (y + 1 < maze.height && maze.tiles[(y + 1) * maze.width + x] === 0) ctx.fillRect(px, py + t - 2, t, 2);
  if (y > 0 && maze.tiles[(y - 1) * maze.width + x] === 0) ctx.fillRect(px, py, t, 2);
}

function drawGate(ctx, cx, cy, tile, unlocked, now, labelAbove = false) {
  const w = tile * 1.7;
  const h = tile * 2.1;
  const pulse = 0.75 + 0.25 * Math.sin(now * 0.004);
  // Beacon of light so the way out is worth finding from across the garden.
  const beam = ctx.createLinearGradient(cx, cy - h * 2.4, cx, cy);
  beam.addColorStop(0, 'rgba(242, 193, 78, 0)');
  beam.addColorStop(1, `rgba(242, 193, 78, ${unlocked ? 0.34 * pulse : 0.13})`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.16, cy - h * 2.4);
  ctx.lineTo(cx + w * 0.16, cy - h * 2.4);
  ctx.lineTo(cx + w * 0.55, cy + h * 0.4);
  ctx.lineTo(cx - w * 0.55, cy + h * 0.4);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 2.4);
  glow.addColorStop(0, `rgba(255, 214, 110, ${unlocked ? 0.55 * pulse : 0.22})`);
  glow.addColorStop(1, 'rgba(255, 214, 110, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - tile * 2.4, cy - tile * 2.4, tile * 4.8, tile * 4.8);
  // Stone arch with a golden door.
  ctx.fillStyle = '#43565e';
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, w * 0.42);
  ctx.fill();
  ctx.fillStyle = '#5a7078';
  roundRect(ctx, cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h - 6, w * 0.38);
  ctx.fill();
  const door = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
  if (unlocked) {
    door.addColorStop(0, '#ffe9a8');
    door.addColorStop(1, '#e8a83e');
  } else {
    door.addColorStop(0, '#8a6a34');
    door.addColorStop(1, '#5e471f');
  }
  ctx.fillStyle = door;
  roundRect(ctx, cx - w * 0.34, cy - h * 0.38, w * 0.68, h * 0.86, w * 0.3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 46, 10, 0.55)';
  ctx.lineWidth = Math.max(1, tile * 0.05);
  ctx.beginPath();
  ctx.moveTo(cx, cy - h * 0.38);
  ctx.lineTo(cx, cy + h * 0.48);
  ctx.stroke();
  if (!unlocked) {
    // Chain and padlock while brass keys are still missing.
    ctx.strokeStyle = '#2c3438';
    ctx.lineWidth = Math.max(2, tile * 0.11);
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.36, cy - h * 0.12);
    ctx.lineTo(cx + w * 0.36, cy + h * 0.16);
    ctx.moveTo(cx + w * 0.36, cy - h * 0.12);
    ctx.lineTo(cx - w * 0.36, cy + h * 0.16);
    ctx.stroke();
    ctx.fillStyle = '#d9dde0';
    roundRect(ctx, cx - tile * 0.22, cy - tile * 0.05, tile * 0.44, tile * 0.42, tile * 0.08);
    ctx.fill();
    ctx.strokeStyle = '#d9dde0';
    ctx.lineWidth = Math.max(2, tile * 0.09);
    ctx.beginPath();
    ctx.arc(cx, cy - tile * 0.05, tile * 0.17, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#33302a';
    ctx.beginPath();
    ctx.arc(cx, cy + tile * 0.14, tile * 0.07, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(cx, cy + tile * 0.05, tile * 0.13 * pulse + tile * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = `700 ${Math.max(10, tile * 0.42)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = unlocked ? '#ffe9a8' : 'rgba(232, 241, 233, 0.75)';
  ctx.fillText(unlocked ? 'EXIT — OPEN' : 'EXIT — LOCKED', cx, labelAbove ? cy - h / 2 - tile * 0.42 : cy + h / 2 + tile * 0.42);
  ctx.textAlign = 'left';
}

function drawKey(ctx, cx, cy, tile, now, phase) {
  const bob = Math.sin(now * 0.005 + phase) * tile * 0.08;
  const y = cy + bob;
  const glow = ctx.createRadialGradient(cx, y, 1, cx, y, tile * 0.95);
  glow.addColorStop(0, 'rgba(242, 193, 78, 0.5)');
  glow.addColorStop(1, 'rgba(242, 193, 78, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - tile, y - tile, tile * 2, tile * 2);
  ctx.save();
  ctx.translate(cx, y);
  ctx.rotate(-0.6 + Math.sin(now * 0.003 + phase) * 0.12);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = Math.max(2.4, tile * 0.13);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-tile * 0.26, 0, tile * 0.21, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-tile * 0.08, 0);
  ctx.lineTo(tile * 0.44, 0);
  ctx.moveTo(tile * 0.3, 0);
  ctx.lineTo(tile * 0.3, tile * 0.2);
  ctx.moveTo(tile * 0.44, 0);
  ctx.lineTo(tile * 0.44, tile * 0.27);
  ctx.stroke();
  ctx.fillStyle = '#fff0bc';
  ctx.beginPath();
  ctx.arc(-tile * 0.33, -tile * 0.08, tile * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFirefly(ctx, cx, cy, tile, now, phase) {
  const driftX = Math.sin(now * 0.0016 + phase) * tile * 0.22;
  const driftY = Math.cos(now * 0.0021 + phase * 1.7) * tile * 0.18;
  const pulse = 0.55 + 0.45 * Math.sin(now * 0.006 + phase * 3);
  const x = cx + driftX;
  const y = cy + driftY;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, tile * 0.55);
  glow.addColorStop(0, `rgba(255, 240, 170, ${0.75 * pulse})`);
  glow.addColorStop(1, 'rgba(255, 240, 170, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - tile * 0.55, y - tile * 0.55, tile * 1.1, tile * 1.1);
  ctx.fillStyle = '#fff7cf';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1.6, tile * 0.075), 0, Math.PI * 2);
  ctx.fill();
}

function drawWisp(ctx, cx, cy, tile, now, phase) {
  const bob = Math.sin(now * 0.006 + phase) * tile * 0.09;
  const y = cy + bob;
  const r = tile * 0.42;
  const glow = ctx.createRadialGradient(cx, y, 1, cx, y, tile * 1.25);
  glow.addColorStop(0, 'rgba(140, 220, 255, 0.42)');
  glow.addColorStop(1, 'rgba(140, 220, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - tile * 1.25, y - tile * 1.25, tile * 2.5, tile * 2.5);
  // Flame body with a wavy tail.
  const body = ctx.createLinearGradient(cx, y - r * 1.5, cx, y + r * 1.3);
  body.addColorStop(0, 'rgba(225, 248, 255, 0.96)');
  body.addColorStop(0.55, 'rgba(125, 211, 252, 0.88)');
  body.addColorStop(1, 'rgba(56, 130, 246, 0.25)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx, y - r * 1.55);
  ctx.bezierCurveTo(cx + r * 0.95, y - r * 0.7, cx + r * 0.8, y + r * 0.45, cx + r * 0.45, y + r * 1.05);
  ctx.quadraticCurveTo(cx + r * 0.15, y + r * 0.65, cx, y + r * 1.3);
  ctx.quadraticCurveTo(cx - r * 0.15, y + r * 0.65, cx - r * 0.45, y + r * 1.05);
  ctx.bezierCurveTo(cx - r * 0.8, y + r * 0.45, cx - r * 0.95, y - r * 0.7, cx, y - r * 1.55);
  ctx.fill();
  ctx.fillStyle = '#0b2a44';
  const eyeY = y - r * 0.25;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.32, eyeY, r * 0.13, r * 0.2, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + r * 0.32, eyeY, r * 0.13, r * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0b2a44';
  ctx.lineWidth = Math.max(1.4, tile * 0.05);
  ctx.beginPath();
  ctx.arc(cx, y + r * 0.28, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
}

function drawKeeper(ctx, cx, cy, tile, player, now) {
  const bob = player.moving ? Math.abs(Math.sin(player.walk * 9)) * tile * 0.07 : Math.sin(now * 0.003) * tile * 0.02;
  const y = cy - bob;
  const face = player.face;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + tile * 0.42, tile * 0.34, tile * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(cx, y - tile * 0.55, cx, y + tile * 0.48);
  cloak.addColorStop(0, '#2a9d8f');
  cloak.addColorStop(1, '#14524e');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx, y - tile * 0.58);
  ctx.quadraticCurveTo(cx + tile * 0.46, y - tile * 0.1, cx + tile * 0.4, y + tile * 0.46);
  ctx.quadraticCurveTo(cx, y + tile * 0.58, cx - tile * 0.4, y + tile * 0.46);
  ctx.quadraticCurveTo(cx - tile * 0.46, y - tile * 0.1, cx, y - tile * 0.58);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 193, 78, 0.75)';
  ctx.lineWidth = Math.max(1.4, tile * 0.055);
  ctx.beginPath();
  ctx.moveTo(cx - tile * 0.4, y + tile * 0.42);
  ctx.quadraticCurveTo(cx, y + tile * 0.55, cx + tile * 0.4, y + tile * 0.42);
  ctx.stroke();
  // Hood and face, turned a little toward travel.
  ctx.fillStyle = '#1d7a6e';
  ctx.beginPath();
  ctx.arc(cx, y - tile * 0.34, tile * 0.31, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4c99b';
  ctx.beginPath();
  ctx.arc(cx + face * tile * 0.05, y - tile * 0.3, tile * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a1c';
  ctx.beginPath();
  ctx.arc(cx + face * tile * 0.1 - tile * 0.07, y - tile * 0.32, tile * 0.028 + 0.6, 0, Math.PI * 2);
  ctx.arc(cx + face * tile * 0.1 + tile * 0.07, y - tile * 0.32, tile * 0.028 + 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a3b';
  ctx.lineWidth = Math.max(1.2, tile * 0.04);
  ctx.beginPath();
  ctx.arc(cx + face * tile * 0.1, y - tile * 0.22, tile * 0.07, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
  // The lantern, held out on the facing side.
  const lx = cx + face * tile * 0.52;
  const ly = y + tile * 0.12 + (player.moving ? Math.sin(player.walk * 9) * tile * 0.05 : 0);
  ctx.strokeStyle = '#f4c99b';
  ctx.lineWidth = Math.max(2, tile * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + face * tile * 0.24, y + tile * 0.02);
  ctx.lineTo(lx, ly - tile * 0.18);
  ctx.stroke();
  ctx.strokeStyle = '#6b4a1f';
  ctx.lineWidth = Math.max(1.6, tile * 0.06);
  ctx.beginPath();
  ctx.arc(lx, ly - tile * 0.14, tile * 0.11, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#3d2c14';
  roundRect(ctx, lx - tile * 0.16, ly - tile * 0.14, tile * 0.32, tile * 0.42, tile * 0.05);
  ctx.fill();
  const flame = 0.8 + 0.2 * Math.sin(now * 0.012);
  const glass = ctx.createRadialGradient(lx, ly + tile * 0.07, 1, lx, ly + tile * 0.07, tile * 0.2);
  glass.addColorStop(0, '#fff6cf');
  glass.addColorStop(1, `rgba(242, 160, 46, ${flame})`);
  ctx.fillStyle = glass;
  roundRect(ctx, lx - tile * 0.11, ly - tile * 0.08, tile * 0.22, tile * 0.3, tile * 0.04);
  ctx.fill();
}

function drawMaze(ctx, state, lay, now) {
  const { maze, player, explored } = state;
  const { tile, ox, oy } = lay;
  // Garden bed shadow and stone rim.
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, ox - 10, oy - 10, lay.mazeW + 20, lay.mazeH + 20, 18);
  ctx.fillStyle = '#0a1f1c';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, ox - 10, oy - 10, lay.mazeW + 20, lay.mazeH + 20, 18);
  ctx.strokeStyle = 'rgba(148, 210, 189, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, ox, oy, lay.mazeW, lay.mazeH, 10);
  ctx.clip();
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const px = ox + x * tile;
      const py = oy + y * tile;
      if (maze.tiles[y * maze.width + x] === 1) drawHedgeTile(ctx, px, py, tile, x, y, maze);
      else drawFloorTile(ctx, px, py, tile, x, y);
    }
  }
  // Start marker: a worn stone circle where the keeper entered.
  const sx = ox + (maze.start.x + 0.5) * tile;
  const sy = oy + (maze.start.y + 0.5) * tile;
  ctx.strokeStyle = 'rgba(232, 241, 233, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, tile * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `700 ${Math.max(9, tile * 0.34)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(232, 241, 233, 0.55)';
  ctx.fillText('IN', sx, sy);
  ctx.textAlign = 'left';

  // Night: per-tile darkness from lantern distance and explored memory.
  // The garden stays readable in the gloom; the lantern makes it warm.
  const lanternR = 4.6;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const d = Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y);
      let alpha;
      if (d < lanternR) alpha = Math.max(0, (d - 2.1) / (lanternR - 2.1)) * 0.4;
      else alpha = explored[y * maze.width + x] ? 0.4 : 0.63;
      if (alpha > 0.01) {
        ctx.fillStyle = `rgba(4, 12, 22, ${alpha.toFixed(3)})`;
        ctx.fillRect(ox + x * tile, oy + y * tile, tile + 0.5, tile + 0.5);
      }
    }
  }
  // Warm lantern wash over the lit circle.
  const px = ox + player.x * tile;
  const py = oy + player.y * tile;
  const warm = ctx.createRadialGradient(px, py, tile * 0.4, px, py, tile * lanternR);
  warm.addColorStop(0, 'rgba(255, 196, 86, 0.20)');
  warm.addColorStop(0.55, 'rgba(255, 176, 66, 0.08)');
  warm.addColorStop(1, 'rgba(255, 176, 66, 0)');
  ctx.fillStyle = warm;
  ctx.fillRect(ox, oy, lay.mazeW, lay.mazeH);

  // Objectives glow through the night: fireflies, brass keys, and above all
  // the golden gate, whose beacon marks the way out from anywhere.
  for (const fly of maze.fireflies) {
    if (!fly.taken) drawFirefly(ctx, ox + (fly.x + 0.5) * tile, oy + (fly.y + 0.5) * tile, tile, now, fly.phase);
  }
  maze.keys.forEach((key, i) => {
    if (!key.taken) drawKey(ctx, ox + (key.x + 0.5) * tile, oy + (key.y + 0.5) * tile, tile, now, i * 1.7);
  });
  drawGate(
    ctx,
    ox + (maze.gate.x + 0.5) * tile,
    oy + (maze.gate.y + 0.5) * tile,
    tile,
    state.keysHeld >= maze.keys.length,
    now,
    maze.gate.y > maze.height - 4,
  );

  for (const wisp of maze.wisps) {
    drawWisp(ctx, ox + wisp.x * tile, oy + wisp.y * tile, tile, now, wisp.phase);
  }
  const blink = state.invuln > 0 && Math.floor(now / 90) % 2 === 0;
  if (!blink) drawKeeper(ctx, px, py, tile, player, now);

  // Sparkle particles from pickups and the gate.
  for (const p of state.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color.replace('A', String((a * 0.95).toFixed(3)));
    ctx.beginPath();
    ctx.arc(ox + p.x * tile, oy + p.y * tile, Math.max(1.2, tile * 0.07 * a), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHud(ctx, W, state) {
  ctx.textBaseline = 'middle';
  ctx.font = `italic 700 25px ${SERIF}`;
  ctx.fillStyle = INK;
  ctx.fillText('Maze Lantern', 26, 33);
  ctx.font = `600 11px ${SANS}`;
  ctx.fillStyle = 'rgba(207, 230, 216, 0.66)';
  ctx.fillText(`LEVEL ${state.level} · ${state.maze.spec.name.toUpperCase()} · SEED ${state.seed}`, 27, 55);
  let x = Math.min(430, W * 0.34);
  x += pill(ctx, x, 14, 'TIME', formatTime(state.time), '#7dd3fc');
  x += pill(ctx, x, 14, 'STEPS', String(state.steps), '#a7f3d0');
  x += pill(ctx, x, 14, 'KEYS', `${state.keysHeld}/${state.maze.keys.length}`, GOLD);
  x += pill(ctx, x, 14, 'FIREFLIES', `${state.firefliesGot}/${state.maze.fireflies.length}`, '#fde68a');
  // Hearts.
  ctx.font = '19px sans-serif';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < state.hearts ? '#fb7185' : 'rgba(251, 113, 133, 0.22)';
    ctx.fillText('♥', x + 4 + i * 24, 33);
  }
}

function drawPanel(ctx, state, lay) {
  const { maze, explored } = state;
  const x = lay.panelX;
  const y = lay.panelY;
  const w = lay.panelW;
  roundRect(ctx, x, y, w, lay.panelH, 18);
  ctx.fillStyle = 'rgba(9, 29, 36, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 210, 189, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('G A R D E N   M A P', x + 20, y + 26);
  const exploredCount = explored.reduce((sum, v) => sum + v, 0);
  const pct = Math.round((exploredCount / explored.length) * 100);
  ctx.font = `600 12px ${SANS}`;
  ctx.fillStyle = 'rgba(207, 230, 216, 0.75)';
  ctx.textAlign = 'right';
  ctx.fillText(`${pct}% charted`, x + w - 20, y + 26);
  ctx.textAlign = 'left';

  // Parchment minimap: only charted tiles appear, so the map fills as you go.
  const mapX = x + 20;
  const mapY = y + 44;
  const mapW = w - 40;
  const cell = Math.min(mapW / maze.width, (lay.panelH * 0.42) / maze.height);
  const mapH = cell * maze.height;
  const mapOx = mapX + (mapW - cell * maze.width) / 2;
  roundRect(ctx, mapX - 6, mapY - 6, mapW + 12, mapH + 12, 10);
  ctx.fillStyle = '#e9dcbc';
  ctx.fill();
  ctx.strokeStyle = '#b39b63';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let ty = 0; ty < maze.height; ty++) {
    for (let tx = 0; tx < maze.width; tx++) {
      if (!explored[ty * maze.width + tx]) {
        // Uncharted parchment: a faint chequer waiting to be walked into ink.
        ctx.fillStyle = (tx + ty) % 2 === 0 ? '#e2d2ab' : '#dbc99e';
      } else {
        ctx.fillStyle = maze.tiles[ty * maze.width + tx] === 1 ? '#33523c' : '#f7efda';
      }
      ctx.fillRect(mapOx + tx * cell, mapY + ty * cell, cell + 0.4, cell + 0.4);
    }
  }
  const dot = (tx, ty, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mapOx + (tx + 0.5) * cell, mapY + (ty + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of maze.keys) {
    if (!key.taken && explored[key.y * maze.width + key.x]) dot(key.x, key.y, '#d97706', Math.max(2.4, cell * 0.42));
  }
  if (explored[maze.gate.y * maze.width + maze.gate.x] || state.keysHeld >= maze.keys.length) {
    dot(maze.gate.x, maze.gate.y, '#b45309', Math.max(3, cell * 0.55));
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(mapOx + (maze.gate.x + 0.5) * cell, mapY + (maze.gate.y + 0.5) * cell, Math.max(4.5, cell * 0.8), 0, Math.PI * 2);
    ctx.stroke();
  }
  dot(Math.floor(state.player.x), Math.floor(state.player.y), '#0f766e', Math.max(2.8, cell * 0.48));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(mapOx + state.player.x * cell, mapY + state.player.y * cell, Math.max(3.4, cell * 0.6), 0, Math.PI * 2);
  ctx.stroke();

  let ly = mapY + mapH + 34;
  const rows = [
    ['Score', String(state.score)],
    ['Par time', formatTime(maze.spec.par)],
    ['Gate', state.keysHeld >= maze.keys.length ? 'OPEN — run for it' : `${maze.keys.length - state.keysHeld} key(s) still hidden`],
    ['Wisps abroad', String(maze.wisps.length)],
  ];
  ctx.font = `600 13px ${SANS}`;
  for (const [label, value] of rows) {
    ctx.fillStyle = 'rgba(207, 230, 216, 0.68)';
    ctx.fillText(label, x + 20, ly);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.font = `700 14px ${SANS}`;
    ctx.fillText(value, x + w - 20, ly);
    ctx.textAlign = 'left';
    ctx.font = `600 13px ${SANS}`;
    ly += 27;
  }

  ly += 8;
  ctx.strokeStyle = 'rgba(148, 210, 189, 0.2)';
  ctx.beginPath();
  ctx.moveTo(x + 20, ly);
  ctx.lineTo(x + w - 20, ly);
  ctx.stroke();
  ly += 24;
  ctx.font = `700 12px ${SANS}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('HOW TO WANDER', x + 20, ly);
  ly += 22;
  ctx.font = `500 13px ${SANS}`;
  ctx.fillStyle = 'rgba(232, 241, 233, 0.86)';
  const lines = [
    'WASD / arrows — walk',
    'Hold mouse — walk toward it',
    'Shift — hurry (lantern sways)',
    'Find every brass key, then',
    'reach the golden EXIT gate.',
    'Wisps sting: −8s and a heart.',
    'R restart · P pause · M mute',
  ];
  for (const line of lines) {
    ctx.fillText(line, x + 20, ly);
    ly += 20;
  }
}

function drawToast(ctx, W, H, state) {
  if (!state.message || state.messageT <= 0) return;
  const alpha = Math.min(1, state.messageT / 0.6);
  ctx.font = `600 16px ${SANS}`;
  const w = ctx.measureText(state.message).width + 44;
  const x = (W - w) / 2 - 90;
  const y = H - 58;
  roundRect(ctx, x, y, w, 40, 20);
  ctx.fillStyle = `rgba(8, 28, 34, ${0.9 * alpha})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(242, 193, 78, ${0.55 * alpha})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = `rgba(255, 240, 200, ${alpha})`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.message, x + w / 2, y + 21);
  ctx.textAlign = 'left';
}

function button(ctx, state, id, x, y, w, h, label, primary = true) {
  roundRect(ctx, x, y, w, h, 14);
  if (primary) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, '#f6c453');
    grad.addColorStop(1, '#dd9426');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = 'rgba(20, 52, 58, 0.9)';
  }
  ctx.fill();
  ctx.strokeStyle = primary ? 'rgba(255, 240, 190, 0.8)' : 'rgba(148, 210, 189, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.font = `700 17px ${SANS}`;
  ctx.fillStyle = primary ? '#3a2705' : INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
  state.buttons.push({ id, x, y, w, h });
}

function overlayPanel(ctx, W, H, w, h) {
  ctx.fillStyle = 'rgba(3, 10, 16, 0.58)';
  ctx.fillRect(0, 0, W, H);
  const x = (W - w) / 2 - 90;
  const y = (H - h) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 16;
  roundRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = 'rgba(9, 31, 38, 0.96)';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 24);
  ctx.strokeStyle = 'rgba(242, 193, 78, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  return { x, y };
}

function drawStart(ctx, W, H, state) {
  const { x, y } = overlayPanel(ctx, W, H, 620, 500);
  const cx = x + 310;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('A  M O O N L I T  H E D G E  M A Z E', cx, y + 48);
  ctx.font = `italic 700 64px ${SERIF}`;
  ctx.fillStyle = INK;
  ctx.fillText('Maze Lantern', cx, y + 104);
  ctx.font = `500 17px ${SANS}`;
  ctx.fillStyle = 'rgba(232, 241, 233, 0.88)';
  const story = [
    'You are the keeper of a garden that rearranges itself by moonlight.',
    'Carry your lantern through the hedges, gather every brass key,',
    'chart the parchment map as you go — and slip out the golden gate',
    'before the wisps sting the light from your hands.',
  ];
  story.forEach((line, i) => ctx.fillText(line, cx, y + 152 + i * 25));
  ctx.font = `600 15px ${SANS}`;
  ctx.fillStyle = '#a7f3d0';
  ctx.fillText('WASD / arrows or hold the mouse to walk · Shift to hurry', cx, y + 272);
  ctx.fillStyle = 'rgba(207, 230, 216, 0.75)';
  ctx.font = `500 14px ${SANS}`;
  ctx.fillText(`Level ${state.level} — ${state.maze.spec.name} · ${state.maze.keys.length} key(s) · ${state.maze.wisps.length} wisp(s) · par ${formatTime(state.maze.spec.par)}`, cx, y + 300);
  ctx.fillText(`Seed ${state.seed} — add ?seed=7 to the address for a chosen garden`, cx, y + 324);
  ctx.textAlign = 'left';
  button(ctx, state, 'start', cx - 150, y + 356, 300, 54, '▶  Light the lantern');
  button(ctx, state, 'newseed', cx - 150, y + 424, 300, 42, '↻  A different garden', false);
}

function drawEnd(ctx, W, H, state) {
  const won = state.screen === 'win';
  const { x, y } = overlayPanel(ctx, W, H, 600, 512);
  const cx = x + 300;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(won ? 'T H E   G A T E   O P E N S' : 'T H E   L I G H T   G O E S   O U T', cx, y + 46);
  ctx.font = `italic 700 52px ${SERIF}`;
  ctx.fillStyle = INK;
  ctx.fillText(won ? 'Out of the garden!' : 'Lost in the hedges', cx, y + 96);
  ctx.font = `500 16px ${SANS}`;
  ctx.fillStyle = 'rgba(232, 241, 233, 0.85)';
  ctx.fillText(
    won
      ? `Level ${state.level} cleared — ${state.maze.spec.name}. The next hedge is already growing.`
      : 'Three wisp stings snuffed the lantern. The garden keeps your map, though.',
    cx, y + 136,
  );
  const exploredCount = state.explored.reduce((sum, v) => sum + v, 0);
  const pct = Math.round((exploredCount / state.explored.length) * 100);
  const rows = [
    ['Time', `${formatTime(state.time)}  (par ${formatTime(state.maze.spec.par)})`],
    ['Steps counted', String(state.steps)],
    ['Brass keys', `${state.keysHeld}/${state.maze.keys.length}`],
    ['Fireflies gathered', `${state.firefliesGot}/${state.maze.fireflies.length}`],
    ['Garden charted', `${pct}%`],
    ['Hearts left', '♥'.repeat(Math.max(0, state.hearts)) || '—'],
    ['Score', String(state.score)],
  ];
  let ly = y + 176;
  ctx.font = `600 16px ${SANS}`;
  for (const [label, value] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(207, 230, 216, 0.7)';
    ctx.fillText(label, x + 110, ly);
    ctx.textAlign = 'right';
    ctx.fillStyle = label === 'Score' ? GOLD : INK;
    ctx.font = label === 'Score' ? `700 22px ${SANS}` : `700 16px ${SANS}`;
    ctx.fillText(value, x + 490, ly);
    ctx.font = `600 16px ${SANS}`;
    ly += 32;
  }
  ctx.textAlign = 'left';
  if (won) button(ctx, state, 'next', cx - 150, y + 416, 300, 52, `▶  Level ${state.level + 1} — deeper in`);
  else button(ctx, state, 'retry', cx - 150, y + 416, 300, 52, '↻  Relight and retry');
}

function drawPause(ctx, W, H, state) {
  const { x, y } = overlayPanel(ctx, W, H, 440, 300);
  const cx = x + 220;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `italic 700 44px ${SERIF}`;
  ctx.fillStyle = INK;
  ctx.fillText('Paused', cx, y + 76);
  ctx.font = `500 16px ${SANS}`;
  ctx.fillStyle = 'rgba(232, 241, 233, 0.85)';
  ctx.fillText('The wisps wait. The lantern holds its breath.', cx, y + 122);
  ctx.textAlign = 'left';
  button(ctx, state, 'resume', cx - 130, y + 156, 260, 50, '▶  Keep walking');
  button(ctx, state, 'restart', cx - 130, y + 218, 260, 42, '↻  Restart level', false);
}

export function draw(ctx, W, H, state, now) {
  state.buttons = [];
  drawBackdrop(ctx, W, H, now);
  const lay = layout(W, H, state.maze);
  state.layout = lay;
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 7;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawMaze(ctx, state, lay, now);
  ctx.restore();
  drawHud(ctx, W, state);
  drawPanel(ctx, state, lay);
  drawToast(ctx, W, H, state);
  if (state.screen === 'start') drawStart(ctx, W, H, state);
  else if (state.screen === 'win' || state.screen === 'lose') drawEnd(ctx, W, H, state);
  else if (state.screen === 'pause') drawPause(ctx, W, H, state);
}
