// Bannerfall Vale — tactics rules: movement ranges, line of sight,
// combat forecasts (the numbers the player sees before committing), damage.

import { CLASSES, TERRAIN, COLS, ROWS } from './data.js';
import { G, terrainAt, unitAt, rand } from './state.js';

export const key = (x, y) => `${x},${y}`;
export const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const isRanged = (unit) => unit.range[1] > 1;

export function effectiveMove(unit) {
  return Math.max(1, unit.move - (unit.status.slow ? 2 : 0));
}

// Dijkstra over terrain costs. Enemies block passage; allies may be passed
// through but not stopped on. Returns Map "x,y" -> {cost, path} for every
// tile the unit can end its move on (including its start tile, cost 0).
export function movementRange(unit) {
  const budget = effectiveMove(unit);
  const best = new Map([[key(unit.x, unit.y), { cost: 0, path: [{ x: unit.x, y: unit.y }] }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curBest = best.get(key(cur.x, cur.y));
    if (!curBest || cur.cost > curBest.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const terrain = TERRAIN[terrainAt(x, y)];
      if (terrain.cost >= 99) continue;
      const occupant = unitAt(x, y);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass enemies
      const cost = cur.cost + terrain.cost;
      if (cost > budget) continue;
      const prev = best.get(key(x, y));
      if (!prev || cost < prev.cost) {
        best.set(key(x, y), { cost, path: [...curBest.path, { x, y }] });
        frontier.push({ x, y, cost });
      }
    }
  }
  // Cannot end on an ally's tile.
  for (const [k] of [...best]) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(x, y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Weapon reach from a tile. Standing on a hill extends ranged weapons by 1.
// Crags block ranged line of sight (melee always connects).
export function attackTilesFrom(unit, x, y) {
  const [minR, maxR0] = unit.range;
  const maxR = maxR0 + (isRanged(unit) && terrainAt(x, y) === 'h' ? 1 : 0);
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = dist(x, y, tx, ty);
    if (d >= minR && d <= maxR && hasLineOfSight(x, y, tx, ty, d)) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

export function hasLineOfSight(x0, y0, x1, y1, d = dist(x0, y0, x1, y1)) {
  if (d <= 1) return true;
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / steps);
    const y = Math.round(y0 + (y1 - y0) * i / steps);
    if ((x !== x0 || y !== y0) && (x !== x1 || y !== y1) && TERRAIN[terrainAt(x, y)].blocks) return false;
  }
  return true;
}

export function canAttack(unit, target, fromX = unit.x, fromY = unit.y) {
  if (!target.alive || target.side === unit.side) return false;
  const d = dist(fromX, fromY, target.x, target.y);
  const maxR = unit.range[1] + (isRanged(unit) && terrainAt(fromX, fromY) === 'h' ? 1 : 0);
  return d >= unit.range[0] && d <= maxR && hasLineOfSight(fromX, fromY, target.x, target.y, d);
}

// Flanking: another ally of the attacker stands beside the defender.
export function isFlanked(attacker, defender) {
  return G.units.some(u => u.alive && u.side === attacker.side && u.id !== attacker.id
    && dist(u.x, u.y, defender.x, defender.y) === 1);
}

function strikeNumbers(attacker, defender, fromX, fromY) {
  const atkTerrain = TERRAIN[terrainAt(fromX, fromY)];
  const defTerrain = TERRAIN[terrainAt(defender.x, defender.y)];
  const flank = isFlanked(attacker, defender);
  const flankHit = flank ? (attacker.cls === 'skirmisher' ? 25 : 15) : 0;
  const flankDmg = flank ? (attacker.cls === 'skirmisher' ? 4 : 2) : 0;
  const highGround = isRanged(attacker) && terrainAt(fromX, fromY) === 'h';
  const shield = defender.status.shield ? 4 : 0;
  const hit = Math.max(5, Math.min(98,
    78 + (attacker.skl - defender.skl) * 3 + flankHit - defTerrain.eva));
  const dmg = Math.max(1, attacker.atk + flankDmg + (highGround ? 1 : 0)
    - defender.def - defTerrain.def - shield);
  const crit = Math.max(0, Math.min(40, 5 + (attacker.skl - defender.skl) * 2 + (flank ? 10 : 0)));
  const notes = [];
  if (flank) notes.push(`flanking +${flankHit} hit, +${flankDmg} dmg`);
  if (highGround) notes.push('high ground +1 range & dmg');
  if (defTerrain.eva > 0) notes.push(`${defTerrain.name.toLowerCase()} cover −${defTerrain.eva} hit`);
  if (defTerrain.eva < 0) notes.push(`${defTerrain.name.toLowerCase()} exposure +${-defTerrain.eva} hit`);
  if (defTerrain.def > 0) notes.push(`${defTerrain.name.toLowerCase()} +${defTerrain.def} defence`);
  if (shield) notes.push('shielded +4 defence');
  return { hit, dmg, crit, flank, notes, atkTerrain, defTerrain };
}

// Full forecast for attacker striking defender from (fromX, fromY),
// including the counter-attack if the defender survives and can reach back.
export function forecast(attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const strike = strikeNumbers(attacker, defender, fromX, fromY);
  let counter = null;
  // Counter is aimed at the attacker's (possibly hypothetical) tile: check
  // reach and build the numbers with the attacker treated as standing there.
  const saved = { x: attacker.x, y: attacker.y };
  attacker.x = fromX; attacker.y = fromY;
  if (defender.hp > strike.dmg && canAttack(defender, attacker)) {
    counter = strikeNumbers(defender, attacker, defender.x, defender.y);
  }
  attacker.x = saved.x; attacker.y = saved.y;
  return { ...strike, counter, lethal: strike.dmg >= defender.hp };
}

// Roll one strike. Returns {hit, crit, dmg, why} — why explains a miss in
// plain words, naming the terrain that saved the defender.
export function rollStrike(attacker, defender, fromX = attacker.x, fromY = attacker.y, dmgScale = 1) {
  const f = strikeNumbers(attacker, defender, fromX, fromY);
  const roll = rand() * 100;
  if (roll >= f.hit) {
    const cover = TERRAIN[terrainAt(defender.x, defender.y)];
    const why = cover.eva >= 15 ? `the ${cover.name.toLowerCase()} cover turned the blow`
      : defender.skl > attacker.skl + 2 ? `${defender.name} read the strike and slipped aside`
      : 'the blow went wide';
    return { hit: false, crit: false, dmg: 0, why, forecast: f };
  }
  const crit = rand() * 100 < f.crit;
  const dmg = Math.max(1, Math.round(f.dmg * dmgScale * (crit ? 1.5 : 1)));
  return { hit: true, crit, dmg, why: crit ? 'a critical strike!' : '', forecast: f };
}

export function applyDamage(unit, dmg) {
  unit.hp = Math.max(0, unit.hp - dmg);
  unit.flash = 1;
  if (unit.hp <= 0) unit.alive = false;
  return !unit.alive;
}

// Tiles an ability may target from the unit's current position.
export function abilityTiles(unit) {
  const ability = CLASSES[unit.cls].ability;
  const tiles = [];
  if (ability.mode === 'self') return [{ x: unit.x, y: unit.y }];
  const reach = ability.id === 'emberfall' ? [1, 3] : ability.id === 'mend' ? [0, 2] : unit.range;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = dist(unit.x, unit.y, x, y);
    if (d < reach[0] || d > reach[1]) continue;
    const target = unitAt(x, y);
    if (ability.mode === 'enemy' && (!target || target.side === unit.side)) continue;
    if (ability.mode === 'ally' && (!target || target.side !== unit.side)) continue;
    if (ability.mode === 'tile' && TERRAIN[terrainAt(x, y)].blocks) continue;
    if (d > 1 && !hasLineOfSight(unit.x, unit.y, x, y, d)) continue;
    tiles.push({ x, y });
  }
  return tiles;
}
