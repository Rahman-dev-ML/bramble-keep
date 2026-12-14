import { ENEMIES, EnemyId, UNLOCK } from './data';

export interface WaveGroup {
  type: EnemyId;
  count: number;
  interval: number; // seconds between spawns
  delay: number;    // seconds from wave start
  spawn: number;    // spawn index (-1 = alternate)
}
export interface WaveDef { n: number; groups: WaveGroup[]; boss: boolean; hpMul: number; bountyMul: number; }

// Small deterministic RNG so the same map always has the same waves (players can learn them).
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hpScale(n: number): number {
  const k = n - 1;
  return 1 + 0.05 * k + 0.021 * k * k;
}

const BASIC: EnemyId[] = ['mite', 'skitter', 'swarm', 'brute', 'wisp', 'warden', 'splitter', 'medic', 'phantom'];

export function buildWave(n: number, total: number, mapSeed: number, spawns: number): WaveDef {
  const rng = mulberry(mapSeed * 977 + n * 131);
  const groups: WaveGroup[] = [];
  const unlocked = BASIC.filter((e) => UNLOCK[e] <= n);
  const isFinal = n === total;
  const boss = n % 10 === 0 || isFinal;
  let budget = 9 + 3.4 * n + (n > 15 ? (n - 15) * 1.2 : 0);
  if (boss) budget *= 0.55;

  const addGroup = (type: EnemyId, pts: number, delay: number) => {
    const def = ENEMIES[type];
    const count = Math.max(1, Math.round(pts / def.points));
    const interval = type === 'swarm' ? 0.28 : Math.max(0.45, Math.min(1.3, 0.9 / Math.sqrt(def.speed) * (def.points > 2 ? 1.5 : 1)));
    groups.push({ type, count, interval, delay, spawn: spawns > 1 ? -1 : 0 });
    return count * interval;
  };

  // New enemy gets its own spotlight group first.
  const fresh = unlocked.find((e) => UNLOCK[e] === n);
  let t = 0;
  if (n <= 2) {
    addGroup('mite', budget, 0);
  } else {
    const pool = [...unlocked];
    let parts = n < 6 ? 2 : n < 14 ? 3 : 4;
    const picks: EnemyId[] = [];
    if (fresh) picks.push(fresh);
    while (picks.length < parts) {
      const e = pool[Math.floor(rng() * pool.length)];
      if (picks.length >= 1 && picks[picks.length - 1] === e && pool.length > 1) continue;
      picks.push(e);
    }
    const share = budget / picks.length;
    for (const p of picks) {
      const dur = addGroup(p, share, t);
      t += dur * (0.45 + rng() * 0.3); // groups overlap a little
    }
  }
  if (boss) {
    groups.push({ type: 'colossus', count: n >= 25 ? 2 : 1, interval: 6, delay: t + 1.5, spawn: spawns > 1 ? -1 : 0 });
  }
  const bountyMul = 1 + 0.025 * (n - 1);
  return { n, groups, boss, hpMul: hpScale(n), bountyMul };
}
