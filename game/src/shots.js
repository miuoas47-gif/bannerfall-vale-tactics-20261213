// Bannerfall Vale — screenshot setups (?shot=cover|range|combat|roster).
// Each arranges a real, reachable battle state — same units, rules and
// overlays a player sees — so captures show the game as it actually plays.

import { G, addFloat, addLog, burst, startBattle, unitAt } from './state.js';

function place(cls, side, x, y, hp = null) {
  const target = G.units.find(u => u.cls === cls && u.side === side && !u.placed);
  target.x = x; target.y = y; target.px = x; target.py = y;
  target.placed = true;
  if (hp !== null) target.hp = hp;
  return target;
}
function clearPlaced() { for (const u of G.units) delete u.placed; }

export function setupShot(name, api) {
  G.shot = name;
  if (name === 'cover') {
    // Mid-battle at the bridge: Sera selected, movement + reach overlays up,
    // forecast previewing her strike on the brute across the river.
    startBattle(0, 4242);
    G.turn = 3;
    const sera = place('knight', 'player', 5, 4, 27);
    place('scout', 'player', 4, 2, 22);
    place('mage', 'player', 3, 5, 18);
    place('cleric', 'player', 4, 6, 24);
    place('skirmisher', 'player', 5, 2, 21);
    place('raider', 'enemy', 7, 3, 15);
    place('raider', 'enemy', 7, 5, 24);
    const brute = place('brute', 'enemy', 8, 4, 31);
    place('crossbow', 'enemy', 10, 2, 19);
    place('hexer', 'enemy', 9, 6, 14);
    place('raider', 'enemy', 10, 5, 9);
    sera.status.shield = 1;
    brute.status.burn = 1;
    clearPlaced();
    G.log = [];
    addLog('— Your phase, turn 3 —', 'phase');
    addLog('<b>Wren</b> hits <b>Raider</b> for <b>9</b> from the treeline.', 'good');
    addLog('<b>Cinder</b> calls <b>Emberfall</b> — the Brute is burning!', 'good');
    addLog('<b>Sera</b> raises the <b>Shieldwall</b> at the bridgehead.', 'good');
    addLog('Hover the Brute: the forecast already counts the move, flank and fort.');
    G.screen = 'battle';
    api.showOverlay(null);
    api.selectUnit(sera, true);
    G.hover = { x: 8, y: 4 };
    G.cursor = { x: 5, y: 4 };
    api.setHint('Sera: blue tiles are movement, red is Oathblade reach. The forecast counts flank, terrain and the counter-attack.');
    api.refreshUI();
  } else if (name === 'range') {
    // Wren on a hill: +1 range, the full red reach ring, forecast on a raider.
    startBattle(0, 777);
    G.turn = 2;
    place('knight', 'player', 3, 4, 30);
    const wren = place('scout', 'player', 1, 3, 22);
    place('mage', 'player', 2, 6, 20);
    place('cleric', 'player', 3, 6, 24);
    place('skirmisher', 'player', 4, 3, 24);
    place('raider', 'enemy', 5, 3, 17);
    place('raider', 'enemy', 7, 5, 24);
    place('brute', 'enemy', 8, 4, 40);
    place('crossbow', 'enemy', 9, 2, 19);
    place('hexer', 'enemy', 9, 6, 20);
    place('raider', 'enemy', 8, 6, 24);
    clearPlaced();
    G.log = [];
    addLog('— Your phase, turn 2 —', 'phase');
    addLog('<b>Wren</b> takes the hill: high ground adds +1 bow range and damage.', 'good');
    addLog('Red tiles are everywhere her longbow can reach after moving.');
    G.screen = 'battle';
    api.showOverlay(null);
    api.selectUnit(wren, true);
    G.hover = { x: 5, y: 3 };
    G.cursor = { x: 1, y: 3 };
    api.setHint('Wren on high ground: range 2–5. Forest cover, flanking and counters are all in the forecast.');
    api.refreshUI();
  } else if (name === 'combat') {
    // Enemy phase resolving: crit float, particles, poison, a fallen raider.
    startBattle(1, 31337);
    G.turn = 4;
    G.phase = 'enemy';
    place('knight', 'player', 6, 4, 19);
    place('scout', 'player', 4, 2, 13);
    place('mage', 'player', 5, 6, 16);
    const maris = place('cleric', 'player', 5, 5, 22);
    place('skirmisher', 'player', 7, 3, 11);
    const brute = place('brute', 'enemy', 7, 4, 22);
    place('raider', 'enemy', 8, 3, 8);
    place('crossbow', 'enemy', 9, 2, 19);
    place('hexer', 'enemy', 9, 5, 12);
    place('raider', 'enemy', 8, 6, 24);
    const fallen = place('raider', 'enemy', 7, 6, 0);
    fallen.alive = false;
    place('crossbow', 'enemy', 10, 4, 15);
    clearPlaced();
    maris.status.poison = 1;
    brute.status.burn = 2;
    G.log = [];
    addLog('— Enemy phase, turn 4 —', 'phase');
    addLog('<b>Brute</b> hits <b>Sera</b> for <b>7</b>.', 'bad');
    addLog('<b>Sera</b> (counter) hits <b>Brute</b> for <b>6</b> — flanking with Pip.', 'good');
    addLog('<b>Hexer</b> hits <b>Maris</b> for <b>5</b> — poisoned!', 'bad');
    addLog('<b>Crossbowman</b> misses <b>Wren</b> — the forest cover turned the bolt.');
    G.screen = 'battle';
    api.showOverlay(null);
    G.selected = null;
    G.cursor = { x: 7, y: 4 };
    G.hover = { x: 7, y: 4 };
    addFloat(7, 4, 'CRIT 11!', '#ffd24c', true);
    addFloat(6, 4, '−7', '#ff9a7a');
    addFloat(5, 5, '☠ poisoned', '#b478f0');
    for (const f of G.floats) f.t = 0.12;
    burst(7, 4, '#ffd24c', 18, 2.6);
    burst(6, 4, '#e86a57', 10, 2);
    const banner = document.getElementById('phase-banner');
    document.getElementById('phase-text').textContent = 'ENEMY PHASE';
    document.getElementById('phase-sub').textContent = 'The garrison strikes back — counters, poison and cover decide it';
    banner.classList.add('enemy');
    banner.classList.remove('hidden');
    api.setHint('Enemy phase: every foe plans its move — hunting clerics, fearing counters, holding the fort.');
    api.refreshUI();
  } else if (name === 'roster') {
    // Field manual over the final map: five heroes, abilities, terrain rules.
    startBattle(2, 2026);
    G.turn = 1;
    G.screen = 'battle';
    api.selectUnit(G.units[0], true);
    api.showOverlay('help');
    api.setHint('Field manual: five banners, five abilities, terrain that changes the plan.');
    api.refreshUI();
  }
}
