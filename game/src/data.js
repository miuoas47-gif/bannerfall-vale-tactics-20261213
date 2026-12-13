// Bannerfall Vale — static game data: terrain, unit classes, campaign maps.
// Everything the rules and renderer need to know about "what exists" lives here.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 72;

// Terrain: move cost to enter, defence bonus, evasion bonus (hit-chance points),
// whether it blocks ranged line-of-sight, and the note shown in the unit card.
export const TERRAIN = {
  '.': { name: 'Meadow',  cost: 1, def: 0, eva: 0,   blocks: false, note: 'Open ground.' },
  'f': { name: 'Forest',  cost: 2, def: 1, eva: 20,  blocks: false, note: '+20 evasion, +1 defence, slow going.' },
  'h': { name: 'Hill',    cost: 2, def: 1, eva: 10,  blocks: false, note: 'High ground: +1 range & damage for ranged attacks.' },
  'r': { name: 'River',   cost: 3, def: 0, eva: -10, blocks: false, note: 'Exposed: −10 evasion, very slow.' },
  '=': { name: 'Bridge',  cost: 1, def: 0, eva: 0,   blocks: false, note: 'Dry feet over the river.' },
  'F': { name: 'Fort',    cost: 1, def: 2, eva: 15,  blocks: false, note: '+2 defence, +15 evasion, heals 3 per turn.', heals: 3 },
  'v': { name: 'Village', cost: 1, def: 1, eva: 10,  blocks: false, note: '+1 defence, heals 3 per turn.', heals: 3 },
  '^': { name: 'Crag',    cost: 99, def: 0, eva: 0,  blocks: true,  note: 'Impassable. Blocks bowshots.' },
  'e': { name: 'Emberbed', cost: 1, def: 0, eva: -10, blocks: false, note: 'Burning ground: 3 damage at turn start, −10 evasion.', burns: 3 },
  's': { name: 'Shallows', cost: 2, def: 0, eva: -5, blocks: false, note: 'Ankle-deep ford: slow, slightly exposed.' },
};

// Unit classes. range is [min, max] Manhattan distance for the basic attack.
// ability: the class special — name, cooldown in turns, targeting mode, blurb.
export const CLASSES = {
  knight: {
    name: 'Banner Knight', hero: 'Sera', glyph: '♞', hp: 32, atk: 11, def: 7, skl: 8,
    move: 4, range: [1, 1], weapon: 'Oathblade', color: '#57a7e8', dark: '#24507e',
    blurb: 'The banner itself. Holds a bridge against three raiders and asks for a fourth.',
    ability: { id: 'shieldwall', name: 'Shieldwall', cd: 3, mode: 'self',
      text: 'Sera and adjacent allies gain Shield (+4 defence) until your next turn.' },
  },
  scout: {
    name: 'Longbow Scout', hero: 'Wren', glyph: '➶', hp: 22, atk: 10, def: 3, skl: 11,
    move: 5, range: [2, 4], weapon: 'Yew longbow', color: '#8fd06a', dark: '#3d6428',
    blurb: 'Counts the wind before she counts the enemy. Deadliest from a hilltop.',
    ability: { id: 'volley', name: 'Pinning Volley', cd: 3, mode: 'enemy',
      text: 'Shoot a foe in bow range; it and adjacent enemies take 70% damage and are Slowed (−2 move).' },
  },
  mage: {
    name: 'Ember Mage', hero: 'Cinder', glyph: '✦', hp: 20, atk: 12, def: 2, skl: 9,
    move: 4, range: [1, 2], weapon: 'Ember staff', color: '#f0913c', dark: '#7e4210',
    blurb: 'Carries the vale’s last coals in a brass lantern. Shares them generously.',
    ability: { id: 'emberfall', name: 'Emberfall', cd: 3, mode: 'tile',
      text: 'Rain fire on a tile within 3: every enemy there and beside it burns (3/turn, 2 turns).' },
  },
  cleric: {
    name: 'Tide Cleric', hero: 'Maris', glyph: '✚', hp: 24, atk: 7, def: 4, skl: 8,
    move: 4, range: [1, 2], weapon: 'Tide mace', color: '#6ad6d0', dark: '#256b68',
    blurb: 'Mends what the river breaks. Her prayers smell of salt and clean linen.',
    ability: { id: 'mend', name: 'Mend', cd: 0, mode: 'ally',
      text: 'Heal an ally within 2 for 12 and cleanse burn/poison. (No cooldown — it is her job.)' },
  },
  skirmisher: {
    name: 'Thorn Skirmisher', hero: 'Pip', glyph: '†', hp: 24, atk: 9, def: 4, skl: 12,
    move: 6, range: [1, 1], weapon: 'Twin thorns', color: '#c792e8', dark: '#5d3480',
    blurb: 'Six steps, two knives, no patience. Flanking hits land like a kicked hornet nest.',
    ability: { id: 'flurry', name: 'Thorn Flurry', cd: 2, mode: 'enemy',
      text: 'Strike an adjacent foe twice at 75% damage each. Flank bonus applies to both.' },
  },
  raider: {
    name: 'Raider', hero: 'Raider', glyph: '⚔', hp: 24, atk: 9, def: 4, skl: 7,
    move: 4, range: [1, 1], weapon: 'Notched axe', color: '#e86a57', dark: '#7e2c1e',
    blurb: 'Came for the harvest. Stayed for the fight.',
    ability: { id: 'none', name: '—', cd: 99, mode: 'self', text: '' },
  },
  crossbow: {
    name: 'Crossbowman', hero: 'Crossbowman', glyph: '➹', hp: 19, atk: 9, def: 2, skl: 9,
    move: 4, range: [2, 3], weapon: 'Crank crossbow', color: '#e8a357', dark: '#7e551e',
    blurb: 'Slow to reload, quick to ruin a banner’s afternoon.',
    ability: { id: 'none', name: '—', cd: 99, mode: 'self', text: '' },
  },
  brute: {
    name: 'Ogre Brute', hero: 'Brute', glyph: '♜', hp: 40, atk: 13, def: 6, skl: 5,
    move: 3, range: [1, 1], weapon: 'Gate beam', color: '#b0574a', dark: '#5e241c',
    blurb: 'Wears a door as a shield. The door is winning.',
    ability: { id: 'none', name: '—', cd: 99, mode: 'self', text: '' },
  },
  hexer: {
    name: 'Bog Hexer', hero: 'Hexer', glyph: '☾', hp: 20, atk: 10, def: 2, skl: 9,
    move: 4, range: [1, 2], weapon: 'Hex darts', color: '#9a6ae8', dark: '#472a7e',
    blurb: 'Her darts leave a green itch that keeps on giving: poison, 3 per turn.',
    ability: { id: 'none', name: '—', cd: 99, mode: 'self', text: '' },
  },
  warlord: {
    name: 'Warlord Varg', hero: 'Varg', glyph: '♛', hp: 46, atk: 14, def: 7, skl: 9,
    move: 4, range: [1, 1], weapon: 'Kingsbane', color: '#e83c3c', dark: '#6e1414',
    blurb: 'Took three valleys by winter. Intends the fourth by spring.',
    ability: { id: 'none', name: '—', cd: 99, mode: 'self', text: '' },
  },
};

export const HERO_ORDER = ['knight', 'scout', 'mage', 'cleric', 'skirmisher'];

// Campaign maps. rows: 9 strings of 12 terrain chars. heroes/enemies: [class, x, y].
// objective: 'rout' | 'seize' (end a turn on the fort) | 'boss' (fell the warlord).
export const MAPS = [
  {
    id: 'crossing', title: 'Vale Crossing', objective: 'rout', par: 6,
    brief: 'Raiders hold the far bank. Cross the bridge — or wade the river and pay for it — and rout them.',
    rows: [
      '..ff..r.^^..',
      '.f....r...f.',
      '....f.r.h...',
      '.h....r..f..',
      '...v..=..F..',
      '....f.r.....',
      '..f...r.h.f.',
      '.h....r.....',
      '...ff.r..f..',
    ],
    heroes: [['knight', 1, 4], ['scout', 0, 3], ['mage', 0, 5], ['cleric', 1, 6], ['skirmisher', 2, 2]],
    enemies: [['raider', 8, 3], ['raider', 8, 5], ['crossbow', 10, 2], ['raider', 9, 6], ['hexer', 10, 5], ['brute', 9, 4]],
  },
  {
    id: 'ford', title: 'Ember Ford', objective: 'seize', par: 7,
    brief: 'The old fort commands the ford. Seize it: end any banner’s turn standing on the fort — or rout its garrison.',
    rows: [
      '.ff...ee..f.',
      '....h.ee....',
      '..f...ss..h.',
      '.h..f.ss.f..',
      '....vss..F..',
      '..f...ss....',
      '.f..h.ee.f..',
      '....f.ee....',
      '..h....ee.f.',
    ],
    heroes: [['knight', 1, 4], ['scout', 0, 2], ['mage', 0, 6], ['cleric', 1, 5], ['skirmisher', 2, 7]],
    enemies: [['raider', 7, 3], ['crossbow', 9, 2], ['raider', 8, 5], ['hexer', 10, 6], ['brute', 8, 4], ['crossbow', 10, 3], ['raider', 8, 6]],
  },
  {
    id: 'hollow', title: 'Crown Hollow', objective: 'boss', par: 8,
    brief: 'Warlord Varg waits in the hollow with his guard. Fell Varg and the vale is free — his guard need not all fall.',
    rows: [
      '^^..ff....^^',
      '^..f....f..^',
      '..h..FF..h..',
      '.f...FF...f.',
      '....f..f....',
      '.h........h.',
      '..f..vv..f..',
      '....f..f....',
      '.f........f.',
    ],
    heroes: [['knight', 5, 7], ['scout', 3, 8], ['mage', 8, 8], ['cleric', 6, 8], ['skirmisher', 4, 6]],
    enemies: [['warlord', 5, 2], ['brute', 6, 3], ['crossbow', 3, 2], ['crossbow', 8, 2], ['hexer', 6, 1], ['raider', 4, 4], ['raider', 7, 4], ['raider', 5, 5]],
  },
];

export const STATUS_INFO = {
  burn:   { label: '🔥 Burning', cls: 'bad',  text: '3 damage at turn start' },
  poison: { label: '☠ Poisoned', cls: 'bad', text: '3 damage at turn start' },
  slow:   { label: '🐌 Slowed',  cls: 'bad',  text: '−2 movement' },
  shield: { label: '🛡 Shielded', cls: 'good', text: '+4 defence' },
};
