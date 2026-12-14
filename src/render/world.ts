import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { TOWERS, TowerId } from '../sim/data';
import { Enemy, Game, GameEvent, Tower } from '../sim/game';
import type { HeroModel } from './models';
import { Effects, FloatText, Particles } from './fx';
import { blobShadow, EnemyModel, geo, M, makeBush, makeCave, makeCloud, makeCore, makeEnemy, makeHero, makeRock, makeTower, makeTree, mat, toon, TowerModel } from './models';

export type Quality = 'high' | 'low';

interface TowerView { model: TowerModel; level: number; pop: number; aura?: THREE.Group }
interface EnemyView { model: EnemyModel; bar: THREE.Group; fg: THREE.Mesh; sh: THREE.Mesh; bob: number; outlineOn?: boolean }

interface Theme {
  grass: string; grass2: string; grass3: string; path: string; pathEdge: string; pathLight: string;
  leaves: number[]; tree: 'round' | 'pine' | 'snowpine'; trunk: number; bush: number; rock: number;
  flowers: string[]; skyTop: number; skyBot: number; lip: number; dirt: number; under: number;
}
const THEMES: Record<string, Theme> = {
  boot: { grass: '#8cc75c', grass2: '#7fbc52', grass3: '#9dd36a', path: '#e8cd96', pathEdge: '#c9a46a', pathLight: '#f3dfb2', leaves: [0x5faf45, 0x4f9e3c, 0x79c24f], tree: 'round', trunk: 0x8a5a36, bush: 0x5aa844, rock: 0xa49a90, flowers: ['#ffffff', '#ffe066', '#ff9fc2'], skyTop: 0x6fb8ec, skyBot: 0xd8f0fb, lip: 0x6ea648, dirt: 0x9a6a44, under: 0x7a6a5c },
  spiral: { grass: '#86c45e', grass2: '#78b654', grass3: '#98cf6c', path: '#e6c991', pathEdge: '#c49f66', pathLight: '#f2dcae', leaves: [0xf4a6c4, 0x5faf45, 0xf7b9d1], tree: 'round', trunk: 0x7d5236, bush: 0x5aa844, rock: 0xa49a90, flowers: ['#ffffff', '#ffb3d1', '#c9a8ff'], skyTop: 0x78bdf0, skyBot: 0xe2f2fb, lip: 0x6aa346, dirt: 0x946446, under: 0x77685b },
  twin: { grass: '#97cb5e', grass2: '#88bf55', grass3: '#a7d670', path: '#ead098', pathEdge: '#c9a46a', pathLight: '#f5e2b6', leaves: [0x6ab64a, 0x8cc54e, 0xf2c94c], tree: 'round', trunk: 0x8a5a36, bush: 0x67b048, rock: 0xa89e92, flowers: ['#ffffff', '#ffd23f', '#ff8a65'], skyTop: 0x69b4ea, skyBot: 0xdaf0fa, lip: 0x76aa48, dirt: 0xa06e46, under: 0x7d6c5c },
  gauntlet: { grass: '#bdb85e', grass2: '#aeaa52', grass3: '#c9c46e', path: '#dfb983', pathEdge: '#b98c58', pathLight: '#edd0a4', leaves: [0xe8833a, 0xd65a30, 0xf2b33d], tree: 'round', trunk: 0x6e4630, bush: 0xc9772f, rock: 0x9a8f86, flowers: ['#ffd23f', '#ff8a3d', '#ffffff'], skyTop: 0x86b9e0, skyBot: 0xf3e6d2, lip: 0x9a9a48, dirt: 0x8e5e3e, under: 0x705e50 },
  overclock: { grass: '#eef4f7', grass2: '#e0ebf1', grass3: '#f8fbfc', path: '#c9b393', pathEdge: '#a68e6d', pathLight: '#dccaae', leaves: [0x3f7a5a, 0x4d8a66, 0x356b4e], tree: 'snowpine', trunk: 0x6e4a32, bush: 0x4d8a66, rock: 0x9aa2aa, flowers: ['#bfe6ff', '#ffffff', '#d9c9ff'], skyTop: 0x8cc6ec, skyBot: 0xeef6fb, lip: 0xdfe9ef, dirt: 0x8a6a52, under: 0x6f6460 },
  sunny: { grass: '#a3d65c', grass2: '#95cb52', grass3: '#b4e06e', path: '#f0d89c', pathEdge: '#cfa968', pathLight: '#f8e8bf', leaves: [0x7cc14e, 0xf7c948, 0x9ad25a], tree: 'round', trunk: 0x8a5a36, bush: 0x76bd4a, rock: 0xb0a596, flowers: ['#ffd23f', '#ffffff', '#ffb347'], skyTop: 0x5eb4f2, skyBot: 0xe6f6ff, lip: 0x80b44c, dirt: 0xa57248, under: 0x80705e },
  dunes: { grass: '#e8cf8e', grass2: '#ddc283', grass3: '#f1dca0', path: '#c99a62', pathEdge: '#a77a48', pathLight: '#d9b07a', leaves: [0x6fae4c, 0x8cbf55, 0x5a9c42], tree: 'round', trunk: 0x7a5034, bush: 0x8aa850, rock: 0xc4a888, flowers: ['#ff8a65', '#ffd23f', '#ffffff'], skyTop: 0x6cb6ea, skyBot: 0xfbecd4, lip: 0xd7bc7a, dirt: 0xb48a58, under: 0x8e7356 },
  bog: { grass: '#6fae7a', grass2: '#62a06e', grass3: '#7fbd88', path: '#b9a27c', pathEdge: '#937c58', pathLight: '#cbb894', leaves: [0x3f8f6e, 0x4ea37a, 0x2f7a5c], tree: 'round', trunk: 0x5e4a36, bush: 0x4a9a72, rock: 0x86948c, flowers: ['#c9a8ff', '#a8f0d8', '#ffffff'], skyTop: 0x7fb7c8, skyBot: 0xdcefe8, lip: 0x5e9a68, dirt: 0x6e5a44, under: 0x5a5048 },
  canyon: { grass: '#d89a68', grass2: '#cc8d5c', grass3: '#e4ab7a', path: '#f0cf9e', pathEdge: '#c99c68', pathLight: '#f8e0bb', leaves: [0x7aa84a, 0x96b85a, 0xe0a03a], tree: 'pine', trunk: 0x6e4630, bush: 0x9aa858, rock: 0xb46a48, flowers: ['#ffd23f', '#ffffff', '#ff8a65'], skyTop: 0x79b0e2, skyBot: 0xf7dfc6, lip: 0xc0804e, dirt: 0x9a5a3a, under: 0x7a4e38 },
  grove: { grass: '#5fae5a', grass2: '#54a050', grass3: '#6fbd68', path: '#d8bf8c', pathEdge: '#b29462', pathLight: '#e8d3a8', leaves: [0x2f7a45, 0x3a8a50, 0x246b3c], tree: 'pine', trunk: 0x6a4630, bush: 0x3f8f4e, rock: 0x8e948a, flowers: ['#ffffff', '#fff0a0', '#ffc6e0'], skyTop: 0x6aaedc, skyBot: 0xdcf0e6, lip: 0x4e9a4c, dirt: 0x7e5a3e, under: 0x665446 },
  peaks: { grass: '#eaf2f7', grass2: '#dce8f0', grass3: '#f6fafc', path: '#bfa98a', pathEdge: '#9c8466', pathLight: '#d4c2a6', leaves: [0x2f6a52, 0x3c7a5e, 0x285c48], tree: 'snowpine', trunk: 0x5e4030, bush: 0x3c7a5e, rock: 0x8c96a2, flowers: ['#bfe6ff', '#ffffff', '#ffd6f0'], skyTop: 0x7ab8e6, skyBot: 0xf0f6fb, lip: 0xd6e2ea, dirt: 0x7a6252, under: 0x625a58 },
  thorn: { grass: '#8f9ed0', grass2: '#8290c4', grass3: '#a0aedc', path: '#dcc5a0', pathEdge: '#b49a74', pathLight: '#ead8b8', leaves: [0x7a5ab0, 0x9a6ad0, 0x5f4a9a], tree: 'round', trunk: 0x5a3e40, bush: 0x6e58a8, rock: 0x8a84a0, flowers: ['#ffd23f', '#ff9fc2', '#ffffff'], skyTop: 0x5a6ab8, skyBot: 0xf2c6d6, lip: 0x7a88bc, dirt: 0x6e5468, under: 0x584a5c },
};

const MARGIN = 1.6; // grass around the playable board

function roundRectTexture(fill: string, stroke: string, lw = 6, r = 18) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.roundRect(8, 8, 112, 112, r);
  g.fillStyle = fill; g.fill();
  g.lineWidth = lw; g.strokeStyle = stroke; g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
  composer: EffectComposer | null = null;
  bloom: UnrealBloomPass | null = null;
  quality: Quality = 'high';
  game: Game | null = null;
  board = new THREE.Group();
  dyn = new THREE.Group();
  particles = new Particles(2600);
  fx = new Effects();
  ft: FloatText;
  towers = new Map<number, TowerView>();
  enemies = new Map<number, EnemyView>();
  projs = new Map<number, THREE.Object3D>();
  burns: THREE.Mesh[] = [];
  meteors: THREE.Group[] = [];
  core: ReturnType<typeof makeCore> | null = null;
  caves: ReturnType<typeof makeCave>[] = [];
  theme: Theme = THEMES.boot;
  heroV: { model: HeroModel; bar: THREE.Group; fg: THREE.Mesh; marker: THREE.Mesh; markerT: number; spin: number; swing: number; outlineOn: boolean } | null = null;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  sky: THREE.Mesh;
  clouds: THREE.Group[] = [];
  grid: THREE.Mesh | null = null;
  gridK = 0;
  buildMode = false;
  hover: THREE.Mesh;
  range = new THREE.Group();
  rangeFill: THREE.Mesh;
  rangeEdge: THREE.Mesh;
  minRangeEdge: THREE.Mesh;
  ghost: TowerModel | null = null;
  ghostType: TowerId | null = null;
  reticle: THREE.Group;
  camTarget = new THREE.Vector3();
  pan = new THREE.Vector2();
  zoom = 1;
  fitDist = 14;
  yaw = 0;
  pitch = 0.8;
  shake = 0;
  width = 1; height = 1;
  margins = { top: 70, bottom: 110, left: 8, right: 8 };
  time = 0;
  idleSpin = false;
  showDmg = true;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private coreHit = 0;
  private hoverOk = new THREE.MeshBasicMaterial({ map: roundRectTexture('rgba(255,255,255,0.35)', 'rgba(255,255,255,0.95)'), transparent: true, depthWrite: false });
  private hoverBad = new THREE.MeshBasicMaterial({ map: roundRectTexture('rgba(255,80,80,0.35)', 'rgba(255,90,90,0.95)'), transparent: true, depthWrite: false });

  constructor(canvas: HTMLCanvasElement, floatLayer: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.ft = new FloatText(floatLayer);
    this.scene.fog = new THREE.Fog(0xd8f0fb, 20, 60);

    this.hemi = new THREE.HemisphereLight(0xdff0ff, 0x7a8f52, 1.35);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    const rim = new THREE.DirectionalLight(0xbfe0ff, 0.7);
    rim.position.set(10, 6, -12);
    this.scene.add(rim);

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 12), new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color(0x6fb8ec) }, bot: { value: new THREE.Color(0xd8f0fb) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float k = smoothstep(-0.25, 0.6, vP.y); gl_FragColor = vec4(mix(bot, top, k), 1.0); }',
      side: THREE.BackSide, depthWrite: false, fog: false,
    }));
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    this.scene.add(this.board, this.dyn, this.particles.points, this.fx.group);

    this.rangeFill = new THREE.Mesh(geo('rangeDisc', () => new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }));
    this.rangeEdge = new THREE.Mesh(geo('rangeEdge', () => new THREE.RingGeometry(0.965, 1, 96).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
    this.minRangeEdge = new THREE.Mesh(geo('rangeEdge', () => new THREE.RingGeometry(0.965, 1, 96).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.8, depthWrite: false }));
    this.range.add(this.rangeFill, this.rangeEdge, this.minRangeEdge);
    this.range.renderOrder = 5;
    this.range.visible = false;
    this.hover = new THREE.Mesh(geo('hoverSq', () => new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2)), this.hoverOk);
    this.hover.renderOrder = 4;
    this.hover.visible = false;
    this.reticle = new THREE.Group();
    const r1 = new THREE.Mesh(geo('ret1', () => new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0.95, depthWrite: false }));
    const r2 = new THREE.Mesh(geo('ret2', () => new THREE.CircleGeometry(0.9, 48).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.18, depthWrite: false }));
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(geo('retTick', () => new THREE.PlaneGeometry(0.08, 0.3).rotateX(-Math.PI / 2).translate(0, 0, -0.75)), r1.material);
      t.rotation.y = (i * Math.PI) / 2;
      this.reticle.add(t);
    }
    this.reticle.add(r1, r2);
    this.reticle.visible = false;
    this.scene.add(this.range, this.hover, this.reticle);

    for (let i = 0; i < 14; i++) {
      const c = makeCloud(1 + Math.random() * 1.6);
      c.userData.a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
      c.userData.r = 22 + Math.random() * 18;
      c.userData.y = -7 + Math.random() * 9;
      c.userData.v = 0.006 + Math.random() * 0.01;
      this.clouds.push(c);
      this.scene.add(c);
    }

    this.setQuality('high');
  }

  setQuality(q: Quality) {
    this.quality = q;
    const pr = Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : 1.25);
    this.renderer.setPixelRatio(pr);
    const sz = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== sz) {
      this.sun.shadow.mapSize.set(sz, sz);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
    }
    if (q === 'high') {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.28, 0.45, 0.88);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    } else {
      this.composer = null;
      this.bloom = null;
    }
    this.resize(this.width, this.height);
  }

  resize(w: number, h: number) {
    this.width = w; this.height = h;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.bloom?.setSize(w / 2, h / 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.yaw = h > w * 1.1 ? Math.PI / 2 : 0;
    this.pitch = h > w * 1.1 ? 0.48 : 0.78;
    this.particles.setScale(h * this.renderer.getPixelRatio());
    this.fit();
  }

  /** Find the camera distance and target that fit the whole board inside the free screen area. */
  fit() {
    const g = this.game;
    const w = g ? g.w : 16, h = g ? g.h : 10;
    const corners = [[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    corners.push(new THREE.Vector3(-w / 2, 1, -h / 2), new THREE.Vector3(w / 2, 1, -h / 2), new THREE.Vector3(-w / 2, 1, h / 2), new THREE.Vector3(w / 2, 1, h / 2));
    const top = 1 - (this.margins.top / this.height) * 2;
    const bot = -1 + (this.margins.bottom / this.height) * 2;
    const left = -1 + (this.margins.left / this.width) * 2;
    const right = 1 - (this.margins.right / this.width) * 2;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const target = new THREE.Vector3();
    const p = new THREE.Vector3();
    const measure = (d: number) => {
      this.placeCamera(d, target);
      this.camera.updateMatrixWorld();
      let minX = 9, maxX = -9, minY = 9, maxY = -9;
      for (const c of corners) {
        p.copy(c).project(this.camera);
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      return { minX, maxX, minY, maxY };
    };
    let d = 20;
    for (let iter = 0; iter < 4; iter++) {
      let lo = 3, hi = 120;
      for (let i = 0; i < 26; i++) {
        const mid = (lo + hi) / 2;
        const m = measure(mid);
        const fits = m.maxX - m.minX <= right - left && m.maxY - m.minY <= top - bot;
        if (fits) hi = mid; else lo = mid;
      }
      d = hi;
      const m = measure(d);
      const wantY = (top + bot) / 2, haveY = (m.minY + m.maxY) / 2;
      const wantX = (left + right) / 2, haveX = (m.minX + m.maxX) / 2;
      const k = d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const rightV = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      target.addScaledVector(fwd, -(haveY - wantY) * k * 1.25);
      target.addScaledVector(rightV, (haveX - wantX) * k * this.camera.aspect);
    }
    this.fitDist = d;
    this.camTarget.copy(target);
  }

  private placeCamera(dist: number, target: THREE.Vector3) {
    const p = this.pitch;
    this.camera.position.set(
      target.x + Math.sin(p) * Math.sin(this.yaw) * dist,
      target.y + Math.cos(p) * dist,
      target.z + Math.sin(p) * Math.cos(this.yaw) * dist,
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(target);
  }

  setBuildMode(on: boolean) { this.buildMode = on; }

  // ---------------------------------------------------------------- board
  clear() {
    this.board.clear();
    this.dyn.clear();
    this.towers.clear(); this.enemies.clear(); this.projs.clear();
    this.burns = []; this.meteors = [];
    this.caves = [];
    this.core = null;
    this.heroV = null;
    this.grid = null;
    this.ft.clear();
    this.setGhost(null);
    this.range.visible = false;
    this.hover.visible = false;
  }

  load(game: Game) {
    this.clear();
    this.game = game;
    this.pan.set(0, 0);
    this.zoom = 1;
    const th = (this.theme = THEMES[game.map.theme || game.map.id] || THEMES.boot);
    const { w, h } = game;
    const W = w + MARGIN * 2, H = h + MARGIN * 2;
    let seed = 1;
    for (const ch of game.map.id) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed & 0xffff) / 0x10000; };

    (this.sky.material as THREE.ShaderMaterial).uniforms.top.value.setHex(th.skyTop);
    (this.sky.material as THREE.ShaderMaterial).uniforms.bot.value.setHex(th.skyBot);
    (this.scene.fog as THREE.Fog).color.setHex(th.skyBot);
    this.hemi.groundColor.setHex(game.map.id === 'overclock' ? 0x9fb0c0 : 0x7a8f52);

    // ---- painted ground texture: grass, flowers and a soft dirt road
    const ppt = 64;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * ppt); cv.height = Math.round(H * ppt);
    const g = cv.getContext('2d')!;
    const X = (x: number) => (x + W / 2) * ppt, Z = (z: number) => (z + H / 2) * ppt;
    g.fillStyle = th.grass; g.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rnd() < 0.5 ? th.grass2 : th.grass3;
      g.globalAlpha = 0.35 + rnd() * 0.3;
      g.beginPath();
      g.ellipse(rnd() * cv.width, rnd() * cv.height, 10 + rnd() * 34, 6 + rnd() * 20, rnd() * 3, 0, 7);
      g.fill();
    }
    g.globalAlpha = 0.55;
    g.strokeStyle = th.grass2; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 1400; i++) {
      const x = rnd() * cv.width, y = rnd() * cv.height;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 6, y - 5 - rnd() * 6); g.stroke();
    }
    g.globalAlpha = 1;
    const pathPts = game.map.paths.map((wps) => {
      const pts = wps.map(([x, z]) => game.tileCenter(x, z));
      const a = pts[0], b = pts[1];
      const dx = Math.sign(a.x - b.x), dz = Math.sign(a.z - b.z);
      return [{ x: a.x + dx * (MARGIN + 0.2), z: a.z + dz * (MARGIN + 0.2) }, ...pts];
    });
    const road = (width: number, color: string, alpha = 1) => {
      g.globalAlpha = alpha;
      g.strokeStyle = color; g.lineWidth = width * ppt; g.lineJoin = 'round'; g.lineCap = 'round';
      for (const pts of pathPts) {
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))));
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    road(1.0, th.pathEdge);
    road(0.86, th.path);
    road(0.36, th.pathLight, 0.45);
    for (const pts of pathPts) for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      for (let k = 0; k < len * 4; k++) {
        const t = rnd();
        const ox = (rnd() - 0.5) * 0.7, oz = (rnd() - 0.5) * 0.7;
        g.fillStyle = rnd() < 0.5 ? th.pathEdge : th.pathLight;
        g.beginPath(); g.ellipse(X(a.x + (b.x - a.x) * t + ox), Z(a.z + (b.z - a.z) * t + oz), 2 + rnd() * 3, 1.5 + rnd() * 2, rnd() * 3, 0, 7); g.fill();
      }
    }
    g.fillStyle = '#cfc4b0';
    g.beginPath(); g.arc(X(game.core.x), Z(game.core.z), 0.75 * ppt, 0, 7); g.fill();
    g.strokeStyle = '#ae9f88'; g.lineWidth = 3; g.stroke();
    const isRoad = (x: number, z: number) => {
      const t = game.worldToTile(x, z);
      const v = game.tileAt(t.tx, t.tz);
      return v === 1 || v === 3 || v === 4;
    };
    for (let i = 0; i < 70; i++) {
      const fx = (rnd() - 0.5) * W, fz = (rnd() - 0.5) * H;
      if (isRoad(fx, fz)) continue;
      const col = th.flowers[Math.floor(rnd() * th.flowers.length)];
      for (let k = 0; k < 4; k++) {
        const px = X(fx) + (rnd() - 0.5) * 22, pz = Z(fz) + (rnd() - 0.5) * 22;
        g.fillStyle = col; g.beginPath(); g.arc(px, pz, 3 + rnd() * 1.5, 0, 7); g.fill();
        g.fillStyle = '#ffdd55'; g.beginPath(); g.arc(px, pz, 1.2, 0, 7); g.fill();
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), toon({ map: tex }));
    ground.receiveShadow = true;
    this.board.add(ground);

    // ---- build grid overlay (only shows while building)
    const gc = document.createElement('canvas');
    gc.width = w * 32; gc.height = h * 32;
    const gg = gc.getContext('2d')!;
    gg.strokeStyle = 'rgba(255,255,255,0.75)'; gg.lineWidth = 2;
    gg.fillStyle = 'rgba(255,255,255,0.12)';
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      if (game.tileAt(x, z) !== 0) continue;
      gg.beginPath(); gg.roundRect(x * 32 + 3, z * 32 + 3, 26, 26, 6); gg.fill(); gg.stroke();
    }
    const gt = new THREE.CanvasTexture(gc);
    this.grid = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0, depthWrite: false }));
    this.grid.position.y = 0.01;
    this.grid.renderOrder = 2;
    this.board.add(this.grid);

    // ---- island body
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.2, H + 0.08), M(th.lip));
    lip.position.y = -0.105;
    lip.receiveShadow = true;
    this.board.add(lip);
    const jitter = (gm: THREE.BufferGeometry, amt: number, keepTop: number) => {
      const p = gm.attributes.position as THREE.BufferAttribute;
      const seen = new Map<string, [number, number, number]>();
      for (let i = 0; i < p.count; i++) {
        const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
        let j = seen.get(key);
        if (!j) { j = [(rnd() - 0.5) * amt, (rnd() - 0.5) * amt * 0.6, (rnd() - 0.5) * amt]; seen.set(key, j); }
        if (p.getY(i) > keepTop) continue;
        p.setXYZ(i, p.getX(i) + j[0], p.getY(i) + j[1], p.getZ(i) + j[2]);
      }
      gm.computeVertexNormals();
      return gm;
    };
    const dirt = new THREE.Mesh(jitter(new THREE.BoxGeometry(W - 0.05, 0.9, H - 0.05, 10, 2, 7), 0.22, 0.4), M(th.dirt, 0.95));
    dirt.position.y = -0.65;
    this.board.add(dirt);
    const rockG = jitter(new THREE.ConeGeometry(1, 1, 4, 3).rotateY(Math.PI / 4).rotateX(Math.PI), 0.18, 0.45);
    const bottom = new THREE.Mesh(rockG, M(th.under, 0.95));
    bottom.scale.set((W - 0.4) / Math.SQRT2, 3.2, (H - 0.4) / Math.SQRT2);
    bottom.position.y = -1.1 - 1.6;
    this.board.add(bottom);

    // ---- scenery
    const used: { x: number; z: number; r: number }[] = [];
    const free = (x: number, z: number, r: number) => used.every((u) => Math.hypot(u.x - x, u.z - z) > u.r + r);
    for (const s of this.spawnPoints(game)) used.push({ x: s.x, z: s.z, r: 1.1 });
    for (const pts of pathPts) used.push({ x: pts[0].x, z: pts[0].z, r: 0.9 });
    for (const [x, z] of game.map.blocked) {
      if (game.tileAt(x, z) !== 2) continue;
      const c = game.tileCenter(x, z);
      const o = (x * 7 + z * 3) % 5 < 3
        ? makeTree(th.tree, th.leaves[(x + z) % th.leaves.length], th.trunk, 1.05 + rnd() * 0.3)
        : makeRock(th.rock, 1.2 + rnd() * 0.4);
      o.position.set(c.x + (rnd() - 0.5) * 0.15, 0, c.z + (rnd() - 0.5) * 0.15);
      o.rotation.y = rnd() * 6;
      this.board.add(o);
      used.push({ x: c.x, z: c.z, r: 0.5 });
    }
    let tries = 0, placed = 0;
    while (placed < 46 && tries++ < 600) {
      const x = (rnd() - 0.5) * (W - 0.5), z = (rnd() - 0.5) * (H - 0.5);
      if (Math.abs(x) < w / 2 + 0.35 && Math.abs(z) < h / 2 + 0.35) continue;
      const nearRoad = pathPts.some((pts) => distSeg(x, z, pts[0], pts[1]) < 0.8);
      if (nearRoad) continue;
      const r = rnd();
      const o = r < 0.45 ? makeTree(th.tree === 'round' ? (rnd() < 0.2 ? 'pine' : 'round') : th.tree, th.leaves[Math.floor(rnd() * th.leaves.length)], th.trunk, 0.8 + rnd() * 0.5)
        : r < 0.8 ? makeBush(th.bush, 0.9 + rnd() * 0.6) : makeRock(th.rock, 0.6 + rnd() * 0.7);
      const rad = r < 0.45 ? 0.45 : 0.3;
      if (!free(x, z, rad)) continue;
      o.position.set(x, 0, z);
      o.rotation.y = rnd() * 6;
      this.board.add(o);
      used.push({ x, z, r: rad });
      placed++;
    }

    // ---- keep and caves
    this.core = makeCore();
    this.core.root.position.set(game.core.x, 0, game.core.z);
    const lastPath = game.map.paths[0];
    const pre = game.tileCenter(lastPath[lastPath.length - 2][0], lastPath[lastPath.length - 2][1]);
    this.core.root.rotation.y = Math.atan2(pre.x - game.core.x, pre.z - game.core.z);
    this.board.add(this.core.root);
    for (const s of this.spawnPoints(game)) {
      const cave = makeCave();
      cave.root.position.set(s.x, 0, s.z);
      cave.root.rotation.y = s.rot;
      this.board.add(cave.root);
      this.caves.push(cave);
    }

    const R = Math.max(W, H) / 2 + 1;
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = 60;
    sc.updateProjectionMatrix();
    this.sun.position.set(-9, 18, 7);
    this.sun.target.position.set(0, 0, 0);
    this.fit();
  }

  private spawnPoints(game: Game) {
    return game.map.paths.map((wps) => {
      const a = game.tileCenter(wps[0][0], wps[0][1]), b = game.tileCenter(wps[1][0], wps[1][1]);
      const dx = Math.sign(b.x - a.x), dz = Math.sign(b.z - a.z);
      return { x: a.x - dx * (MARGIN - 0.25), z: a.z - dz * (MARGIN - 0.25), rot: Math.atan2(dx, dz) };
    });
  }

  // ---------------------------------------------------------------- interaction helpers
  pick(clientX: number, clientY: number, rect: DOMRect) {
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, p)) return null;
    return p;
  }

  toScreen(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (-v.y * 0.5 + 0.5) * this.height };
  }

  setHover(tx: number | null, tz = 0, ok = true) {
    if (tx == null || !this.game) { this.hover.visible = false; return; }
    const c = this.game.tileCenter(tx, tz);
    this.hover.position.set(c.x, 0.02, c.z);
    this.hover.material = ok ? this.hoverOk : this.hoverBad;
    this.hover.visible = true;
  }

  showRange(x: number, z: number, r: number, color: number, minR = 0) {
    this.range.visible = true;
    this.range.position.set(x, 0.03, z);
    this.rangeFill.scale.setScalar(r);
    this.rangeEdge.scale.setScalar(r);
    const bad = color === 0xff4d6a;
    (this.rangeFill.material as THREE.MeshBasicMaterial).color.setHex(bad ? 0xff4d4d : 0xffffff);
    (this.rangeEdge.material as THREE.MeshBasicMaterial).color.setHex(bad ? 0xff6a5a : 0xffffff);
    this.minRangeEdge.visible = minR > 0;
    this.minRangeEdge.scale.setScalar(Math.max(0.01, minR));
  }
  hideRange() { this.range.visible = false; }

  setGhost(type: TowerId | null, tx = 0, tz = 0, ok = true) {
    if (this.ghostType !== type) {
      if (this.ghost) this.scene.remove(this.ghost.root);
      this.ghost = null;
      this.ghostType = type;
      if (type) {
        this.ghost = makeTower(type);
        this.ghost.root.traverse((o) => {
          const m = o as THREE.Mesh;
          m.castShadow = false;
          if (m.userData.outline) { m.visible = false; return; }
          if (m.material) {
            m.material = (m.material as THREE.Material).clone();
            const mt = m.material as THREE.MeshStandardMaterial;
            mt.transparent = true;
            mt.opacity = 0.6;
            mt.depthWrite = false;
            if (mt.color) mt.userData.c0 = mt.color.getHex();
          }
        });
        this.scene.add(this.ghost.root);
      }
    }
    if (this.ghost && this.game) {
      const c = this.game.tileCenter(tx, tz);
      this.ghost.root.position.set(c.x, 0, c.z);
      this.ghost.root.visible = true;
      this.ghost.root.traverse((o) => {
        const m = o as THREE.Mesh;
        const mt = m.material as THREE.MeshStandardMaterial | undefined;
        if (m.userData.outline) return;
        if (mt && mt.color && mt.userData.c0 != null) mt.color.setHex(ok ? mt.userData.c0 : 0xff6a6a);
      });
    }
  }

  setReticle(on: boolean, x = 0, z = 0) {
    this.reticle.visible = on;
    if (on) { this.reticle.position.set(x, 0.04, z); this.reticle.scale.setScalar(1.8); }
  }

  // ---------------------------------------------------------------- events -> effects
  private puff(x: number, y: number, z: number, n: number, color: number, size = 0.35, life = 0.8, spread = 0.2, speed = 0.6, up = 0.6) {
    this.particles.emit(x, y, z, n, color, { speed, up, size, life, grav: -0.15, spread, grow: 1.4 });
  }

  onEvent(ev: GameEvent) {
    const P = this.particles, F = this.fx;
    switch (ev.k) {
      case 'shoot': {
        const v = this.towers.get(ev.t.uid);
        if (!v) break;
        const m = v.model;
        const wp = m.muzzle.clone();
        m.root.updateMatrixWorld(true);
        m.head.localToWorld(wp);
        if (ev.t.type === 'mortar') {
          this.puff(wp.x, wp.y, wp.z, 6, 0xf2efe8, 0.4, 0.9, 0.1, 0.5, 0.8);
          F.flash(wp.x, wp.y, wp.z, 0.22, 0xffd27a, 0.12);
          this.shake = Math.max(this.shake, 0.05);
        } else if (ev.t.type === 'cryo') {
          P.emit(wp.x, wp.y, wp.z, 5, 0xdff6ff, { speed: 0.8, up: 0.6, size: 0.12, life: 0.4, grav: 0.5 });
        } else if (ev.t.type === 'pulse') {
          P.emit(wp.x, wp.y, wp.z, 1, 0xfff4dc, { speed: 0.2, up: 0.2, size: 0.12, life: 0.2, grav: 0 });
        }
        break;
      }
      case 'arc':
        F.lightning(ev.pts, 0xb9a4ff);
        for (let i = 3; i < ev.pts.length; i += 3) P.emit(ev.pts[i], ev.pts[i + 1], ev.pts[i + 2], 4, 0xe8e0ff, { speed: 1.4, up: 1, size: 0.12, life: 0.3 });
        break;
      case 'rail': {
        const a = new THREE.Vector3(ev.x0, 0.55, ev.z0), b = new THREE.Vector3(ev.x1, 0.45, ev.z1);
        F.beam(a, b, 0xffffff, 0.05, 0.18);
        const bolt = this.makeBallistaBolt();
        bolt.position.copy(a);
        bolt.lookAt(b);
        F.fly(bolt, a, b, 0.14, 0);
        this.shake = Math.max(this.shake, 0.05);
        break;
      }
      case 'hit':
        P.emit(ev.x, ev.y, ev.z, ev.big ? 6 : 2, 0xffffff, { speed: 1.2, up: 0.8, size: ev.big ? 0.18 : 0.11, life: 0.25 });
        if (ev.crit && this.showDmg) this.ft.add('CRIT ' + Math.round(ev.dmg), new THREE.Vector3(ev.x, ev.y + 0.4, ev.z), 'crit', 0.9);
        else if (this.showDmg && ev.dmg >= 150) this.ft.add(String(Math.round(ev.dmg)), new THREE.Vector3(ev.x, ev.y + 0.3, ev.z), 'dmg', 0.7);
        break;
      case 'boom': {
        F.flash(ev.x, 0.3, ev.z, ev.r * 0.7, 0xffc860, 0.22);
        F.ring(ev.x, 0.05, ev.z, ev.r, 0xfff1d0, 0.4, 0.3);
        this.puff(ev.x, 0.25, ev.z, Math.round(6 + ev.r * 6), 0xe9e2d6, 0.45 + ev.r * 0.1, 1.0, ev.r * 0.6, ev.r * 1.2, 1.0);
        P.emit(ev.x, 0.2, ev.z, Math.round(6 + ev.r * 5), 0x6e5036, { speed: ev.r * 2.6, up: 3, size: 0.12, life: 0.7, grav: 7, spread: ev.r * 0.3 });
        P.emit(ev.x, 0.3, ev.z, 6, 0xffc85a, { speed: ev.r * 2.2, up: 2, size: 0.14, life: 0.35, grav: 2 });
        this.shake = Math.max(this.shake, ev.r > 1.6 ? 0.25 : 0.1);
        break;
      }
      case 'frost':
        F.ring(ev.x, 0.06, ev.z, ev.r, 0xc8f0ff, 0.45, 0.3);
        P.emit(ev.x, ev.y, ev.z, 10, 0xf0fbff, { speed: ev.r * 1.8, up: 0.8, size: 0.12, life: 0.6, grav: 0.8 });
        break;
      case 'kill': {
        const e = ev.e;
        const big = e.def.boss ? 3.5 : 1;
        this.puff(e.x, e.y + 0.25, e.z, Math.round(5 * big), 0xffffff, 0.35 * Math.sqrt(big), 0.6, e.def.size * 0.6, 0.9 * big, 0.6);
        P.emit(e.x, e.y + 0.3, e.z, Math.round(8 * big), e.def.color, { speed: 2.2 * big, up: 3, size: 0.13, life: 0.6, grav: 8, spread: e.def.size * 0.4 });
        P.emit(e.x, e.y + 0.5, e.z, 4, 0xffd84a, { speed: 0.8, up: 2.2, size: 0.11, life: 0.6, grav: 4 });
        F.flash(e.x, e.y + 0.3, e.z, 0.35 * e.def.size * 2 * Math.sqrt(big), 0xffffff, 0.09);
        F.ring(e.x, 0.05, e.z, 0.5 + e.def.size, 0xffffff, 0.25, 0.15);
        if (e.def.boss) {
          F.ring(e.x, 0.06, e.z, 3, 0xffffff, 0.8); F.ring(e.x, 0.1, e.z, 5, 0xffd84a, 1.1, 0.1);
          P.emit(e.x, e.y + 0.6, e.z, 40, 0xffd84a, { speed: 4, up: 5, size: 0.16, life: 1.3, grav: 6, spread: 0.6 });
          this.shake = 0.6;
          this.ft.add('BOSS DEFEATED!', new THREE.Vector3(e.x, e.y + 1.6, e.z), 'combo mega', 2.2);
        } else if (e.def.size >= 0.42) this.shake = Math.max(this.shake, 0.12);
        this.ft.add('+' + ev.bounty, new THREE.Vector3(e.x, e.y + 0.7, e.z), 'cash', 0.9);
        if (ev.comboBonus) {
          this.ft.add(`${ev.combo}x COMBO! +${ev.comboBonus}`, new THREE.Vector3(e.x, e.y + 1.3, e.z), ev.combo >= 15 ? 'combo mega' : 'combo big', 1.5);
          P.emit(e.x, e.y + 0.8, e.z, 16, 0xffd84a, { speed: 2.6, up: 3.5, size: 0.13, life: 0.9, grav: 5 });
          this.shake = Math.max(this.shake, 0.15);
        } else if (ev.combo >= 3) this.ft.add(`${ev.combo}x`, new THREE.Vector3(e.x + 0.3, e.y + 1.1, e.z), 'combo', 0.7);
        if (ev.close) this.ft.add('Close call!', new THREE.Vector3(e.x, e.y + 1.5, e.z), 'close', 1.3);
        break;
      }
      case 'wave': {
        if (this.game) {
          const g = this.game;
          for (const c of this.spawnPoints(g)) {
            F.ring(c.x, 0.08, c.z, 1.8, ev.boss ? 0xff6a50 : 0xffffff, 0.6, 0.2);
            this.puff(c.x, 0.3, c.z, 10, 0xd9cbb5, 0.4, 0.8, 0.4, 1.4, 0.6);
          }
          this.shake = Math.max(this.shake, ev.boss ? 0.35 : 0.1);
        }
        break;
      }
      case 'leak': {
        this.coreHit = 1;
        this.shake = Math.max(this.shake, 0.3);
        if (this.game) {
          const c = this.game.core;
          this.puff(c.x, 0.6, c.z, 10, 0xf4e8e0, 0.5, 0.9, 0.5, 1.4, 0.8);
          P.emit(c.x, 1, c.z, 12, 0xff5a5a, { speed: 2, up: 2, size: 0.13, life: 0.6, grav: 5 });
          this.ft.add('-' + ev.lives, new THREE.Vector3(c.x, 1.6, c.z), 'leak', 1.1);
        }
        break;
      }
      case 'build': case 'upgrade': {
        const t = ev.t;
        this.puff(t.x, 0.15, t.z, 10, 0xeadfc8, 0.32, 0.7, 0.5, 1.2, 0.4);
        if (ev.k === 'upgrade') {
          P.emit(t.x, 0.6, t.z, 30, 0xffd84a, { speed: 1.6, up: 4, size: 0.13, life: 1.0, grav: 3, spread: 0.4 });
          P.emit(t.x, 0.2, t.z, 14, 0xffffff, { speed: 0.3, up: 6, size: 0.1, life: 0.8, grav: 0, spread: 0.3 });
          F.ring(t.x, 0.05, t.z, 0.9, 0xffe08a, 0.5, 0.2);
          F.ring(t.x, 0.08, t.z, 1.6, 0xffffff, 0.6, 0.1);
          F.beam(new THREE.Vector3(t.x, 0, t.z), new THREE.Vector3(t.x, 5, t.z), 0xfff1b0, 0.35, 0.45);
          F.flash(t.x, 1, t.z, 1.2, 0xfff1b0, 0.2);
          this.ft.add(t.level >= 4 ? 'MAX LEVEL!' : `Level ${t.level}!`, new THREE.Vector3(t.x, 1.9, t.z), 'combo big', 1.3);
          this.shake = Math.max(this.shake, 0.1);
        } else {
          F.ring(t.x, 0.05, t.z, 0.8, 0xffffff, 0.35, 0.2);
          this.shake = Math.max(this.shake, 0.06);
        }
        const v = this.towers.get(t.uid);
        if (v) v.pop = 0;
        break;
      }
      case 'sell': {
        const t = ev.t;
        this.puff(t.x, 0.2, t.z, 8, 0xeadfc8, 0.35, 0.7, 0.4, 1, 0.5);
        P.emit(t.x, 0.4, t.z, 14, 0xffd84a, { speed: 1.4, up: 2.6, size: 0.12, life: 0.7, grav: 5 });
        this.ft.add('+' + ev.refund, new THREE.Vector3(t.x, 0.9, t.z), 'cash', 1);
        break;
      }
      case 'emp':
        if (this.game) {
          const c = this.game.core;
          F.ring(c.x, 0.15, c.z, 16, 0xbfe6ff, 0.9, 0.05);
          F.ring(c.x, 0.3, c.z, 11, 0xffffff, 0.7, 0.05);
          let n = 0;
          for (const e of this.game.enemies) {
            if (n++ > 10) break;
            const pts = [e.x + 0.3, 9, e.z - 0.2, e.x + 0.6, 5, e.z, e.x - 0.2, 2.2, e.z + 0.1, e.x, e.y + 0.4, e.z];
            F.lightning(pts, 0xcfe4ff);
          }
          this.shake = 0.25;
        }
        break;
      case 'shieldBreak':
        P.emit(ev.e.x, ev.e.y + 0.5, ev.e.z, 16, 0xa8dcff, { speed: 2.2, up: 1.6, size: 0.13, life: 0.5, grav: 4 });
        break;
      case 'waveClear':
        if (this.game) this.ft.add(`Wave clear! +${ev.bonus}`, new THREE.Vector3(this.game.core.x, 1.9, this.game.core.z), 'cash big', 1.6);
        break;
      case 'heroSwing': {
        if (this.heroV) this.heroV.swing = 0.28;
        const fx = ev.x + Math.sin(ev.face) * 0.5, fz = ev.z + Math.cos(ev.face) * 0.5;
        P.emit(fx, 0.35, fz, 5, 0xffffff, { speed: 1.4, up: 0.8, size: 0.1, life: 0.22 });
        break;
      }
      case 'heroSpin':
        if (this.heroV) this.heroV.spin = 0.6;
        F.ring(ev.x, 0.08, ev.z, 1.6, 0xfff1b0, 0.4, 0.25);
        F.ring(ev.x, 0.12, ev.z, 1.1, 0xffffff, 0.3, 0.1);
        P.emit(ev.x, 0.4, ev.z, 18, 0xffe08a, { speed: 3, up: 1.2, size: 0.12, life: 0.4, grav: 2 });
        this.ft.add('Spin attack!', new THREE.Vector3(ev.x, 1.4, ev.z), 'combo', 0.9);
        this.shake = Math.max(this.shake, 0.12);
        break;
      case 'heroLevel':
        if (this.game?.hero) {
          const h = this.game.hero;
          P.emit(h.x, 0.5, h.z, 26, 0xffd84a, { speed: 1.4, up: 4, size: 0.12, life: 0.9, grav: 3, spread: 0.3 });
          F.beam(new THREE.Vector3(h.x, 0, h.z), new THREE.Vector3(h.x, 4, h.z), 0xfff1b0, 0.3, 0.4);
          this.ft.add(`Sir Prickles level ${ev.lvl}!`, new THREE.Vector3(h.x, 1.6, h.z), 'combo big', 1.4);
        }
        break;
      case 'heroDie':
        this.puff(ev.x, 0.3, ev.z, 10, 0xffffff, 0.4, 0.8, 0.3, 1, 0.6);
        P.emit(ev.x, 0.5, ev.z, 12, 0x8a5a3a, { speed: 2, up: 3, size: 0.12, life: 0.6, grav: 6 });
        this.ft.add('Sir Prickles is down!', new THREE.Vector3(ev.x, 1.3, ev.z), 'leak', 1.4);
        break;
      case 'heroRevive':
        F.ring(ev.x, 0.06, ev.z, 1, 0xffffff, 0.5, 0.2);
        P.emit(ev.x, 0.4, ev.z, 16, 0xfff1b0, { speed: 0.6, up: 3, size: 0.11, life: 0.8, grav: 0 });
        this.ft.add('Back!', new THREE.Vector3(ev.x, 1.3, ev.z), 'cash', 1);
        break;
      case 'heroMove':
        if (this.heroV) { this.heroV.marker.position.set(ev.x, 0.04, ev.z); this.heroV.markerT = 1; }
        break;
      case 'spawn':
        this.puff(ev.e.x, 0.2, ev.e.z, ev.e.def.boss ? 14 : 3, 0xd9cbb5, 0.3, 0.6, 0.2, 0.6, 0.3);
        break;
    }
  }

  private makeBallistaBolt() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo('flyBolt', () => new THREE.CylinderGeometry(0.03, 0.03, 0.7, 5).rotateX(Math.PI / 2)), M(0xdcc9a0)));
    g.add(new THREE.Mesh(geo('flyBoltTip', () => new THREE.ConeGeometry(0.06, 0.16, 4).rotateX(Math.PI / 2).translate(0, 0, 0.42)), M(0x4a4d55, 0.4, 0.5)));
    g.add(new THREE.Mesh(geo('flyBoltFin', () => new THREE.BoxGeometry(0.16, 0.01, 0.14).translate(0, 0, -0.3)), M(TOWERS.rail.color)));
    return g;
  }

  // ---------------------------------------------------------------- per frame
  frame(dt: number) {
    this.time += dt;
    const g = this.game;
    const t = this.time;
    if (g) {
      this.syncTowers(g, dt);
      this.syncEnemies(g, dt);
      this.syncHero(g, dt);
      this.syncProjectiles(g);
      this.syncBurns(g);
      this.syncMeteors(g);
      if (this.core) {
        const c = this.core;
        const lifeK = g.lives / g.maxLives;
        c.gem.rotation.y += dt * (0.8 + (1 - lifeK) * 2);
        c.gem.position.y = 1.55 + Math.sin(t * 2) * 0.06;
        this.coreHit = Math.max(0, this.coreHit - dt * 2);
        const danger = new THREE.Color(0x3cc8ff).lerp(new THREE.Color(0xff3030), 1 - lifeK);
        c.gemMat.emissive.copy(danger).lerp(new THREE.Color(0xffffff), this.coreHit * 0.7);
        c.gemMat.emissiveIntensity = 0.9 + Math.sin(t * (2 + (1 - lifeK) * 8)) * 0.25 * (1.2 - lifeK) + this.coreHit * 1.5;
        c.light.color.copy(danger);
        const s = 1 + this.coreHit * 0.3;
        c.gem.scale.set(s, 1.5 * s, s);
        c.flags.forEach((f, i) => { const cl = f.userData.cloth as THREE.Object3D | undefined; if (cl) cl.rotation.y = Math.sin(t * 3 + i) * 0.35 + 0.3; });
      }
    }
    for (const c of this.clouds) {
      c.userData.a += c.userData.v * dt;
      c.position.set(Math.cos(c.userData.a) * c.userData.r, c.userData.y + Math.sin(t * 0.3 + c.userData.r) * 0.3, Math.sin(c.userData.a) * c.userData.r * 0.8);
    }
    if (this.grid) {
      const want = this.buildMode || (this.ghost?.root.visible ?? false) ? 1 : 0;
      this.gridK += (want - this.gridK) * Math.min(1, dt * 10);
      (this.grid.material as THREE.MeshBasicMaterial).opacity = this.gridK * 0.85;
      this.grid.visible = this.gridK > 0.01;
    }
    if (this.reticle.visible) this.reticle.rotation.y = t * 1.5;
    this.particles.update(dt);
    this.fx.update(dt);

    if (this.idleSpin) this.yaw += dt * 0.06;
    this.shake = Math.max(0, this.shake - dt * 1.4);
    const target = this.camTarget.clone();
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    target.addScaledVector(right, this.pan.x).addScaledVector(fwd, this.pan.y);
    const dist = this.fitDist * this.zoom;
    this.placeCamera(dist, target);
    if (this.shake > 0) {
      const s = this.shake * this.shake * 0.5;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
    }
    this.camera.updateMatrixWorld();
    const fog = this.scene.fog as THREE.Fog;
    fog.near = dist * 1.1;
    fog.far = dist * 2.8;
    this.sky.position.copy(this.camera.position);
    this.ft.update(dt, this.camera, this.width, this.height);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  private syncTowers(g: Game, dt: number) {
    const alive = new Set<number>();
    for (const tw of g.towers) {
      alive.add(tw.uid);
      let v = this.towers.get(tw.uid);
      if (!v) {
        const model = makeTower(tw.type);
        model.root.position.set(tw.x, 0, tw.z);
        this.dyn.add(model.root);
        v = { model, level: 0, pop: 0 };
        if (tw.type === 'beacon') {
          const aura = new THREE.Group();
          aura.add(new THREE.Mesh(geo('auraRing', () => new THREE.RingGeometry(0.96, 1, 72).rotateX(-Math.PI / 2)), mat('auraEdge', () => new THREE.MeshBasicMaterial({ color: 0xffd95a, transparent: true, opacity: 0.55, depthWrite: false }))));
          aura.add(new THREE.Mesh(geo('auraDisc', () => new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2)), mat('auraFill', () => new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.1, depthWrite: false }))));
          aura.position.set(tw.x, 0.02, tw.z);
          aura.renderOrder = 3;
          this.dyn.add(aura);
          v.aura = aura;
        }
        this.towers.set(tw.uid, v);
      }
      this.updateTowerView(tw, v, dt);
    }
    for (const [uid, v] of this.towers) {
      if (!alive.has(uid)) {
        this.dyn.remove(v.model.root);
        if (v.aura) this.dyn.remove(v.aura);
        this.towers.delete(uid);
      }
    }
  }

  private updateTowerView(tw: Tower, v: TowerView, dt: number) {
    const m = v.model;
    v.pop = Math.min(1, v.pop + dt * 3);
    const pk = v.pop < 1 ? 1 + Math.sin(v.pop * Math.PI) * 0.18 : 1;
    const lvlScale = 1 + (tw.level - 1) * 0.06;
    const grow = 0.4 + 0.6 * Math.min(1, v.pop * 2.5);
    m.root.scale.set(lvlScale * pk * grow, lvlScale * (2 - pk) * grow, lvlScale * pk * grow);
    if (v.level !== tw.level) {
      v.level = tw.level;
      m.pips.forEach((p, i) => { p.visible = i < tw.level; });
      m.crown.visible = tw.level >= 4;
    }
    const t = this.time;
    if (tw.type === 'pulse' || tw.type === 'mortar' || tw.type === 'rail') {
      m.head.rotation.y += wrap(tw.aim - m.head.rotation.y) * Math.min(1, dt * 18);
    }
    const recoil = Math.exp(-tw.fireT * 14);
    m.barrel.position.z = -0.08 * recoil;
    for (const a of m.accent) a.scale.setScalar(1 + recoil * 0.2);
    if (m.spin) {
      if (tw.type === 'cryo') { m.spin.rotation.y += dt * 1.2; m.spin.position.y = 0.32 + Math.sin(t * 2 + tw.uid) * 0.05; }
      else if (tw.type === 'arc') { m.spin.rotation.y += dt * 2.5; m.spin.position.y = 0.32 + Math.sin(t * 3 + tw.uid) * 0.04; }
    }
    if (tw.type === 'beacon') {
      m.head.rotation.z = Math.sin(t * 1.6 + tw.uid) * 0.12;
      if (v.aura) v.aura.scale.setScalar(Game.stats(tw).range);
    }
    for (let i = 0; i < m.flags.length; i++) {
      const cl = m.flags[i].userData.cloth as THREE.Object3D | undefined;
      if (cl) cl.rotation.y = Math.sin(t * 3 + tw.uid + i) * 0.35 + 0.3;
    }
    m.crown.rotation.y = t * 1.5;
  }

  private syncEnemies(g: Game, dt: number) {
    const alive = new Set<number>();
    const camQ = this.camera.quaternion;
    for (const e of g.enemies) {
      alive.add(e.uid);
      let v = this.enemies.get(e.uid);
      if (!v) v = this.createEnemyView(e);
      this.updateEnemyView(e, v, dt, camQ);
    }
    for (const [uid, v] of this.enemies) {
      if (!alive.has(uid)) { this.dyn.remove(v.model.root); this.enemies.delete(uid); }
    }
  }

  private syncHero(g: Game, dt: number) {
    const h = g.hero;
    if (!h) return;
    if (!this.heroV) {
      const model = makeHero();
      this.dyn.add(model.root);
      const bar = new THREE.Group();
      const bg = new THREE.Mesh(geo('barBg', () => new THREE.PlaneGeometry(1.08, 0.16)), mat('barBgM', () => new THREE.MeshBasicMaterial({ color: 0x3a2a1c, transparent: true, opacity: 0.85, depthTest: false })));
      const fg = new THREE.Mesh(geo('barFg', () => new THREE.PlaneGeometry(1, 0.09).translate(0.5, 0, 0)), new THREE.MeshBasicMaterial({ color: 0x4fb4ff, depthTest: false, transparent: true }));
      fg.position.set(-0.5, 0, 0.001);
      bg.renderOrder = 20; fg.renderOrder = 21;
      bar.add(bg, fg);
      bar.scale.set(0.8, 1, 1);
      model.root.add(bar);
      const marker = new THREE.Mesh(geo('heroMark', () => new THREE.RingGeometry(0.28, 0.4, 24).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      this.dyn.add(marker);
      this.heroV = { model, bar, fg, marker, markerT: 0, spin: 0, swing: 0, outlineOn: true };
    }
    const v = this.heroV, md = v.model, r = md.root;
    const t = this.time;
    v.markerT = Math.max(0, v.markerT - dt * 0.8);
    (v.marker.material as THREE.MeshBasicMaterial).opacity = h.moving ? 0.8 : v.markerT * 0.8;
    v.marker.scale.setScalar(1 + Math.sin(t * 6) * 0.08);
    r.visible = !h.dead;
    if (h.dead) return;
    r.position.set(h.x, 0, h.z);
    const walk = h.moving ? 1 : 0;
    md.body.position.y = walk * Math.abs(Math.sin(t * 12)) * 0.08 + (1 - walk) * Math.sin(t * 2.2) * 0.015;
    md.body.rotation.z = walk * Math.sin(t * 12) * 0.08;
    v.spin = Math.max(0, v.spin - dt);
    v.swing = Math.max(0, v.swing - dt);
    let yaw = h.face;
    if (v.spin > 0) yaw += (1 - v.spin / 0.6) * Math.PI * 4;
    r.rotation.y = v.spin > 0 ? yaw : r.rotation.y + wrap(yaw - r.rotation.y) * Math.min(1, dt * 12);
    const sk = v.swing / 0.28;
    md.arm.rotation.x = sk > 0 ? -1.6 * Math.sin(sk * Math.PI) : Math.sin(t * 2) * 0.05;
    md.arm.rotation.y = sk > 0 ? -0.8 * (1 - sk) : 0;
    md.shieldArm.rotation.y = h.held.length ? 0.4 : 0;
    const hurt = h.hurtT > 0 ? 1 : 0;
    md.body.scale.set(0.42 * (1 + hurt * 0.06), 0.42 * (1 - hurt * 0.06), 0.42);
    const hk = h.hp / h.maxHp;
    v.bar.visible = hk < 0.999;
    v.bar.position.set(0, md.height + 0.2, 0);
    v.bar.quaternion.copy(r.quaternion).invert().multiply(this.camera.quaternion);
    v.fg.scale.x = Math.max(0.001, hk);
  }

  private createEnemyView(e: Enemy): EnemyView {
    const model = makeEnemy(e.type, e.def.color, e.def.size);
    this.dyn.add(model.root);
    const bar = new THREE.Group();
    const bg = new THREE.Mesh(geo('barBg', () => new THREE.PlaneGeometry(1.08, 0.16)), mat('barBgM', () => new THREE.MeshBasicMaterial({ color: 0x3a2a1c, transparent: true, opacity: 0.85, depthTest: false })));
    const fg = new THREE.Mesh(geo('barFg', () => new THREE.PlaneGeometry(1, 0.09).translate(0.5, 0, 0)), new THREE.MeshBasicMaterial({ color: 0x6ad04a, depthTest: false, transparent: true }));
    fg.position.set(-0.5, 0, 0.001);
    const sh = new THREE.Mesh(geo('barSh', () => new THREE.PlaneGeometry(1, 0.05).translate(0.5, 0, 0)), mat('barShM', () => new THREE.MeshBasicMaterial({ color: 0x7fd0ff, depthTest: false, transparent: true })));
    sh.position.set(-0.5, 0.1, 0.002);
    bg.renderOrder = 20; fg.renderOrder = 21; sh.renderOrder = 22;
    bar.add(bg, fg, sh);
    const w = e.def.boss ? 1.5 : 0.55 + e.def.size * 0.5;
    bar.scale.set(w, e.def.boss ? 1.4 : 1, 1);
    bar.visible = false;
    model.root.add(bar);
    const view: EnemyView = { model, bar, fg, sh, bob: Math.random() * 6 };
    this.enemies.set(e.uid, view);
    return view;
  }

  private updateEnemyView(e: Enemy, v: EnemyView, dt: number, camQ: THREE.Quaternion) {
    const md = v.model;
    const r = md.root;
    const t = this.time + v.bob;
    const sz = e.def.size;
    const sp = e.stunT > 0 ? 0 : e.slowT > 0 ? 0.5 : 1;
    let hop = 0, sx = 1, sy = 1, roll = 0;
    switch (e.type) {
      case 'mite': case 'splitter': { const k = Math.sin(t * 8 * sp); hop = Math.max(0, k) * 0.12 * sz * 3; sy = 1 + k * 0.1; sx = 1 - k * 0.06; break; }
      case 'skitter': hop = Math.abs(Math.sin(t * 22 * sp)) * 0.03; roll = Math.sin(t * 22 * sp) * 0.05; break;
      case 'swarm': hop = 0.05 + Math.sin(t * 9) * 0.04; break;
      case 'brute': case 'colossus': hop = Math.abs(Math.sin(t * 4 * sp)) * 0.05; roll = Math.sin(t * 4 * sp) * 0.07; break;
      case 'warden': roll = Math.sin(t * 5 * sp) * 0.08; break;
      case 'medic': { const k = Math.sin(t * 7 * sp); hop = Math.max(0, k) * 0.08; sy = 1 + k * 0.05; break; }
      case 'phantom': hop = 0.15 + Math.sin(t * 2.5) * 0.08; roll = Math.sin(t * 1.7) * 0.08; break;
      case 'wisp': hop = Math.sin(t * 3) * 0.1; break;
    }
    r.position.set(e.x, e.y, e.z);
    md.body.position.y = hop;
    md.body.rotation.z = roll + (e.stunT > 0 ? Math.sin(t * 40) * 0.08 : 0);
    const hitK = Math.max(0, e.hitT) / 0.12;
    md.body.scale.set(sz * sx * (1 + hitK * 0.24), sz * sy * (1 - hitK * 0.22), sz * sx * (1 + hitK * 0.24));
    const yaw = Math.atan2(e.dx, e.dz);
    r.rotation.y += wrap(yaw - r.rotation.y) * Math.min(1, dt * 10);
    if (md.wings) {
      const f = e.type === 'swarm' ? Math.sin(t * 40) * 0.6 : Math.sin(t * 12) * 0.7;
      md.wings.forEach((w, i) => { w.rotation.z = i % 2 ? -f : f; });
    }
    if (md.extra && e.type === 'medic') {
      const k = (t * 0.8) % 1;
      md.extra.scale.setScalar(0.5 + k * 2.2);
      const em = (md.extra as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (em) em.opacity = 0.45 * (1 - k);
    }
    md.shadow.position.y = -e.y + 0.015;
    const grow = Math.min(1, e.age * 4);
    r.scale.setScalar(grow);
    for (const m of md.mats) {
      if (e.hitT > 0) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.55; }
      else if (e.burnT > 0) { m.emissive.setHex(0xff6a1a); m.emissiveIntensity = 0.4 + Math.sin(t * 20) * 0.12; }
      else if (e.slowT > 0) { m.emissive.setHex(0x7fd8ff); m.emissiveIntensity = 0.35; }
      else if (e.stunT > 0) { m.emissive.setHex(0xd8b8ff); m.emissiveIntensity = 0.5; }
      else { m.emissive.setHex(0x000000); m.emissiveIntensity = 0; }
      if (e.def.cloaked) {
        m.transparent = true;
        m.opacity = e.revealed ? 0.85 : 0.18 + Math.sin(t * 4) * 0.05;
        m.depthWrite = e.revealed;
      }
    }
    if (e.def.cloaked) {
      md.shadow.visible = e.revealed;
      if (v.outlineOn !== e.revealed) { v.outlineOn = e.revealed; md.body.traverse((o) => { if (o.userData.outline) o.visible = e.revealed; }); }
    }
    if (md.shield) {
      const k = e.maxShield > 0 ? e.shield / e.maxShield : 0;
      md.shield.visible = k > 0.01;
      (md.shield.material as THREE.MeshStandardMaterial).opacity = 0.12 + k * 0.22 + (e.hitT > 0 ? 0.15 : 0);
      md.shield.scale.setScalar(0.9 + k * 0.15 + Math.sin(t * 6) * 0.02);
    }
    const hk = e.hp / e.maxHp;
    const showBar = (hk < 0.999 || (e.maxShield > 0 && e.shield < e.maxShield)) && (!e.def.cloaked || e.revealed);
    v.bar.visible = showBar;
    if (showBar) {
      v.bar.position.set(0, md.height * grow + 0.22, 0);
      v.bar.quaternion.copy(r.quaternion).invert().multiply(camQ);
      v.fg.scale.x = Math.max(0.001, hk);
      (v.fg.material as THREE.MeshBasicMaterial).color.setHSL(0.3 * hk, 0.75, 0.52);
      v.sh.visible = e.maxShield > 0 && e.shield > 0;
      v.sh.scale.x = Math.max(0.001, e.maxShield ? e.shield / e.maxShield : 0);
    }
  }

  private syncProjectiles(g: Game) {
    const alive = new Set<number>();
    for (const p of g.projectiles) {
      if (!p.alive) continue;
      alive.add(p.uid);
      let o = this.projs.get(p.uid);
      const fresh = !o;
      if (!o) {
        o = makeProjectile(p.kind, p.crit);
        this.dyn.add(o);
        this.projs.set(p.uid, o);
      }
      const prev = o.position.clone();
      o.position.set(p.x, p.y, p.z);
      if (!fresh && (p.kind === 'bolt' || p.kind === 'frost')) {
        const dir = o.position.clone().sub(prev);
        if (dir.lengthSq() > 1e-6) o.lookAt(o.position.clone().add(dir));
      }
      if (p.kind === 'shell' && Math.random() < 0.6) this.particles.emit(p.x, p.y, p.z, 1, 0xe8e2da, { speed: 0.05, up: 0.1, size: 0.18, life: 0.5, grav: 0, grow: 1.2 });
      if (p.kind === 'frost' && Math.random() < 0.4) this.particles.emit(p.x, p.y, p.z, 1, 0xe8f8ff, { speed: 0.1, up: 0, size: 0.08, life: 0.3, grav: 0.5 });
      if (p.kind === 'bolt' && p.crit && Math.random() < 0.6) this.particles.emit(p.x, p.y, p.z, 1, 0xffe06a, { speed: 0.05, up: 0, size: 0.09, life: 0.25, grav: 0 });
    }
    for (const [uid, o] of this.projs) if (!alive.has(uid)) { this.dyn.remove(o); this.projs.delete(uid); }
  }

  private syncBurns(g: Game) {
    while (this.burns.length < g.burns.length) {
      const m = new THREE.Mesh(geo('burnDisc', () => new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xff6a20, transparent: true, opacity: 0.35, depthWrite: false }));
      m.renderOrder = 3;
      this.dyn.add(m);
      this.burns.push(m);
    }
    this.burns.forEach((m, i) => {
      const b = g.burns[i];
      m.visible = !!b;
      if (!b) return;
      m.position.set(b.x, 0.025, b.z);
      m.scale.setScalar(b.r);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.32 * Math.max(0, 1 - b.t / b.T) * (0.85 + Math.random() * 0.15);
      if (Math.random() < 0.6) {
        const px = b.x + (Math.random() - 0.5) * b.r * 1.4, pz = b.z + (Math.random() - 0.5) * b.r * 1.4;
        this.particles.emit(px, 0.08, pz, 1, Math.random() < 0.5 ? 0xff8a2a : 0xffc44a, { speed: 0.15, up: 1.4, size: 0.16, life: 0.45, grav: -1 });
      }
    });
  }

  private syncMeteors(g: Game) {
    while (this.meteors.length < g.strikes.length) {
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(geo('meteor', () => new THREE.DodecahedronGeometry(0.42, 0)), M(0x5a4a44, 0.9, 0, 0xff4a10, 0.6)));
      const shadowM = blobShadow(1, 0.35);
      grp.userData.shadow = shadowM;
      this.dyn.add(grp, shadowM);
      this.meteors.push(grp);
    }
    this.meteors.forEach((m, i) => {
      const s = g.strikes[i];
      const sh = m.userData.shadow as THREE.Mesh;
      m.visible = sh.visible = !!s;
      if (!s) return;
      const k = Math.max(0, s.t / 0.85);
      m.position.set(s.x - 4 * k, 0.3 + 11 * k, s.z + 2.5 * k);
      m.rotation.x += 0.2; m.rotation.z += 0.13;
      sh.position.set(s.x, 0.02, s.z);
      sh.scale.setScalar(0.8 + (1 - k) * 2);
      this.particles.emit(m.position.x, m.position.y, m.position.z, 2, Math.random() < 0.5 ? 0xff8a2a : 0xffd04a, { speed: 0.3, up: 0.2, size: 0.4, life: 0.35, grav: 0, grow: 0.6 });
      this.particles.emit(m.position.x, m.position.y + 0.2, m.position.z, 1, 0x9a8f88, { speed: 0.1, up: 0.3, size: 0.45, life: 0.7, grav: 0, grow: 1.4 });
    });
  }
}

function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function distSeg(x: number, z: number, a: { x: number; z: number }, b: { x: number; z: number }) {
  const vx = b.x - a.x, vz = b.z - a.z;
  const L = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / L));
  return Math.hypot(a.x + vx * t - x, a.z + vz * t - z);
}

function makeProjectile(kind: 'bolt' | 'frost' | 'shell' | 'bomblet', crit: boolean) {
  const g = new THREE.Group();
  if (kind === 'bolt') {
    g.add(new THREE.Mesh(geo('arrowS', () => new THREE.CylinderGeometry(0.014, 0.014, 0.34, 4).rotateX(Math.PI / 2)), M(crit ? 0xffd84a : 0xe8d6b0, 0.6, 0, crit ? 0xffa000 : 0, crit ? 0.6 : 0)));
    g.add(new THREE.Mesh(geo('arrowT', () => new THREE.ConeGeometry(0.035, 0.08, 4).rotateX(Math.PI / 2).translate(0, 0, 0.2)), M(0x55585f, 0.4, 0.5)));
    g.add(new THREE.Mesh(geo('arrowF', () => new THREE.BoxGeometry(0.08, 0.006, 0.07).translate(0, 0, -0.15)), M(0xffffff)));
  } else if (kind === 'frost') {
    g.add(new THREE.Mesh(geo('iceShard', () => new THREE.OctahedronGeometry(0.09, 0).scale(0.7, 0.7, 1.8)), M(0xc8f2ff, 0.2, 0, 0x5ac8f0, 0.6)));
  } else if (kind === 'shell') {
    g.add(new THREE.Mesh(geo('cannonball', () => new THREE.SphereGeometry(0.1, 10, 8)), M(0x2e3036, 0.4, 0.5)));
  } else {
    g.add(new THREE.Mesh(geo('bomblet', () => new THREE.SphereGeometry(0.06, 8, 6)), M(0x2e3036, 0.4, 0.5, 0xff6a10, 0.25)));
  }
  g.traverse((o) => { (o as THREE.Mesh).castShadow = true; });
  return g;
}
