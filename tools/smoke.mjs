// Headless smoke test: runs the real game UI + scene code in jsdom with a fake WebGL renderer.
import { JSDOM } from 'jsdom';
import fs from 'fs';
const dom = new JSDOM(`<!DOCTYPE html><body><div id="app"><canvas id="gl"></canvas><div id="float"></div><div id="ui"></div></div></body>`, { pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
let now = 0;
const rafs = [];
Object.assign(globalThis, { window: w, document: w.document, HTMLElement: w.HTMLElement, HTMLCanvasElement: w.HTMLCanvasElement, localStorage: w.localStorage, KeyboardEvent: w.KeyboardEvent });
w.innerWidth = Number(process.env.W || 1280); w.innerHeight = Number(process.env.H || 800);
w.devicePixelRatio = 2;
Object.defineProperty(globalThis, "performance", { value: { now: () => now }, configurable: true });
w.requestAnimationFrame = globalThis.requestAnimationFrame = (f) => { rafs.push(f); return rafs.length; };
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop() {} }) : () => undefined), set: (t, k, v) => { t[k] = v; return true; } });
w.HTMLCanvasElement.prototype.getContext = function () { return ctx2d; };
w.HTMLElement.prototype.setPointerCapture = function () {};
w.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, right: w.innerWidth, bottom: w.innerHeight, width: w.innerWidth, height: w.innerHeight, x: 0, y: 0 }; };
const errors = [];
process.on('uncaughtException', (e) => { errors.push(e); console.error('UNCAUGHT', e); });
await import('/tmp/nb-smoke.js');
const app = w.__bk;
const frame = (dt = 1 / 60) => { now += dt * 1000; const fs_ = rafs.splice(0); for (const f of fs_) f(now); };
const ui = w.document.getElementById('ui');
const btn = (text) => [...ui.querySelectorAll('button')].find((b) => b.textContent.trim().toLowerCase().startsWith(text.toLowerCase()));
const ptr = (type, x, y, extra = {}) => { const e = new w.MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: 0, ...extra }); Object.defineProperty(e, 'pointerId', { value: 1 }); Object.defineProperty(e, 'pointerType', { value: extra.pointerType || 'touch' }); app.canvas.dispatchEvent(e); };
const tapWorld = (x, z) => { const s = app.world.toScreen(x, 0, z); ptr('pointerdown', s.x, s.y); ptr('pointerup', s.x, s.y); };
for (let i = 0; i < 600; i++) frame();
console.log('title screen:', app.screen, 'demo wave', app.game.wave, 'demo enemies', app.game.enemies.length, 'towers', app.game.towers.length);
btn('How to play').click(); frame(); console.log('screen', app.screen); btn('Got it').click(); frame();
btn('Settings').click(); frame(); btn('Done').click(); frame();
btn('Play').click(); frame(); console.log('screen', app.screen, 'maps', ui.querySelectorAll('.map').length);
btn('Start').click(); for (let i = 0; i < 30; i++) frame();
const g = app.game; if (process.env.WIN) g.hpX = 0.25;
{ const W=w.innerWidth,H=w.innerHeight; app.world.margins={top:60,bottom:H>W?190:110,left:8,right:8}; app.world.fit(); app.world.frame(0); const pts=[[-g.w/2,-g.h/2],[g.w/2,-g.h/2],[-g.w/2,g.h/2],[g.w/2,g.h/2]].map(([x,z])=>app.world.toScreen(x,0,z)); console.log('FIT', W,'x',H,'margins',JSON.stringify(app.world.margins),'corners',pts.map(p=>Math.round(p.x)+','+Math.round(p.y)).join(' | '), 'dist', app.world.fitDist.toFixed(1)); }
console.log('playing', g.map.id, g.diff, 'credits', g.credits, 'screen', app.screen, 'tutStep', app.tutStep);
// tap a buildable tile -> radial
let spot = null;
for (let z = 0; z < g.h && !spot; z++) for (let x = 0; x < g.w; x++) if (g.canBuild(x, z) && [[1,0],[-1,0],[0,1],[0,-1]].some(([a,b]) => g.tileAt(x+a,z+b)===1)) { spot = [x, z]; break; }
let c = g.tileCenter(...spot);
tapWorld(c.x, c.z); frame();
console.log('radial open', !!app.radial, 'tile', JSON.stringify(app.radialTile), 'expected', spot);
app.radial.querySelector('.rb').click(); frame();
console.log('towers after radial build', g.towers.length, 'credits', g.credits);
// select tower
tapWorld(c.x, c.z); frame();
console.log('selected', !!app.selected, 'panel', !!app.panel);
w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
window.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
frame();
console.log('after esc selected', !!app.selected);
// placing mode via build bar
app.towerBtns.get('cryo').click(); frame();
console.log('placing', app.placing);
// hover ghost with mouse
const spots = [];
for (let z = 0; z < g.h; z++) for (let x = 0; x < g.w; x++) if (g.canBuild(x, z) && [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].some(([a,b]) => g.tileAt(x+a,z+b)===1)) spots.push([x, z]);
const s2 = app.world.toScreen(g.tileCenter(...spots[3]).x, 0, g.tileCenter(...spots[3]).z);
ptr('pointermove', s2.x, s2.y, { pointerType: 'mouse' }); frame();
tapWorld(g.tileCenter(...spots[3]).x, g.tileCenter(...spots[3]).z); frame();
console.log('towers', g.towers.length, 'placing still', app.placing);
app.togglePlacing(null);
btn('Start').click(); frame();
console.log('phase', g.phase, 'wave', g.wave);
// let a bot play through the UI layer: build + upgrade towers each frame when affordable
const order = ['pulse','cryo','arc','mortar','beacon','rail','pulse','mortar','rail','arc'];
let oi = 0, frames = 0;
app.speed = 3;
while (app.screen === 'play' && frames < 60000) {
  frame(1 / 30);
  frames++;
  if (frames % 20 === 0) {
    const t = order[oi % order.length];
    const sp = spots.find(([x, z]) => g.canBuild(x, z));
    const cost = {pulse:50,cryo:70,arc:90,mortar:120,beacon:140,rail:175}[t];
    if (sp && g.credits >= cost && (g.towers.length < 8 || Math.random() < 0.4)) { if (g.build(t, sp[0], sp[1])) oi++; }
    else { const tw = g.towers.filter((x) => x.level < 4).sort((a, b) => a.level - b.level)[0]; if (tw && g.credits > (g.nextUpgradeCost(tw) || 1e9) + 40) { app.select(tw); app.doUpgrade(Math.random() < .5 ? 0 : 1); } }
    if (g.abilities.strike.cd <= 0 && g.enemies.length > 8) { app.armStrike(); const e = g.enemies[0]; tapWorld(e.x, e.z); }
    if (g.abilities.emp.cd <= 0 && g.enemies.some((e) => e.def.boss)) app.useEmp();
    if (frames % 400 === 0) { app.deselect(); }
  }
  if (frames % 3000 === 0) console.log('t', frames, 'wave', g.wave, 'lives', g.lives, 'credits', Math.floor(g.credits), 'enemies', g.enemies.length, 'towers', g.towers.length, 'particles?');
}
for (let i = 0; i < 200; i++) frame();
console.log('END screen', app.screen, 'phase', g.phase, 'wave', g.wave, 'lives', g.lives, 'renders', app.world.renderer.calls);
console.log('end text:', ui.textContent.replace(/\s+/g, ' ').slice(0, 300));
console.log('save', w.localStorage.getItem('bramblekeep.v1'));
const nb = btn('Next map') || btn('Retry');
nb?.click(); for (let i = 0; i < 60; i++) frame();
console.log('after next:', app.screen, app.game.map.id);
app.showPause(); frame(); btn('Quit to maps').click(); for (let i = 0; i < 60; i++) frame();
console.log('after quit:', app.screen, 'demo', app.demo);
// round 5: upgrades, daily, challenges, hero
btn('Back')?.click(); frame();
app.showTitle(); frame();
btn('Upgrades').click(); frame();
console.log('perks screen', app.screen, 'cards', ui.querySelectorAll('.perk').length, 'bank', ui.querySelector('.starbank')?.textContent);
ui.querySelector('.perk .btn').click(); frame();
console.log('bought', JSON.stringify(JSON.parse(w.localStorage.getItem('bramblekeep.v1')).perks));
btn('Done').click(); frame();
btn('Daily challenge').click(); frame();
console.log('daily screen', app.screen, ui.querySelector('.twists')?.textContent);
btn('Play').click(); for (let i = 0; i < 120; i++) frame();
console.log('daily game', app.screen, app.curMode, app.game.map.id, 'waves', app.game.totalWaves, 'rules', JSON.stringify(app.game.rules?.desc));
{ const g2 = app.game; const h = g2.hero; const p = g2.paths[0]; const tmp = { x: 0, z: 0, dx: 0, dz: 0 }; p.sample(p.length * 0.4, tmp); tapWorld(tmp.x, tmp.z); for (let i = 0; i < 120; i++) frame(); console.log('hero moved', h.moving, h.x.toFixed(2), h.z.toFixed(2), 'target', tmp.x.toFixed(2), tmp.z.toFixed(2)); }
app.showPause(); frame(); btn('Quit to maps').click(); for (let i = 0; i < 30; i++) frame();
console.log('after daily quit', app.screen);
app.showTitle(); btn('Play').click(); frame();
app.mapSel = 0; btn('Back').click(); frame(); btn('Play').click(); frame();
btn('Iron').click(); frame();
console.log('iron note', ui.querySelector('.diffnote')?.textContent);
btn('Start').click(); for (let i = 0; i < 60; i++) frame();
console.log('iron game', app.curMode, 'bar', app.towerBtns.size, 'powers hidden', app.h.strike.style.display);
app.showPause(); frame(); btn('Quit to maps').click(); for (let i = 0; i < 30; i++) frame();
console.log('errors', errors.length);
