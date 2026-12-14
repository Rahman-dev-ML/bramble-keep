import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import './style.css';
import { askForRating, backupSave, buzz, initNative, isNative, restoreSave } from './native';
import { Audio } from './audio';
import { dailyKey, dailyPlan, DIFF, Difficulty, ENEMIES, EnemyId, heroicRules, ironRules, MAPS, MapDef, modsFromPerks, PERK_COST, PERKS, Rules, TOWER_ORDER, TOWERS, TowerId, TowerStats } from './sim/data';
import { Game, GameEvent, HERO_MAX, TargetMode, Tower } from './sim/game';
import { rasterize } from './sim/path';
import { World } from './render/world';
import { buildPortraits, portrait } from './render/portraits';

// ------------------------------------------------------------------ save data
interface Save {
  stars: Record<string, Partial<Record<Difficulty, number>>>;
  endless: Record<string, number>;
  settings: { sfx: number; music: number; quality: 'high' | 'low'; dmg: boolean; buzz: boolean };
  tut: boolean;
  diff: Difficulty;
  map: string;
  chal: Record<string, { heroic?: boolean; iron?: boolean }>;
  daily: Record<string, { won?: boolean; tries?: number }>;
  perks: Record<string, number>;
  heroTip: boolean;
  /** last time the save was written (picks the newest copy between phone storage and iCloud) */
  t?: number;
  /** last time we asked for an App Store rating */
  rateAt?: number;
}
const SAVE_KEY = 'bramblekeep.v1';
await restoreSave(SAVE_KEY);
function loadSave(): Save {
  const d: Save = { stars: {}, endless: {}, settings: { sfx: 0.7, music: 0.45, quality: 'high', dmg: true, buzz: true }, tut: false, diff: 'normal', map: 'boot', chal: {}, daily: {}, perks: {}, heroTip: false };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } };
    }
  } catch { /* storage may be blocked */ }
  return d;
}
const save = loadSave();
function persist() {
  save.t = Date.now();
  const raw = JSON.stringify(save);
  try { localStorage.setItem(SAVE_KEY, raw); } catch { /* ignore */ }
  backupSave(SAVE_KEY, raw);
}

// Stars: 3 per map (best on any difficulty), 1 per challenge won, 1 per daily won. They buy permanent upgrades.
function earnedStars() {
  let n = 0;
  for (const m of MAPS) {
    const st = save.stars[m.id] || {};
    n += Math.max(st.easy || 0, st.normal || 0, st.hard || 0);
    const c = save.chal[m.id] || {};
    n += (c.heroic ? 1 : 0) + (c.iron ? 1 : 0);
  }
  for (const k in save.daily) if (save.daily[k].won) n++;
  return n;
}
function spentStars() {
  let n = 0;
  for (const p of PERKS) for (let i = 0; i < (save.perks[p.id] || 0); i++) n += PERK_COST[i];
  return n;
}
const freeStars = () => earnedStars() - spentStars();
type Mode = 'campaign' | 'heroic' | 'iron' | 'endless' | 'daily';
const MODE_NAME: Record<Mode, string> = { campaign: 'Campaign', heroic: 'Heroic', iron: 'Iron', endless: 'Endless', daily: 'Daily challenge' };

// ------------------------------------------------------------------ helpers
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}
const SVG = (inner: string, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const OUT = 'stroke="#5a3820" stroke-width="1.8"';
const I = {
  heart: SVG(`<path d="M12 21s-7.5-4.6-9.6-9.3C.8 8 3 4 6.8 4 9 4 10.6 5.3 12 7c1.4-1.7 3-3 5.2-3C21 4 23.2 8 21.6 11.7 19.5 16.4 12 21 12 21z" fill="#ff5a5f" ${OUT}/><path d="M6.5 7.5c-1.2.3-2 1.4-2 2.6" stroke="#fff" stroke-width="1.6" fill="none" opacity=".8"/>`, 'ico'),
  coin: SVG(`<circle cx="12" cy="12" r="9.5" fill="#ffc83d" ${OUT}/><circle cx="12" cy="12" r="6" fill="none" stroke="#d98e12" stroke-width="1.6"/><path d="M9.5 8.5c-1 .6-1.6 1.6-1.6 2.7" stroke="#fff" stroke-width="1.5" fill="none" opacity=".85"/>`, 'ico'),
  wave: SVG(`<path d="M6 22V3" ${OUT} fill="none" stroke-width="2.2"/><path d="M6.6 3.6h12l-2.8 4 2.8 4h-12z" fill="#3fa9f5" ${OUT}/>`, 'ico'),
  pause: SVG(`<rect x="5.5" y="4" width="4.5" height="16" rx="1.5" fill="#fff4dc" ${OUT}/><rect x="14" y="4" width="4.5" height="16" rx="1.5" fill="#fff4dc" ${OUT}/>`, 'ico'),
  strike: SVG(`<path d="M3 3l8.5 8.5" stroke="#ffb13d" stroke-width="3.2" fill="none"/><path d="M6 2.5l7 7.5M2.5 6l7.5 7" stroke="#ffe08a" stroke-width="1.8" fill="none"/><circle cx="15" cy="15" r="6.5" fill="#8a6a5a" ${OUT}/><circle cx="13" cy="14" r="1.6" fill="#6a4e42"/><circle cx="17" cy="17" r="1.2" fill="#6a4e42"/>`, 'ico'),
  emp: SVG(`<path d="M13.5 1.8L5 13.5h6l-1.5 8.7L19 10h-6.2z" fill="#ffe66a" ${OUT}/>`, 'ico'),
  close: SVG(`<path d="M6 6l12 12M18 6L6 18" stroke="#5a3820" stroke-width="3" fill="none"/>`, 'ico'),
  lock: SVG(`<rect x="5" y="10.5" width="14" height="10.5" rx="2.5" fill="#c9b08a" ${OUT}/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" ${OUT}/>`, 'ico lk'),
  star: SVG(`<path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8z" fill="#ffc83d" ${OUT}/>`, 'ico'),
};
const HICON = () => { const u = portrait('hero'); return u ? `<img class="pt" src="${u}" alt="" draggable="false">` : `<span class="pt dotf" style="background:#8a5a3a"></span>`; };
const ICON = {} as Record<TowerId, string>;
const EICON = {} as Record<EnemyId, string>;
function makeIcons() {
  for (const t of TOWER_ORDER) {
    const u = portrait('tower:' + t);
    ICON[t] = u ? `<img class="pt" src="${u}" alt="" draggable="false">` : `<span class="pt dotf" style="background:${hex(TOWERS[t].color)}"></span>`;
  }
  for (const e of Object.keys(ENEMIES) as EnemyId[]) {
    const u = portrait('enemy:' + e);
    EICON[e] = u ? `<img class="pt" src="${u}" alt="" draggable="false">` : `<span class="pt dotf" style="background:${hex(ENEMIES[e].color)}"></span>`;
  }
}
const MODE_LABEL: Record<TargetMode, string> = { first: 'First', last: 'Last', strong: 'Strong', close: 'Close' };
const starsHtml = (n: number) => [0, 1, 2].map((i) => `<span class="st${i < n ? '' : ' off'}">${I.star}</span>`).join('');

function statLines(s: TowerStats, next?: TowerStats): [string, string][] {
  const out: [string, string][] = [];
  const diff = (a: number | undefined, b: number | undefined, fmt: (v: number) => string) => {
    const v = fmt(a || 0);
    if (!next || b == null || Math.abs((b || 0) - (a || 0)) < 1e-6) return v;
    return `${v}<em>→ ${fmt(b)}</em>`;
  };
  const r1 = (v: number) => (Math.round(v * 10) / 10).toString();
  const pct = (v: number) => Math.round(v * 100) + '%';
  if (s.dmg > 0) out.push(['Damage', diff(s.dmg, next?.dmg, (v) => String(Math.round(v)))]);
  if (s.rate > 0) out.push(['Shots / sec', diff(s.rate, next?.rate, r1)]);
  out.push(['Range', diff(s.range, next?.range, r1)]);
  out.push(['Targets', s.air && s.ground ? 'Ground + Air' : s.ground ? 'Ground only' : 'Air only']);
  if (s.chain) out.push(['Chain jumps', diff(s.chain, next?.chain, String)]);
  if (s.slow) out.push(['Slow', diff(s.slow, next?.slow, pct)]);
  if (s.splash) out.push(['Blast size', diff(s.splash, next?.splash, r1)]);
  if (s.crit) out.push(['Crit chance', pct(s.crit)]);
  if (s.stun) out.push(['Stun', s.stun + 's']);
  if (s.brittle) out.push(['Brittle', '+' + pct(s.brittle)]);
  if (s.cluster) out.push(['Bomblets', String(s.cluster)]);
  if (s.burnDps) out.push(['Burn', s.burnDps + '/s']);
  if (s.execute) out.push(['Execute', 'below ' + pct(s.execute)]);
  if (s.buffDmg) out.push(['Ally damage', diff(s.buffDmg, next?.buffDmg, (v) => '+' + pct(v))]);
  if (s.buffRate) out.push(['Ally fire rate', diff(s.buffRate, next?.buffRate, (v) => '+' + pct(v))]);
  if (s.bountyMul) out.push(['Gold bonus', 'x' + s.bountyMul]);
  return out;
}

const PREVIEW_COL: Record<string, [string, string, string, string]> = {
  boot: ['#8cc75c', '#e8cd96', '#4f9e3c', '#c9a46a'],
  spiral: ['#86c45e', '#e6c991', '#e98fb5', '#c49f66'],
  twin: ['#97cb5e', '#ead098', '#6ab64a', '#c9a46a'],
  gauntlet: ['#bdb85e', '#dfb983', '#d65a30', '#b98c58'],
  overclock: ['#e8f0f4', '#c9b393', '#356b4e', '#a68e6d'],
  sunny: ['#a3d65c', '#f0d89c', '#f7c948', '#cfa968'],
  dunes: ['#e8cf8e', '#c99a62', '#6fae4c', '#a77a48'],
  bog: ['#6fae7a', '#b9a27c', '#2f7a5c', '#937c58'],
  canyon: ['#d89a68', '#f0cf9e', '#7aa84a', '#c99c68'],
  grove: ['#5fae5a', '#d8bf8c', '#246b3c', '#b29462'],
  peaks: ['#eaf2f7', '#bfa98a', '#2f6a52', '#9c8466'],
  thorn: ['#8f9ed0', '#dcc5a0', '#7a5ab0', '#b49a74'],
};
function drawMapPreview(cv: HTMLCanvasElement, m: MapDef) {
  const W = 320, H = 200;
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  const [grass, sand, tree, edge] = PREVIEW_COL[m.id] || PREVIEW_COL.boot;
  const s = Math.min((W - 16) / m.w, (H - 16) / m.h);
  const ox = (W - m.w * s) / 2, oy = (H - m.h * s) / 2;
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#8fd0f5'); sky.addColorStop(1, '#dff2fb');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.fillStyle = '#9a6a44';
  g.beginPath(); g.roundRect(ox - 4, oy - 2, m.w * s + 8, m.h * s + 10, 10); g.fill();
  g.fillStyle = grass;
  g.beginPath(); g.roundRect(ox - 4, oy - 4, m.w * s + 8, m.h * s + 8, 10); g.fill();
  const line = (w: number, col: string) => {
    g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round';
    for (const p of m.paths) {
      g.beginPath();
      p.forEach(([x, z], i) => { const px = ox + (x + 0.5) * s, pz = oy + (z + 0.5) * s; if (i) g.lineTo(px, pz); else g.moveTo(px, pz); });
      g.stroke();
    }
  };
  line(s * 0.95, edge); line(s * 0.78, sand);
  for (const [x, z] of m.blocked) {
    g.fillStyle = tree;
    g.beginPath(); g.arc(ox + (x + 0.5) * s, oy + (z + 0.45) * s, s * 0.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.25)';
    g.beginPath(); g.arc(ox + (x + 0.4) * s, oy + (z + 0.33) * s, s * 0.14, 0, 7); g.fill();
  }
  for (const p of m.paths) {
    const [x, z] = p[0];
    g.fillStyle = '#6e645c';
    g.beginPath(); g.arc(ox + (x + 0.5) * s, oy + (z + 0.5) * s, s * 0.42, 0, 7); g.fill();
    g.fillStyle = '#2a2026';
    g.beginPath(); g.arc(ox + (x + 0.5) * s, oy + (z + 0.55) * s, s * 0.22, 0, 7); g.fill();
  }
  const c = m.paths[0][m.paths[0].length - 1];
  const cx = ox + (c[0] + 0.5) * s, cz = oy + (c[1] + 0.5) * s;
  g.fillStyle = '#e8dcc6'; g.strokeStyle = '#5a3820'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(cx - s * 0.42, cz - s * 0.25, s * 0.84, s * 0.6, 3); g.fill(); g.stroke();
  g.fillStyle = '#e0503c';
  g.beginPath(); g.moveTo(cx - s * 0.5, cz - s * 0.2); g.lineTo(cx, cz - s * 0.75); g.lineTo(cx + s * 0.5, cz - s * 0.2); g.closePath(); g.fill(); g.stroke();
}

// ------------------------------------------------------------------ app
type Screen = 'title' | 'maps' | 'howto' | 'settings' | 'play' | 'pause' | 'end' | 'perks' | 'daily';

class App {
  canvas = document.getElementById('gl') as HTMLCanvasElement;
  ui = document.getElementById('ui') as HTMLDivElement;
  world = new World(this.canvas, document.getElementById('float') as HTMLDivElement);
  audio = new Audio();
  game: Game | null = null;
  demo = false;
  screen: Screen = 'title';
  prevScreen: Screen = 'title';
  speed = 1;
  acc = 0;
  slowT = 0;
  heartT = 0;
  waveT0 = 0;
  coinsFlying = 0;
  last = performance.now();
  selected: Tower | null = null;
  placing: TowerId | null = null;
  strikeArmed = false;
  radialTile: { tx: number; tz: number } | null = null;
  mapSel = MAPS.findIndex((m) => m.id === save.map);
  diff: Difficulty = save.diff;
  mode: Mode = 'campaign';
  curMode: Mode = 'campaign';
  curDaily = '';
  starsBefore = 0;
  endTimer = -1;
  // HUD refs
  hud: HTMLDivElement | null = null;
  h: Record<string, HTMLElement> = {};
  towerBtns = new Map<TowerId, HTMLButtonElement>();
  panel: HTMLDivElement | null = null;
  panelKey = '';
  radial: HTMLDivElement | null = null;
  overlay: HTMLDivElement | null = null;
  introQ: EnemyId[] = [];
  introT = 0;
  introEl: HTMLDivElement | null = null;
  bannerEl: HTMLDivElement | null = null;
  toastEl: HTMLDivElement | null = null;
  hintEl: HTMLDivElement | null = null;
  placingEl: HTMLDivElement | null = null;
  tutStep = -1;
  lastVals: Record<string, string> = {};
  pointers = new Map<number, { x: number; y: number; sx: number; sy: number; type: string }>();
  dragging = false;
  pinch: { d: number; z: number } | null = null;
  hoverPos: { x: number; y: number } | null = null;

  constructor() {
    if (this.mapSel < 0) this.mapSel = 0;
    buildPortraits();
    makeIcons();
    this.world.setQuality(save.settings.quality);
    this.world.showDmg = save.settings.dmg;
    this.audio.setVolumes(save.settings.sfx, save.settings.music);
    window.addEventListener('resize', () => this.layout());
    this.bindInput();
    this.startDemo();
    this.showTitle();
    this.layout();
    requestAnimationFrame(() => this.loop());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.screen === 'play') this.showPause(); });
    initNative(() => { if (this.screen === 'play') this.showPause(); this.audio.suspend(); }, () => this.audio.resumeIfUnlocked());
  }

  // ---------------------------------------------------------------- layout
  layout() {
    const w = window.innerWidth, h = window.innerHeight;
    if (this.screen === 'play' || this.screen === 'pause' || this.screen === 'end') {
      const top = this.h.top ? this.h.top.getBoundingClientRect().bottom + 8 : 60;
      const bot = this.h.bottom ? h - this.h.bottom.getBoundingClientRect().top + 8 : 120;
      this.world.margins = { top, bottom: bot, left: 8, right: 8 };
    } else {
      this.world.margins = { top: h * 0.08, bottom: h * 0.08, left: 0, right: 0 };
    }
    this.world.resize(w, h);
  }

  // ---------------------------------------------------------------- demo board behind menus
  startDemo() {
    const m = MAPS[Math.floor(Math.random() * MAPS.length)];
    const g = new Game(m, 'easy', true);
    g.credits = 1e6;
    g.lives = g.maxLives = 1e6;
    g.hpX = 0.55;
    const spots: { tx: number; tz: number }[] = [];
    for (let z = 0; z < m.h; z++) for (let x = 0; x < m.w; x++) {
      if (!g.canBuild(x, z)) continue;
      let near = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g.tileAt(x + dx, z + dz) === 1) near++;
      if (near) spots.push({ tx: x, tz: z });
    }
    spots.sort(() => Math.random() - 0.5);
    spots.slice(0, 9).forEach((s, i) => {
      const t = g.build(TOWER_ORDER[i % 6], s.tx, s.tz);
      if (t) { const lv = 1 + Math.floor(Math.random() * 4); for (let k = 1; k < lv; k++) g.upgrade(t, Math.random() < 0.5 ? 0 : 1); }
    });
    g.events.length = 0;
    g.callWave();
    this.game = g;
    this.demo = true;
    this.world.load(g);
    this.world.idleSpin = true;
    this.world.zoom = 0.92;
  }

  // ---------------------------------------------------------------- screens
  setOverlay(node: HTMLDivElement | null) {
    this.overlay?.remove();
    this.overlay = node;
    if (node) this.ui.appendChild(node);
  }

  showTitle() {
    this.screen = 'title';
    const s = el('div', 'screen');
    s.classList.add('title');
    s.innerHTML = `<div class="logo"><span>Bramble</span><span>Keep</span></div><div class="tag">A cozy tower defense</div>`;
    const menu = el('div', 'menu');
    const play = el('button', 'btn go big', 'Play');
    play.onclick = () => { this.click(); this.showMaps(); };
    const today = dailyKey();
    const dWon = !!save.daily[today]?.won;
    const daily = el('button', 'btn blue', `Daily challenge${dWon ? ' <small class="done">done</small>' : ' <small class="new">new</small>'}`);
    daily.onclick = () => { this.click(); this.showDaily(); };
    const free = freeStars();
    const up = el('button', 'btn gold', `Upgrades <small class="starcount">${I.star}${free}</small>`);
    up.onclick = () => { this.click(); this.showPerks(); };
    const how = el('button', 'btn plain', 'How to play');
    how.onclick = () => { this.click(); this.showHowto('title'); };
    const set = el('button', 'btn plain', 'Settings');
    set.onclick = () => { this.click(); this.showSettings('title'); };
    menu.append(play, daily, up, how, set);
    s.append(menu, el('div', 'foot', 'Build towers. Stop the critters. Save the keep.'));
    this.setOverlay(s);
    this.layout();
  }

  unlocked(i: number) {
    if (i === 0) return true;
    const st = save.stars[MAPS[i - 1].id];
    return !!st && Object.values(st).some((v) => (v || 0) > 0);
  }

  showMaps() {
    this.screen = 'maps';
    if (!this.unlocked(this.mapSel)) this.mapSel = 0;
    const s = el('div', 'screen solid');
    s.style.justifyContent = 'flex-start';
    s.appendChild(el('h2', '', 'Choose a map'));
    const grid = el('div', 'maps');
    const render = () => {
      grid.innerHTML = '';
      MAPS.forEach((m, i) => {
        const b = el('button', 'map' + (i === this.mapSel ? ' sel' : '') + (this.unlocked(i) ? '' : ' locked'));
        const cv = el('canvas');
        drawMapPreview(cv, m);
        b.appendChild(cv);
        const st = save.stars[m.id] || {};
        const best = Math.max(st.easy || 0, st.normal || 0, st.hard || 0);
        const ch = save.chal[m.id] || {};
        b.insertAdjacentHTML('beforeend', `<div class="nm">${i + 1}. ${m.name}</div><div class="bl">${m.blurb}</div>
          <div class="meta"><span>${m.waves} waves · ${m.paths.length > 1 ? m.paths.length + ' roads' : '1 road'}</span><span class="stars">${starsHtml(st[this.diff] || 0)}</span></div>
          <div class="meta badges"><span class="bdg${ch.heroic ? ' on' : ''}">Heroic</span><span class="bdg${ch.iron ? ' on' : ''}">Iron</span></div>
          ${save.endless[m.id] ? `<div class="meta"><span>Endless best</span><span>wave ${save.endless[m.id]}</span></div>` : ''}`);
        if (!this.unlocked(i)) b.insertAdjacentHTML('beforeend', `<div class="lockmsg">Win ${MAPS[i - 1].name} to unlock</div>`);
        void best;
        b.onclick = () => { if (!this.unlocked(i)) { this.audio.play('error'); return; } this.click(); this.mapSel = i; render(); renderOpts(); };
        grid.appendChild(b);
      });
    };
    const opts = el('div', 'row');
    const note = el('div', 'diffnote');
    const renderOpts = () => {
      opts.innerHTML = '';
      const m = MAPS[this.mapSel];
      const beaten = Object.values(save.stars[m.id] || {}).some((v) => (v || 0) > 0);
      if (!beaten && this.mode !== 'campaign') this.mode = 'campaign';
      const challenge = this.mode === 'heroic' || this.mode === 'iron';
      const seg2 = el('div', 'seg modes4');
      (['campaign', 'heroic', 'iron', 'endless'] as Mode[]).forEach((md) => {
        const b = el('button', md === this.mode ? 'on' : '', MODE_NAME[md] + (md !== 'campaign' && !beaten ? ' ' + I.lock : ''));
        b.onclick = () => {
          if (md !== 'campaign' && !beaten) { this.audio.play('error'); this.toast('Win this map once to unlock ' + MODE_NAME[md]); return; }
          this.click(); this.mode = md; renderOpts();
        };
        seg2.appendChild(b);
      });
      opts.appendChild(seg2);
      if (!challenge) {
        const seg = el('div', 'seg');
        (['easy', 'normal', 'hard'] as Difficulty[]).forEach((d) => {
          const b = el('button', d === this.diff ? 'on' : '', DIFF[d].label);
          b.onclick = () => { this.click(); this.diff = d; render(); renderOpts(); };
          seg.appendChild(b);
        });
        opts.appendChild(seg);
      }
      const d = DIFF[this.diff];
      if (challenge) {
        const r = this.mode === 'heroic' ? heroicRules() : ironRules(m);
        const won = !!save.chal[m.id]?.[this.mode as 'heroic' | 'iron'];
        note.innerHTML = `<b>${MODE_NAME[this.mode]} challenge</b> on Normal: ${r.desc.join(' · ')} · ${won ? 'won' : 'win it for ' + I.star + '1'}`;
      } else note.textContent = `${d.lives} lives · enemies ${d.hp < 1 ? 'weaker' : d.hp > 1.5 ? 'much tougher' : 'tougher'} · ${this.mode === 'endless' ? 'endless waves, how far can you go?' : m.waves + ' waves to win'}`;
    };
    render(); renderOpts();
    const go = el('div', 'row');
    const back = el('button', 'btn plain', 'Back');
    back.onclick = () => { this.click(); this.showTitle(); };
    const start = el('button', 'btn go', 'Start');
    start.style.minWidth = '180px';
    start.onclick = () => { this.click(); this.startGame(MAPS[this.mapSel], this.diff, this.mode); };
    go.append(back, start);
    s.append(grid, opts, note, go);
    this.setOverlay(s);
  }

  showPerks() {
    this.screen = 'perks';
    const s = el('div', 'screen solid');
    s.style.justifyContent = 'flex-start';
    const head = el('div', 'perkhead');
    const grid = el('div', 'perks');
    const render = () => {
      const free = freeStars();
      head.innerHTML = `<h2>Upgrades</h2><div class="starbank">${I.star}<b>${free}</b><span>stars to spend · ${earnedStars()} earned</span></div>
        <p class="diffnote">Upgrades last forever and work on every map. Earn stars by winning maps, challenges and the daily challenge.</p>`;
      grid.innerHTML = '';
      for (const p of PERKS) {
        const lv = save.perks[p.id] || 0;
        const icon = p.tower ? ICON[p.tower] : p.id === 'hero' ? HICON() : `<span class="pt">${I.heart}</span>`;
        const c = el('div', 'perk' + (lv >= 3 ? ' max' : ''));
        c.innerHTML = `<div class="hd"><div class="ic">${icon}</div><b>${p.name}</b></div>
          <ol>${p.steps.map((st, i) => `<li class="${i < lv ? 'got' : i === lv ? 'next' : ''}"><i>${i < lv ? '✓' : PERK_COST[i]}</i>${st}</li>`).join('')}</ol>`;
        if (lv < 3) {
          const cost = PERK_COST[lv];
          const b = el('button', 'btn go small' + (free < cost ? ' poor' : ''), `Buy <span class="cst">${I.star}${cost}</span>`) as HTMLButtonElement;
          b.onclick = () => {
            if (freeStars() < cost) { this.audio.play('error'); this.toast('Not enough stars yet. Win maps to earn more.'); return; }
            save.perks[p.id] = lv + 1; persist(); this.audio.play('upgrade'); render();
          };
          c.appendChild(b);
        } else c.appendChild(el('div', 'pnote', 'All done!'));
        grid.appendChild(c);
      }
    };
    render();
    const row = el('div', 'row');
    const back = el('button', 'btn go', 'Done');
    back.onclick = () => { this.click(); this.showTitle(); };
    const reset = el('button', 'btn plain small', 'Take stars back');
    reset.title = 'Free. Get all your stars back and choose again.';
    reset.onclick = () => { this.click(); save.perks = {}; persist(); render(); this.toast('All stars are back. Choose again.', true); };
    row.append(reset, back);
    s.append(head, grid, row);
    this.setOverlay(s);
  }

  showDaily() {
    this.screen = 'daily';
    const key = dailyKey();
    const plan = dailyPlan(key);
    const rec = save.daily[key] || {};
    const s = el('div', 'screen solid');
    const c = el('div', 'card daily');
    c.appendChild(el('h2', '', 'Daily challenge'));
    c.appendChild(el('div', 'diffnote', 'A new challenge every day. Same map and same rules for everyone today.'));
    const cv = el('canvas');
    drawMapPreview(cv, plan.map);
    c.appendChild(cv);
    c.appendChild(el('div', 'dname', `${plan.map.name} · ${plan.rules.waves} waves · Normal`));
    c.appendChild(el('ul', 'twists', plan.twists.map((t) => `<li>${t}</li>`).join('')));
    c.appendChild(el('div', 'dreward', rec.won ? `You won today's challenge. Come back tomorrow for a new one!` : `Win it for ${I.star}1 star`));
    const row = el('div', 'row');
    const back = el('button', 'btn plain', 'Back');
    back.onclick = () => { this.click(); this.showTitle(); };
    const go = el('button', 'btn go', rec.won ? 'Play again' : 'Play');
    go.style.minWidth = '160px';
    go.onclick = () => { this.click(); this.startGame(plan.map, 'normal', 'daily', key); };
    row.append(back, go);
    c.appendChild(row);
    s.appendChild(c);
    this.setOverlay(s);
  }

  showHowto(from: Screen) {
    this.prevScreen = from;
    this.screen = 'howto';
    const s = el('div', 'screen solid');
    const c = el('div', 'card howto');
    c.innerHTML = `<h2>How to play</h2>
      <p>Critters crawl out of the caves and march down the road to your <b>Keep</b>. Each one that gets inside costs hearts. Lose them all and the keep falls. Survive every wave to win.</p>
      <h3>Building</h3>
      <ul><li>Tap an empty grass tile to open the build ring, or pick a tower from the bar and tap tiles to place it.</li>
      <li>Tap a tower to see its range, upgrade it, choose who it aims at, or sell it.</li>
      <li>At level 4 every tower picks one of two special powers.</li>
      <li>Selling gives back 70% of the gold. In the same break you built it, you get it all back.</li></ul>
      <h3>Waves</h3>
      <ul><li>The next wave starts on its own. Call it early for bonus gold.</li>
      <li>The bar at the bottom shows who is coming next. A gold ring means a new kind of enemy.</li>
      <li><b>Meteor</b> smashes a spot you pick. <b>Thunder</b> stuns every enemy for 3 seconds and reveals Ghosts.</li></ul>
      <h3>Sir Prickles</h3>
      <ul><li>Your hero, a brave hedgehog knight. <b>Tap the road</b> to send him there.</li>
      <li>He blocks up to 2 enemies at a time and hits them with his sword. Now and then he does a spin attack that stuns everyone close.</li>
      <li>He gets stronger as he fights, up to level ${HERO_MAX}. If he falls, he comes back after a short rest.</li></ul>
      <h3>Stars and upgrades</h3>
      <ul><li>Win maps to earn up to 3 stars each. Heroic and Iron challenges and the daily challenge give 1 star each.</li>
      <li>Spend stars on <b>Upgrades</b> from the main menu. They last forever, and you can take them back for free.</li></ul>
      <h3>Towers</h3><div class="tlist">${TOWER_ORDER.map((t) => `<div class="titem"><div class="ic" style="--tc:${hex(TOWERS[t].color)}">${ICON[t]}</div><div><b>${TOWERS[t].name} <i class="cst">${I.coin}${TOWERS[t].cost}</i></b><span>${TOWERS[t].blurb}</span></div></div>`).join('')}</div>
      <h3>Enemies</h3><div class="tlist">${(Object.keys(ENEMIES) as EnemyId[]).map((e) => `<div class="titem"><div class="ic" style="--tc:${hex(ENEMIES[e].color)}">${EICON[e]}</div><div><b>${ENEMIES[e].name}</b><span>${ENEMIES[e].blurb}</span></div></div>`).join('')}</div>
      <h3>Keys</h3><p>1-6 pick a tower · U upgrade · S sell · T aim mode · Space next wave · Q meteor · E thunder · F speed · P or Esc pause. Drag to move the view, scroll or pinch to zoom.</p>`;
    const back = el('button', 'btn go', 'Got it');
    back.style.marginTop = '14px';
    back.onclick = () => { this.click(); this.back(); };
    c.appendChild(back);
    s.appendChild(c);
    this.setOverlay(s);
  }

  showSettings(from: Screen) {
    this.prevScreen = from;
    this.screen = 'settings';
    const s = el('div', 'screen solid');
    const c = el('div', 'card');
    c.appendChild(el('h2', '', 'Settings'));
    const g = el('div', 'set');
    const slider = (label: string, val: number, on: (v: number) => void) => {
      g.appendChild(el('label', '', label));
      const r = el('input') as HTMLInputElement;
      r.type = 'range'; r.min = '0'; r.max = '1'; r.step = '0.05'; r.value = String(val);
      r.oninput = () => on(parseFloat(r.value));
      g.appendChild(r);
    };
    slider('Sound effects', save.settings.sfx, (v) => { save.settings.sfx = v; this.audio.setVolumes(v, save.settings.music); this.audio.play('click'); persist(); });
    slider('Music', save.settings.music, (v) => { save.settings.music = v; this.audio.setVolumes(save.settings.sfx, v); persist(); });
    const seg = (label: string, opts: [string, string][], cur: string, on: (v: string) => void) => {
      g.appendChild(el('label', '', label));
      const sg = el('div', 'seg');
      for (const [v, l] of opts) {
        const b = el('button', v === cur ? 'on' : '', l);
        b.onclick = () => { this.click(); on(v); sg.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); };
        sg.appendChild(b);
      }
      g.appendChild(sg);
    };
    seg('Graphics', [['high', 'High'], ['low', 'Fast']], save.settings.quality, (v) => { save.settings.quality = v as 'high' | 'low'; this.world.setQuality(save.settings.quality); persist(); });
    seg('Damage numbers', [['on', 'On'], ['off', 'Off']], save.settings.dmg ? 'on' : 'off', (v) => { save.settings.dmg = v === 'on'; this.world.showDmg = save.settings.dmg; persist(); });
    if (isNative) seg('Vibration', [['on', 'On'], ['off', 'Off']], save.settings.buzz ? 'on' : 'off', (v) => { save.settings.buzz = v === 'on'; persist(); buzz('tap', save.settings.buzz); });
    c.appendChild(g);
    const row = el('div', 'row');
    row.style.marginTop = '18px';
    const reset = el('button', 'btn plain small', 'Reset progress');
    let armed = false;
    reset.onclick = () => {
      if (!armed) { armed = true; reset.textContent = 'Tap again to erase'; return; }
      save.stars = {}; save.endless = {}; save.tut = false; save.chal = {}; save.daily = {}; save.perks = {}; save.heroTip = false; persist();
      reset.textContent = 'Progress erased';
    };
    const back = el('button', 'btn go', 'Done');
    back.onclick = () => { this.click(); this.back(); };
    row.append(reset, back);
    c.appendChild(row);
    s.appendChild(c);
    this.setOverlay(s);
  }

  back() {
    if (this.prevScreen === 'pause') this.showPause();
    else this.showTitle();
  }

  showPause() {
    if (!this.game || this.demo) return;
    this.screen = 'pause';
    this.audio.stopMusic();
    const s = el('div', 'screen solid');
    s.appendChild(el('h2', '', 'Paused'));
    const menu = el('div', 'menu');
    const mk = (label: string, cls: string, fn: () => void) => { const b = el('button', 'btn ' + cls, label); b.onclick = () => { this.click(); fn(); }; menu.appendChild(b); };
    mk('Resume', 'go', () => this.resume());
    mk('Restart', 'blue', () => this.startGame(this.game!.map, this.game!.diff, this.curMode, this.curDaily));
    mk('How to play', 'plain', () => this.showHowto('pause'));
    mk('Settings', 'plain', () => this.showSettings('pause'));
    mk('Quit to maps', 'plain', () => this.quit());
    s.appendChild(menu);
    this.setOverlay(s);
  }

  resume() {
    this.screen = 'play';
    this.setOverlay(null);
    this.last = performance.now();
    this.audio.startMusic();
  }

  quit() {
    const daily = this.curMode === 'daily';
    this.teardownHud();
    this.startDemo();
    if (daily) this.showDaily(); else this.showMaps();
    this.layout();
  }

  // ---------------------------------------------------------------- game start
  startGame(map: MapDef, diff: Difficulty, mode: Mode, daily = '') {
    this.audio.unlock();
    let rules: Rules | undefined;
    if (mode === 'heroic') rules = heroicRules();
    else if (mode === 'iron') rules = ironRules(map);
    else if (mode === 'daily') rules = dailyPlan(daily || dailyKey()).rules;
    if (rules) diff = 'normal';
    else { save.map = map.id; save.diff = diff; }
    if (mode === 'daily') { const k = daily || dailyKey(); const r = (save.daily[k] ||= {}); r.tries = (r.tries || 0) + 1; }
    persist();
    this.curMode = mode;
    this.curDaily = mode === 'daily' ? daily || dailyKey() : '';
    this.starsBefore = earnedStars();
    const endless = mode === 'endless';
    this.teardownHud();
    const g = new Game(map, diff, endless, { mods: modsFromPerks(save.perks), rules, hero: true });
    this.game = g;
    this.demo = false;
    this.world.idleSpin = false;
    this.world.load(g);
    this.speed = 1;
    this.acc = 0;
    this.slowT = 0;
    this.selected = null;
    this.placing = null;
    this.strikeArmed = false;
    this.endTimer = -1;
    this.introQ = [];
    this.screen = 'play';
    this.setOverlay(null);
    this.buildHud();
    this.layout();
    this.audio.startMusic();
    this.tutStep = !save.tut && map.id === 'boot' ? 0 : -1;
    this.updateHint();
    this.banner(map.name, endless ? 'Endless' : rules ? `${MODE_NAME[mode]} · ${g.totalWaves} waves` : `${DIFF[diff].label} · ${map.waves} waves`, '');
    if (rules) setTimeout(() => { if (this.game === g && this.screen === 'play') this.toast(rules!.desc.join(' · '), true); }, 2300);
    if (!save.heroTip && this.tutStep < 0) setTimeout(() => { if (this.game === g && this.screen === 'play' && g.phase === 'ready') this.hintText('Meet Sir Prickles! Tap the road to send him there. He blocks enemies.'); }, 2400);
  }

  teardownHud() {
    this.hud?.remove(); this.hud = null; this.h = {};
    this.towerBtns.clear();
    this.closePanel(); this.closeRadial();
    for (const e of [this.introEl, this.bannerEl, this.toastEl, this.hintEl, this.placingEl]) e?.remove();
    this.introEl = this.bannerEl = this.toastEl = this.hintEl = this.placingEl = null;
    this.lastVals = {};
    this.world.setReticle(false);
    this.world.hideRange();
    this.world.setHover(null);
    this.world.setGhost(null);
  }

  buildHud() {
    const hud = el('div');
    hud.id = 'hud';
    const top = el('div', 'top');
    const stats = el('div', 'stats');
    const lives = el('div', 'stat lives', I.heart + '<span></span>');
    const cash = el('div', 'stat cash', I.coin + '<span></span>');
    const wave = el('div', 'stat wave', I.wave + '<span></span>');
    stats.append(lives, cash, wave);
    const ctrls = el('div', 'ctrls');
    const speed = el('button', 'iconbtn speed', '1x');
    speed.title = 'Game speed (F)';
    speed.onclick = () => { this.click(); this.cycleSpeed(); };
    const pause = el('button', 'iconbtn', I.pause);
    pause.title = 'Pause (P)';
    pause.onclick = () => { this.click(); this.showPause(); };
    ctrls.append(speed, pause);
    top.append(stats, ctrls);

    const bottom = el('div', 'bottom');
    const actions = el('div', 'actions');
    const abil = el('div', 'abil');
    const mkAb = (icon: string, key: string, title: string, fn: () => void) => {
      const b = el('button', 'ab', `${icon}<div class="cd"></div><div class="cdt"></div><span class="key">${key}</span><span class="lbl">${title.split(':')[0]}</span>`);
      b.title = title;
      b.onclick = () => fn();
      abil.appendChild(b);
      return b;
    };
    const strike = mkAb(I.strike, 'Q', 'Meteor: pick a spot to smash', () => this.armStrike());
    const emp = mkAb(I.emp, 'E', 'Thunder: stun every enemy for 3s', () => this.useEmp());
    strike.classList.add('meteor');
    emp.classList.add('thunder');
    if (!this.game!.powersOn) { strike.style.display = 'none'; emp.style.display = 'none'; }
    const hero = el('button', 'ab herob', `${HICON()}<div class="cd"></div><div class="cdt"></div><span class="lbl">Lv 1</span><i class="hp"><b></b></i>`);
    hero.title = 'Sir Prickles: tap the road to send him there';
    hero.onclick = () => { this.click(); const h = this.game?.hero; this.toast(h?.dead ? 'Sir Prickles is resting. He will be back soon.' : 'Tap the road to send Sir Prickles there', true); };
    abil.prepend(hero);
    const wavebox = el('div', 'wavebox');
    const preview = el('div', 'preview');
    const next = el('button', 'btn go nextbtn', 'Start<small></small>');
    next.onclick = () => { this.click(); this.callWave(); };
    wavebox.append(preview, next);
    actions.append(abil, wavebox);
    const bar = el('div', 'buildbar');
    const g0 = this.game!;
    TOWER_ORDER.forEach((t, i) => {
      const d = TOWERS[t];
      if (!g0.allowed(t)) return;
      const b = el('button', 'tb', `<span class="key">${i + 1}</span><span class="por">${ICON[t]}</span><span class="nm">${d.short}</span><span class="cost">${I.coin}${g0.costOf(t)}</span>`);
      b.style.setProperty('--tc', hex(d.color));
      b.title = `${d.name}: ${d.blurb}`;
      b.onclick = () => { this.click(); this.togglePlacing(t); };
      bar.appendChild(b);
      this.towerBtns.set(t, b);
    });
    bottom.append(actions, bar);
    hud.append(top, bottom);
    this.ui.appendChild(hud);
    this.hud = hud;
    this.h = { top, bottom, lives, cash, wave, speed, strike, emp, preview, next, hero };
  }

  // ---------------------------------------------------------------- actions
  click() { this.audio.unlock(); this.audio.play('click'); }

  cycleSpeed() {
    this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1;
  }

  callWave() {
    const g = this.game;
    if (!g || this.demo) return;
    if (g.totalWaves && g.wave >= g.totalWaves) return;
    const bonus = g.phase === 'ready' ? 0 : g.earlyBonus();
    g.callWave();
    if (bonus > 0) this.toast(`+${bonus} for calling early`, true);
    if (this.tutStep === 1) { this.tutStep = 2; this.updateHint(); }
  }

  togglePlacing(t: TowerId | null) {
    if (t && this.game && !this.game.allowed(t)) { this.audio.play('error'); this.toast('Not allowed in this challenge'); return; }
    this.closeRadial();
    this.strikeArmed = false;
    this.world.setReticle(false);
    this.placing = this.placing === t ? null : t;
    if (this.placing) this.deselect();
    this.world.setGhost(null);
    this.world.hideRange();
    this.placingEl?.remove();
    this.placingEl = null;
    if (this.placing) {
      const p = el('div', 'placing', `<span class="por">${ICON[this.placing]}</span><span>Tap grass to place <b>${TOWERS[this.placing].name}</b></span>`);
      const x = el('button', '', I.close);
      x.onclick = () => { this.click(); this.togglePlacing(null); };
      p.appendChild(x);
      this.ui.appendChild(p);
      this.placingEl = p;
    }
  }

  armStrike() {
    const g = this.game;
    if (!g || this.demo) return;
    this.audio.unlock();
    if (g.phase !== 'running') { this.toast('Start the wave first'); this.audio.play('error'); return; }
    if (g.abilities.strike.cd > 0) { this.audio.play('error'); return; }
    this.strikeArmed = !this.strikeArmed;
    this.audio.play('click');
    if (this.strikeArmed) { this.togglePlacing(null); this.deselect(); this.toast('Tap where the meteor should land', true); }
    else this.world.setReticle(false);
  }

  useEmp() {
    const g = this.game;
    if (!g || this.demo) return;
    this.audio.unlock();
    if (g.phase !== 'running') { this.toast('Start the wave first'); this.audio.play('error'); return; }
    if (!g.useEmp()) this.audio.play('error');
  }

  build(type: TowerId, tx: number, tz: number) {
    const g = this.game!;
    const t = g.build(type, tx, tz);
    if (t && this.tutStep === 0) { this.tutStep = 1; this.updateHint(); }
    return t;
  }

  select(t: Tower) {
    this.closeRadial();
    this.togglePlacingOff();
    this.selected = t;
    this.panelKey = '';
    this.world.setHover(null);
    if (this.tutStep === 3) { this.tutStep = 4; save.tut = true; persist(); this.updateHint(); }
  }
  togglePlacingOff() { if (this.placing) this.togglePlacing(null); }

  deselect() {
    this.selected = null;
    this.closePanel();
    this.world.hideRange();
  }

  closePanel() { this.panel?.remove(); this.panel = null; this.panelKey = ''; }

  renderPanel() {
    const g = this.game, t = this.selected;
    if (!g || !t || this.demo) { this.closePanel(); return; }
    if (!g.towers.includes(t)) { this.deselect(); return; }
    const nextCost = g.nextUpgradeCost(t);
    const key = [t.uid, t.level, t.branch, t.mode, Math.floor(g.credits), g.sellValue(t), t.kills].join('|');
    if (key === this.panelKey) return;
    this.panelKey = key;
    const d = TOWERS[t.type];
    const s = Game.stats(t);
    const p = this.panel || el('div', 'card tpanel');
    p.innerHTML = '';
    p.style.color = '';
    const title = t.level === 4 ? `${d.name}: ${d.branches[t.branch].name}` : d.name;
    const hd = el('div', 'hd', `<div class="ic" style="--tc:${hex(d.color)}">${ICON[t.type]}</div><div><b>${title}</b><span>${t.level === 4 ? d.branches[t.branch].blurb : d.blurb}</span></div>`);
    const x = el('button', 'x', I.close);
    x.onclick = () => { this.click(); this.deselect(); };
    hd.appendChild(x);
    p.appendChild(hd);
    p.appendChild(el('div', 'pips', [1, 2, 3, 4].map((i) => `<i class="${i <= t.level ? 'on' : ''}">${I.star}</i>`).join('') + `<span>Level ${t.level}</span>`));
    const next = t.level < 3 ? Game.stats({ type: t.type, level: t.level + 1, branch: -1 }) : undefined;
    const sts = el('div', 'sts');
    for (const [k, v] of statLines(s, next)) sts.insertAdjacentHTML('beforeend', `<span>${k}</span><b>${v}</b>`);
    if (t.buffDmg > 0) sts.insertAdjacentHTML('beforeend', `<span>Lantern boost</span><b class="boost">+${Math.round(t.buffDmg * 100)}% dmg</b>`);
    sts.insertAdjacentHTML('beforeend', `<span>Kills</span><b>${t.kills}</b>`);
    p.appendChild(sts);
    if (t.type !== 'beacon') {
      const modes = el('div', 'modes');
      (['first', 'last', 'strong', 'close'] as TargetMode[]).forEach((m) => {
        const b = el('button', t.mode === m ? 'on' : '', MODE_LABEL[m]);
        b.onclick = () => { this.click(); t.mode = m; this.panelKey = ''; };
        modes.appendChild(b);
      });
      p.appendChild(el('div', 'pnote', 'Aim at:'));
      p.lastElementChild!.setAttribute('style', 'margin:0 0 4px');
      p.appendChild(modes);
    }
    if (nextCost != null && t.level === 3) {
      p.appendChild(el('div', 'pnote', `Choose a special power:`));
      (p.lastElementChild as HTMLElement).style.margin = '0 0 6px';
      const br = el('div', 'branches');
      d.branches.forEach((b, i) => {
        const btn = el('button', 'branch' + (g.credits < nextCost ? ' poor' : ''), `<b>${b.name}</b>${b.blurb}<span class="c">${I.coin}${nextCost}</span>`);
        btn.onclick = () => this.doUpgrade(i);
        btn.onpointerenter = () => this.world.showRange(t.x, t.z, b.stats.range, d.color, b.stats.minRange || 0);
        btn.onpointerleave = () => this.showSelRange();
        br.appendChild(btn);
      });
      p.appendChild(br);
    }
    const btns = el('div', 'pbtns');
    if (nextCost != null && t.level < 3) {
      const up = el('button', 'btn go small', `Upgrade <span class="cst">${I.coin}${nextCost}</span>`) as HTMLButtonElement;
      up.disabled = g.credits < nextCost;
      up.onclick = () => this.doUpgrade(0);
      up.onpointerenter = () => { if (next) this.world.showRange(t.x, t.z, next.range, d.color, next.minRange || 0); };
      up.onpointerleave = () => this.showSelRange();
      btns.appendChild(up);
    } else if (t.level === 4) {
      btns.appendChild(el('div', 'pnote', 'Fully upgraded.'));
      (btns.lastElementChild as HTMLElement).style.flex = '1';
    }
    const sell = el('button', 'btn red small', `Sell <span class="cst">${I.coin}${g.sellValue(t)}</span>`);
    sell.onclick = () => { g.sell(t); this.deselect(); };
    btns.appendChild(sell);
    p.appendChild(btns);
    if (!this.panel) { this.ui.appendChild(p); this.panel = p; }
  }

  doUpgrade(branch: number) {
    const g = this.game, t = this.selected;
    if (!g || !t) return;
    this.audio.unlock();
    if (g.upgrade(t, branch)) this.panelKey = '';
  }

  showSelRange() {
    const t = this.selected;
    if (!t) return;
    const s = Game.stats(t);
    this.world.showRange(t.x, t.z, s.range, TOWERS[t.type].color, s.minRange || 0);
  }

  openRadial(tx: number, tz: number) {
    this.closeRadial();
    const g = this.game!;
    this.radialTile = { tx, tz };
    const c = g.tileCenter(tx, tz);
    const sp = this.world.toScreen(c.x, 0.2, c.z);
    const R = 78;
    const W = window.innerWidth, H = window.innerHeight;
    const cx = Math.min(W - R - 34, Math.max(R + 34, sp.x));
    const cy = Math.min(H - R - 34, Math.max(R + 34, sp.y));
    const r = el('div', 'radial');
    r.style.left = cx + 'px';
    r.style.top = cy + 'px';
    const list = TOWER_ORDER.filter((t) => g.allowed(t));
    list.forEach((t, i) => {
      const a = -Math.PI / 2 + (i / list.length) * Math.PI * 2;
      const d = TOWERS[t];
      const cost = g.costOf(t);
      const b = el('button', 'rb' + (g.credits < cost ? ' poor' : ''), `${ICON[t]}<span>${cost}</span>`);
      b.style.left = Math.cos(a) * R + 'px';
      b.style.top = Math.sin(a) * R + 'px';
      b.style.setProperty('--tc', hex(d.color));
      b.style.animationDelay = i * 0.02 + 's';
      b.title = d.name;
      b.onpointerenter = () => { const s = d.levels[0]; this.world.showRange(c.x, c.z, s.range, d.color, s.minRange || 0); this.world.setGhost(t, tx, tz, true); };
      b.onpointerleave = () => { this.world.hideRange(); this.world.setGhost(null); };
      b.onclick = (ev) => { ev.stopPropagation(); this.audio.unlock(); this.closeRadial(); this.build(t, tx, tz); };
      r.appendChild(b);
    });
    const x = el('button', 'rc', I.close);
    x.onclick = () => { this.click(); this.closeRadial(); };
    r.appendChild(x);
    this.ui.appendChild(r);
    this.radial = r;
    this.world.setHover(tx, tz, true);
    if (this.tutStep === 0) this.hintText('Pick a tower. The Archer is cheap and hits everything.');
  }

  closeRadial() {
    if (!this.radial) return;
    this.radial.remove();
    this.radial = null;
    this.radialTile = null;
    this.world.hideRange();
    this.world.setGhost(null);
    this.world.setHover(null);
    if (this.tutStep === 0) this.updateHint();
  }

  // ---------------------------------------------------------------- messages
  toast(msg: string, info = false) {
    this.toastEl?.remove();
    const t = el('div', 'toast' + (info ? ' info' : ''), msg);
    this.ui.appendChild(t);
    this.toastEl = t;
    setTimeout(() => { if (this.toastEl === t) { t.remove(); this.toastEl = null; } }, 1600);
  }

  banner(big: string, sub: string, color: string) {
    this.bannerEl?.remove();
    const b = el('div', 'banner' + (color ? ' ' + color : ''), `<div class="big">${big}</div><div class="sub">${sub}</div>`);
    this.ui.appendChild(b);
    this.bannerEl = b;
    setTimeout(() => { if (this.bannerEl === b) { b.remove(); this.bannerEl = null; } }, 2200);
  }

  hintText(txt: string | null) {
    this.hintEl?.remove();
    this.hintEl = null;
    if (!txt) return;
    const h = el('div', 'hint', txt);
    this.ui.appendChild(h);
    this.hintEl = h;
  }

  updateHint() {
    const steps = [
      'Tap a grass tile next to the road to build a tower.',
      'Nice! Press Start when you are ready. You can keep building during waves.',
      'Enemies drop gold. Spend it on more towers.',
      'Tap one of your towers to upgrade it.',
    ];
    this.hintText(this.tutStep >= 0 && this.tutStep < steps.length ? steps[this.tutStep] : null);
  }

  showIntro(type: EnemyId) {
    const d = ENEMIES[type];
    this.introEl?.remove();
    const c = el('div', 'intro', `<div class="ic" style="--tc:${hex(d.color)}">${EICON[type]}</div><div><b>${d.name}<small>New enemy</small></b><span>${d.blurb}</span></div>`);
    this.ui.appendChild(c);
    this.introEl = c;
    this.introT = 6.5;
  }

  // ---------------------------------------------------------------- events
  handleEvent(ev: GameEvent) {
    this.world.onEvent(ev);
    if (this.demo) return;
    const A = this.audio;
    switch (ev.k) {
      case 'shoot':
        if (ev.t.type === 'pulse') A.play('pulse');
        else if (ev.t.type === 'cryo') A.play('cryo');
        else if (ev.t.type === 'mortar') A.play('mortar');
        break;
      case 'arc': A.play('arc'); break;
      case 'rail': A.play('rail'); break;
      case 'boom': A.play('boom'); break;
      case 'hit': if (ev.dmg >= 8) A.play('hit', ev.big ? 1 : 0); break;
      case 'kill':
        A.play(ev.e.def.boss ? 'boss_kill' : ev.e.def.size >= 0.42 ? 'bigkill' : 'kill', ev.combo);
        if (ev.comboBonus) { A.play('combo', ev.combo); if (ev.combo >= 10) this.slowT = Math.max(this.slowT, 0.12); }
        if (ev.close) A.play('close');
        if (ev.e.def.boss) this.slowT = 0.6;
        this.flyCoin(ev.e.x, ev.e.y + 0.4, ev.e.z, ev.bounty + ev.comboBonus);
        break;
      case 'leak': A.play('leak'); buzz('hurt', save.settings.buzz); this.flash('lives', 'hurt'); this.slowT = Math.max(this.slowT, 0.08); break;
      case 'build': A.play('build'); buzz('build', save.settings.buzz); break;
      case 'upgrade': A.play('upgrade'); break;
      case 'sell': A.play('sell'); break;
      case 'error': A.play('error'); this.toast(ev.msg); break;
      case 'wave':
        this.waveT0 = this.game!.time;
        if (ev.boss) { A.play('boss'); buzz('boss', save.settings.buzz); this.banner('Boss wave!', `Wave ${ev.n}`, 'boss'); }
        else { A.play('wave'); this.banner(`Wave ${ev.n}`, this.game!.totalWaves ? `of ${this.game!.totalWaves}` : 'Endless', ''); }
        break;
      case 'waveClear':
        A.play('clear');
        this.bump('cash');
        if (this.tutStep === 2 && ev.n >= 1) { this.tutStep = 3; this.updateHint(); }
        break;
      case 'newEnemy': A.play('new'); this.introQ.push(ev.type); break;
      case 'strike': A.play('strike_call'); break;
      case 'emp': A.play('emp'); break;
      case 'shieldBreak': A.play('shield'); break;
      case 'heroSwing': A.play('hit', 0); break;
      case 'heroSpin': A.play('boom'); break;
      case 'heroLevel': A.play('upgrade'); this.flash('hero', 'bump'); break;
      case 'heroDie': A.play('leak'); break;
      case 'heroRevive': A.play('build'); break;
      case 'heroMove': A.play('click'); break;
      case 'win': case 'lose': this.endTimer = 1.6; A.play(ev.k); A.stopMusic(); buzz(ev.k, save.settings.buzz); break;
    }
  }

  bump(k: string) { this.flash(k, 'bump'); }

  /** A coin flies from the kill to the gold counter, so every kill visibly pays. */
  flyCoin(x: number, y: number, z: number, amount: number) {
    const target = this.h.cash as HTMLElement | undefined;
    if (!target) return;
    const arrive = () => { this.audio.play('coin'); this.bump('cash'); };
    if (this.coinsFlying >= 10) { arrive(); return; }
    const p = this.world.toScreen(x, y, z);
    const r = target.getBoundingClientRect();
    const tx = r.left + 22, ty = r.top + r.height / 2;
    const c = document.createElement('div');
    c.className = 'coinfly' + (amount >= 10 ? ' big' : '');
    c.innerHTML = I.coin;
    c.style.left = p.x + 'px';
    c.style.top = p.y + 'px';
    document.getElementById('app')!.appendChild(c);
    if (typeof c.animate !== 'function') { c.remove(); arrive(); return; }
    this.coinsFlying++;
    const dx = tx - p.x, dy = ty - p.y;
    const midY = Math.min(0, dy) - 50;
    const a = c.animate([
      { transform: 'translate(-50%,-50%) scale(.5)', offset: 0 },
      { transform: `translate(calc(-50% + ${dx * 0.25}px), calc(-50% + ${midY * 0.6}px)) scale(1.25)`, offset: 0.25 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.7)`, offset: 1 },
    ], { duration: 520 + Math.random() * 120, easing: 'cubic-bezier(.45,0,.75,.4)' });
    a.onfinish = () => { c.remove(); this.coinsFlying--; arrive(); };
  }
  flash(k: string, cls: string) {
    const e = this.h[k];
    if (!e) return;
    e.classList.remove(cls);
    void e.offsetWidth;
    e.classList.add(cls);
  }

  showEnd() {
    const g = this.game!;
    this.screen = 'end';
    this.deselect(); this.closeRadial(); this.togglePlacingOff();
    this.hintText(null);
    const won = g.phase === 'won';
    const k = g.lives / g.maxLives;
    const stars = won ? (k >= 0.9 ? 3 : k >= 0.5 ? 2 : 1) : 0;
    let newBest = false;
    if (g.endless) {
      if ((save.endless[g.map.id] || 0) < g.wave) { save.endless[g.map.id] = g.wave; newBest = true; }
    } else if (won && (this.curMode === 'heroic' || this.curMode === 'iron')) {
      const c = (save.chal[g.map.id] ||= {});
      if (!c[this.curMode]) { c[this.curMode] = true; newBest = true; }
    } else if (won && this.curMode === 'daily') {
      const r = (save.daily[this.curDaily] ||= {});
      if (!r.won) { r.won = true; newBest = true; }
    } else if (won) {
      const st = (save.stars[g.map.id] ||= {});
      if ((st[g.diff] || 0) < stars) { st[g.diff] = stars; newBest = true; }
    }
    if (this.tutStep >= 0) { save.tut = true; this.tutStep = -1; }
    // Ask for a rating only on a happy moment: a 3-star campaign win, once the player has at least
    // two 3-star maps, and not more than once a month. Never after a loss, and no question of our own first.
    let rate = false;
    if (won && this.curMode === 'campaign' && stars === 3) {
      const threeStarMaps = MAPS.filter((m) => Object.values(save.stars[m.id] || {}).some((v) => v === 3)).length;
      if (threeStarMaps >= 2 && Date.now() - (save.rateAt || 0) > 30 * 864e5) { save.rateAt = Date.now(); rate = true; }
    }
    persist();
    if (rate) setTimeout(askForRating, 1400);
    const s = el('div', 'screen solid');
    const challenge = this.curMode === 'heroic' || this.curMode === 'iron' || this.curMode === 'daily';
    const title = g.endless ? 'Well fought!' : won ? (challenge ? 'Challenge won!' : 'Victory!') : 'Defeat';
    s.appendChild(el('div', 'endbig ' + (won || g.endless ? 'win' : 'lose'), title));
    if (won && !challenge) s.appendChild(el('div', 'endstars', starsHtml(stars)));
    const gained = earnedStars() - this.starsBefore;
    if (gained > 0) {
      const gs = el('div', 'gained', `${I.star} +${gained} star${gained > 1 ? 's' : ''} to spend on Upgrades`);
      s.appendChild(gs);
    }
    const lines: [string, string][] = [
      ['Map', `${g.map.name} · ${challenge ? MODE_NAME[this.curMode] : DIFF[g.diff].label}`],
      [g.endless ? 'Reached wave' : 'Waves', g.endless ? String(g.wave) : `${Math.min(g.wave, g.totalWaves)} / ${g.totalWaves}`],
      ['Hearts left', `${g.lives} / ${g.maxLives}`],
      ['Enemies defeated', String(g.stats.kills)],
      ['Best combo', 'x' + g.stats.bestCombo],
      ['Towers built', String(g.stats.built)],
      ...(g.hero ? [['Sir Prickles', `level ${g.hero.level} · ${g.hero.kills} knocked out`] as [string, string]] : []),
      ['Score', g.score.toLocaleString()],
    ];
    s.appendChild(el('div', 'endstats card', lines.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')));
    if (newBest) s.appendChild(el('div', 'newbest', 'New best!'));
    if (!won && !g.endless) s.appendChild(el('div', 'diffnote', this.lossTip(g)));
    const row = el('div', 'row');
    const mk = (label: string, cls: string, fn: () => void) => { const b = el('button', 'btn ' + cls, label); b.onclick = () => { this.click(); fn(); }; row.appendChild(b); };
    mk(this.curMode === 'daily' ? 'Back' : 'Maps', 'plain', () => this.quit());
    mk('Retry', won ? 'blue' : 'go', () => this.startGame(g.map, g.diff, this.curMode, this.curDaily));
    const idx = MAPS.indexOf(g.map);
    if (won && this.curMode === 'campaign' && idx < MAPS.length - 1) mk('Next map', 'go', () => { this.mapSel = idx + 1; this.startGame(MAPS[idx + 1], g.diff, 'campaign'); });
    if (gained > 0) mk('Upgrades', 'gold', () => { this.teardownHud(); this.startDemo(); this.showPerks(); });
    s.appendChild(row);
    this.setOverlay(s);
  }

  lossTip(g: Game) {
    const types = new Set(g.towers.map((t) => t.type));
    if (g.wave >= 8 && g.wave <= 12 && !types.has('pulse') && !types.has('arc') && !types.has('rail')) return 'Tip: Bats fly. Cannons cannot hit them. Keep some Archers or Storm Totems near your Keep.';
    if (g.wave >= 9 && g.wave <= 11) return 'Tip: Use Ballistas and Frost Spires on the boss. Save your Meteor for when it gets close.';
    if (g.wave >= 16 && !types.has('beacon')) return 'Tip: Ghosts are hard to see. A Lantern Shrine or Thunder reveals them.';
    if (g.towers.length < 6) return 'Tip: Spend your gold. Gold in your pocket does not stop enemies.';
    return 'Tip: Upgrade towers at corners where the road bends. They hit enemies for longer.';
  }

  // ---------------------------------------------------------------- input
  bindInput() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, type: e.pointerType });
      if (this.pointers.size === 1) this.dragging = false;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: this.world.zoom };
        this.dragging = true;
      }
      if (e.button === 2) { this.cancel(); }
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (e.pointerType === 'mouse') this.hoverPos = { x: e.clientX, y: e.clientY };
      if (!p) { this.updateHover(); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (this.pointers.size === 2 && this.pinch) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.world.zoom = Math.min(1.5, Math.max(0.5, this.pinch.z * this.pinch.d / Math.max(1, d)));
        return;
      }
      if (!this.dragging && Math.hypot(p.x - p.sx, p.y - p.sy) > 9) this.dragging = true;
      if (this.dragging && this.pointers.size === 1 && this.screen === 'play') this.panBy(dx, dy);
    });
    const up = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (!p) return;
      if (!this.dragging && e.button !== 2 && this.pointers.size === 0) this.tap(e.clientX, e.clientY, p.type);
      if (this.pointers.size === 0) this.dragging = false;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.pinch = null; this.dragging = false; });
    c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { this.hoverPos = null; this.updateHover(); } });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.screen !== 'play') return;
      this.world.zoom = Math.min(1.5, Math.max(0.5, this.world.zoom * (1 + Math.sign(e.deltaY) * 0.08)));
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.key(e));
  }

  panBy(dx: number, dy: number) {
    const w = this.world;
    const k = (2 * w.fitDist * w.zoom * Math.tan((w.camera.fov * Math.PI) / 360)) / w.height;
    w.pan.x -= dx * k;
    w.pan.y -= dy * k * 1.35;
    const g = this.game;
    const lim = g ? Math.max(g.w, g.h) / 2 : 8;
    w.pan.x = Math.max(-lim, Math.min(lim, w.pan.x));
    w.pan.y = Math.max(-lim, Math.min(lim, w.pan.y));
  }

  cancel() {
    if (this.radial) this.closeRadial();
    else if (this.strikeArmed) { this.strikeArmed = false; this.world.setReticle(false); }
    else if (this.placing) this.togglePlacing(null);
    else if (this.selected) this.deselect();
    else return false;
    return true;
  }

  tap(x: number, y: number, ptype: string) {
    const g = this.game;
    if (!g || this.demo || this.screen !== 'play') return;
    if (this.radial) { this.closeRadial(); return; }
    const p = this.world.pick(x, y, this.canvas.getBoundingClientRect());
    if (!p) return;
    if (this.strikeArmed) {
      if (Math.abs(p.x) <= g.w / 2 + 0.5 && Math.abs(p.z) <= g.h / 2 + 0.5 && g.useStrike(p.x, p.z)) {
        this.strikeArmed = false;
        this.world.setReticle(false);
      }
      return;
    }
    const { tx, tz } = g.worldToTile(p.x, p.z);
    const tw = g.towerAt(tx, tz);
    if (tw) { this.select(tw); return; }
    if (this.placing) {
      if (g.canBuild(tx, tz)) {
        this.build(this.placing, tx, tz);
        if (g.credits < g.costOf(this.placing)) this.togglePlacing(null);
      } else if (g.tileAt(tx, tz) >= 0) { this.audio.play('error'); }
      return;
    }
    if (g.canBuild(tx, tz)) { this.deselect(); this.openRadial(tx, tz); return; }
    if (g.hero && !this.selected) {
      if (g.hero.dead) { this.toast('Sir Prickles is resting. He will be back soon.'); return; }
      if (g.moveHero(p.x, p.z)) {
        if (!save.heroTip) { save.heroTip = true; persist(); if (this.tutStep < 0) this.hintText(null); }
        return;
      }
    }
    this.deselect();
    void ptype;
  }

  updateHover() {
    const g = this.game;
    if (!g || this.demo || this.screen !== 'play' || this.radial) return;
    if (!this.hoverPos) {
      if (!this.selected) this.world.hideRange();
      this.world.setHover(null);
      if (this.placing) this.world.setGhost(null);
      this.world.setReticle(false);
      return;
    }
    const p = this.world.pick(this.hoverPos.x, this.hoverPos.y, this.canvas.getBoundingClientRect());
    if (!p) return;
    if (this.strikeArmed) { this.world.setReticle(true, p.x, p.z); this.world.setHover(null); return; }
    const { tx, tz } = g.worldToTile(p.x, p.z);
    const inside = g.tileAt(tx, tz) >= 0;
    if (this.placing) {
      const ok = g.canBuild(tx, tz);
      if (inside) {
        const c = g.tileCenter(tx, tz);
        const s = TOWERS[this.placing].levels[0];
        this.world.setGhost(this.placing, tx, tz, ok);
        this.world.showRange(c.x, c.z, s.range, ok ? TOWERS[this.placing].color : 0xff4d6a, s.minRange || 0);
        this.world.setHover(tx, tz, ok);
      } else { this.world.setGhost(null); this.world.hideRange(); this.world.setHover(null); }
      return;
    }
    const can = g.canBuild(tx, tz) || !!g.towerAt(tx, tz);
    this.world.setHover(can ? tx : null, tz, true);
  }

  key(e: KeyboardEvent) {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (this.screen === 'pause' && (k === 'escape' || k === 'p')) { this.resume(); return; }
    if (this.screen !== 'play' || !this.game || this.demo) return;
    const g = this.game;
    if (k >= '1' && k <= '6') { this.togglePlacing(TOWER_ORDER[+k - 1]); return; }
    switch (k) {
      case 'escape': if (!this.cancel()) this.showPause(); break;
      case 'p': this.showPause(); break;
      case ' ': e.preventDefault(); this.callWave(); break;
      case 'f': this.cycleSpeed(); break;
      case 'q': this.armStrike(); break;
      case 'e': this.useEmp(); break;
      case 'u': if (this.selected && this.selected.level < 3) this.doUpgrade(0); break;
      case 's': if (this.selected) { g.sell(this.selected); this.deselect(); } break;
      case 't': if (this.selected) { g.cycleMode(this.selected); this.panelKey = ''; } break;
    }
  }

  // ---------------------------------------------------------------- per frame HUD
  setText(key: string, elx: HTMLElement | undefined, v: string) {
    if (!elx || this.lastVals[key] === v) return;
    this.lastVals[key] = v;
    elx.innerHTML = v;
  }

  updateHud(dt: number) {
    const g = this.game;
    if (!g || this.demo || !this.hud) return;
    const H = this.h;
    this.setText('lives', H.lives.querySelector('span')!, String(g.lives));
    this.setText('cash', H.cash.querySelector('span')!, String(Math.floor(g.credits)));
    this.setText('wave', H.wave.querySelector('span')!, g.endless ? `${g.wave}` : `${g.wave}<small>/${g.totalWaves}</small>`);
    this.setText('speed', H.speed, this.speed + 'x');
    H.speed.classList.toggle('fast', this.speed > 1);
    for (const [t, b] of this.towerBtns) {
      b.classList.toggle('poor', g.credits < g.costOf(t));
      b.classList.toggle('on', this.placing === t);
    }
    // abilities
    const ab = (key: 'strike' | 'emp') => {
      const a = g.abilities[key];
      const b = H[key];
      const ready = a.cd <= 0 && g.phase === 'running';
      b.classList.toggle('ready', ready);
      b.classList.toggle('armed', key === 'strike' && this.strikeArmed);
      (b.querySelector('.cd') as HTMLElement).style.background = a.cd > 0 ? `conic-gradient(rgba(60,40,30,.62) ${Math.round((a.cd / a.max) * 360)}deg, transparent 0)` : 'none';
      this.setText(key + 'cd', b.querySelector('.cdt') as HTMLElement, a.cd > 0 ? String(Math.ceil(a.cd)) : '');
    };
    ab('strike'); ab('emp');
    const hb = H.hero, hh = g.hero;
    if (hb && hh) {
      hb.classList.toggle('dead', hh.dead);
      hb.classList.toggle('ready', !hh.dead);
      (hb.querySelector('.cd') as HTMLElement).style.background = hh.dead ? `conic-gradient(rgba(60,40,30,.62) ${Math.round((hh.respawnT / hh.respawnMax) * 360)}deg, transparent 0)` : 'none';
      this.setText('herocd', hb.querySelector('.cdt') as HTMLElement, hh.dead ? String(Math.ceil(hh.respawnT)) : '');
      this.setText('herolv', hb.querySelector('.lbl') as HTMLElement, hh.level >= HERO_MAX ? 'Lv MAX' : 'Lv ' + hh.level);
      (hb.querySelector('.hp b') as HTMLElement).style.width = Math.round((hh.dead ? 0 : hh.hp / hh.maxHp) * 100) + '%';
    }
    // next wave + preview
    const lastWave = g.totalWaves > 0 && g.wave >= g.totalWaves;
    const n = g.wave + 1;
    const next = H.next as HTMLButtonElement;
    if (lastWave) {
      this.setText('next', next, 'Final wave<small>hold on!</small>');
      next.disabled = true;
      next.classList.remove('pulse');
      this.setText('prev', H.preview, '');
      H.preview.classList.add('hidden');
    } else {
      next.disabled = false;
      H.preview.classList.remove('hidden');
      if (g.phase === 'ready') this.setText('next', next, 'Start<small>wave 1</small>');
      else {
        const bonus = g.earlyBonus();
        this.setText('next', next, `Next wave<small>${g.nextTimer > 0 ? `in ${Math.ceil(g.nextTimer)}s · +${bonus} gold` : ''}</small>`);
      }
      next.classList.toggle('pulse', g.phase === 'ready' || !g.waveActive);
      if (this.lastVals.prevN !== String(n)) {
        this.lastVals.prevN = String(n);
        const pv = g.preview(n);
        const boss = n % 10 === 0 || (g.totalWaves > 0 && n === g.totalWaves);
        H.preview.innerHTML = pv.map((x) => {
          const d = ENEMIES[x.type];
          const cls = d.boss ? 'chip boss' : Game.isNewAt(x.type, n) && !g.seenEnemies.has(x.type) ? 'chip new' : 'chip';
          return `<span class="${cls}" title="${d.name}">${EICON[x.type]}<b>${x.count}</b></span>`;
        }).join('') || '<span class="chip">?</span>';
        H.preview.classList.toggle('bosswave', boss);
        H.preview.title = (boss ? 'Boss wave! ' : '') + 'Next: ' + pv.map((x) => `${x.count} ${ENEMIES[x.type].name}`).join(', ');
      }
    }
    // intro cards
    if (this.introT > 0) {
      this.introT -= dt;
      if (this.introT <= 0) { this.introEl?.remove(); this.introEl = null; }
    }
    if (this.introT <= 0 && this.introQ.length) this.showIntro(this.introQ.shift()!);
    // selection
    if (this.selected) { this.renderPanel(); this.showSelRange(); }
    // music intensity
    const boss = g.enemies.some((e) => e.def.boss);
    this.audio.intensity = boss ? 1 : g.waveActive ? 0.5 : 0.15;
    this.audio.build = g.waveActive ? Math.min(1, (g.time - this.waveT0) / 30) : 0;
    // danger: something is about to reach the keep
    let near = 99;
    for (const e of g.enemies) near = Math.min(near, Math.hypot(e.x - g.core.x, e.z - g.core.z));
    const danger = g.phase === 'running' && near < 3.4;
    this.audio.danger = danger;
    const vg = document.getElementById('vignette');
    if (vg && vg.classList.contains('danger') !== danger) vg.classList.toggle('danger', danger);
    if (danger) { this.heartT -= dt; if (this.heartT <= 0) { this.heartT = 0.85; this.audio.play('heart'); } } else this.heartT = 0;
  }

  // ---------------------------------------------------------------- main loop
  loop() {
    requestAnimationFrame(() => this.loop());
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const g = this.game;
    const running = g && (this.demo || this.screen === 'play' || this.screen === 'end');
    if (g && running) {
      const step = 1 / 60;
      // hit-stop: big moments slow the action for a beat
      let tscale = 1;
      if (this.slowT > 0) { this.slowT -= dt; tscale = this.slowT > 0.15 ? 0.18 : 0.18 + (0.15 - Math.max(0, this.slowT)) / 0.15 * 0.82; }
      this.acc += dt * (this.demo ? 1 : this.speed) * tscale;
      let n = 0;
      while (this.acc >= step && n < 10) {
        g.update(step);
        for (const ev of g.events) this.handleEvent(ev);
        g.events.length = 0;
        this.acc -= step;
        n++;
      }
      if (n >= 10) this.acc = 0;
      if (this.demo && !g.waveActive && g.nextTimer > 4) g.nextTimer = 3;
    }
    if (this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0 && this.screen === 'play') this.showEnd();
    }
    if (this.screen === 'play') {
      this.updateHud(dt);
      if (this.strikeArmed || this.placing) this.updateHover();
    }
    this.audio.tick(dt);
    this.world.frame(dt);
  }
}

(window as any).__bk = new App();
