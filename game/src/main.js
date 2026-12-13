// Bannerfall Vale — game flow: selection, movement, combat resolution,
// abilities, phase changes, enemy turns, victory/defeat, campaign progress.

import { CLASSES, MAPS, TERRAIN } from './data.js';
import {
  G, addFloat, addLog, burst, heroLevel, living, loadProgress, progress,
  rand, saveProgress, startBattle, startSkirmish, terrainAt, unitAt, unitById,
} from './state.js';
import {
  abilityTiles, applyDamage, attackTilesFrom, canAttack, dist, forecast,
  key, movementRange, rollStrike,
} from './rules.js';
import { planEnemyMove } from './ai.js';
import { drawBoard } from './render.js';
import { buildCampaignList, buildRoster, initUI, refreshUI, setHint, showBanner, showEnd, showOverlay, toast } from './ui.js';
import { attachInput, fitStage } from './input.js';
import { sfx } from './audio.js';
import { setupShot } from './shots.js';

G.projectiles = [];
G.targetTiles = [];
G.hoverThreat = new Set();

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

// ---------------------------------------------------------------- selection
export function selectUnit(unit, silent = false) {
  G.selected = unit.id;
  G.cursor = { x: unit.x, y: unit.y };
  G.targetTiles = [];
  if (unit.side === 'player' && !unit.acted && G.phase === 'player') {
    G.mode = unit.moved ? 'moved' : 'idle';
    G.moveRange = unit.moved
      ? new Map([[key(unit.x, unit.y), { cost: 0, path: [{ x: unit.x, y: unit.y }] }]])
      : movementRange(unit);
    G.threatRange = new Set();
    for (const [k] of G.moveRange) {
      const [x, y] = k.split(',').map(Number);
      for (const tile of attackTilesFrom(unit, x, y)) G.threatRange.add(key(tile.x, tile.y));
    }
    if (!silent) {
      sfx.select();
      setHint(unit.moved
        ? `${unit.name} has moved — attack, use ${CLASSES[unit.cls].ability.name}, Wait, or Undo.`
        : `${unit.name}: blue tiles are movement, red is ${CLASSES[unit.cls].weapon} reach. Hover a foe for the forecast.`);
    }
  } else {
    G.mode = 'idle';
    G.moveRange = new Map();
    G.threatRange = new Set();
  }
  refreshUI();
}

function deselect() {
  G.selected = null; G.mode = 'idle'; G.targetTiles = [];
  G.moveRange = new Map(); G.threatRange = new Set();
  refreshUI();
}

function selectedUnit() { return G.selected ? unitById(G.selected) : null; }

// ---------------------------------------------------------------- animation
async function animateMove(unit, path) {
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.px = from.x + (to.x - from.x) * s / steps;
      unit.py = from.y + (to.y - from.y) * s / steps;
      await sleep(16);
    }
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.px = unit.x; unit.py = unit.y;
}

async function animateProjectile(attacker, target, kind, color) {
  const p = { x: attacker.x, y: attacker.y, tx: target.x, ty: target.y, t: 0, kind, color, arc: kind === 'arrow' ? 34 : 52 };
  G.projectiles.push(p);
  for (let s = 0; s <= 12; s++) { p.t = s / 12; await sleep(16); }
  G.projectiles = G.projectiles.filter(q => q !== p);
}

async function animateStrikeVisual(attacker, target) {
  if (attacker.range[1] > 1 && dist(attacker.x, attacker.y, target.x, target.y) > 1) {
    if (attacker.cls === 'scout' || attacker.cls === 'crossbow') sfx.bow(); else sfx.fire();
    const color = attacker.cls === 'mage' ? '#ff9a3c' : attacker.cls === 'hexer' ? '#b478f0' : '#bff2ee';
    await animateProjectile(attacker, target, attacker.range[1] >= 3 ? 'arrow' : 'orb', color);
  } else {
    sfx.swing();
    attacker.lungeTarget = { x: target.x, y: target.y };
    for (let s = 0; s <= 10; s++) { attacker.lunge = s / 10; await sleep(16); }
    attacker.lunge = 0;
  }
}

// ---------------------------------------------------------------- combat
function onUnitDeath(unit, killer) {
  burst(unit.x, unit.y, CLASSES[unit.cls].color, 22, 3);
  addFloat(unit.x, unit.y, 'FALLEN', '#ffb59d', true);
  sfx.death();
  G.shake = Math.max(G.shake, 0.7);
  if (unit.side === 'enemy') {
    G.kills++;
    if (killer && killer.side === 'player') killer.xpEarned = (killer.xpEarned || 0) + 30;
    addLog(`<b>${unit.name}</b> falls${killer ? ` to ${killer.name}` : ''}!`, 'good');
  } else {
    addLog(`<b>${unit.name}</b> has fallen!`, 'bad');
    toast(`${unit.name} has fallen!`);
  }
}

// One strike, with visuals, log line and class side-effects. No counter.
async function strikeOnce(attacker, defender, { scale = 1, label = '' } = {}) {
  await animateStrikeVisual(attacker, defender);
  const result = rollStrike(attacker, defender, attacker.x, attacker.y, scale);
  if (!result.hit) {
    addFloat(defender.x, defender.y, 'MISS', '#c9d6e8');
    addLog(`<b>${attacker.name}</b>${label} misses <b>${defender.name}</b> — ${result.why}.`);
    sfx.miss();
    await sleep(260);
    return result;
  }
  const died = applyDamage(defender, result.dmg);
  addFloat(defender.x, defender.y, result.crit ? `CRIT ${result.dmg}!` : `−${result.dmg}`,
    result.crit ? '#ffd24c' : defender.side === 'player' ? '#ff9a7a' : '#fff3da', result.crit);
  burst(defender.x, defender.y, result.crit ? '#ffd24c' : '#e86a57', result.crit ? 20 : 12);
  if (result.crit) { sfx.crit(); G.shake = Math.max(G.shake, 0.55); } else sfx.hit();
  addLog(`<b>${attacker.name}</b>${label} hits <b>${defender.name}</b> for <b>${result.dmg}</b>${result.crit ? ' — critical!' : ''}${result.forecast.flank ? ' (flanking)' : ''}.`,
    defender.side === 'enemy' ? 'good' : 'bad');
  if (!died) {
    if (attacker.cls === 'hexer') { defender.status.poison = 2; addFloat(defender.x, defender.y, '☠ poisoned', '#b478f0'); }
    if (attacker.cls === 'mage' && result.crit) { defender.status.burn = 2; addFloat(defender.x, defender.y, '🔥 burning', '#ff9a3c'); }
  }
  refreshUI();
  await sleep(340);
  if (died) { onUnitDeath(defender, attacker); refreshUI(); await sleep(300); }
  return result;
}

// Full attack action: strike, then counter-attack if the defender can reply.
async function resolveAttack(attacker, defender) {
  await strikeOnce(attacker, defender);
  if (defender.alive && attacker.alive && canAttack(defender, attacker)) {
    addLog(`<b>${defender.name}</b> counter-attacks!`);
    await sleep(200);
    await strikeOnce(defender, attacker, { label: ' (counter)' });
  }
}

async function resolveAbility(unit, tile) {
  const ability = CLASSES[unit.cls].ability;
  const target = unitAt(tile.x, tile.y);
  unit.cd = ability.cd;
  if (ability.id === 'shieldwall') {
    sfx.shield();
    const allies = living('player').filter(u => dist(u.x, u.y, unit.x, unit.y) <= 1);
    for (const ally of allies) { ally.status.shield = 2; addFloat(ally.x, ally.y, '🛡 Shield', '#bfe0ff'); burst(ally.x, ally.y, '#57a7e8', 8, 1.4); }
    addLog(`<b>${unit.name}</b> raises the <b>Shieldwall</b> — ${allies.map(a => a.name).join(', ')} gain +4 defence.`, 'good');
    await sleep(450);
  } else if (ability.id === 'volley' && target) {
    sfx.bow();
    const victims = living('enemy').filter(u => dist(u.x, u.y, target.x, target.y) <= 1);
    addLog(`<b>${unit.name}</b> looses a <b>Pinning Volley</b> on ${target.name}'s position!`, 'good');
    for (const victim of victims) {
      await animateProjectile(unit, victim, 'arrow', '#8fd06a');
      const died = applyDamage(victim, Math.max(1, Math.round(forecast(unit, victim).dmg * 0.7)));
      victim.status.slow = 1;
      addFloat(victim.x, victim.y, '🐌 pinned', '#cdeeb4');
      burst(victim.x, victim.y, '#8fd06a', 10);
      sfx.hit();
      if (died) onUnitDeath(victim, unit);
    }
    refreshUI(); await sleep(400);
  } else if (ability.id === 'emberfall') {
    sfx.fire();
    addLog(`<b>${unit.name}</b> calls <b>Emberfall</b>!`, 'good');
    await animateProjectile(unit, tile, 'orb', '#ff9a3c');
    G.shake = Math.max(G.shake, 0.8);
    const victims = living('enemy').filter(u => dist(u.x, u.y, tile.x, tile.y) <= 1);
    for (let i = 0; i < 26; i++) burst(tile.x + (rand() - 0.5), tile.y + (rand() - 0.5), i % 2 ? '#ff9a3c' : '#ffd24c', 3, 2.6);
    for (const victim of victims) {
      const dmg = Math.max(1, unit.atk - 3 - victim.def);
      const died = applyDamage(victim, dmg);
      victim.status.burn = 2;
      addFloat(victim.x, victim.y, `−${dmg} 🔥`, '#ff9a3c', true);
      addLog(`Emberfall scorches <b>${victim.name}</b> for <b>${dmg}</b> and sets them burning.`, 'good');
      if (died) onUnitDeath(victim, unit);
    }
    if (!victims.length) addLog('The embers fall on empty ground.');
    refreshUI(); await sleep(500);
  } else if (ability.id === 'mend' && target) {
    sfx.heal();
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed;
    delete target.status.burn; delete target.status.poison;
    addFloat(target.x, target.y, `+${healed} ✚`, '#8ff0c8', true);
    burst(target.x, target.y, '#6ad6d0', 16, 1.6);
    addLog(`<b>${unit.name}</b> mends <b>${target.name}</b> for <b>${healed}</b> and cleanses their wounds.`, 'good');
    refreshUI(); await sleep(450);
  } else if (ability.id === 'flurry' && target) {
    addLog(`<b>${unit.name}</b> unleashes a <b>Thorn Flurry</b> on ${target.name}!`, 'good');
    await strikeOnce(unit, target, { scale: 0.75, label: ' (flurry 1)' });
    if (target.alive) await strikeOnce(unit, target, { scale: 0.75, label: ' (flurry 2)' });
    if (target.alive && unit.alive && canAttack(target, unit)) {
      addLog(`<b>${target.name}</b> counter-attacks!`);
      await strikeOnce(target, unit, { label: ' (counter)' });
    }
  }
}

function finishActivation(unit) {
  unit.acted = true;
  unit.moved = true;
  G.undo = null;
  G.targetTiles = [];
  if (checkBattleEnd()) return;
  // Auto-advance to the next ready banner: keeps the turn flowing.
  const next = living('player').find(u => !u.acted);
  if (next) selectUnit(next, true);
  else { deselect(); setHint('Every banner has acted — press End Turn (E) when ready.'); toast('All banners have acted — End Turn when ready'); }
  refreshUI();
}

// ---------------------------------------------------------------- player actions
async function playerMove(unit, tile) {
  const cell = G.moveRange.get(key(tile.x, tile.y));
  if (!cell || cell.path.length < 2) return;
  G.busy = true; refreshUI();
  G.undo = { unitId: unit.id, x: unit.x, y: unit.y };
  await animateMove(unit, cell.path);
  unit.moved = true;
  G.busy = false;
  selectUnit(unit, true);
  const foes = living('enemy').filter(e => canAttack(unit, e));
  setHint(foes.length
    ? `${unit.name} can strike ${foes.map(f => f.name).join(', ')} — hover for the forecast, click to attack. Or Wait / Undo.`
    : `${unit.name} moved. No foe in reach — Wait to hold, or Undo the move.`);
  refreshUI();
}

async function playerAttack(unit, target) {
  G.busy = true; G.targetTiles = []; refreshUI();
  await resolveAttack(unit, target);
  G.busy = false;
  finishActivation(unit);
}

async function playerAbility(unit, tile) {
  G.busy = true; G.targetTiles = []; refreshUI();
  await resolveAbility(unit, tile);
  G.busy = false;
  finishActivation(unit);
}

function onAction(action) {
  const unit = selectedUnit();
  if (G.busy || G.phase !== 'player' || G.screen !== 'battle') return;
  if (action === 'attack' && unit && !unit.acted) {
    const targets = living('enemy').filter(e => canAttack(unit, e));
    if (!targets.length) { sfx.deny(); toast('No foe in weapon reach — move closer first'); return; }
    G.mode = 'attack';
    G.targetTiles = targets.map(e => ({ x: e.x, y: e.y }));
    setHint(`Choose a target for ${unit.name}'s ${CLASSES[unit.cls].weapon}. Hover shows the forecast; Esc cancels.`);
    refreshUI();
  } else if (action === 'ability' && unit && !unit.acted) {
    const ability = CLASSES[unit.cls].ability;
    if (unit.cd > 0) { sfx.deny(); toast(`${ability.name} is ready in ${unit.cd} turn(s)`); return; }
    if (ability.mode === 'self') { playerAbility(unit, { x: unit.x, y: unit.y }); return; }
    G.mode = 'ability';
    G.targetTiles = abilityTiles(unit);
    if (!G.targetTiles.length) { sfx.deny(); toast('No valid target for ' + ability.name); G.mode = unit.moved ? 'moved' : 'idle'; return; }
    setHint(`${ability.name}: ${ability.text} Click a gold tile; Esc cancels.`);
    refreshUI();
  } else if (action === 'wait' && unit && !unit.acted) {
    const terrain = TERRAIN[terrainAt(unit.x, unit.y)];
    addLog(`<b>${unit.name}</b> waits on the ${terrain.name.toLowerCase()}.`);
    sfx.select();
    finishActivation(unit);
  } else if (action === 'undo' && unit && G.undo && G.undo.unitId === unit.id && !unit.acted) {
    unit.x = G.undo.x; unit.y = G.undo.y; unit.px = unit.x; unit.py = unit.y;
    unit.moved = false; G.undo = null;
    addLog(`<b>${unit.name}</b> steps back — move undone.`);
    selectUnit(unit, true);
  }
}

function onTile(x, y) {
  if (G.screen !== 'battle' || G.busy || G.phase !== 'player') return;
  G.cursor = { x, y };
  const clicked = unitAt(x, y);
  const unit = selectedUnit();

  if (G.mode === 'attack' && unit) {
    if (clicked && clicked.side === 'enemy' && canAttack(unit, clicked)) { playerAttack(unit, clicked); return; }
    G.mode = unit.moved ? 'moved' : 'idle'; G.targetTiles = []; refreshUI(); return;
  }
  if (G.mode === 'ability' && unit) {
    if (G.targetTiles.some(t => t.x === x && t.y === y)) { playerAbility(unit, { x, y }); return; }
    G.mode = unit.moved ? 'moved' : 'idle'; G.targetTiles = []; refreshUI(); return;
  }
  if (clicked && clicked.side === 'player' && !clicked.acted) { selectUnit(clicked); return; }
  if (unit && !unit.acted) {
    if (clicked && clicked.side === 'enemy' && canAttack(unit, clicked)) { playerAttack(unit, clicked); return; }
    if (!unit.moved && G.moveRange.has(key(x, y)) && !(x === unit.x && y === unit.y)) { playerMove(unit, { x, y }); return; }
    if (x === unit.x && y === unit.y) { onAction('wait'); return; }
  }
  if (clicked && clicked.side === 'enemy') {
    // Inspect a foe: show its danger zone.
    selectUnit(clicked, true);
    const range = movementRange(clicked);
    G.hoverThreat = new Set();
    for (const [k] of range) {
      const [tx, ty] = k.split(',').map(Number);
      for (const tile of attackTilesFrom(clicked, tx, ty)) G.hoverThreat.add(key(tile.x, tile.y));
    }
    setHint(`${clicked.name}: orange tiles are where it can strike next turn. Click a blue banner to take command.`);
    refreshUI();
    return;
  }
  deselect();
  setHint('Select a blue banner — blue tiles are movement, red tiles are weapon reach.');
}

function onHover(x, y) {
  G.hover = x === null ? null : { x, y };
  if (x !== null && G.phase === 'player' && !G.busy) refreshUI();
}

// ---------------------------------------------------------------- phases
function tickStatuses(side) {
  for (const unit of living(side)) {
    const terrain = TERRAIN[terrainAt(unit.x, unit.y)];
    if (terrain.burns) {
      const died = applyDamage(unit, terrain.burns);
      addFloat(unit.x, unit.y, `−${terrain.burns} 🔥`, '#ff9a3c');
      addLog(`<b>${unit.name}</b> stands in the emberbed and takes ${terrain.burns} damage.`, unit.side === 'player' ? 'bad' : 'good');
      if (died) onUnitDeath(unit, null);
      if (!unit.alive) continue;
    }
    for (const status of ['burn', 'poison']) {
      if (unit.status[status] > 0) {
        unit.status[status]--;
        const died = applyDamage(unit, 3);
        addFloat(unit.x, unit.y, status === 'burn' ? '−3 🔥' : '−3 ☠', status === 'burn' ? '#ff9a3c' : '#b478f0');
        addLog(`<b>${unit.name}</b> suffers 3 ${status} damage.`, unit.side === 'player' ? 'bad' : 'good');
        if (unit.status[status] <= 0) delete unit.status[status];
        if (died) { onUnitDeath(unit, null); break; }
      }
    }
    if (!unit.alive) continue;
    if (terrain.heals && unit.hp < unit.maxHp) {
      const healed = Math.min(terrain.heals, unit.maxHp - unit.hp);
      unit.hp += healed;
      addFloat(unit.x, unit.y, `+${healed}`, '#8ff0c8');
      addLog(`<b>${unit.name}</b> recovers ${healed} HP at the ${terrain.name.toLowerCase()}.`);
    }
    for (const status of ['slow', 'shield']) {
      if (unit.status[status] > 0 && --unit.status[status] <= 0) delete unit.status[status];
    }
  }
}

async function endTurn() {
  if (G.phase !== 'player' || G.busy || G.screen !== 'battle') return;
  if (checkBattleEnd()) return;
  G.phase = 'enemy'; G.busy = true;
  deselect();
  addLog(`— Enemy phase, turn ${G.turn} —`, 'phase');
  sfx.horn(true);
  refreshUI();
  await showBanner('ENEMY PHASE', 'Hold the line, banners…', true);
  tickStatuses('enemy');
  refreshUI();
  if (checkBattleEnd()) { G.busy = false; return; }
  await sleep(350);

  for (const foe of living('enemy')) {
    if (!foe.alive || G.phase === 'over') continue;
    foe.acted = false;
    const plan = planEnemyMove(foe);
    G.cursor = { x: foe.x, y: foe.y };
    selectUnit(foe, true);
    await sleep(220);
    if (plan.path.length > 1) await animateMove(foe, plan.path);
    foe.moved = true;
    refreshUI();
    const target = plan.targetId ? unitById(plan.targetId) : null;
    if (target && target.alive && canAttack(foe, target)) {
      await resolveAttack(foe, target);
    } else {
      addLog(`<b>${foe.name}</b> advances${TERRAIN[terrainAt(foe.x, foe.y)].def ? ` into the ${TERRAIN[terrainAt(foe.x, foe.y)].name.toLowerCase()}` : ''}.`);
    }
    foe.acted = true;
    refreshUI();
    if (checkBattleEnd()) { G.busy = false; return; }
    await sleep(240);
  }

  G.turn++;
  G.phase = 'player'; G.busy = false;
  for (const hero of living('player')) {
    hero.acted = false; hero.moved = false;
    if (hero.cd > 0) hero.cd--;
  }
  for (const foe of living('enemy')) foe.acted = false;
  addLog(`— Your phase, turn ${G.turn} —`, 'phase');
  sfx.horn(false);
  tickStatuses('player');
  refreshUI();
  if (checkBattleEnd()) return;
  await showBanner(`TURN ${G.turn}`, 'Your move, commander');
  const first = living('player').find(u => !u.acted);
  if (first) selectUnit(first, true);
  refreshUI();
}

// ---------------------------------------------------------------- battle end
function checkBattleEnd() {
  if (G.phase === 'over' || !G.map) return true;
  const heroes = living('player'), foes = living('enemy');
  const sera = G.units.find(u => u.cls === 'knight');
  let win = null, summary = '';
  if (G.map.objective === 'seize' && heroes.some(u => terrainAt(u.x, u.y) === 'F')) {
    win = true; summary = 'Your banner flies over the fort. The ford is yours, and the garrison knows it.';
  } else if (G.map.objective === 'boss' && !foes.some(u => u.cls === 'warlord')) {
    win = true; summary = 'Varg falls in the hollow. His guard scatters like crows from a bell.';
  } else if (foes.length === 0) {
    win = true; summary = 'Every foe is routed. The vale breathes again.';
  } else if (!sera.alive) {
    win = false; summary = 'Sera falls and the banner with her. The vale must find another standard-bearer.';
  } else if (heroes.length === 0) {
    win = false; summary = 'No banner remains standing.';
  }
  if (win === null) return false;

  G.phase = 'over'; G.busy = false;
  const deaths = G.units.filter(u => u.side === 'player' && !u.alive).length;
  const stars = win ? 1 + (G.turn <= G.map.par ? 1 : 0) + (deaths === 0 ? 1 : 0) : 0;
  const xpLines = [];
  if (win) {
    for (const hero of G.units.filter(u => u.side === 'player')) {
      const gained = 40 + (hero.xpEarned || 0);
      const before = heroLevel(hero.cls);
      progress.xp[hero.cls] = (progress.xp[hero.cls] || 0) + gained;
      const after = heroLevel(hero.cls);
      xpLines.push(`${hero.name} +${gained} XP${after > before ? ` — <b>level ${after}!</b>` : ''}`);
    }
    if (!G.skirmishSeed) {
      progress.stars[G.mapIndex] = Math.max(progress.stars[G.mapIndex] || 0, stars);
      progress.unlocked = Math.max(progress.unlocked, Math.min(MAPS.length, G.mapIndex + 2));
    }
    saveProgress();
    buildCampaignList(i => beginBattle(i));
    sfx.victory();
  } else sfx.defeat();
  G.result = { win, stars, summary: `${summary} (${G.turn} turns, ${G.kills} foes felled${deaths ? `, ${deaths} banner${deaths > 1 ? 's' : ''} lost` : ', no banner lost'}.)`, xpLines };
  addLog(win ? '⚑ <b>Victory!</b>' : '✖ <b>Defeat.</b>', 'phase');
  refreshUI();
  setTimeout(() => { G.screen = 'end'; showEnd(G.result, G.mapIndex >= MAPS.length - 1 || !!G.skirmishSeed); }, 900);
  return true;
}

// ---------------------------------------------------------------- screens
function beginBattle(mapIndex) {
  startBattle(mapIndex, 20261213 + mapIndex * 101);
  showOverlay(null);
  setHint('Select a blue banner — blue tiles are movement, red tiles are weapon reach. If Sera falls, the battle is lost.');
  selectUnit(G.units[0], true);
  refreshUI();
}
function beginSkirmish() {
  const seed = 1000 + Math.floor(Math.random() * 9000);
  startSkirmish(seed);
  showOverlay(null);
  setHint(`Skirmish #${seed}: rout the warband. If Sera falls, the battle is lost.`);
  selectUnit(G.units[0], true);
  refreshUI();
}
function toTitle() {
  startBattle(Math.min(G.mapIndex, MAPS.length - 1), 20261213);
  G.screen = 'title';
  buildCampaignList(i => beginBattle(i));
  showOverlay('title');
  refreshUI();
}

function onCommand(command) {
  if (command === 'help') {
    const opening = document.getElementById('help-screen').classList.contains('hidden');
    showOverlay(opening ? 'help' : (G.screen === 'title' ? 'title' : null));
  } else if (command === 'mute') {
    progress.muted = !progress.muted; saveProgress();
    document.getElementById('btn-sound').textContent = progress.muted ? '♪ Muted' : '♪ Sound';
    toast(progress.muted ? 'Sound off' : 'Sound on');
  } else if (command === 'end-turn') endTurn();
  else if (command === 'undo') onAction('undo');
  else if (command === 'attack' || command === 'ability' || command === 'wait') onAction(command);
  else if (command === 'next-unit') {
    const ready = living('player').filter(u => !u.acted);
    if (!ready.length) { toast('Every banner has acted'); return; }
    const current = selectedUnit();
    const idx = current ? ready.findIndex(u => u.id === current.id) : -1;
    selectUnit(ready[(idx + 1) % ready.length]);
  } else if (command === 'cancel') {
    const unit = selectedUnit();
    if (G.mode === 'attack' || G.mode === 'ability') {
      G.mode = unit && unit.moved ? 'moved' : 'idle'; G.targetTiles = []; refreshUI();
    } else if (!document.getElementById('help-screen').classList.contains('hidden')) {
      showOverlay(G.screen === 'title' ? 'title' : null);
    } else deselect();
  }
}

// ---------------------------------------------------------------- boot & loop
loadProgress();
initUI({ onAction });
buildRoster();
buildCampaignList(i => beginBattle(i));
document.getElementById('btn-sound').textContent = progress.muted ? '♪ Muted' : '♪ Sound';
document.getElementById('btn-continue').addEventListener('click', () => beginBattle(Math.min(progress.unlocked - 1, MAPS.length - 1)));
document.getElementById('btn-skirmish').addEventListener('click', beginSkirmish);
document.getElementById('btn-how').addEventListener('click', () => showOverlay('help'));
document.getElementById('btn-help').addEventListener('click', () => onCommand('help'));
document.getElementById('btn-help-close').addEventListener('click', () => showOverlay(G.screen === 'title' ? 'title' : null));
document.getElementById('btn-sound').addEventListener('click', () => onCommand('mute'));
document.getElementById('btn-menu').addEventListener('click', toTitle);
document.getElementById('btn-end-turn').addEventListener('click', endTurn);
document.getElementById('btn-next').addEventListener('click', () => {
  if (G.result && G.result.win && !G.skirmishSeed && G.mapIndex < MAPS.length - 1) beginBattle(G.mapIndex + 1);
  else if (G.result && G.result.win) beginSkirmish();
  else if (G.skirmishSeed) beginSkirmish();
  else beginBattle(G.mapIndex);
});
document.getElementById('btn-replay').addEventListener('click', () => G.skirmishSeed ? beginSkirmish() : beginBattle(G.mapIndex));
document.getElementById('btn-end-menu').addEventListener('click', toTitle);
attachInput(canvas, { onTile, onHover, onCommand });
fitStage();

startBattle(0, 20261213);
G.screen = 'title';
showOverlay('title');
refreshUI();

const shot = new URLSearchParams(location.search).get('shot');
if (shot) setupShot(shot, { selectUnit, refreshUI, showOverlay, setHint });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const f of G.floats) f.t += dt;
  G.floats = G.floats.filter(f => f.t < 1.05);
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const u of G.units) u.flash = Math.max(0, u.flash - dt * 3.2);
  G.shake = Math.max(0, G.shake - dt * 2.4);
  drawBoard(ctx, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
