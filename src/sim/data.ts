// Game data: towers, enemies, maps. Pure data, no rendering.

export type TowerId = 'pulse' | 'arc' | 'cryo' | 'mortar' | 'rail' | 'beacon';
export type EnemyId =
  | 'mite' | 'skitter' | 'swarm' | 'brute' | 'warden'
  | 'splitter' | 'wisp' | 'phantom' | 'medic' | 'colossus';

export interface TowerStats {
  dmg: number;
  rate: number;        // shots per second
  range: number;       // tiles
  air: boolean;
  ground: boolean;
  // optional behaviours
  shots?: number;      // targets per volley
  crit?: number;       // crit chance (x3)
  chain?: number;      // extra chain jumps
  stun?: number;       // stun seconds
  shieldMul?: number;  // damage multiplier vs shields
  slow?: number;       // 0..1
  slowDur?: number;
  aoe?: number;        // radius of hit area
  brittle?: number;    // extra damage taken by slowed enemies
  splash?: number;
  minRange?: number;
  cluster?: number;    // mini bombs
  burnDps?: number;
  burnDur?: number;
  execute?: number;    // instant kill below this hp fraction (non-boss)
  pierce?: boolean;    // rail hits everything on the line
  armorPierce?: boolean;
  // aura (beacon)
  buffDmg?: number;
  buffRate?: number;
  bountyMul?: number;
  reveal?: boolean;
}

export interface BranchDef { name: string; blurb: string; stats: TowerStats }

export interface TowerDef {
  id: TowerId;
  name: string;
  short: string;
  blurb: string;
  cost: number;
  color: number;
  levels: TowerStats[];         // level 1..3
  branches: [BranchDef, BranchDef]; // level 4 choices
}

const up = (s: TowerStats, d: Partial<TowerStats>): TowerStats => ({ ...s, ...d });

const pulse1: TowerStats = { dmg: 9, rate: 2.6, range: 2.6, air: true, ground: true };
const arc1: TowerStats = { dmg: 15, rate: 0.9, range: 2.4, air: true, ground: true, chain: 2, shieldMul: 2.5 };
const cryo1: TowerStats = { dmg: 4, rate: 1.4, range: 2.3, air: true, ground: true, slow: 0.35, slowDur: 1.6, aoe: 0.8 };
const mortar1: TowerStats = { dmg: 34, rate: 0.45, range: 4.0, air: false, ground: true, splash: 1.25, minRange: 1.0 };
const rail1: TowerStats = { dmg: 110, rate: 0.33, range: 5.5, air: true, ground: true, pierce: true, armorPierce: true };
const beacon1: TowerStats = { dmg: 0, rate: 0, range: 2.2, air: true, ground: true, buffDmg: 0.2, buffRate: 0.1, reveal: true };

export const TOWERS: Record<TowerId, TowerDef> = {
  pulse: {
    id: 'pulse', name: 'Archer Tower', short: 'Archer', cost: 50, color: 0x4a9be8,
    blurb: 'Cheap and quick. Shoots ground and flying enemies.',
    levels: [pulse1, up(pulse1, { dmg: 14, rate: 2.9, range: 2.8 }), up(pulse1, { dmg: 21, rate: 3.2, range: 3.0 })],
    branches: [
      { name: 'Rapid Volley', blurb: 'Shoots more than twice as fast.', stats: up(pulse1, { dmg: 22, rate: 7.0, range: 3.1 }) },
      { name: 'Sharpshooter', blurb: 'Long range, big hits, 25% critical shots.', stats: up(pulse1, { dmg: 60, rate: 2.0, range: 4.6, crit: 0.25 }) },
    ],
  },
  arc: {
    id: 'arc', name: 'Storm Totem', short: 'Storm', cost: 90, color: 0x8f6bf0,
    blurb: 'Lightning jumps from enemy to enemy. Breaks shields fast.',
    levels: [arc1, up(arc1, { dmg: 24, rate: 1.0, range: 2.6, chain: 3 }), up(arc1, { dmg: 36, rate: 1.1, range: 2.8, chain: 4 })],
    branches: [
      { name: 'Chain Storm', blurb: 'Lightning jumps to 8 enemies.', stats: up(arc1, { dmg: 46, rate: 1.2, range: 3.0, chain: 8 }) },
      { name: 'Thunderclap', blurb: 'Stuns every enemy it hits.', stats: up(arc1, { dmg: 52, rate: 1.0, range: 3.0, chain: 4, stun: 0.45 }) },
    ],
  },
  cryo: {
    id: 'cryo', name: 'Frost Spire', short: 'Frost', cost: 70, color: 0x46c8e8,
    blurb: 'Slows a small group of enemies.',
    levels: [cryo1, up(cryo1, { dmg: 7, slow: 0.42, aoe: 0.95, range: 2.5 }), up(cryo1, { dmg: 11, slow: 0.48, aoe: 1.1, range: 2.7 })],
    branches: [
      { name: 'Blizzard', blurb: 'Big slow over a wide area.', stats: up(cryo1, { dmg: 14, slow: 0.62, slowDur: 2.2, aoe: 1.5, range: 3.0 }) },
      { name: 'Shatter', blurb: 'Frozen enemies take +35% damage from everything.', stats: up(cryo1, { dmg: 18, slow: 0.5, aoe: 1.2, range: 2.9, brittle: 0.35 }) },
    ],
  },
  mortar: {
    id: 'mortar', name: 'Cannon', short: 'Cannon', cost: 120, color: 0xe8743a,
    blurb: 'Long range blasts that hit groups. Ground only.',
    levels: [mortar1, up(mortar1, { dmg: 55, splash: 1.35, range: 4.3 }), up(mortar1, { dmg: 85, splash: 1.45, range: 4.6, rate: 0.5 })],
    branches: [
      { name: 'Cluster Bomb', blurb: 'Each cannonball bursts into 4 small bombs.', stats: up(mortar1, { dmg: 95, splash: 1.5, range: 4.8, rate: 0.5, cluster: 4 }) },
      { name: 'Fire Pot', blurb: 'Leaves burning ground behind.', stats: up(mortar1, { dmg: 100, splash: 1.5, range: 4.8, rate: 0.5, burnDps: 45, burnDur: 3 }) },
    ],
  },
  rail: {
    id: 'rail', name: 'Ballista', short: 'Ballista', cost: 175, color: 0xd9465f,
    blurb: 'Huge, slow bolts that pierce a whole line and ignore armor.',
    levels: [rail1, up(rail1, { dmg: 190, range: 5.8 }), up(rail1, { dmg: 300, range: 6.1, rate: 0.36 })],
    branches: [
      { name: 'Giant Slayer', blurb: 'Instantly defeats enemies under 20% health.', stats: up(rail1, { dmg: 380, range: 6.4, rate: 0.38, execute: 0.2 }) },
      { name: 'Repeater', blurb: 'Shoots 75% faster.', stats: up(rail1, { dmg: 360, range: 6.4, rate: 0.66 }) },
    ],
  },
  beacon: {
    id: 'beacon', name: 'Lantern Shrine', short: 'Lantern', cost: 140, color: 0xf2b630,
    blurb: 'Boosts nearby towers and reveals invisible Ghosts.',
    levels: [beacon1, up(beacon1, { range: 2.5, buffDmg: 0.3, buffRate: 0.15 }), up(beacon1, { range: 2.8, buffDmg: 0.4, buffRate: 0.2 })],
    branches: [
      { name: 'War Drum', blurb: 'Nearby towers deal +70% damage.', stats: up(beacon1, { range: 3.0, buffDmg: 0.7, buffRate: 0.25 }) },
      { name: 'Gold Lantern', blurb: 'Enemies defeated nearby drop double gold.', stats: up(beacon1, { range: 3.2, buffDmg: 0.4, buffRate: 0.2, bountyMul: 2 }) },
    ],
  },
};

export const TOWER_ORDER: TowerId[] = ['pulse', 'cryo', 'arc', 'mortar', 'beacon', 'rail'];

export function upgradeCost(id: TowerId, toLevel: number): number {
  const c = TOWERS[id].cost;
  if (toLevel === 2) return Math.round(c * 0.8);
  if (toLevel === 3) return Math.round(c * 1.3);
  return Math.round(c * 2.2);
}

export interface EnemyDef {
  id: EnemyId;
  name: string;
  blurb: string;
  hp: number;
  speed: number;   // tiles/sec
  bounty: number;
  armor?: number;
  shield?: number;
  flying?: boolean;
  cloaked?: boolean;
  heal?: number;   // hp/s to others nearby
  splits?: number; // children skitters
  boss?: boolean;
  leak: number;    // lives lost
  points: number;  // wave budget cost
  color: number;
  size: number;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  mite:     { id: 'mite', name: 'Slime', blurb: 'A bouncy blob. The basic enemy.', hp: 32, speed: 1.15, bounty: 4, leak: 1, points: 1, color: 0x5fd35a, size: 0.32 },
  skitter:  { id: 'skitter', name: 'Beetle', blurb: 'Fast but fragile.', hp: 20, speed: 2.3, bounty: 3, leak: 1, points: 0.8, color: 0xf0a030, size: 0.26 },
  swarm:    { id: 'swarm', name: 'Bee', blurb: 'Tiny and comes in big swarms. Blasts work best.', hp: 9, speed: 1.7, bounty: 1, leak: 1, points: 0.32, color: 0xffd23f, size: 0.18 },
  brute:    { id: 'brute', name: 'Rock Golem', blurb: 'Armored. Small hits barely hurt it. Use the Ballista or Cannon.', hp: 130, speed: 0.75, bounty: 9, armor: 5, leak: 2, points: 3, color: 0x9a8f86, size: 0.48 },
  warden:   { id: 'warden', name: 'Shell Turtle', blurb: 'Carries a magic shield that recharges. Storm Totems break it fast.', hp: 60, shield: 70, speed: 1.0, bounty: 7, leak: 1, points: 2.4, color: 0x3fa0e0, size: 0.36 },
  splitter: { id: 'splitter', name: 'Mama Slime', blurb: 'Splits into 3 Beetles when defeated.', hp: 80, speed: 0.95, bounty: 5, splits: 3, leak: 1, points: 2.6, color: 0xe85aa8, size: 0.42 },
  wisp:     { id: 'wisp', name: 'Bat', blurb: 'Flies straight at your Keep, ignoring the path. Cannons can\'t hit it.', hp: 40, speed: 1.05, bounty: 5, flying: true, leak: 1, points: 1.7, color: 0x8a5ad0, size: 0.3 },
  phantom:  { id: 'phantom', name: 'Ghost', blurb: 'Invisible! Only a Lantern Shrine or Thunder can reveal it.', hp: 55, speed: 1.3, bounty: 6, cloaked: true, leak: 1, points: 1.9, color: 0xe8ecff, size: 0.33 },
  medic:    { id: 'medic', name: 'Mushroom Shaman', blurb: 'Heals enemies around it. Take it out first.', hp: 70, speed: 0.95, bounty: 7, heal: 12, leak: 1, points: 2.4, color: 0xe04848, size: 0.38 },
  colossus: { id: 'colossus', name: 'Stone Giant', blurb: 'Boss. Heavy armor, drops Slimes as it walks. Takes 5 lives if it reaches your Keep.', hp: 760, speed: 0.42, bounty: 120, armor: 4, boss: true, leak: 5, points: 30, color: 0x7a6a8a, size: 0.95 },
};

// Wave at which each enemy first appears.
export const UNLOCK: Record<EnemyId, number> = {
  mite: 1, skitter: 3, swarm: 5, brute: 6, wisp: 8, warden: 9,
  splitter: 12, medic: 14, phantom: 16, colossus: 10,
};

export interface MapDef {
  id: string;
  name: string;
  blurb: string;
  w: number;
  h: number;
  paths: [number, number][][]; // waypoint lists in tile coords, last point = core
  waves: number;
  blocked: [number, number][];
  hue: number; // accent color
  startCredits: number;
  theme?: string;      // look of the board (defaults to the map id)
  iron: TowerId[];     // the 3 towers allowed in this map's Iron challenge
}

export const MAPS: MapDef[] = [
  {
    id: 'boot', name: 'Meadow Lane', blurb: 'A gentle start. One road, plenty of space.',
    w: 16, h: 10, waves: 15, hue: 0x7cc24a, startCredits: 160, iron: ['pulse', 'mortar', 'cryo'],
    paths: [[[0, 2], [5, 2], [5, 7], [10, 7], [10, 2], [13, 2], [13, 7]]],
    blocked: [[2, 5], [8, 4], [15, 9], [0, 9], [7, 0]],
  },
  {
    id: 'spiral', name: 'Snail Hill', blurb: 'A long spiral. Towers in the middle cover many roads.',
    w: 16, h: 10, waves: 20, hue: 0x5fb85a, startCredits: 170, iron: ['arc', 'mortar', 'beacon'],
    paths: [[[0, 0], [15, 0], [15, 9], [0, 9], [0, 2], [13, 2], [13, 7], [2, 7], [2, 4], [10, 4]]],
    blocked: [[6, 5], [11, 5]],
  },
  {
    id: 'twin', name: 'Two Rivers', blurb: 'Two entrances that meet halfway. Split your defense.',
    w: 16, h: 10, waves: 20, hue: 0x8ccf55, startCredits: 200, iron: ['pulse', 'rail', 'cryo'],
    paths: [
      [[0, 1], [7, 1], [7, 4], [11, 4], [11, 8], [14, 8], [14, 5]],
      [[0, 8], [3, 8], [3, 5], [7, 5], [7, 4], [11, 4], [11, 8], [14, 8], [14, 5]],
    ],
    blocked: [[5, 3], [9, 6], [13, 2], [1, 4]],
  },
  {
    id: 'sunny', name: 'Sunflower Fields', blurb: 'Long golden roads. Bees love it here.',
    w: 16, h: 10, waves: 22, hue: 0xf2c94c, startCredits: 200, iron: ['arc', 'mortar', 'cryo'],
    paths: [[[0, 5], [3, 5], [3, 1], [7, 1], [7, 8], [11, 8], [11, 2], [14, 2], [14, 6]]],
    blocked: [[5, 4], [9, 5], [13, 8], [1, 8], [15, 0]],
  },
  {
    id: 'gauntlet', name: 'Autumn Woods', blurb: 'A long zigzag. Bats fly straight across it.',
    w: 16, h: 10, waves: 25, hue: 0xd99a3e, startCredits: 190, iron: ['arc', 'mortar', 'cryo'],
    paths: [[[1, 0], [1, 8], [4, 8], [4, 1], [7, 1], [7, 8], [10, 8], [10, 1], [13, 1], [13, 8], [14, 8]]],
    blocked: [[15, 0], [15, 4]],
  },
  {
    id: 'dunes', name: 'Desert Dunes', blurb: 'Two roads meet in the sand. Watch both.',
    w: 16, h: 10, waves: 24, hue: 0xe8b765, startCredits: 230, iron: ['pulse', 'mortar', 'beacon'],
    paths: [
      [[2, 0], [2, 4], [6, 4], [6, 2], [10, 2], [10, 5], [13, 5]],
      [[0, 8], [6, 8], [6, 6], [10, 6], [10, 5], [13, 5]],
    ],
    blocked: [[4, 6], [8, 4], [14, 1], [12, 8], [0, 3]],
  },
  {
    id: 'bog', name: 'Misty Bog', blurb: 'A winding swamp road. Bats cut straight across.',
    w: 16, h: 10, waves: 25, hue: 0x5aa88f, startCredits: 220, iron: ['pulse', 'rail', 'cryo'],
    paths: [[[0, 1], [13, 1], [13, 4], [2, 4], [2, 8], [12, 8], [12, 6]]],
    blocked: [[6, 6], [9, 6], [15, 7], [0, 6], [15, 3]],
  },
  {
    id: 'canyon', name: 'Red Canyon', blurb: 'Enemies come from both ends of the canyon.',
    w: 16, h: 10, waves: 26, hue: 0xd9734a, startCredits: 250, iron: ['arc', 'mortar', 'beacon'],
    paths: [
      [[0, 5], [4, 5], [4, 2], [8, 2], [8, 5]],
      [[15, 4], [12, 4], [12, 8], [8, 8], [8, 5]],
    ],
    blocked: [[2, 8], [6, 6], [10, 1], [14, 1], [1, 1], [11, 6]],
  },
  {
    id: 'overclock', name: 'Frost Pass', blurb: 'Short roads from both sides. No room for mistakes.',
    w: 16, h: 10, waves: 30, hue: 0xb8d8e8, startCredits: 260, iron: ['pulse', 'rail', 'beacon'],
    paths: [
      [[0, 1], [4, 1], [4, 6], [7, 6], [7, 4]],
      [[15, 8], [11, 8], [11, 2], [8, 2], [8, 4], [7, 4]],
    ],
    blocked: [[2, 8], [14, 0], [5, 9]],
  },
  {
    id: 'grove', name: 'Deep Grove', blurb: 'Roads wrap around an old forest. Little room to build.',
    w: 16, h: 10, waves: 28, hue: 0x3f8f4e, startCredits: 290, iron: ['pulse', 'mortar', 'cryo'],
    paths: [
      [[0, 2], [4, 2], [4, 5], [11, 5], [11, 8], [14, 8], [14, 2], [12, 2]],
      [[0, 8], [4, 8], [4, 5], [11, 5], [11, 8], [14, 8], [14, 2], [12, 2]],
    ],
    blocked: [[7, 2], [8, 2], [7, 3], [8, 7], [9, 7], [1, 5], [2, 0], [10, 1]],
  },
  {
    id: 'peaks', name: 'Cloud Peaks', blurb: 'Snowy cliffs and two long mountain roads.',
    w: 16, h: 10, waves: 28, hue: 0xa8cbe8, startCredits: 270, iron: ['arc', 'rail', 'cryo'],
    paths: [
      [[0, 1], [6, 1], [6, 4], [2, 4], [2, 8], [7, 8], [7, 6]],
      [[15, 1], [9, 1], [9, 4], [13, 4], [13, 8], [8, 8], [8, 6], [7, 6]],
    ],
    blocked: [[4, 6], [11, 6], [0, 9], [15, 9], [7, 0], [8, 0]],
  },
  {
    id: 'thorn', name: 'Thorn Castle', blurb: 'The final battle. Three roads lead to your keep.',
    w: 16, h: 10, waves: 30, hue: 0x9a6ad0, startCredits: 320, iron: ['pulse', 'mortar', 'beacon'],
    paths: [
      [[0, 1], [3, 1], [3, 4], [6, 4], [6, 7], [10, 7], [10, 4], [8, 4]],
      [[0, 8], [3, 8], [3, 4], [6, 4], [6, 7], [10, 7], [10, 4], [8, 4]],
      [[15, 1], [12, 1], [12, 7], [10, 7], [10, 4], [8, 4]],
    ],
    blocked: [[8, 6], [1, 4], [14, 8], [8, 1], [5, 9]],
  },
];

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFF: Record<Difficulty, { hp: number; lives: number; cash: number; label: string }> = {
  easy: { hp: 0.8, lives: 25, cash: 1.2, label: 'Easy' },
  normal: { hp: 1.3, lives: 20, cash: 1.0, label: 'Normal' },
  hard: { hp: 1.7, lives: 12, cash: 0.9, label: 'Hard' },
};

// ------------------------------------------------------------------ special rules (challenges, daily)
export interface Rules {
  id: 'heroic' | 'iron' | 'daily';
  label: string;
  desc: string[];
  lives?: number;
  hpMul?: number;
  speedMul?: number;
  goldMul?: number;     // gold from kills
  startMul?: number;    // starting gold
  towers?: TowerId[];   // only these may be built
  noPowers?: boolean;
  waves?: number;
}

export function heroicRules(): Rules {
  return { id: 'heroic', label: 'Heroic', desc: ['Only 5 hearts', 'Enemies are 20% tougher'], lives: 5, hpMul: 1.2 };
}
export function ironRules(m: MapDef): Rules {
  return { id: 'iron', label: 'Iron', desc: ['Only ' + m.iron.map((t) => TOWERS[t].name).join(', '), 'No Meteor or Thunder', 'Enemies are 15% weaker'], towers: m.iron, noPowers: true, hpMul: 0.85, startMul: 1.25 };
}

// Daily challenge: the same map and twists for everyone on the same day.
export interface Twist { id: string; name: string; apply: (r: Rules, rnd: () => number) => void }
const AIR: TowerId[] = ['pulse', 'arc', 'rail'];
export const TWISTS: Twist[] = [
  { id: 'swift', name: 'Enemies move 25% faster', apply: (r) => { r.speedMul = (r.speedMul || 1) * 1.25; } },
  { id: 'rich', name: 'Double starting gold, but enemies are 25% tougher', apply: (r) => { r.startMul = 2; r.hpMul = (r.hpMul || 1) * 1.25; } },
  { id: 'trio', name: 'Only 3 tower types', apply: (r, rnd) => {
    const air = AIR[Math.floor(rnd() * AIR.length)];
    const rest = TOWER_ORDER.filter((t) => t !== air).sort(() => rnd() - 0.5).slice(0, 2);
    r.towers = [air, ...rest];
  } },
  { id: 'nopow', name: 'No Meteor or Thunder', apply: (r) => { r.noPowers = true; } },
  { id: 'glass', name: 'Only 8 hearts', apply: (r) => { r.lives = 8; } },
  { id: 'bounty', name: 'Enemies drop 40% more gold, and are 30% tougher', apply: (r) => { r.goldMul = 1.4; r.hpMul = (r.hpMul || 1) * 1.3; } },
];
export function dailyKey(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
export function dailyPlan(key: string): { map: MapDef; rules: Rules; twists: string[] } {
  let seed = 0;
  for (const c of key) seed = (seed * 131 + c.charCodeAt(0)) >>> 0;
  let a = seed || 1;
  const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  for (let i = 0; i < 5; i++) rnd();
  const map = MAPS[Math.floor(rnd() * 8)];
  const rules: Rules = { id: 'daily', label: 'Daily', desc: [], waves: 15 };
  const pool = [...TWISTS];
  const twists: string[] = [];
  for (let i = 0; i < 2; i++) {
    const t = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    t.apply(rules, rnd);
    twists.push(t.name);
  }
  if (rules.towers) twists[twists.indexOf('Only 3 tower types')] = 'Only ' + rules.towers.map((t) => TOWERS[t].name).join(', ');
  rules.desc = twists;
  return { map, rules, twists };
}

// ------------------------------------------------------------------ star upgrades (kept between games)
export interface PerkDef { id: string; name: string; tower?: TowerId; steps: [string, string, string] }
export const PERK_COST = [1, 2, 3];
export const PERKS: PerkDef[] = [
  { id: 'pulse', name: 'Archer', tower: 'pulse', steps: ['+10% damage', '+12% range', 'Costs 15% less'] },
  { id: 'cryo', name: 'Frost Spire', tower: 'cryo', steps: ['+10% damage', '+12% range', 'Costs 15% less'] },
  { id: 'arc', name: 'Storm Totem', tower: 'arc', steps: ['+10% damage', '+12% range', 'Costs 15% less'] },
  { id: 'mortar', name: 'Cannon', tower: 'mortar', steps: ['+10% damage', '+12% range', 'Costs 15% less'] },
  { id: 'beacon', name: 'Lantern Shrine', tower: 'beacon', steps: ['Boost +5% stronger', '+12% range', 'Costs 15% less'] },
  { id: 'rail', name: 'Ballista', tower: 'rail', steps: ['+10% damage', '+12% range', 'Costs 15% less'] },
  { id: 'keep', name: 'The Keep', steps: ['+3 hearts', '+40 starting gold', 'Powers recharge 20% faster'] },
  { id: 'hero', name: 'Sir Prickles', steps: ['+15% health and damage', '+15% health and damage', '+15% health and damage, faster revive'] },
];

export interface Mods {
  dmg: Partial<Record<TowerId, number>>;
  range: Partial<Record<TowerId, number>>;
  cost: Partial<Record<TowerId, number>>;
  buff: number;
  lives: number;
  gold: number;
  powerCd: number;
  hero: number; // 0..3
}
export const NO_MODS: Mods = { dmg: {}, range: {}, cost: {}, buff: 0, lives: 0, gold: 0, powerCd: 0, hero: 0 };
export function modsFromPerks(p: Record<string, number>): Mods {
  const m: Mods = { dmg: {}, range: {}, cost: {}, buff: 0, lives: 0, gold: 0, powerCd: 0, hero: 0 };
  for (const d of PERKS) {
    const lv = p[d.id] || 0;
    if (d.tower) {
      if (lv >= 1) { if (d.tower === 'beacon') m.buff = 0.05; else m.dmg[d.tower] = 0.1; }
      if (lv >= 2) m.range[d.tower] = 0.12;
      if (lv >= 3) m.cost[d.tower] = 0.15;
    } else if (d.id === 'keep') {
      if (lv >= 1) m.lives = 3;
      if (lv >= 2) m.gold = 40;
      if (lv >= 3) m.powerCd = 0.2;
    } else if (d.id === 'hero') m.hero = lv;
  }
  return m;
}
