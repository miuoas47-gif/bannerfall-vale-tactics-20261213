// Bannerfall Vale — battle state, campaign progress, seeded randomness.
// One mutable object G is the whole game; every other module reads/writes it.

import { CLASSES, HERO_ORDER, MAPS, COLS, ROWS } from './data.js';

export const G = {
  screen: 'title',          // title | battle | help | end
  mapIndex: 0,
  skirmishSeed: 0,
  map: null,                // active map definition (campaign or generated)
  grid: [],                 // rows of terrain chars
  units: [],
  turn: 1,
  phase: 'player',          // player | enemy | over
  busy: false,              // an animation / AI step is resolving
  selected: null,           // unit id
  hover: null,              // {x, y} tile under cursor
  cursor: { x: 1, y: 4 },   // keyboard cursor tile
  mode: 'idle',             // idle | moved | attack | ability
  moveRange: new Map(),     // "x,y" -> {cost, path:[{x,y}...]}
  threatRange: new Set(),   // "x,y" tiles the selected unit could attack after moving
  undo: null,               // {unitId, x, y} pre-move position
  log: [],                  // {text, cls}
  floats: [],               // floating combat text {x,y,text,color,t}
  particles: [],
  shake: 0,
  banner: null,             // phase banner text while shown
  result: null,             // {win, stars, summary, xpLines}
  kills: 0,
  seed: 1,
  rngState: 1,
  shot: null,               // screenshot setup name, when ?shot= is present
};

// ---- deterministic RNG (mulberry32) so battles and skirmishes replay cleanly ----
export function seedRng(seed) { G.rngState = (seed >>> 0) || 1; }
export function rand() {
  G.rngState = (G.rngState + 0x6D2B79F5) >>> 0;
  let t = G.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function randInt(n) { return Math.floor(rand() * n); }

// ---- campaign progress (localStorage, guarded: the game must run without it) ----
const SAVE_KEY = 'bannerfall-vale-v1';
export const progress = { unlocked: 1, stars: [0, 0, 0], xp: {}, muted: false };
export function loadProgress() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) Object.assign(progress, JSON.parse(raw));
  } catch { /* storage unavailable: play session-only */ }
}
export function saveProgress() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch { /* ignore */ }
}
export function heroLevel(cls) { return 1 + Math.floor((progress.xp[cls] || 0) / 100); }

// ---- units ----
let nextId = 1;
export function makeUnit(cls, side, x, y, scale = 0) {
  const c = CLASSES[cls];
  const level = side === 'player' ? heroLevel(cls) : 1 + scale;
  const bonus = side === 'player' ? (level - 1) : scale;
  const maxHp = c.hp + bonus * 3;
  return {
    id: nextId++, cls, side, x, y,
    name: side === 'player' ? c.hero : c.name,
    level, maxHp, hp: maxHp,
    atk: c.atk + bonus, def: c.def + Math.floor(bonus / 2), skl: c.skl + bonus,
    move: c.move, range: c.range,
    acted: false, moved: false, alive: true,
    cd: 0, status: {},          // status: {burn: turnsLeft, poison, slow, shield}
    px: x, py: y,               // pixel-space position in tile units, for animation
    lunge: 0, flash: 0, bobSeed: rand() * Math.PI * 2,
  };
}

export function unitAt(x, y) {
  return G.units.find(u => u.alive && u.x === x && u.y === y) || null;
}
export function unitById(id) { return G.units.find(u => u.id === id) || null; }
export function living(side) { return G.units.filter(u => u.alive && u.side === side); }
export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '^';
  return G.grid[y][x];
}

export function addLog(text, cls = '') {
  G.log.push({ text, cls });
  if (G.log.length > 80) G.log.splice(0, G.log.length - 80);
}
export function addFloat(x, y, text, color = '#fff3da', big = false) {
  G.floats.push({ x, y, text, color, big, t: 0 });
}
export function burst(x, y, color, n = 14, speed = 2.2) {
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, v = (0.4 + rand() * 0.6) * speed;
    G.particles.push({ x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.8,
      t: 0, life: 0.45 + rand() * 0.4, color, size: 2 + rand() * 3.5 });
  }
}

// ---- battle setup ----
export function startBattle(mapIndex, seed = 20261213) {
  const map = MAPS[mapIndex];
  G.mapIndex = mapIndex; G.skirmishSeed = 0;
  setupBattle(map, seed);
}
export function startSkirmish(seed) {
  G.skirmishSeed = seed;
  setupBattle(generateSkirmish(seed), seed);
}
function setupBattle(map, seed) {
  nextId = 1;
  seedRng(seed);
  G.map = map;
  G.grid = map.rows.map(r => r.split(''));
  G.units = [
    ...map.heroes.map(([cls, x, y]) => makeUnit(cls, 'player', x, y)),
    ...map.enemies.map(([cls, x, y]) => makeUnit(cls, 'enemy', x, y, map.scale || 0)),
  ];
  G.turn = 1; G.phase = 'player'; G.busy = false; G.screen = 'battle';
  G.selected = null; G.mode = 'idle'; G.undo = null; G.result = null;
  G.log = []; G.floats = []; G.particles = []; G.kills = 0; G.banner = null;
  G.moveRange = new Map(); G.threatRange = new Set();
  const knight = G.units[0];
  G.cursor = { x: knight.x, y: knight.y };
  addLog(`⚑ <b>${map.title}</b> — ${map.brief}`, 'phase');
  addLog('Your move, commander. Select a blue banner.');
}

// A seeded skirmish map: river down the middle with one bridge, scattered
// forest/hill/crag, heroes west, a scaled warband east. Always solvable:
// spawn columns stay clear and the bridge row is forced open.
export function generateSkirmish(seed) {
  seedRng(seed * 7919 + 13);
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill('.'));
  const riverCol = 5 + randInt(2);
  const bridgeRow = 2 + randInt(5);
  for (let y = 0; y < ROWS; y++) grid[y][riverCol] = y === bridgeRow ? '=' : 'r';
  const scatter = (ch, n) => {
    for (let i = 0; i < n; i++) {
      const x = 2 + randInt(COLS - 4), y = randInt(ROWS);
      if (grid[y][x] === '.') grid[y][x] = ch;
    }
  };
  scatter('f', 11); scatter('h', 5); scatter('^', 4); scatter('v', 1); scatter('F', 1);
  for (let y = 0; y < ROWS; y++) { grid[y][0] = '.'; grid[y][1] = grid[y][1] === '^' ? '.' : grid[y][1]; }
  const heroes = HERO_ORDER.map((cls, i) => [cls, i % 2, 2 + i]);
  const warband = ['raider', 'raider', 'crossbow', 'hexer', 'brute', 'raider', 'crossbow'];
  const spots = [];
  for (let y = 0; y < ROWS && spots.length < warband.length; y++)
    for (let x = COLS - 1; x >= COLS - 3 && spots.length < warband.length; x--)
      if (grid[y][x] !== '^' && grid[y][x] !== 'r') spots.push([x, y]);
  const enemies = warband.map((cls, i) => [cls, spots[i][0], spots[i][1]]);
  return {
    id: 'skirmish', title: `Skirmish #${seed}`, objective: 'rout', par: 7, scale: 1,
    brief: 'A seeded warband holds the far bank. Rout them all.',
    rows: grid.map(r => r.join('')), heroes, enemies,
  };
}

export function objectiveText() {
  const left = living('enemy').length;
  if (!G.map) return '';
  if (G.map.objective === 'seize') return `Seize the fort (end a turn on it) or rout the garrison — ${left} foes remain.`;
  if (G.map.objective === 'boss') return `Fell Warlord Varg. His guard (${left - 1} others) need not all fall.`;
  return `Rout every foe — ${left} remain${left === 1 ? 's' : ''}.`;
}
