// Plays the game in a phone-sized browser and saves the 8 raw App Store shots.
// Then run: npm run store:shots
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = 5199;
const URL = `http://127.0.0.1:${PORT}/`;
const MAPS = ['boot', 'spiral', 'twin', 'sunny', 'gauntlet', 'dunes', 'bog', 'canyon', 'overclock', 'grove', 'peaks', 'thorn'];

const save = {
  stars: Object.fromEntries(MAPS.map((id) => [id, { easy: 3, normal: 3, hard: 2 }])),
  endless: { boot: 18, sunny: 12 },
  settings: { sfx: 0, music: 0, quality: 'high', dmg: true, buzz: false },
  tut: true,
  diff: 'normal',
  map: 'sunny',
  chal: Object.fromEntries(MAPS.map((id) => [id, { heroic: true, iron: id === 'boot' || id === 'sunny' }])),
  daily: {},
  perks: { pulse: 2, hero: 1, keep: 1 },
  heroTip: true,
  t: Date.now(),
};

function startVite() {
  const proc = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: process.cwd(),
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  const ready = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('vite did not start\n' + log)), 30000);
    const on = (buf) => {
      log += buf.toString();
      if (log.includes('Local:') || log.includes(`:${PORT}`)) {
        clearTimeout(t);
        resolve();
      }
    };
    proc.stdout.on('data', on);
    proc.stderr.on('data', on);
    proc.on('exit', (code) => {
      clearTimeout(t);
      reject(new Error('vite exited ' + code + '\n' + log));
    });
  });
  return { proc, ready };
}

async function boot(page) {
  await page.addInitScript((raw) => localStorage.setItem('bramblekeep.v1', raw), JSON.stringify(save));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__bk && window.__bk.screen === 'title', null, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

async function startMap(page, index) {
  await page.evaluate((i) => {
    const app = window.__bk;
    app.speed = 1;
    app.showMaps();
    app.mapSel = i;
    app.mode = 'campaign';
    app.diff = 'easy';
    const start = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Start');
    start.click();
  }, index);
  await page.waitForFunction(() => window.__bk.screen === 'play' && window.__bk.game && !window.__bk.demo);
  await page.waitForTimeout(500);
}

/** Fill a map with towers and a crowd, freeze the sim, and fire coin pops. */
async function stageBattle(page, { boss = false, hero = false, panel = false, calm = false, zoom = 0.92 } = {}) {
  await page.evaluate(({ boss, hero, panel, calm, zoom }) => {
    const app = window.__bk;
    const g = app.game;
    app.speed = 0;
    app.tutStep = -1;
    app.hintText(null);
    g.credits = 80000;
    g.lives = g.maxLives = 20;
    g.phase = 'running';
    g.wave = Math.max(1, g.totalWaves - 1);
    g.nextTimer = 8;
    g.queue.length = 0;
    for (const id of ['mite', 'skitter', 'swarm', 'brute', 'warden', 'splitter', 'wisp', 'phantom', 'medic', 'colossus']) g.seenEnemies.add(id);

    const order = calm
      ? ['pulse', 'cryo']
      : ['pulse', 'cryo', 'arc', 'mortar', 'rail', 'beacon', 'pulse', 'mortar', 'arc', 'cryo', 'rail', 'beacon'];
    const built = [];
    let n = 0;
    for (let tz = 0; tz < g.h && n < order.length; tz++) {
      for (let tx = 0; tx < g.w && n < order.length; tx++) {
        if (!g.canBuild(tx, tz)) continue;
        const t = g.build(order[n], tx, tz);
        if (!t) continue;
        const cap = panel && n === 0 ? 3 : calm ? 2 : 4;
        while (t.level < cap) g.upgrade(t, n % 2);
        built.push(t);
        n++;
      }
    }
    if (!calm) {
      const kinds = ['mite', 'mite', 'skitter', 'swarm', 'swarm', 'brute', 'wisp', 'splitter', 'mite', 'warden', 'medic', 'skitter'];
      for (let i = 0; i < (boss ? 14 : 20); i++) {
        const path = i % g.paths.length;
        const len = g.paths[path].length;
        const weak = i % 6 === 0;
        g.spawnEnemy(kinds[i % kinds.length], path, 6, weak ? 0.35 : 18, 1, 0.6 + (i % 7) * (len / 9));
      }
      if (boss) {
        const len = g.paths[0].length;
        g.spawnEnemy('colossus', 0, 8, 8, 1, len * 0.38);
      }
    }
    app.world.ft.clear();
    for (let s = 0; s < (calm ? 8 : 36); s++) {
      g.update(1 / 30);
      for (const ev of g.events) {
        if (ev.k === 'newEnemy' || ev.k === 'win' || ev.k === 'lose' || ev.k === 'wave' || ev.k === 'upgrade' || ev.k === 'build') continue;
        try { app.handleEvent(ev); } catch { /* a visual effect is optional */ }
      }
      g.events.length = 0;
    }
    const h = g.hero;
    if (h && !calm) {
      const path = g.paths[0];
      const tmp = { x: 0, z: 0, dx: 0, dz: 0 };
      path.sample(path.length * (boss ? 0.38 : 0.45), tmp);
      h.x = tmp.x; h.z = tmp.z; h.gx = tmp.x; h.gz = tmp.z; h.moving = false; h.level = hero ? 4 : 2; h.dead = false;
      if (hero) app.world.onEvent({ k: 'heroSpin', x: h.x, z: h.z });
    }
    if (boss && g.enemies.some((e) => e.def.boss)) {
      const b = g.enemies.find((e) => e.def.boss);
      app.world.onEvent({ k: 'strike', x: b.x, z: b.z });
    }
    app.world.zoom = zoom;
    app.speed = 1;
    g.credits = calm ? 160 : 240;
    g.lives = calm ? 20 : 16;
    if (calm) g.wave = 1;
    if (g.abilities) { g.abilities.strike.cd = 0; g.abilities.emp.cd = 0; }
    app.deselect();
    if (panel && built[0]) {
      app.select(built[0]);
      app.renderPanel();
    }
    for (const k of ['bannerEl', 'toastEl', 'hintEl', 'introEl']) {
      app[k]?.remove();
      app[k] = null;
    }
    app.introQ.length = 0;
    document.querySelectorAll('.banner,.toast,.hint,.intro').forEach((e) => e.remove());
  }, { boss, hero, panel, calm, zoom });
  await page.waitForTimeout(hero || boss ? 280 : 240);
}

async function shoot(page, name) {
  await page.screenshot({ path: `store/raw/${name}.png`, type: 'png' });
  console.log('saved', name);
}

const vite = startVite();
let browser;
try {
  await vite.ready;
  mkdirSync('store/raw', { recursive: true });
  browser = await chromium.launch({
    headless: true,
    args: ['--use-angle=default', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 3,
  });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await boot(page);

  // 1 big battle
  await startMap(page, 3);
  await stageBattle(page, { zoom: 0.9 });
  await shoot(page, '1');

  // 2 tower power choice
  await startMap(page, 3);
  await stageBattle(page, { panel: true, zoom: 0.95 });
  await shoot(page, '2');

  // 3 hero
  await startMap(page, 3);
  await stageBattle(page, { hero: true, zoom: 0.5 });
  await shoot(page, '3');

  // 4 boss
  await startMap(page, 11);
  await stageBattle(page, { boss: true, zoom: 0.88 });
  await shoot(page, '4');

  // 5 maps
  await page.evaluate(() => { window.__bk.quit(); });
  await page.waitForTimeout(600);
  await shoot(page, '5');

  // 6 upgrades
  await page.evaluate(() => { window.__bk.showPerks(); });
  await page.waitForTimeout(400);
  await shoot(page, '6');

  // 7 daily
  await page.evaluate(() => { window.__bk.showDaily(); });
  await page.waitForTimeout(400);
  await shoot(page, '7');

  // 8 calm map
  await startMap(page, 0);
  await stageBattle(page, { calm: true, zoom: 1.05 });
  await shoot(page, '8');
} finally {
  if (browser) await browser.close();
  spawn('taskkill', ['/pid', String(vite.proc.pid), '/f', '/t'], { shell: true });
}
