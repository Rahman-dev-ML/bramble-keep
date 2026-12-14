import { DIFF, Difficulty, ENEMIES, EnemyDef, EnemyId, MapDef, Mods, NO_MODS, Rules, TOWERS, TowerId, TowerStats, upgradeCost, UNLOCK } from './data';
import { Path, rasterize } from './path';
import { buildWave, WaveDef } from './waves';

export type TargetMode = 'first' | 'last' | 'strong' | 'close';
export const TARGET_MODES: TargetMode[] = ['first', 'last', 'strong', 'close'];

export interface Enemy {
  uid: number;
  type: EnemyId;
  def: EnemyDef;
  hp: number; maxHp: number;
  shield: number; maxShield: number; shieldRegenT: number;
  armor: number;
  speed: number;
  path: Path;
  pathIdx: number;
  d: number;
  x: number; z: number; y: number;
  dx: number; dz: number;
  flying: boolean;
  slow: number; slowT: number; brittle: number;
  stunT: number;
  burnT: number; burnDps: number;
  alive: boolean;
  bounty: number;
  wave: number;
  summonT: number;
  hitT: number;
  age: number;
  revealed: boolean;
  leaked: boolean;
  held: boolean; // stopped by the hero
}

export interface Tower {
  uid: number;
  type: TowerId;
  tx: number; tz: number;
  x: number; z: number;
  level: number; // 1..4
  branch: number; // -1 or 0/1 when level 4
  cd: number;
  mode: TargetMode;
  aim: number;
  aimY: number;
  spent: number;
  kills: number;
  dmgDone: number;
  builtWave: number;
  buffDmg: number;
  buffRate: number;
  fireT: number; // time since last shot (for recoil anim)
}

export interface Projectile {
  uid: number;
  kind: 'bolt' | 'frost' | 'shell' | 'bomblet';
  tower: Tower | null;
  x: number; y: number; z: number;
  sx: number; sy: number; sz: number; // start
  tx: number; tz: number; ty: number; // target point
  target: Enemy | null;
  speed: number;
  t: number; T: number;
  dmg: number;
  stats: TowerStats;
  crit: boolean;
  alive: boolean;
}

export interface BurnZone { x: number; z: number; r: number; dps: number; t: number; T: number; tower: Tower | null }

export type GameEvent =
  | { k: 'spawn'; e: Enemy }
  | { k: 'shoot'; t: Tower; x: number; y: number; z: number }
  | { k: 'arc'; pts: number[]; color: number }
  | { k: 'rail'; x0: number; z0: number; x1: number; z1: number }
  | { k: 'hit'; x: number; y: number; z: number; color: number; big: boolean; dmg: number; crit: boolean }
  | { k: 'boom'; x: number; z: number; r: number; color: number }
  | { k: 'frost'; x: number; y: number; z: number; r: number }
  | { k: 'kill'; e: Enemy; bounty: number; combo: number; comboBonus: number; close: boolean }
  | { k: 'leak'; e: Enemy; lives: number }
  | { k: 'build'; t: Tower }
  | { k: 'upgrade'; t: Tower }
  | { k: 'sell'; t: Tower; refund: number }
  | { k: 'wave'; n: number; boss: boolean; bonus: number }
  | { k: 'waveClear'; n: number; bonus: number }
  | { k: 'newEnemy'; type: EnemyId }
  | { k: 'strike'; x: number; z: number }
  | { k: 'emp' }
  | { k: 'shieldBreak'; e: Enemy }
  | { k: 'heroSwing'; x: number; z: number; face: number }
  | { k: 'heroSpin'; x: number; z: number }
  | { k: 'heroLevel'; lvl: number }
  | { k: 'heroDie'; x: number; z: number }
  | { k: 'heroRevive'; x: number; z: number }
  | { k: 'heroMove'; x: number; z: number }
  | { k: 'win' }
  | { k: 'lose' }
  | { k: 'error'; msg: string };

export interface Ability { cd: number; max: number }

/** Sir Prickles, the hedgehog knight: walks where you send him, holds enemies on the road and fights them. */
export interface Hero {
  x: number; z: number;
  gx: number; gz: number;
  homeX: number; homeZ: number;
  hp: number; maxHp: number;
  level: number; xp: number;
  cd: number; specCd: number;
  dead: boolean; respawnT: number; respawnMax: number;
  face: number; moving: boolean;
  swingT: number; spinT: number; hurtT: number;
  held: Enemy[];
  calmT: number;
  kills: number;
}
export const HERO_XP = [0, 140, 380, 760, 1300];
export const HERO_MAX = 5;
export interface GameOpts { mods?: Mods; rules?: Rules; hero?: boolean }

type TowerTable = Record<TowerId, { levels: TowerStats[]; branches: TowerStats[] }>;
function buildTable(m: Mods): TowerTable {
  const out = {} as TowerTable;
  for (const id of Object.keys(TOWERS) as TowerId[]) {
    const d = TOWERS[id];
    const f = (s: TowerStats): TowerStats => ({
      ...s,
      dmg: s.dmg * (1 + (m.dmg[id] || 0)),
      range: s.range * (1 + (m.range[id] || 0)),
      ...(s.buffDmg ? { buffDmg: s.buffDmg + m.buff } : {}),
    });
    out[id] = { levels: d.levels.map(f), branches: d.branches.map((b) => f(b.stats)) };
  }
  return out;
}

let UID = 1;

export class Game {
  map: MapDef;
  diff: Difficulty;
  endless: boolean;
  totalWaves: number;
  w: number; h: number;
  grid: Uint8Array; // 0 buildable, 1 path, 2 blocked, 3 core, 4 spawn
  paths: Path[] = [];
  flyPaths: Path[] = [];
  spawnPts: { x: number; z: number }[] = [];
  core: { x: number; z: number };
  enemies: Enemy[] = [];
  towers: Tower[] = [];
  projectiles: Projectile[] = [];
  burns: BurnZone[] = [];
  events: GameEvent[] = [];
  time = 0;
  lives: number;
  maxLives: number;
  credits: number;
  score = 0;
  wave = 0;
  phase: 'ready' | 'running' | 'won' | 'lost' = 'ready';
  nextTimer = -1;
  queue: { at: number; type: EnemyId; spawn: number; wave: number; hpMul: number; bountyMul: number }[] = [];
  waveAlive = new Map<number, number>();
  waveSpawning = new Map<number, number>();
  seenEnemies = new Set<EnemyId>();
  abilities: { strike: Ability; emp: Ability } = { strike: { cd: 20, max: 40 }, emp: { cd: 35, max: 70 } };
  revealAllT = 0;
  strikes: { x: number; z: number; t: number }[] = [];
  stats = { kills: 0, leaked: 0, built: 0, spent: 0, earned: 0, bestCombo: 0 };
  combo = 0;
  comboT = 0;
  hpX = 1;
  mods: Mods;
  rules: Rules | null;
  hero: Hero | null = null;
  static table: TowerTable = buildTable(NO_MODS);
  private buffsDirty = true;
  private spawnAlt = 0;
  private mapSeed: number;
  private tmp = { x: 0, z: 0, dx: 0, dz: 0 };

  constructor(map: MapDef, diff: Difficulty, endless = false, opts: GameOpts = {}) {
    this.map = map;
    this.diff = diff;
    this.endless = endless;
    this.mods = opts.mods || NO_MODS;
    this.rules = opts.rules || null;
    Game.table = buildTable(this.mods);
    const R = this.rules;
    this.totalWaves = endless ? 0 : R?.waves || map.waves;
    this.w = map.w; this.h = map.h;
    this.grid = new Uint8Array(map.w * map.h);
    this.lives = this.maxLives = R?.lives ?? DIFF[diff].lives + this.mods.lives;
    this.credits = Math.round(map.startCredits * DIFF[diff].cash * (R?.startMul || 1)) + this.mods.gold;
    const pk = 1 - this.mods.powerCd;
    this.abilities.strike.max *= pk; this.abilities.strike.cd *= pk;
    this.abilities.emp.max *= pk; this.abilities.emp.cd *= pk;
    this.mapSeed = map.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) & 0xffff;
    for (const wps of map.paths) {
      const tiles = rasterize(wps);
      tiles.forEach(([x, z]) => { this.grid[z * this.w + x] = 1; });
      const pts = wps.map(([x, z]) => this.tileCenter(x, z));
      // start a little outside the spawn tile so enemies walk out of the portal
      this.paths.push(new Path(pts));
      this.spawnPts.push(pts[0]);
    }
    const last = map.paths[0][map.paths[0].length - 1];
    this.core = this.tileCenter(last[0], last[1]);
    this.grid[last[1] * this.w + last[0]] = 3;
    for (const p of map.paths) this.grid[p[0][1] * this.w + p[0][0]] = 4;
    for (const [x, z] of map.blocked) if (this.grid[z * this.w + x] === 0) this.grid[z * this.w + x] = 2;
    for (const s of this.spawnPts) this.flyPaths.push(new Path([s, this.core]));
    if (opts.hero) {
      const p = this.paths[0];
      const t = { x: 0, z: 0, dx: 0, dz: 0 };
      p.sample(Math.max(0, p.length - 2.6), t);
      const mh = 1 + 0.15 * this.mods.hero;
      const hp = 230 * mh;
      this.hero = {
        x: t.x, z: t.z, gx: t.x, gz: t.z, homeX: t.x, homeZ: t.z, hp, maxHp: hp, level: 1, xp: 0, cd: 0, specCd: 6,
        dead: false, respawnT: 0, respawnMax: this.mods.hero >= 3 ? 9 : 12, face: Math.atan2(-t.dx, -t.dz), moving: false,
        swingT: 0, spinT: 0, hurtT: 0, held: [], calmT: 0, kills: 0,
      };
    }
  }

  /** Gold cost to build a tower (star upgrades can make it cheaper). */
  costOf(type: TowerId) { return Math.round(TOWERS[type].cost * (1 - (this.mods.cost[type] || 0))); }
  allowed(type: TowerId) { return !this.rules?.towers || this.rules.towers.includes(type); }
  get powersOn() { return !this.rules?.noPowers; }

  tileCenter(x: number, z: number) {
    return { x: x - this.w / 2 + 0.5, z: z - this.h / 2 + 0.5 };
  }
  worldToTile(x: number, z: number) {
    return { tx: Math.floor(x + this.w / 2), tz: Math.floor(z + this.h / 2) };
  }
  tileAt(tx: number, tz: number) {
    if (tx < 0 || tz < 0 || tx >= this.w || tz >= this.h) return -1;
    return this.grid[tz * this.w + tx];
  }
  towerAt(tx: number, tz: number) {
    return this.towers.find((t) => t.tx === tx && t.tz === tz) || null;
  }
  canBuild(tx: number, tz: number) {
    return this.tileAt(tx, tz) === 0 && !this.towerAt(tx, tz);
  }

  static stats(t: { type: TowerId; level: number; branch: number }): TowerStats {
    const def = Game.table[t.type];
    return t.level <= 3 ? def.levels[t.level - 1] : def.branches[t.branch];
  }

  get waveActive() {
    return this.queue.length > 0 || this.enemies.length > 0;
  }

  // ---------- player actions ----------
  build(type: TowerId, tx: number, tz: number): Tower | null {
    if (this.phase === 'won' || this.phase === 'lost') return null;
    const cost = this.costOf(type);
    if (!this.allowed(type)) { this.events.push({ k: 'error', msg: 'Not allowed in this challenge' }); return null; }
    if (!this.canBuild(tx, tz)) { this.events.push({ k: 'error', msg: "Can't build there" }); return null; }
    if (this.credits < cost) { this.events.push({ k: 'error', msg: 'Not enough gold' }); return null; }
    const c = this.tileCenter(tx, tz);
    const t: Tower = {
      uid: UID++, type, tx, tz, x: c.x, z: c.z, level: 1, branch: -1, cd: 0.2, mode: 'first',
      aim: Math.atan2(this.core.x - c.x, this.core.z - c.z), aimY: 0, spent: cost, kills: 0, dmgDone: 0, builtWave: this.wave,
      buffDmg: 0, buffRate: 0, fireT: 9,
    };
    this.credits -= cost;
    this.stats.spent += cost;
    this.stats.built++;
    this.towers.push(t);
    this.buffsDirty = true;
    this.events.push({ k: 'build', t });
    return t;
  }

  nextUpgradeCost(t: Tower): number | null {
    if (t.level >= 4) return null;
    return upgradeCost(t.type, t.level + 1);
  }

  upgrade(t: Tower, branch = 0): boolean {
    const cost = this.nextUpgradeCost(t);
    if (cost == null) return false;
    if (this.credits < cost) { this.events.push({ k: 'error', msg: 'Not enough gold' }); return false; }
    this.credits -= cost;
    this.stats.spent += cost;
    t.spent += cost;
    t.level++;
    if (t.level === 4) t.branch = branch;
    this.buffsDirty = true;
    this.events.push({ k: 'upgrade', t });
    return true;
  }

  sellValue(t: Tower) {
    const fresh = t.builtWave === this.wave && !this.waveActive;
    return fresh ? t.spent : Math.floor(t.spent * 0.7);
  }

  sell(t: Tower) {
    const refund = this.sellValue(t);
    this.credits += refund;
    this.towers = this.towers.filter((x) => x !== t);
    this.buffsDirty = true;
    this.events.push({ k: 'sell', t, refund });
  }

  cycleMode(t: Tower) {
    const i = (['first', 'last', 'strong', 'close'] as TargetMode[]).indexOf(t.mode);
    t.mode = (['first', 'last', 'strong', 'close'] as TargetMode[])[(i + 1) % 4];
  }

  earlyBonus() {
    if (this.nextTimer <= 0) return 0;
    return Math.min(Math.round(this.nextTimer * 1.5), 30 + this.wave * 3);
  }

  callWave() {
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (this.totalWaves && this.wave >= this.totalWaves) return;
    const bonus = this.phase === 'ready' ? 0 : this.earlyBonus();
    this.credits += bonus;
    this.stats.earned += bonus;
    this.phase = 'running';
    this.startWave(this.wave + 1, bonus);
  }

  useStrike(x: number, z: number) {
    const a = this.abilities.strike;
    if (a.cd > 0 || this.phase !== 'running' || !this.powersOn) return false;
    a.cd = a.max;
    this.strikes.push({ x, z, t: 0.85 });
    this.events.push({ k: 'strike', x, z });
    return true;
  }

  useEmp() {
    const a = this.abilities.emp;
    if (a.cd > 0 || this.phase !== 'running' || !this.powersOn) return false;
    a.cd = a.max;
    this.revealAllT = 7;
    for (const e of this.enemies) e.stunT = Math.max(e.stunT, e.def.boss ? 1.2 : 3);
    this.events.push({ k: 'emp' });
    return true;
  }

  waveDef(n: number): WaveDef {
    return buildWave(n, this.totalWaves || 9999, this.mapSeed, this.paths.length);
  }

  private startWave(n: number, bonus: number) {
    this.wave = n;
    const def = this.waveDef(n);
    const hpMul = this.hpX * def.hpMul * DIFF[this.diff].hp * (this.rules?.hpMul || 1) * (this.endless && n > 30 ? 1 + (n - 30) * 0.06 : 1);
    let last = 0;
    let count = 0;
    for (const g of def.groups) {
      for (let i = 0; i < g.count; i++) {
        const at = this.time + g.delay + i * g.interval;
        last = Math.max(last, g.delay + i * g.interval);
        const spawn = g.spawn === -1 ? (this.spawnAlt++ % this.paths.length) : g.spawn;
        this.queue.push({ at, type: g.type, spawn, wave: n, hpMul, bountyMul: def.bountyMul });
        count++;
      }
    }
    this.queue.sort((a, b) => a.at - b.at);
    this.waveSpawning.set(n, count);
    this.waveAlive.set(n, 0);
    this.nextTimer = last + (def.boss ? 18 : 13);
    if (this.totalWaves && n >= this.totalWaves) this.nextTimer = -1;
    this.events.push({ k: 'wave', n, boss: def.boss, bonus });
  }

  // ---------- simulation ----------
  update(dt: number) {
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.time += dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }

    if (this.phase === 'running') {
      if (this.nextTimer > 0) {
        this.nextTimer -= dt;
        if (this.nextTimer <= 0) { this.nextTimer = -1; this.startWave(this.wave + 1, 0); }
      }
      for (const a of [this.abilities.strike, this.abilities.emp]) a.cd = Math.max(0, a.cd - dt);
    }

    // spawns
    while (this.queue.length && this.queue[0].at <= this.time) {
      const q = this.queue.shift()!;
      this.spawnEnemy(q.type, q.spawn, q.wave, q.hpMul, q.bountyMul, 0);
      this.waveSpawning.set(q.wave, (this.waveSpawning.get(q.wave) || 1) - 1);
    }

    if (this.buffsDirty) this.computeBuffs();
    if (this.revealAllT > 0) this.revealAllT -= dt;

    if (this.hero) this.updateHero(dt);
    this.updateEnemies(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.updateBurns(dt);
    this.updateStrikes(dt);

    // cleanup + wave clear checks
    if (this.enemies.some((e) => !e.alive)) {
      for (const e of this.enemies) {
        if (!e.alive) this.waveAlive.set(e.wave, (this.waveAlive.get(e.wave) || 1) - 1);
      }
      this.enemies = this.enemies.filter((e) => e.alive);
    }
    for (const [n, alive] of this.waveAlive) {
      if (alive <= 0 && (this.waveSpawning.get(n) || 0) <= 0) {
        this.waveAlive.delete(n);
        this.waveSpawning.delete(n);
        const bonus = 15 + n * 3;
        this.credits += bonus;
        this.stats.earned += bonus;
        this.score += 100 * n;
        if (this.hero && !this.hero.dead) this.heroXp(25);
        this.events.push({ k: 'waveClear', n, bonus });
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);

    if (this.lives <= 0 && this.phase === 'running') {
      this.lives = 0;
      this.phase = 'lost';
      this.events.push({ k: 'lose' });
    } else if (this.phase === 'running' && this.totalWaves && this.wave >= this.totalWaves && !this.waveActive) {
      this.phase = 'won';
      this.score += this.lives * 250;
      this.events.push({ k: 'win' });
    }
  }

  spawnEnemy(type: EnemyId, spawn: number, wave: number, hpMul: number, bountyMul: number, d: number, parent?: Enemy): Enemy {
    const def = ENEMIES[type];
    const flying = !!def.flying;
    const path = flying ? this.flyPaths[spawn] : parent ? parent.path : this.paths[spawn];
    const hp = def.hp * hpMul;
    const e: Enemy = {
      uid: UID++, type, def, hp, maxHp: hp,
      shield: (def.shield || 0) * hpMul, maxShield: (def.shield || 0) * hpMul, shieldRegenT: 0,
      armor: (def.armor || 0) * (1 + (wave - 1) * 0.04),
      speed: def.speed * (1 + Math.min(0.35, (wave - 1) * 0.008)) * (this.rules?.speedMul || 1),
      path, pathIdx: spawn, d, x: 0, z: 0, y: flying ? 1.1 : 0, dx: 1, dz: 0, flying,
      slow: 0, slowT: 0, brittle: 0, stunT: 0, burnT: 0, burnDps: 0,
      alive: true, bounty: Math.max(1, Math.round(def.bounty * bountyMul)), wave, summonT: 4, hitT: 0, age: 0,
      revealed: !def.cloaked, leaked: false, held: false,
    };
    path.sample(d, this.tmp);
    e.x = this.tmp.x; e.z = this.tmp.z; e.dx = this.tmp.dx; e.dz = this.tmp.dz;
    this.enemies.push(e);
    this.waveAlive.set(wave, (this.waveAlive.get(wave) || 0) + 1);
    if (!this.seenEnemies.has(type)) {
      this.seenEnemies.add(type);
      if (type !== 'mite') this.events.push({ k: 'newEnemy', type });
    }
    this.events.push({ k: 'spawn', e });
    return e;
  }

  private computeBuffs() {
    this.buffsDirty = false;
    const beacons = this.towers.filter((t) => t.type === 'beacon');
    for (const t of this.towers) {
      t.buffDmg = 0; t.buffRate = 0;
      if (t.type === 'beacon') continue;
      for (const b of beacons) {
        const s = Game.stats(b);
        if (Math.hypot(b.x - t.x, b.z - t.z) <= s.range + 0.01) {
          t.buffDmg = Math.max(t.buffDmg, s.buffDmg || 0);
          t.buffRate = Math.max(t.buffRate, s.buffRate || 0);
        }
      }
    }
  }

  private beaconCover(x: number, z: number): { reveal: boolean; bounty: number } {
    let reveal = false, bounty = 1;
    for (const b of this.towers) {
      if (b.type !== 'beacon') continue;
      const s = Game.stats(b);
      if (Math.hypot(b.x - x, b.z - z) <= s.range) {
        reveal = true;
        if (s.bountyMul) bounty = Math.max(bounty, s.bountyMul);
      }
    }
    return { reveal, bounty };
  }

  private updateEnemies(dt: number) {
    const tmp = this.tmp;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.age += dt;
      if (e.hitT > 0) e.hitT -= dt;
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) { e.slow = 0; e.brittle = 0; } }
      if (e.burnT > 0) { e.burnT -= dt; this.damage(e, e.burnDps * dt, null, { armorPierce: true, quiet: true }); if (!e.alive) continue; }
      if (e.maxShield > 0) {
        if (e.shieldRegenT > 0) e.shieldRegenT -= dt;
        else e.shield = Math.min(e.maxShield, e.shield + e.maxShield * 0.35 * dt);
      }
      if (e.def.cloaked) e.revealed = this.revealAllT > 0 || this.beaconCover(e.x, e.z).reveal;
      if (e.def.heal) {
        for (const o of this.enemies) {
          if (o !== e && o.alive && o.hp < o.maxHp && Math.abs(o.x - e.x) < 1.6 && Math.abs(o.z - e.z) < 1.6) {
            o.hp = Math.min(o.maxHp, o.hp + e.def.heal * (e.maxHp / e.def.hp) * 0.5 * dt);
          }
        }
      }
      if (e.def.boss) {
        e.summonT -= dt;
        if (e.summonT <= 0 && e.stunT <= 0) {
          e.summonT = 3.5;
          const hpMul = e.maxHp / e.def.hp * 0.9;
          const m = this.spawnEnemy('mite', e.pathIdx, e.wave, hpMul, 0.3, Math.max(0, e.d - 0.3), e);
          m.bounty = 1;
        }
      }
      if (e.stunT > 0) { e.stunT -= dt; continue; }
      if (e.held) continue;
      const sp = e.speed * (1 - e.slow);
      e.d += sp * dt;
      if (e.d >= e.path.length) {
        e.alive = false;
        e.leaked = true;
        const l = Math.min(e.def.leak, this.lives);
        this.lives -= e.def.leak;
        this.stats.leaked++;
        this.events.push({ k: 'leak', e, lives: l });
        continue;
      }
      e.path.sample(e.d, tmp);
      e.x = tmp.x; e.z = tmp.z; e.dx = tmp.dx; e.dz = tmp.dz;
    }
  }

  progress(e: Enemy) { return e.d / e.path.length; }

  private targetable(e: Enemy, s: TowerStats) {
    if (!e.alive || !e.revealed) return false;
    if (e.flying ? !s.air : !s.ground) return false;
    return true;
  }

  private findTarget(t: Tower, s: TowerStats, exclude?: Set<Enemy>): Enemy | null {
    let best: Enemy | null = null;
    let bestV = -Infinity;
    const r2 = s.range * s.range;
    const min2 = (s.minRange || 0) ** 2;
    for (const e of this.enemies) {
      if (!this.targetable(e, s)) continue;
      if (exclude && exclude.has(e)) continue;
      const ddx = e.x - t.x, ddz = e.z - t.z;
      const d2 = ddx * ddx + ddz * ddz;
      if (d2 > r2 || d2 < min2) continue;
      let v = 0;
      switch (t.mode) {
        case 'first': v = this.progress(e) + (e.def.boss ? 0 : 0); break;
        case 'last': v = -this.progress(e); break;
        case 'strong': v = e.hp + e.shield; break;
        case 'close': v = -d2; break;
      }
      if (v > bestV) { bestV = v; best = e; }
    }
    return best;
  }

  private updateTowers(dt: number) {
    for (const t of this.towers) {
      t.fireT += dt;
      if (t.type === 'beacon') { t.aim += dt * 0.8; continue; }
      const s = Game.stats(t);
      t.cd -= dt;
      const target = this.findTarget(t, s);
      if (target) {
        const want = Math.atan2(target.x - t.x, target.z - t.z);
        let diff = want - t.aim;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        t.aim += diff * Math.min(1, dt * 14);
        t.aimY = target.y;
      }
      if (t.cd > 0 || !target) continue;
      t.cd = 1 / (s.rate * (1 + t.buffRate));
      t.fireT = 0;
      this.fire(t, s, target);
    }
  }

  private fire(t: Tower, s: TowerStats, target: Enemy) {
    const mul = 1 + t.buffDmg;
    const my = t.type === 'mortar' ? 0.9 : 0.75;
    this.events.push({ k: 'shoot', t, x: t.x, y: my, z: t.z });
    switch (t.type) {
      case 'pulse': {
        const crit = !!s.crit && Math.random() < s.crit;
        this.addProj('bolt', t, target, s, s.dmg * mul * (crit ? 3 : 1), 16, crit);
        break;
      }
      case 'cryo':
        this.addProj('frost', t, target, s, s.dmg * mul, 11, false);
        break;
      case 'mortar': {
        const T = 0.95;
        target.path.sample(Math.min(target.path.length, target.d + target.speed * (1 - target.slow) * (target.stunT > 0 ? 0 : T)), this.tmp);
        const p = this.addProj('shell', t, null, s, s.dmg * mul, 0, false);
        p.tx = this.tmp.x; p.tz = this.tmp.z; p.ty = 0; p.T = T;
        break;
      }
      case 'arc': {
        const hit = new Set<Enemy>();
        const pts: number[] = [t.x, 1.05, t.z];
        let cur: Enemy | null = target;
        let dmg = s.dmg * mul;
        for (let i = 0; i <= (s.chain || 0) && cur; i++) {
          hit.add(cur);
          pts.push(cur.x, cur.y + 0.25, cur.z);
          this.damage(cur, dmg, t, { shieldMul: s.shieldMul });
          if (s.stun && cur.alive) cur.stunT = Math.max(cur.stunT, cur.def.boss ? s.stun * 0.3 : s.stun);
          const from: Enemy = cur;
          cur = null;
          let bd = 1.8 * 1.8;
          for (const e of this.enemies) {
            if (hit.has(e) || !this.targetable(e, s)) continue;
            const d2 = (e.x - from.x) ** 2 + (e.z - from.z) ** 2;
            if (d2 < bd) { bd = d2; cur = e; }
          }
          dmg *= 0.88;
        }
        this.events.push({ k: 'arc', pts, color: 0xc68bff });
        break;
      }
      case 'rail': {
        const dx = target.x - t.x, dz = target.z - t.z;
        const len = Math.hypot(dx, dz) || 1;
        const ux = dx / len, uz = dz / len;
        const x1 = t.x + ux * s.range, z1 = t.z + uz * s.range;
        for (const e of this.enemies) {
          if (!this.targetable(e, s)) continue;
          const px = e.x - t.x, pz = e.z - t.z;
          const along = px * ux + pz * uz;
          if (along < 0 || along > s.range) continue;
          const perp = Math.abs(px * uz - pz * ux);
          if (perp > 0.38 + e.def.size * 0.4) continue;
          if (s.execute && !e.def.boss && e.hp / e.maxHp < s.execute) {
            this.damage(e, e.hp + e.shield + 1e6, t, { armorPierce: true });
          } else this.damage(e, s.dmg * mul, t, { armorPierce: true });
        }
        this.events.push({ k: 'rail', x0: t.x, z0: t.z, x1, z1 });
        break;
      }
    }
  }

  private addProj(kind: Projectile['kind'], t: Tower | null, target: Enemy | null, s: TowerStats, dmg: number, speed: number, crit: boolean) {
    const sx = t ? t.x : 0, sz = t ? t.z : 0;
    const sy = t?.type === 'mortar' ? 0.9 : 0.8;
    const p: Projectile = {
      uid: UID++, kind, tower: t, x: sx, y: sy, z: sz, sx, sy, sz,
      tx: target ? target.x : sx, tz: target ? target.z : sz, ty: target ? target.y + 0.25 : 0,
      target, speed, t: 0, T: 1, dmg, stats: s, crit, alive: true,
    };
    this.projectiles.push(p);
    return p;
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      if (p.kind === 'bolt' || p.kind === 'frost') {
        if (p.target && p.target.alive) { p.tx = p.target.x; p.tz = p.target.z; p.ty = p.target.y + 0.25; }
        const dx = p.tx - p.x, dy = p.ty - p.y, dz = p.tz - p.z;
        const dist = Math.hypot(dx, dy, dz);
        const step = p.speed * dt;
        if (dist <= step + 0.05) {
          p.alive = false;
          p.x = p.tx; p.y = p.ty; p.z = p.tz;
          if (p.kind === 'bolt') {
            if (p.target && p.target.alive) {
              this.damage(p.target, p.dmg, p.tower, { crit: p.crit });
            }
          } else {
            this.frostBurst(p);
          }
        } else {
          p.x += dx / dist * step; p.y += dy / dist * step; p.z += dz / dist * step;
        }
      } else {
        // ballistic shell / bomblet
        p.t += dt;
        const k = Math.min(1, p.t / p.T);
        p.x = p.sx + (p.tx - p.sx) * k;
        p.z = p.sz + (p.tz - p.sz) * k;
        const arcH = p.kind === 'shell' ? 2.6 : 0.8;
        p.y = p.sy + (p.ty - p.sy) * k + Math.sin(k * Math.PI) * arcH;
        if (k >= 1) {
          p.alive = false;
          this.explode(p);
        }
      }
    }
  }

  private frostBurst(p: Projectile) {
    const s = p.stats;
    const r = s.aoe || 0.8;
    this.events.push({ k: 'frost', x: p.x, y: p.y, z: p.z, r });
    for (const e of this.enemies) {
      if (!e.alive || !e.revealed) continue;
      if ((e.x - p.x) ** 2 + (e.z - p.z) ** 2 > r * r) continue;
      const slow = e.def.boss ? (s.slow || 0) * 0.5 : (s.slow || 0);
      e.slow = Math.max(e.slowT > 0 ? e.slow : 0, slow);
      e.slowT = Math.max(e.slowT, s.slowDur || 1.5);
      if (s.brittle) e.brittle = Math.max(e.brittle, s.brittle);
      this.damage(e, p.dmg, p.tower, {});
    }
  }

  private explode(p: Projectile) {
    const s = p.stats;
    const r = p.kind === 'shell' ? (s.splash || 1) : 0.65;
    this.events.push({ k: 'boom', x: p.x, z: p.z, r, color: p.kind === 'shell' ? 0xffa62b : 0xffc864 });
    for (const e of this.enemies) {
      if (!e.alive || e.flying || !e.revealed) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d > r + e.def.size * 0.4) continue;
      const fall = d < r * 0.4 ? 1 : 0.6;
      this.damage(e, p.dmg * fall, p.tower, {});
    }
    if (p.kind === 'shell' && s.cluster) {
      for (let i = 0; i < s.cluster; i++) {
        const a = (i / s.cluster) * Math.PI * 2 + Math.random();
        const rr = 0.6 + Math.random() * 0.6;
        const b = this.addProj('bomblet', p.tower, null, s, p.dmg * 0.38, 0, false);
        b.sx = p.x; b.sz = p.z; b.sy = 0.1; b.x = p.x; b.z = p.z;
        b.tx = p.x + Math.cos(a) * rr; b.tz = p.z + Math.sin(a) * rr; b.ty = 0; b.T = 0.4;
      }
    }
    if (p.kind === 'shell' && s.burnDps) {
      this.burns.push({ x: p.x, z: p.z, r: r * 0.8, dps: s.burnDps * (p.dmg / s.dmg), t: 0, T: s.burnDur || 3, tower: p.tower });
    }
  }

  private updateBurns(dt: number) {
    if (!this.burns.length) return;
    for (const b of this.burns) {
      b.t += dt;
      for (const e of this.enemies) {
        if (!e.alive || e.flying) continue;
        if ((e.x - b.x) ** 2 + (e.z - b.z) ** 2 <= b.r * b.r) {
          this.damage(e, b.dps * dt, b.tower, { armorPierce: true, quiet: true });
        }
      }
    }
    this.burns = this.burns.filter((b) => b.t < b.T);
  }

  private updateStrikes(dt: number) {
    if (!this.strikes.length) return;
    for (const s of this.strikes) {
      s.t -= dt;
      if (s.t <= 0) {
        const r = 1.8;
        const dmg = 140 + 45 * this.wave;
        this.events.push({ k: 'boom', x: s.x, z: s.z, r, color: 0xff3df0 });
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - s.x, e.z - s.z) <= r + e.def.size * 0.4) {
            e.revealed = true;
            this.damage(e, dmg, null, { armorPierce: true });
          }
        }
      }
    }
    this.strikes = this.strikes.filter((s) => s.t > 0);
  }

  damage(e: Enemy, amount: number, t: Tower | null, o: { armorPierce?: boolean; shieldMul?: number; crit?: boolean; quiet?: boolean; hero?: boolean }) {
    if (!e.alive || amount <= 0) return;
    if (e.slowT > 0 && e.brittle > 0) amount *= 1 + e.brittle;
    let dealt = 0;
    if (e.shield > 0) {
      const sm = o.shieldMul || 1;
      const sAmt = amount * sm;
      if (sAmt <= e.shield) {
        e.shield -= sAmt; dealt += amount; amount = 0;
      } else {
        const used = e.shield / sm;
        amount -= used; dealt += used; e.shield = 0;
        this.events.push({ k: 'shieldBreak', e });
      }
      e.shieldRegenT = 3;
    }
    if (amount > 0) {
      if (!o.armorPierce && e.armor > 0) amount = Math.max(amount - e.armor, amount * 0.25);
      e.hp -= amount; dealt += amount;
    }
    e.shieldRegenT = 3;
    if (!o.quiet) {
      e.hitT = 0.12;
      this.events.push({ k: 'hit', x: e.x, y: e.y + 0.3, z: e.z, color: e.def.color, big: dealt > 60, dmg: dealt, crit: !!o.crit });
    }
    if (t) t.dmgDone += dealt;
    if (o.hero) this.heroXp(dealt * 0.3);
    if (e.hp <= 0.001) { if (o.hero && this.hero) this.hero.kills++; this.kill(e, t); }
  }

  private kill(e: Enemy, t: Tower | null) {
    e.alive = false;
    e.hp = 0;
    const cover = this.beaconCover(e.x, e.z);
    const bounty = Math.round(e.bounty * cover.bounty * (this.rules?.goldMul || 1));
    this.credits += bounty;
    this.stats.earned += bounty;
    this.stats.kills++;
    this.score += bounty * 10;
    if (t) t.kills++;
    // kill streaks: kills close together build a combo; every 5th pays a bonus
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = 0.55;
    if (this.combo > this.stats.bestCombo) this.stats.bestCombo = this.combo;
    let comboBonus = 0;
    if (this.combo >= 5 && this.combo % 5 === 0) {
      comboBonus = Math.min(4, this.combo / 5);
      this.credits += comboBonus;
      this.stats.earned += comboBonus;
      this.score += comboBonus * 20;
    }
    const close = Math.hypot(e.x - this.core.x, e.z - this.core.z) < 2.6;
    this.events.push({ k: 'kill', e, bounty, combo: this.combo, comboBonus, close });
    if (e.def.splits) {
      const hpMul = e.maxHp / e.def.hp * 0.75;
      for (let i = 0; i < e.def.splits; i++) {
        const c = this.spawnEnemy('skitter', e.pathIdx, e.wave, hpMul, 0.3, Math.max(0, e.d - 0.25 * i), e);
        c.bounty = 1;
        c.stunT = 0.25;
      }
    }
  }

  // ---------- hero ----------
  heroStats() {
    const h = this.hero!;
    const m = (1 + 0.15 * this.mods.hero) * (1 + 0.28 * (h.level - 1));
    return { dmg: 15 * m, rate: 1.25, reach: 0.95, hold: 2, speed: 2.7 };
  }

  /** Send the hero to a spot. Only road tiles are allowed. */
  moveHero(x: number, z: number): boolean {
    const h = this.hero;
    if (!h || h.dead || this.phase === 'won' || this.phase === 'lost') return false;
    const { tx, tz } = this.worldToTile(x, z);
    const v = this.tileAt(tx, tz);
    if (v !== 1 && v !== 3 && v !== 4) return false;
    const c = this.tileCenter(tx, tz);
    h.gx = c.x; h.gz = c.z;
    h.moving = true;
    this.releaseHeld();
    this.events.push({ k: 'heroMove', x: c.x, z: c.z });
    return true;
  }

  private heroXp(n: number) {
    const h = this.hero;
    if (!h || h.level >= HERO_MAX) return;
    h.xp += n;
    while (h.level < HERO_MAX && h.xp >= HERO_XP[h.level]) {
      h.level++;
      const k = h.hp / h.maxHp;
      h.maxHp = 230 * (1 + 0.15 * this.mods.hero) * (1 + 0.25 * (h.level - 1));
      h.hp = Math.min(h.maxHp, h.maxHp * k + h.maxHp * 0.3);
      this.events.push({ k: 'heroLevel', lvl: h.level });
    }
  }

  private releaseHeld() {
    const h = this.hero;
    if (!h) return;
    for (const e of h.held) e.held = false;
    h.held = [];
  }

  private updateHero(dt: number) {
    const h = this.hero!;
    h.swingT = Math.max(0, h.swingT - dt);
    h.spinT = Math.max(0, h.spinT - dt);
    h.hurtT = Math.max(0, h.hurtT - dt);
    if (h.dead) {
      h.respawnT -= dt;
      if (h.respawnT <= 0) {
        h.dead = false;
        h.hp = h.maxHp;
        h.x = h.gx = h.homeX; h.z = h.gz = h.homeZ;
        h.moving = false;
        this.events.push({ k: 'heroRevive', x: h.x, z: h.z });
      }
      return;
    }
    const st = this.heroStats();
    if (h.moving) {
      const dx = h.gx - h.x, dz = h.gz - h.z;
      const d = Math.hypot(dx, dz);
      const step = st.speed * dt;
      if (d <= step) { h.x = h.gx; h.z = h.gz; h.moving = false; }
      else { h.x += dx / d * step; h.z += dz / d * step; h.face = Math.atan2(dx, dz); }
    }
    // hold enemies that touch him (not bosses, not flyers)
    for (const e of h.held) e.held = false;
    h.held = h.held.filter((e) => e.alive && !h.moving && Math.hypot(e.x - h.x, e.z - h.z) < 0.75 + e.def.size * 0.5);
    if (!h.moving) {
      for (const e of this.enemies) {
        if (h.held.length >= st.hold) break;
        if (!e.alive || e.flying || e.def.boss || !e.revealed || h.held.includes(e)) continue;
        if (Math.hypot(e.x - h.x, e.z - h.z) < 0.5 + e.def.size * 0.5) h.held.push(e);
      }
    }
    for (const e of h.held) e.held = true;
    // take hits from what he holds, and from bosses walking past
    let dps = 0;
    for (const e of h.held) if (e.stunT <= 0) dps += (4 + e.def.points * 4) * Math.sqrt(e.maxHp / e.def.hp);
    for (const e of this.enemies) {
      if (e.alive && e.def.boss && e.stunT <= 0 && Math.hypot(e.x - h.x, e.z - h.z) < 0.9) dps += 45 * Math.sqrt(e.maxHp / e.def.hp / 2);
    }
    if (dps > 0) {
      h.hp -= dps * dt;
      h.calmT = 0;
      if (h.hurtT <= 0) h.hurtT = 0.25;
    } else {
      h.calmT += dt;
      if (h.calmT > 2.5) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.07 * dt);
    }
    if (h.hp <= 0) {
      h.hp = 0;
      h.dead = true;
      h.respawnT = h.respawnMax;
      this.releaseHeld();
      this.events.push({ k: 'heroDie', x: h.x, z: h.z });
      return;
    }
    // attack
    h.cd -= dt;
    h.specCd -= dt;
    const near: Enemy[] = [];
    for (const e of this.enemies) {
      if (!e.alive || e.flying || !e.revealed) continue;
      if (Math.hypot(e.x - h.x, e.z - h.z) <= st.reach + e.def.size * 0.4) near.push(e);
    }
    if (!near.length) return;
    near.sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
    if (!h.moving) h.face = Math.atan2(near[0].x - h.x, near[0].z - h.z);
    const boss = near.some((e) => e.def.boss);
    if (h.specCd <= 0 && (near.length >= 3 || boss)) {
      h.specCd = 13;
      h.spinT = 0.6;
      this.events.push({ k: 'heroSpin', x: h.x, z: h.z });
      for (const e of [...this.enemies]) {
        if (!e.alive || e.flying || Math.hypot(e.x - h.x, e.z - h.z) > 1.6 + e.def.size * 0.4) continue;
        e.stunT = Math.max(e.stunT, e.def.boss ? 0.4 : 1.2);
        this.damage(e, st.dmg * 3, null, { hero: true });
      }
      return;
    }
    if (h.cd > 0 || h.moving) return;
    h.cd = 1 / st.rate;
    h.swingT = 0.28;
    this.events.push({ k: 'heroSwing', x: h.x, z: h.z, face: h.face });
    for (const e of near.slice(0, 3)) this.damage(e, st.dmg, null, { hero: true });
  }

  /** Cheap snapshot of the upcoming wave for the HUD. */
  preview(n: number): { type: EnemyId; count: number }[] {
    if (this.totalWaves && n > this.totalWaves) return [];
    const def = this.waveDef(n);
    const m = new Map<EnemyId, number>();
    for (const g of def.groups) m.set(g.type, (m.get(g.type) || 0) + g.count);
    return [...m.entries()].map(([type, count]) => ({ type, count }));
  }

  static isNewAt(type: EnemyId, n: number) { return UNLOCK[type] === n; }
}
