// Headless balance tester: plays every map with simple bots and reports results.
import { Difficulty, MAPS, TOWERS, TowerId, heroicRules, ironRules, dailyPlan, Rules } from '../src/sim/data';
import { Game } from '../src/sim/game';

type BotKind = 'good' | 'ok' | 'weak';

function coverage(g: Game, tx: number, tz: number, range: number, air: boolean) {
  const c = g.tileCenter(tx, tz);
  let n = 0;
  const tmp = { x: 0, z: 0, dx: 0, dz: 0 };
  for (const p of air ? g.flyPaths : g.paths) {
    for (let d = 0; d < p.length; d += 0.25) {
      p.sample(d, tmp);
      if (Math.hypot(tmp.x - c.x, tmp.z - c.z) <= range) n++;
    }
  }
  return n;
}

function bestSpot(g: Game, type: TowerId): { tx: number; tz: number; score: number } | null {
  const s = TOWERS[type].levels[0];
  let best: { tx: number; tz: number; score: number } | null = null;
  for (let tz = 0; tz < g.h; tz++) for (let tx = 0; tx < g.w; tx++) {
    if (!g.canBuild(tx, tz)) continue;
    let score: number;
    if (type === 'beacon') {
      score = 0;
      const c = g.tileCenter(tx, tz);
      for (const t of g.towers) if (t.type !== 'beacon' && Math.hypot(t.x - c.x, t.z - c.z) <= s.range) score += t.spent;
      score += coverage(g, tx, tz, s.range, false) * 0.5;
    } else {
      score = (s.ground ? coverage(g, tx, tz, s.range, false) : 0) + (s.air ? coverage(g, tx, tz, s.range, true) * 4 : 0);
      if (type === 'mortar') score -= coverage(g, tx, tz, s.minRange || 0, false);
      // prefer spots nearer the core a bit (later on the path)
      const c = g.tileCenter(tx, tz);
      score += 3 / (1 + Math.hypot(c.x - g.core.x, c.z - g.core.z));
    }
    if (!best || score > best.score) best = { tx, tz, score };
  }
  return best;
}

function play(mapIdx: number, diff: Difficulty, bot: BotKind, seed = 1) {
  let r = seed;
  Math.random = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  const R = process.env.RULES;
  const rules: Rules | undefined = R && R.startsWith('daily:') ? dailyPlan(R.slice(6)).rules : R === 'heroic' ? heroicRules() : R === 'iron' ? ironRules(MAPS[mapIdx]) : undefined;
  const g = new Game(MAPS[mapIdx], diff, false, { hero: process.env.HERO !== '0', rules });
  (g as any).hpX = Number(process.env.HPX || 1);
  const order0: TowerId[] = bot === 'weak' ? ['pulse'] :
    ['pulse', 'pulse', 'cryo', 'mortar', 'arc', 'pulse', 'beacon', 'rail', 'mortar', 'arc', 'cryo', 'rail', 'pulse', 'mortar', 'beacon', 'rail', 'arc'];
  const order = order0.filter((t) => g.allowed(t));
  let oi = 0;
  const dt = 1 / 30;
  g.callWave();
  let think = 0;
  let minLives = g.lives;
  while (g.phase === 'running' && g.time < 4000) {
    g.update(dt);
    think -= dt;
    if (think <= 0) {
      think = bot === 'good' ? 0.5 : 2;
      // spend
      for (let guard = 0; guard < 5; guard++) {
        const want = order[oi % order.length];
        const towersN = g.towers.length;
        const upgradable = bot === 'weak' ? [] : g.towers.filter((t) => t.level < 4).sort((a, b) => a.level - b.level || b.dmgDone - a.dmgDone);
        const doUpgrade = upgradable.length > 0 && (towersN >= 4 + g.wave * 0.5 || guard % 2 === 1) && bot !== 'weak';
        if (doUpgrade) {
          const t = upgradable[0];
          const cost = g.nextUpgradeCost(t)!;
          if (g.credits >= cost) {
            g.upgrade(t, (t.uid % 2));
            continue;
          }
        }
        if (g.credits >= g.costOf(want)) {
          const spot = bestSpot(g, want);
          if (spot && g.build(want, spot.tx, spot.tz)) { oi++; continue; }
        }
        break;
      }
      // abilities
      if (bot !== 'weak' && g.enemies.length) {
        if (g.abilities.strike.cd <= 0) {
          const e = g.enemies.filter((e) => e.revealed).sort((a, b) => g.progress(b) - g.progress(a))[0];
          if (e && g.progress(e) > 0.5) g.useStrike(e.x, e.z);
        }
        if (g.abilities.emp.cd <= 0 && (g.enemies.some((e) => e.def.boss && g.progress(e) > 0.6) || g.enemies.filter((e) => g.progress(e) > 0.75).length > 6)) g.useEmp();
      }
    }
    if (bot === 'ok' && g.nextTimer > 0 && !g.enemies.length) g.callWave();
    if (process.env.LEAKLOG) for (const ev of g.events) if (ev.k === 'leak') console.log('  w' + g.wave + ' leak ' + ev.e.type + ' lives ' + g.lives + ' t' + g.time.toFixed(0));
    minLives = Math.min(minLives, g.lives);
    g.events.length = 0;
  }
  return { hero: g.hero ? `hero L${g.hero.level} k${g.hero.kills}` : '', map: MAPS[mapIdx].id, diff, bot, result: g.phase, wave: g.wave, of: g.totalWaves, lives: g.lives, max: g.maxLives, credits: Math.round(g.credits), towers: g.towers.length, lvl: g.towers.reduce((a, t) => a + t.level, 0), kills: g.stats.kills };
}

const args = process.argv.slice(2);
const R0 = process.env.RULES || '';
const maps = R0.startsWith('daily:') ? [MAPS.indexOf(dailyPlan(R0.slice(6)).map)] : args[0] ? args[0].split(',').map(Number) : MAPS.map((_, i) => i);
const diffs = (args[1] ? args[1].split(',') : ['easy', 'normal', 'hard']) as Difficulty[];
const bots = (args[2] ? args[2].split(',') : ['good', 'weak']) as BotKind[];
for (const m of maps) for (const d of diffs) for (const b of bots) {
  const res = play(m, d, b);
  console.log(`${res.map.padEnd(10)} ${d.padEnd(7)} ${b.padEnd(5)} ${res.result.padEnd(5)} wave ${res.wave}/${res.of} lives ${res.lives}/${res.max} cr ${res.credits} towers ${res.towers} lv ${res.lvl} kills ${res.kills} ${res.hero}`);
}
