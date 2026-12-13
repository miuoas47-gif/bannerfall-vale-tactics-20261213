// Bannerfall Vale — DOM side panel: unit card, damage forecast, action
// buttons, battle log, turn-order strip, campaign list, roster manual.

import { CLASSES, MAPS, STATUS_INFO, TERRAIN, HERO_ORDER } from './data.js';
import { G, living, objectiveText, progress, terrainAt, unitAt, unitById } from './state.js';
import { abilityTiles, canAttack, forecast, key } from './rules.js';
import { drawFigure } from './render.js';

const $ = (id) => document.getElementById(id);
let handlers = {};

export function initUI(h) { handlers = h; }

export function setHint(text) { $('hintbar').textContent = text; }

let toastTimer = null;
export function toast(text, ms = 2400) {
  const el = $('toast');
  el.textContent = text; el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

export function showBanner(text, sub, enemy = false, ms = 1150) {
  const el = $('phase-banner');
  $('phase-text').textContent = text;
  $('phase-sub').textContent = sub;
  el.classList.toggle('enemy', enemy);
  el.classList.remove('hidden');
  return new Promise(resolve => setTimeout(() => { el.classList.add('hidden'); resolve(); }, ms));
}

export function showOverlay(name) {
  $('title-screen').classList.toggle('hidden', name !== 'title');
  $('help-screen').classList.toggle('hidden', name !== 'help');
  $('end-screen').classList.toggle('hidden', name !== 'end');
}

function portraitCanvas(cls, side, size = 104) {
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = CLASSES[cls];
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, c.dark); grad.addColorStop(1, '#17100a');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(255,240,200,0.14)';
  ctx.beginPath(); ctx.arc(size / 2, size * 0.42, size * 0.36, 0, 7); ctx.fill();
  drawFigure(ctx, cls, side, size / 2, size * 0.56, size * 0.92);
  return canvas;
}

function unitCardHTML(unit) {
  const c = CLASSES[unit.cls];
  const terrain = TERRAIN[terrainAt(unit.x, unit.y)];
  const frac = unit.hp / unit.maxHp;
  const hpCls = frac > 0.55 ? '' : frac > 0.28 ? 'hurt' : 'critical';
  const statuses = Object.keys(unit.status).filter(s => unit.status[s] > 0)
    .map(s => `<span class="chip ${STATUS_INFO[s].cls}" title="${STATUS_INFO[s].text}">${STATUS_INFO[s].label} ${unit.status[s]}</span>`).join('');
  const rangeText = unit.range[0] === unit.range[1] ? `${unit.range[0]}` : `${unit.range[0]}–${unit.range[1]}`;
  return `
    <div class="unit-head">
      <div class="unit-portrait" id="unit-portrait"></div>
      <div>
        <div class="unit-name">${unit.name} <span style="color:var(--gold);font-size:13px">Lv ${unit.level}</span></div>
        <div class="unit-class">${c.name} · ${c.weapon}${unit.side === 'enemy' ? ' · foe' : ''}</div>
        <div class="unit-class">${unit.acted && unit.side === 'player' ? '✓ has acted' : unit.moved ? 'moved — may still act' : 'ready'}</div>
      </div>
    </div>
    <div class="hpbar ${hpCls}"><i style="width:${Math.round(frac * 100)}%"></i></div>
    <div class="hp-text"><span>HP ${unit.hp} / ${unit.maxHp}</span><span>${terrain.name}: ${terrain.note}</span></div>
    <div class="stat-grid">
      <div class="stat"><b>${unit.atk}</b><span>ATTACK</span></div>
      <div class="stat"><b>${unit.def}</b><span>DEFENCE</span></div>
      <div class="stat"><b>${unit.move}</b><span>MOVE</span></div>
      <div class="stat"><b>${rangeText}</b><span>RANGE</span></div>
    </div>
    ${statuses ? `<div class="status-row">${statuses}</div>` : ''}
    ${c.ability.id !== 'none' ? `<div class="ability-line"><b>${c.ability.name}</b>${unit.cd > 0 ? ` (ready in ${unit.cd})` : ''} — ${c.ability.text}</div>` : `<div class="ability-line">${c.blurb}</div>`}`;
}

// Best forecast the selected hero could get on `enemy`, moving first if needed.
function bestForecast(hero, enemy) {
  if (canAttack(hero, enemy)) return { f: forecast(hero, enemy), moved: false };
  if (hero.moved) return null;
  let best = null;
  for (const [k] of G.moveRange) {
    const [x, y] = k.split(',').map(Number);
    if (!canAttack(hero, enemy, x, y)) continue;
    const f = forecast(hero, enemy, x, y);
    const score = f.dmg * f.hit - (f.counter ? f.counter.dmg * f.counter.hit / 10 : 0);
    if (!best || score > best.score) best = { f, moved: true, score };
  }
  return best;
}

function forecastHTML(hero, enemy, best) {
  const f = best.f;
  const counter = f.counter
    ? `<div class="fc-row"><span>Counter-attack</span><b>${f.counter.hit}% · ${f.counter.dmg} dmg</b></div>`
    : `<div class="fc-row"><span>Counter-attack</span><b>none — out of reach</b></div>`;
  return `<h3>⚔ ${hero.name} → ${enemy.name}${best.moved ? ' <small>(after moving)</small>' : ''}</h3>
    <div class="fc-row"><span>Hit chance</span><b>${f.hit}%</b></div>
    <div class="fc-row"><span>Damage</span><b>${f.dmg}${f.lethal ? ' <span class="fc-kill">— lethal!</span>' : ` (leaves ${enemy.hp - f.dmg} HP)`}</b></div>
    <div class="fc-row"><span>Critical</span><b>${f.crit}% · ${Math.round(f.dmg * 1.5)} dmg</b></div>
    ${counter}
    ${f.notes.length ? `<div class="fc-note">${f.notes.join(' · ')}</div>` : ''}`;
}

export function refreshUI() {
  if (!G.map) return;
  $('mission-line').textContent = `${G.map.title} · ${G.map.objective === 'rout' ? 'Rout the foe' : G.map.objective === 'seize' ? 'Seize the fort' : 'Fell the warlord'}`;
  $('objective-text').textContent = objectiveText();
  $('turn-count').textContent = `Turn ${G.turn} · ${G.phase === 'player' ? 'Your phase' : G.phase === 'enemy' ? 'Enemy phase' : 'Battle over'}`;
  $('army-count').textContent = `⚑ ${living('player').length} banners · ⚔ ${living('enemy').length} foes`;

  // turn-order strip: heroes then foes, acted dimmed, selected ringed
  const strip = $('turn-strip');
  strip.innerHTML = '';
  for (const unit of G.units.filter(u => u.alive)) {
    const pip = document.createElement('div');
    pip.className = `pip ${unit.side === 'player' ? 'blue' : 'red'}${unit.acted ? ' done' : ''}${G.selected === unit.id ? ' active' : ''}`;
    pip.title = `${unit.name} — HP ${unit.hp}/${unit.maxHp}`;
    pip.innerHTML = `${unit.name[0]}<span class="pip-hp"><i style="width:${Math.round(unit.hp / unit.maxHp * 100)}%"></i></span>`;
    strip.appendChild(pip);
  }

  // unit card: hovered unit wins, else selected, else a prompt
  const hoverUnit = G.hover ? unitAt(G.hover.x, G.hover.y) : null;
  const shown = hoverUnit || (G.selected ? unitById(G.selected) : null);
  const card = $('unit-card');
  if (shown) {
    card.innerHTML = unitCardHTML(shown);
    $('unit-portrait').appendChild(portraitCanvas(shown.cls, shown.side));
  } else {
    card.innerHTML = `<div class="card-label">NO BANNER SELECTED</div>
      <div class="empty-card">Click a blue banner to see its movement (blue) and weapon reach (red).
      Hover any foe to preview the damage forecast before you commit.</div>`;
  }

  // forecast card
  const hero = G.selected ? unitById(G.selected) : null;
  const fc = $('forecast-card');
  let forecastShown = false;
  if (hero && hero.side === 'player' && !hero.acted && hoverUnit && hoverUnit.side === 'enemy' && G.phase === 'player') {
    const best = bestForecast(hero, hoverUnit);
    if (best) { fc.innerHTML = forecastHTML(hero, hoverUnit, best); forecastShown = true; }
  }
  fc.classList.toggle('hidden', !forecastShown);

  // action buttons
  const actions = $('actions');
  actions.innerHTML = '';
  const addButton = (id, label, sub, enabled, armed = false) => {
    const btn = document.createElement('button');
    btn.innerHTML = `${label}${sub ? `<small>${sub}</small>` : ''}`;
    btn.disabled = !enabled;
    btn.classList.toggle('armed', armed);
    btn.addEventListener('click', () => handlers.onAction && handlers.onAction(id));
    actions.appendChild(btn);
  };
  const canAct = hero && hero.side === 'player' && !hero.acted && G.phase === 'player' && !G.busy;
  if (canAct) {
    const targets = living('enemy').filter(e => canAttack(hero, e));
    const ability = CLASSES[hero.cls].ability;
    const abilityReady = hero.cd <= 0 && abilityTiles(hero).length > 0;
    addButton('attack', '⚔ Attack', targets.length ? `${targets.length} foe${targets.length > 1 ? 's' : ''} in reach` : 'no foe in reach',
      targets.length > 0, G.mode === 'attack');
    addButton('ability', `✦ ${ability.name}`, hero.cd > 0 ? `ready in ${hero.cd} turn${hero.cd > 1 ? 's' : ''}` : 'special ability',
      abilityReady, G.mode === 'ability');
    addButton('wait', '⏳ Wait', hero.moved ? 'hold this ground' : 'stay and end activation', true);
    addButton('undo', '↩ Undo move', G.undo ? 'back to start tile' : 'nothing to undo', !!G.undo);
  } else {
    addButton('attack', '⚔ Attack', 'select a banner', false);
    addButton('ability', '✦ Ability', 'select a banner', false);
    addButton('wait', '⏳ Wait', 'select a banner', false);
    addButton('undo', '↩ Undo move', 'select a banner', false);
  }
  $('btn-end-turn').disabled = G.phase !== 'player' || G.busy || G.screen !== 'battle';

  // battle log (newest last, auto-scroll)
  const log = $('battle-log');
  log.innerHTML = G.log.map(entry => `<li class="${entry.cls}">${entry.text}</li>`).join('');
  log.scrollTop = log.scrollHeight;
}

export function buildCampaignList(onPick) {
  const list = $('campaign-list');
  list.innerHTML = '';
  MAPS.forEach((map, i) => {
    const btn = document.createElement('button');
    btn.className = 'camp-node';
    const stars = progress.stars[i] || 0;
    btn.innerHTML = `<b>${i + 1}. ${map.title}</b>${map.objective === 'rout' ? 'Rout' : map.objective === 'seize' ? 'Seize the fort' : 'Fell Varg'} · par ${map.par}
      <span class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>`;
    btn.disabled = i >= progress.unlocked;
    btn.title = btn.disabled ? 'Win the previous battle to unlock' : map.brief;
    btn.addEventListener('click', () => onPick(i));
    list.appendChild(btn);
  });
}

export function buildRoster() {
  const grid = $('roster-grid');
  grid.innerHTML = '';
  for (const cls of HERO_ORDER) {
    const c = CLASSES[cls];
    const cell = document.createElement('div');
    cell.className = 'roster-cell';
    cell.appendChild(portraitCanvas(cls, 'player', 128));
    const rangeText = c.range[0] === c.range[1] ? `${c.range[0]}` : `${c.range[0]}–${c.range[1]}`;
    cell.insertAdjacentHTML('beforeend', `
      <b>${c.hero}</b><div class="rc-class">${c.name} · ${c.weapon}</div>
      <div class="rc-stats">HP ${c.hp} · ATK ${c.atk} · DEF ${c.def} · MOVE ${c.move} · RNG ${rangeText}</div>
      <p>${c.blurb}</p><p><b style="color:var(--gold)">${c.ability.name}:</b> ${c.ability.text}</p>`);
    grid.appendChild(cell);
  }
}

export function showEnd(result, isLastMap) {
  $('end-kicker').textContent = result.win ? 'VICTORY' : 'DEFEAT';
  $('end-title').textContent = result.win ? 'The vale holds!' : 'The banner falls…';
  $('end-stars').textContent = result.win ? '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars) : '☆☆☆';
  $('end-summary').textContent = result.summary;
  $('end-xp').innerHTML = result.xpLines.join('<br>');
  $('btn-next').textContent = result.win ? (isLastMap ? '⚔ Skirmish next' : '▶ Next battle') : '↻ Try again';
  showOverlay('end');
}
