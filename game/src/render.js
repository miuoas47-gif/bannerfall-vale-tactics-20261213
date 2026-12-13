// Bannerfall Vale — canvas rendering. All art is drawn in code: terrain,
// unit silhouettes per class, range overlays, projectiles, particles.
// Tile decoration uses a coordinate hash, so the board never flickers.

import { CLASSES, COLS, ROWS, TILE } from './data.js';
import { G, terrainAt, unitById } from './state.js';
import { key } from './rules.js';

function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0; h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const GROUND = {
  '.': ['#7fae54', '#749f4c'], 'f': ['#5d8a48', '#548040'], 'h': ['#b39b62', '#a78f57'],
  'r': ['#2c6d9e', '#2a6695'], '=': ['#9a7a4e', '#8f7046'], 'F': ['#8d8578', '#837b6e'],
  'v': ['#93a75c', '#89a052'], '^': ['#6e675c', '#655e53'], 'e': ['#4a3226', '#423026'],
  's': ['#4d8fae', '#4785a3'],
};

function drawTerrainTile(ctx, ch, x, y, t) {
  const px = x * TILE, py = y * TILE;
  const [a, b] = GROUND[ch] || GROUND['.'];
  ctx.fillStyle = (x + y) % 2 ? a : b;
  ctx.fillRect(px, py, TILE, TILE);
  // soft vignette per tile for depth
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, 'rgba(255,255,240,0.07)');
  grad.addColorStop(1, 'rgba(20,30,10,0.13)');
  ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);

  if (ch === '.' || ch === 'v' || ch === 'f') {           // grass tufts & flowers
    ctx.strokeStyle = 'rgba(46,90,34,0.55)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const gx = px + 8 + hash(x, y, i) * 56, gy = py + 12 + hash(x, y, i + 9) * 50;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7); ctx.stroke();
    }
    if (hash(x, y, 31) > 0.72) {
      ctx.fillStyle = hash(x, y, 32) > 0.5 ? '#f2d06b' : '#f6f0f8';
      const fx = px + 12 + hash(x, y, 33) * 48, fy = py + 14 + hash(x, y, 34) * 44;
      for (let p = 0; p < 5; p++) { ctx.beginPath(); ctx.arc(fx + Math.cos(p * 1.26) * 3, fy + Math.sin(p * 1.26) * 3, 2.2, 0, 7); ctx.fill(); }
    }
  }
  if (ch === 'f') {                                        // pine cluster
    for (const [ox, oy, s] of [[20, 46, 1], [46, 40, 1.25], [34, 58, 0.85]]) {
      const tx = px + ox, ty = py + oy;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(tx, ty + 4, 15 * s, 5 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(tx - 2.5 * s, ty - 6 * s, 5 * s, 9 * s);
      for (let layer = 0; layer < 3; layer++) {
        const w = (17 - layer * 4.5) * s, top = ty - (14 + layer * 11) * s;
        ctx.fillStyle = ['#2e5d33', '#35703c', '#3f8347'][layer];
        ctx.beginPath(); ctx.moveTo(tx - w, top + 13 * s); ctx.lineTo(tx, top); ctx.lineTo(tx + w, top + 13 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  if (ch === 'h') {                                        // hill contours
    ctx.strokeStyle = 'rgba(120,95,50,0.7)'; ctx.lineWidth = 2.4;
    for (const r of [26, 18, 10]) {
      ctx.beginPath(); ctx.arc(px + 36, py + 44, r, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
    ctx.fillStyle = '#c9b078';
    ctx.beginPath(); ctx.ellipse(px + 36, py + 40, 13, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(90,70,35,0.8)';
    ctx.beginPath(); ctx.moveTo(px + 52, py + 52); ctx.lineTo(px + 60, py + 40); ctx.lineTo(px + 64, py + 54); ctx.closePath(); ctx.fill();
  }
  if (ch === 'r' || ch === 's') {                          // animated water
    ctx.strokeStyle = ch === 'r' ? 'rgba(190,230,255,0.65)' : 'rgba(210,240,255,0.5)';
    ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20 + Math.sin(t * 1.6 + x + i * 2) * 2;
      const wx = px + 8 + ((hash(x, y, i + 40) * 24 + t * 9) % 30);
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 9, wy - 4, wx + 18, wy); ctx.stroke();
    }
    if (ch === 's') { ctx.fillStyle = 'rgba(230,220,190,0.5)';
      ctx.beginPath(); ctx.ellipse(px + 20, py + 54, 10, 4, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(px + 52, py + 20, 8, 3.4, 0, 0, 7); ctx.fill(); }
  }
  if (ch === '=') {                                        // plank bridge
    ctx.fillStyle = '#2c6d9e'; ctx.fillRect(px, py, TILE, 10); ctx.fillRect(px, py + TILE - 10, TILE, 10);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#a5825a' : '#96754d';
      ctx.fillRect(px + 3 + i * 17, py + 8, 15, TILE - 16);
      ctx.strokeStyle = 'rgba(70,48,24,0.8)'; ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 3 + i * 17, py + 8, 15, TILE - 16);
    }
    ctx.fillStyle = '#6e5230'; ctx.fillRect(px, py + 6, TILE, 5); ctx.fillRect(px, py + TILE - 11, TILE, 5);
  }
  if (ch === 'F' || ch === 'v') {                          // fort / village
    ctx.strokeStyle = 'rgba(60,52,40,0.55)'; ctx.lineWidth = 1.6;
    for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px, py + i * 24); ctx.lineTo(px + TILE, py + i * 24); ctx.stroke(); }
    const wall = ch === 'F' ? '#a49a88' : '#c8b088', roof = ch === 'F' ? '#7e4a3a' : '#a85f36';
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(px + 36, py + 60, 24, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = wall; ctx.fillRect(px + 16, py + 30, 40, 28);
    if (ch === 'F') { ctx.fillRect(px + 12, py + 22, 12, 36); ctx.fillRect(px + 48, py + 22, 12, 36); }
    ctx.fillStyle = roof;
    ctx.beginPath(); ctx.moveTo(px + 12, py + 32); ctx.lineTo(px + 36, py + 14); ctx.lineTo(px + 60, py + 32); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a3520'; ctx.fillRect(px + 31, py + 42, 10, 16);
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(px + 21, py + 38, 6, 7); ctx.fillRect(px + 45, py + 38, 6, 7);
    if (ch === 'F') { // banner pole
      ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(px + 36, py + 14); ctx.lineTo(px + 36, py + 2); ctx.stroke();
      ctx.fillStyle = '#e8b64c';
      ctx.beginPath(); ctx.moveTo(px + 36, py + 2); ctx.lineTo(px + 48, py + 5.5); ctx.lineTo(px + 36, py + 9); ctx.closePath(); ctx.fill();
    }
  }
  if (ch === '^') {                                        // crag
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(px + 36, py + 62, 28, 7, 0, 0, 7); ctx.fill();
    const peak = (cx, base, h, w, col) => {
      ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(cx - w, base); ctx.lineTo(cx - w * 0.25, base - h * 0.55); ctx.lineTo(cx, base - h);
      ctx.lineTo(cx + w * 0.4, base - h * 0.5); ctx.lineTo(cx + w, base); ctx.closePath(); ctx.fill();
    };
    peak(px + 24, py + 62, 42, 20, '#7d766a');
    peak(px + 48, py + 62, 54, 24, '#8d8578');
    ctx.fillStyle = '#f4f6f8';
    ctx.beginPath(); ctx.moveTo(px + 42, py + 20); ctx.lineTo(px + 48, py + 8); ctx.lineTo(px + 55, py + 21);
    ctx.lineTo(px + 50, py + 17); ctx.lineTo(px + 46, py + 22); ctx.closePath(); ctx.fill();
  }
  if (ch === 'e') {                                        // emberbed
    for (let i = 0; i < 7; i++) {
      const ex = px + 8 + hash(x, y, i + 50) * 56, ey = py + 10 + hash(x, y, i + 60) * 52;
      const flicker = 0.65 + 0.35 * Math.sin(t * 5 + hash(x, y, i) * 9);
      ctx.fillStyle = `rgba(255,${Math.floor(110 + 70 * flicker)},40,${0.75 * flicker})`;
      ctx.beginPath(); ctx.ellipse(ex, ey, 5.5, 3.4, hash(x, y, i), 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,140,0.9)';
      ctx.beginPath(); ctx.ellipse(ex, ey, 2.2, 1.4, 0, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20,12,8,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px + 10, py + 58); ctx.lineTo(px + 34, py + 40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 62, py + 60); ctx.lineTo(px + 42, py + 44); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(24,34,16,0.28)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// One unit figure, drawn facing `dir` (+1 right / −1 left), centred at (cx, cy)
// with overall height `size`. Distinct silhouette + weapon per class.
export function drawFigure(ctx, cls, side, cx, cy, size, opts = {}) {
  const c = CLASSES[cls];
  const dir = opts.dir ?? (side === 'player' ? 1 : -1);
  const s = size / 56 * (cls === 'brute' || cls === 'warlord' ? 1.16 : 1);
  ctx.save();
  ctx.translate(cx, cy);
  if (opts.dim) ctx.globalAlpha = 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 24 * s, 17 * s, 5.5 * s, 0, 0, 7); ctx.fill();
  ctx.scale(dir * s, s);
  const body = opts.flash > 0.4 ? '#ffffff' : c.color;
  const dark = opts.flash > 0.4 ? '#ffd9d9' : c.dark;
  // cloak / body
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-11, 23); ctx.quadraticCurveTo(-14, 2, -8, -8);
  ctx.lineTo(8, -8); ctx.quadraticCurveTo(14, 2, 11, 23);
  ctx.quadraticCurveTo(0, 18, -11, 23); ctx.closePath(); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-8, 22); ctx.quadraticCurveTo(-10, 0, -6, -9);
  ctx.lineTo(6, -9); ctx.quadraticCurveTo(10, 0, 8, 22);
  ctx.quadraticCurveTo(0, 17, -8, 22); ctx.closePath(); ctx.fill();
  // belt & trim
  ctx.fillStyle = '#3a2a16'; ctx.fillRect(-7.5, 6, 15, 3.4);
  ctx.fillStyle = '#e8b64c'; ctx.fillRect(-2, 6, 4, 3.4);
  // head
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(1, -15, 7, 0, 7); ctx.fill();
  ctx.fillStyle = '#2c1e10';
  ctx.beginPath(); ctx.arc(4.4, -15.5, 1.15, 0, 7); ctx.fill(); // eye

  const steel = '#dfe6ee', wood = '#7a5a34';
  if (cls === 'knight') {
    ctx.fillStyle = '#c8d2dc'; // helm + plume
    ctx.beginPath(); ctx.arc(1, -16, 7.6, Math.PI, 0); ctx.fill();
    ctx.fillRect(-6.6, -16, 15.2, 3);
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath(); ctx.moveTo(-2, -23); ctx.quadraticCurveTo(-13, -26, -15, -17);
    ctx.quadraticCurveTo(-8, -19, -3, -19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#24507e'; // shield
    ctx.beginPath(); ctx.moveTo(9, -6); ctx.lineTo(19, -6); ctx.lineTo(19, 6);
    ctx.quadraticCurveTo(19, 15, 14, 18); ctx.quadraticCurveTo(9, 15, 9, 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#f6f0f8'; ctx.fillRect(12.8, -3, 2.4, 12); ctx.fillRect(10.4, 1, 7.2, 2.4);
    ctx.strokeStyle = steel; ctx.lineWidth = 3; ctx.lineCap = 'round'; // sword
    ctx.beginPath(); ctx.moveTo(-9, 2); ctx.lineTo(-19, -12); ctx.stroke();
    ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-12.5, -3); ctx.lineTo(-6, -8); ctx.stroke();
  } else if (cls === 'scout') {
    ctx.fillStyle = '#3d6428'; // hood
    ctx.beginPath(); ctx.arc(0, -15, 8.6, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(9, -8, 4, -7); ctx.lineTo(-5, -7); ctx.quadraticCurveTo(-9, -9, -8.4, -15); ctx.fill();
    ctx.strokeStyle = wood; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; // longbow
    ctx.beginPath(); ctx.arc(13, -2, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(246,240,248,0.9)'; ctx.lineWidth = 1.1;
    const bx = 13 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(6, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
    ctx.strokeStyle = steel; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(24, -2); ctx.stroke();
    ctx.fillStyle = '#8fd06a';
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(-3, -5); ctx.lineTo(-3, 1); ctx.closePath(); ctx.fill();
  } else if (cls === 'mage' || cls === 'hexer') {
    ctx.fillStyle = dark; // tall hat
    ctx.beginPath(); ctx.moveTo(-9, -19); ctx.lineTo(3, -38); ctx.lineTo(8, -19); ctx.closePath(); ctx.fill();
    ctx.fillRect(-11, -20.5, 22, 3.2);
    ctx.fillStyle = cls === 'mage' ? '#f6c453' : '#c792e8';
    ctx.beginPath(); ctx.arc(3, -38, 2.6, 0, 7); ctx.fill();
    ctx.strokeStyle = wood; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; // staff
    ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(15, -20); ctx.stroke();
    const orb = cls === 'mage' ? '#ff9a3c' : '#b478f0';
    const glow = ctx.createRadialGradient(15, -24, 1, 15, -24, 11);
    glow.addColorStop(0, orb); glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(15, -24, 11, 0, 7); ctx.fill();
    ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(15, -24, 4.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3da'; ctx.beginPath(); ctx.arc(13.8, -25.4, 1.5, 0, 7); ctx.fill();
  } else if (cls === 'cleric') {
    ctx.fillStyle = '#e8f4f2'; // white hood
    ctx.beginPath(); ctx.arc(0, -15, 8.8, Math.PI * 0.9, Math.PI * 2.1);
    ctx.quadraticCurveTo(10, -6, 5, -5); ctx.lineTo(-6, -5); ctx.quadraticCurveTo(-10, -8, -8.6, -15); ctx.fill();
    ctx.fillStyle = '#6ad6d0'; ctx.fillRect(-1.4, -24, 2.8, 7); ctx.fillRect(-3.4, -22, 6.8, 2.8);
    ctx.strokeStyle = wood; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; // tide staff
    ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(14, -14); ctx.stroke();
    ctx.strokeStyle = '#6ad6d0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(14, -19, 5.5, 0, 7); ctx.stroke();
    ctx.fillStyle = '#bff2ee'; ctx.beginPath(); ctx.arc(14, -19, 2.2, 0, 7); ctx.fill();
  } else if (cls === 'skirmisher') {
    ctx.fillStyle = '#3a2450'; // mask + topknot
    ctx.beginPath(); ctx.arc(1, -15, 7.4, Math.PI, 0); ctx.fill();
    ctx.fillRect(-6.4, -15, 14.8, 4.6);
    ctx.strokeStyle = '#3a2450'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2, -22); ctx.quadraticCurveTo(-10, -28, -14, -22); ctx.stroke();
    ctx.strokeStyle = steel; ctx.lineWidth = 2.6; // twin thorns
    ctx.beginPath(); ctx.moveTo(9, 4); ctx.lineTo(20, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9, 6); ctx.lineTo(-19, 0); ctx.stroke();
    ctx.fillStyle = '#c792e8';
    ctx.beginPath(); ctx.moveTo(20, -4); ctx.lineTo(15, -6); ctx.lineTo(17, -1); ctx.closePath(); ctx.fill();
  } else if (cls === 'raider') {
    ctx.fillStyle = '#5e3a22'; ctx.fillRect(-6.5, -22, 15, 5); // fur cap
    ctx.beginPath(); ctx.arc(1, -19, 7.6, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = wood; ctx.lineWidth = 3; ctx.lineCap = 'round'; // axe
    ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(16, -14); ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath(); ctx.moveTo(16, -16); ctx.quadraticCurveTo(27, -12, 25, -2);
    ctx.quadraticCurveTo(19, -6, 15, -5); ctx.closePath(); ctx.fill();
  } else if (cls === 'crossbow') {
    ctx.fillStyle = '#6e4a26'; ctx.fillRect(-6.5, -22.5, 15, 4.6); // cap
    ctx.strokeStyle = wood; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(4, 2); ctx.lineTo(22, -2); ctx.stroke();          // stock
    ctx.beginPath(); ctx.moveTo(19, -13); ctx.lineTo(19, 9); ctx.stroke();        // bow arms
    ctx.strokeStyle = 'rgba(246,240,248,0.9)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(19, -13); ctx.lineTo(9, -2); ctx.lineTo(19, 9); ctx.stroke();
    ctx.strokeStyle = steel; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(26, -2); ctx.stroke();
  } else if (cls === 'brute') {
    ctx.fillStyle = '#8d8578'; // door-shield
    ctx.fillRect(8, -14, 15, 36);
    ctx.strokeStyle = '#5b564e'; ctx.lineWidth = 2; ctx.strokeRect(8, -14, 15, 36);
    ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(23, -2); ctx.moveTo(8, 10); ctx.lineTo(23, 10); ctx.stroke();
    ctx.fillStyle = '#3a352c'; ctx.beginPath(); ctx.arc(19, 4, 2.2, 0, 7); ctx.fill();
    ctx.strokeStyle = wood; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; // gate beam
    ctx.beginPath(); ctx.moveTo(-10, 8); ctx.lineTo(-20, -18); ctx.stroke();
    ctx.fillStyle = '#2c1e10'; ctx.fillRect(-6, -23, 14, 4.4); // brow band
  } else if (cls === 'warlord') {
    ctx.fillStyle = '#e8b64c'; // crown
    ctx.beginPath();
    ctx.moveTo(-7, -20); ctx.lineTo(-7, -28); ctx.lineTo(-3, -22); ctx.lineTo(1, -30);
    ctx.lineTo(5, -22); ctx.lineTo(9, -28); ctx.lineTo(9, -20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e83c3c'; ctx.beginPath(); ctx.arc(1, -23.4, 2, 0, 7); ctx.fill();
    ctx.fillStyle = '#2c2c34'; // black plate
    ctx.beginPath(); ctx.moveTo(-8, 20); ctx.quadraticCurveTo(-10, -2, -6, -9);
    ctx.lineTo(6, -9); ctx.quadraticCurveTo(10, -2, 8, 20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = steel; ctx.lineWidth = 3.6; ctx.lineCap = 'round'; // Kingsbane
    ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(24, -18); ctx.stroke();
    ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(8, -1); ctx.lineTo(15, 3); ctx.stroke();
  }
  ctx.restore();
}

function drawUnitOnBoard(ctx, unit, t) {
  const cx = (unit.px + 0.5) * TILE;
  const bob = Math.sin(t * 2.2 + unit.bobSeed) * 1.6;
  const cy = (unit.py + 0.5) * TILE + 4 + bob;
  const selected = G.selected === unit.id;
  // side ring
  ctx.strokeStyle = unit.side === 'player' ? 'rgba(87,167,232,0.95)' : 'rgba(232,106,87,0.95)';
  ctx.lineWidth = selected ? 3.6 : 2.4;
  ctx.beginPath(); ctx.ellipse(cx, (unit.py + 0.5) * TILE + 27, 24, 9, 0, 0, 7); ctx.stroke();
  if (selected) {
    ctx.strokeStyle = `rgba(232,182,76,${0.65 + 0.35 * Math.sin(t * 5)})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(cx, (unit.py + 0.5) * TILE + 27, 29, 11.5, 0, 0, 7); ctx.stroke();
  }
  // lunge toward target while attacking
  let lx = 0, ly = 0;
  if (unit.lunge > 0 && unit.lungeTarget) {
    const k = Math.sin(Math.min(1, unit.lunge) * Math.PI) * 0.32;
    lx = (unit.lungeTarget.x - unit.x) * TILE * k;
    ly = (unit.lungeTarget.y - unit.y) * TILE * k;
  }
  drawFigure(ctx, unit.cls, unit.side, cx + lx, cy + ly, 58,
    { dim: unit.acted && unit.side === 'player' && G.phase === 'player', flash: unit.flash });
  // HP bar
  const w = 46, hx = cx - w / 2, hy = (unit.py + 0.5) * TILE - 34 + bob * 0.4;
  ctx.fillStyle = 'rgba(10,8,4,0.78)'; ctx.fillRect(hx - 1, hy - 1, w + 2, 8);
  const frac = unit.hp / unit.maxHp;
  ctx.fillStyle = frac > 0.55 ? '#8fd06a' : frac > 0.28 ? '#efc65c' : '#ef7a5c';
  ctx.fillRect(hx, hy, w * frac, 6);
  ctx.fillStyle = '#fff3da'; ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}`, cx, hy - 3);
  // status icons
  const icons = { burn: '🔥', poison: '☠', slow: '🐌', shield: '🛡' };
  const active = Object.keys(unit.status).filter(s => unit.status[s] > 0);
  ctx.font = '13px sans-serif';
  active.forEach((s, i) => ctx.fillText(icons[s], cx - 22 + i * 15, (unit.py + 0.5) * TILE + 40));
  if (unit.acted && unit.side === 'player' && G.phase === 'player') {
    ctx.fillStyle = 'rgba(232,182,76,0.95)'; ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText('✓', cx + 24, hy + 4);
  }
}

export function drawBoard(ctx, t) {
  const W = COLS * TILE, H = ROWS * TILE;
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((Math.random() - 0.5) * G.shake * 10, (Math.random() - 0.5) * G.shake * 8);
  }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, terrainAt(x, y), x, y, t);

  const selected = G.selected ? unitById(G.selected) : null;
  // attack reach (red) under movement (blue) so blue stays readable
  if (selected && selected.side === 'player' && G.phase === 'player' && !selected.acted) {
    ctx.fillStyle = 'rgba(232,64,44,0.27)';
    for (const k of G.threatRange) {
      const [x, y] = k.split(',').map(Number);
      if (!G.moveRange.has(k)) ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
    ctx.strokeStyle = 'rgba(255,110,80,0.95)'; ctx.lineWidth = 2.2;
    for (const k of G.threatRange) {
      const [x, y] = k.split(',').map(Number);
      if (!G.moveRange.has(k)) ctx.strokeRect(x * TILE + 2.5, y * TILE + 2.5, TILE - 5, TILE - 5);
    }
    // Reach tiles that are also movement tiles get a red diamond marker,
    // so weapon reach stays visible inside the blue movement wash.
    ctx.fillStyle = 'rgba(255,84,58,0.95)';
    for (const k of G.threatRange) {
      if (!G.moveRange.has(k)) continue;
      const [x, y] = k.split(',').map(Number);
      const cx = x * TILE + TILE - 13, cy = y * TILE + 13;
      ctx.beginPath(); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx - 7, cy);
      ctx.closePath(); ctx.fill();
    }
    if (G.mode !== 'attack' && G.mode !== 'ability') {
      ctx.fillStyle = 'rgba(70,150,240,0.30)';
      for (const [k] of G.moveRange) {
        const [x, y] = k.split(',').map(Number);
        ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      }
      ctx.fillStyle = 'rgba(190,225,255,0.9)';
      for (const [k] of G.moveRange) {
        const [x, y] = k.split(',').map(Number);
        ctx.beginPath(); ctx.arc(x * TILE + TILE / 2, y * TILE + TILE / 2, 3.2, 0, 7); ctx.fill();
      }
    }
  }
  // ability / attack target tiles
  if (G.targetTiles && G.targetTiles.length) {
    const pulse = 0.55 + 0.3 * Math.sin(t * 6);
    for (const tile of G.targetTiles) {
      ctx.fillStyle = G.mode === 'ability' ? `rgba(232,182,76,${pulse * 0.55})` : `rgba(255,70,50,${pulse * 0.5})`;
      ctx.fillRect(tile.x * TILE + 2, tile.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = G.mode === 'ability' ? '#e8b64c' : '#ff6a50'; ctx.lineWidth = 2.6;
      ctx.strokeRect(tile.x * TILE + 3, tile.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  // hovered enemy danger zone
  if (G.hoverThreat && G.hoverThreat.size) {
    ctx.fillStyle = 'rgba(255,150,50,0.20)';
    for (const k of G.hoverThreat) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // path preview to hovered destination
  if (selected && G.hover && G.mode === 'idle' && G.phase === 'player') {
    const cell = G.moveRange.get(key(G.hover.x, G.hover.y));
    if (cell && cell.path.length > 1) {
      ctx.strokeStyle = 'rgba(255,243,218,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.setLineDash([2, 9]);
      ctx.beginPath();
      cell.path.forEach((p, i) => {
        const cx = (p.x + 0.5) * TILE, cy = (p.y + 0.5) * TILE;
        i === 0 ? ctx.moveTo(cx, cy) : ctx.lineTo(cx, cy);
      });
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // keyboard cursor + hover frame
  const frame = (x, y, color, width) => {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    const px = x * TILE + 3, py = y * TILE + 3, s = TILE - 6, r = 12;
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + s, py, -1, 1], [px, py + s, 1, -1], [px + s, py + s, -1, -1]]) {
      ctx.moveTo(cx + dx * r, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * r);
    }
    ctx.stroke();
  };
  if (G.screen === 'battle' && G.phase === 'player') frame(G.cursor.x, G.cursor.y, 'rgba(232,182,76,0.95)', 3);
  if (G.hover && (G.hover.x !== G.cursor.x || G.hover.y !== G.cursor.y)) frame(G.hover.x, G.hover.y, 'rgba(255,255,255,0.55)', 2);

  // units sorted by row for overlap depth
  const sorted = G.units.filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnitOnBoard(ctx, unit, t);

  // projectiles
  for (const p of G.projectiles || []) {
    const x = (p.x + (p.tx - p.x) * p.t + 0.5) * TILE;
    const y = (p.y + (p.ty - p.y) * p.t + 0.5) * TILE - Math.sin(p.t * Math.PI) * (p.arc || 26);
    if (p.kind === 'arrow') {
      const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#f6f0f8'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.fillStyle = '#dfe6ee';
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(7, -3); ctx.lineTo(7, 3); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 16);
      glow.addColorStop(0, p.color); glow.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill();
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
    }
  }
  // particles
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x * TILE, p.y * TILE, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floating combat text
  ctx.textAlign = 'center';
  for (const f of G.floats) {
    const rise = f.t * 44;
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, f.t - 0.55) / 0.45);
    ctx.font = `bold ${f.big ? 30 : 21}px Georgia, serif`;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,12,4,0.85)';
    const fx = (f.x + 0.5) * TILE, fy = (f.y + 0.5) * TILE - 30 - rise;
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.color; ctx.fillText(f.text, fx, fy);
  }
  ctx.globalAlpha = 1;
  if (G.phase === 'enemy') { ctx.fillStyle = 'rgba(90,20,30,0.10)'; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
