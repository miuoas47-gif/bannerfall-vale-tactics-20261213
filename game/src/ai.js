// Bannerfall Vale — enemy AI. Each foe scores every tile it can reach and
// every banner it could strike from there: expected damage, kill bonus,
// target value (clerics and mages first), counter-attack risk, terrain
// safety, and — when nothing is in reach — closing distance on the heroes.

import { TERRAIN } from './data.js';
import { G, living, terrainAt } from './state.js';
import { movementRange, canAttack, forecast, dist } from './rules.js';

const TARGET_VALUE = { cleric: 26, mage: 22, scout: 16, skirmisher: 14, knight: 10 };

export function planEnemyMove(unit) {
  const heroes = living('player');
  const range = movementRange(unit);
  let best = null;

  for (const [k, cell] of range) {
    const [x, y] = k.split(',').map(Number);
    const terrain = TERRAIN[terrainAt(x, y)];
    const safety = terrain.def * 3 + terrain.eva * 0.12 - (terrain.burns ? 30 : 0);

    // Option A: strike someone from this tile.
    for (const hero of heroes) {
      if (!canAttack(unit, hero, x, y)) continue;
      const f = forecast(unit, hero, x, y);
      const expected = f.dmg * f.hit / 100 + f.dmg * 0.5 * f.crit / 100;
      let score = expected * 4 + (TARGET_VALUE[hero.cls] || 10) + safety;
      if (f.lethal) score += 90;                       // finish a banner
      else if (hero.hp <= f.dmg + 4) score += 30;      // nearly finish one
      if (f.counter) score -= f.counter.dmg * f.counter.hit / 100 * 2.2; // fear the reply
      if (unit.cls === 'hexer') score += 8;            // poison is its own reward
      if (terrainAt(x, y) === 'F' && G.map.objective === 'seize') score += 25; // hold the fort
      score -= cell.cost * 0.4;
      if (!best || score > best.score) best = { score, x, y, path: cell.path, targetId: hero.id };
    }

    // Option B: advance toward the nearest hero (ranged foes keep distance).
    const nearest = Math.min(...heroes.map(h => dist(x, y, h.x, h.y)));
    const ideal = unit.range[1] > 1 ? unit.range[1] : 1;
    let score = safety - Math.abs(nearest - ideal) * 6 - cell.cost * 0.3;
    if (nearest === 1 && unit.range[0] > 1) score -= 25; // archer caught in melee: back off
    if (terrainAt(x, y) === 'F' && G.map.objective === 'seize') score += 25;
    if (!best || score > best.score) best = { score, x, y, path: cell.path, targetId: null };
  }
  return best || { score: 0, x: unit.x, y: unit.y, path: [{ x: unit.x, y: unit.y }], targetId: null };
}
