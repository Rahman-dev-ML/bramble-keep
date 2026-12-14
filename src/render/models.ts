import * as THREE from 'three';
import { EnemyId, TOWERS, TowerId } from '../sim/data';

// Storybook low-poly models. Flat colours, soft light does the detail.

const geoCache = new Map<string, THREE.BufferGeometry>();
export function geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g as T;
}
const matCache = new Map<string, THREE.Material>();
export function mat<T extends THREE.Material>(key: string, make: () => T): T {
  let m = matCache.get(key);
  if (!m) { m = make(); matCache.set(key, m); }
  return m as T;
}

/** Shared cartoon material. */
export const M = (color: number, rough = 0.85, metal = 0, emissive = 0, ei = 0) =>
  mat(`m:${color}:${rough}:${metal}:${emissive}:${ei}`, () =>
    toon({ color, emissive, emissiveIntensity: ei }));
/** Unlit material for things that should read as light. */
export const basic = (color: number, opacity = 1) =>
  mat(`b:${color}:${opacity}`, () => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));

let rampTex: THREE.DataTexture | null = null;
/** 3-band light ramp: the hard-edged shading of a cartoon. */
export function toonRamp() {
  if (rampTex) return rampTex;
  rampTex = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  rampTex.minFilter = rampTex.magFilter = THREE.NearestFilter;
  rampTex.generateMipmaps = false;
  rampTex.needsUpdate = true;
  return rampTex;
}
type ToonP = { color?: number; emissive?: number; emissiveIntensity?: number; transparent?: boolean; opacity?: number; side?: THREE.Side; depthWrite?: boolean; map?: THREE.Texture | null; roughness?: number; metalness?: number; flatShading?: boolean };
/** Cartoon (cel-shaded) material. Accepts and ignores the old PBR keys. */
export function toon(p: ToonP) {
  const { roughness: _r, metalness: _m, flatShading: _f, ...rest } = p;
  return new THREE.MeshToonMaterial({ ...rest, gradientMap: toonRamp() });
}

export const INK = 0x2b1a10;
/**
 * Thick cartoon outline: each solid part gets a slightly bigger, inside-out, dark copy behind it.
 * Scaling by a fixed amount (not along normals) keeps boxes and faceted shapes gap-free.
 */
export function addOutlines(root: THREE.Object3D, w = 0.035, color = INK) {
  const list: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.outline || m.userData.noOutline) return;
    const mt = m.material as THREE.Material;
    if (!mt || mt.transparent || (mt as THREE.MeshBasicMaterial).isMeshBasicMaterial) return;
    list.push(m);
  });
  const om = mat(`ink:${color}`, () => new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));
  for (const m of list) {
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox!;
    const size = new THREE.Vector3(), c = new THREE.Vector3();
    bb.getSize(size); bb.getCenter(c);
    // skip tiny bits (saves draw calls) and flat shapes (a flat outline would flicker against its face)
    if (Math.max(size.x, size.y, size.z) < 0.08 || Math.min(size.x, size.y, size.z) < 0.004) continue;
    const k = (v: number) => (v < 0.004 ? 1 : (v + 2 * w) / v);
    const o = new THREE.Mesh(g, om);
    o.userData.outline = true;
    o.scale.set(k(size.x), k(size.y), k(size.z));
    o.position.set(c.x - c.x * o.scale.x, c.y - c.y * o.scale.y, c.z - c.z * o.scale.z);
    o.castShadow = false;
    o.receiveShadow = false;
    m.add(o);
  }
  return root;
}

export const PAL = {
  stone: 0xd9cfbd, stoneMid: 0xbcb09c, stoneDark: 0x8f8578,
  wood: 0xa06d40, woodDark: 0x734b2c, iron: 0x3d4048,
  gold: 0xf2c14e, snow: 0xf4f8fb, white: 0xffffff, black: 0x1d1a22,
  moss: 0x6fae4a, red: 0xd04a3a,
};

const cyl = (rt: number, rb: number, h: number, s = 8) => geo(`cyl:${rt}:${rb}:${h}:${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const box = (x: number, y: number, z: number) => geo(`box:${x}:${y}:${z}`, () => new THREE.BoxGeometry(x, y, z));
const cone = (r: number, h: number, s = 8) => geo(`cone:${r}:${h}:${s}`, () => new THREE.ConeGeometry(r, h, s));
const sph = (r: number, w = 10, h = 8) => geo(`sph:${r}:${w}:${h}`, () => new THREE.SphereGeometry(r, w, h));
const ico = (r: number, d = 0) => geo(`ico:${r}:${d}`, () => new THREE.IcosahedronGeometry(r, d));
const dode = (r: number) => geo(`dode:${r}`, () => new THREE.DodecahedronGeometry(r, 0));
const oct = (r: number) => geo(`oct:${r}`, () => new THREE.OctahedronGeometry(r, 0));
const rotX = (key: string, make: () => THREE.BufferGeometry) => geo(key, () => make().rotateX(Math.PI / 2));

function put(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}

let softTex: THREE.Texture | null = null;
export function softTexture() {
  if (softTex) return softTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  return softTex;
}
/** Soft contact shadow under small things (real shadows come from the sun). */
export function blobShadow(size: number, opacity = 0.22) {
  const m = new THREE.Mesh(
    geo('shadowPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    mat(`shadowMat:${opacity}`, () => new THREE.MeshBasicMaterial({ map: softTexture(), color: 0x24361a, transparent: true, opacity, depthWrite: false })),
  );
  m.scale.setScalar(size);
  m.position.y = 0.015;
  m.renderOrder = 1;
  return m;
}

// ---------------------------------------------------------------- towers

export interface TowerModel {
  root: THREE.Group;
  head: THREE.Object3D;     // yaw rotates toward target
  barrel: THREE.Object3D;   // recoil along local -z
  muzzle: THREE.Vector3;    // local position in head space
  pips: THREE.Mesh[];
  accent: THREE.Mesh[];     // parts to pulse
  spin?: THREE.Object3D;
  crown: THREE.Object3D;
  flags: THREE.Object3D[];
}

function crenels(parent: THREE.Object3D, r: number, y: number, n: number, m: THREE.Material, s = 0.1) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const c = put(parent, box(s, s * 1.1, s * 0.8), m, Math.cos(a) * r, y, Math.sin(a) * r);
    c.rotation.y = -a;
  }
}

function pennant(color: number, h = 0.42) {
  const g = new THREE.Group();
  put(g, cyl(0.014, 0.014, h, 5), M(PAL.woodDark), 0, h / 2, 0);
  const cloth = new THREE.Group();
  cloth.position.y = h - 0.07;
  const f = put(cloth, geo('pennantCloth', () => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.07); s.lineTo(0.22, 0.0); s.lineTo(0, -0.07); s.lineTo(0, 0.07);
    return new THREE.ShapeGeometry(s);
  }), mat(`cloth:${color}`, () => toon({ color, roughness: 0.9, side: THREE.DoubleSide, flatShading: true })));
  f.receiveShadow = false;
  g.add(cloth);
  g.userData.cloth = cloth;
  return g;
}

export function makeTower(type: TowerId): TowerModel {
  const color = TOWERS[type].color;
  const root = new THREE.Group();
  const stone = M(PAL.stone), stoneMid = M(PAL.stoneMid), stoneDark = M(PAL.stoneDark);
  const wood = M(PAL.wood), woodDark = M(PAL.woodDark);
  const roof = M(color, 0.7);
  const gold = M(PAL.gold, 0.45, 0.35);
  root.add(blobShadow(1.25, 0.25));
  put(root, cyl(0.44, 0.47, 0.14, 10), stoneMid, 0, 0.07, 0);
  const pips: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.62 + i * 0.26;
    const p = put(root, oct(0.05), gold, Math.cos(a) * 0.43, 0.17, Math.sin(a) * 0.43);
    p.visible = false;
    pips.push(p);
  }
  const head = new THREE.Group();
  root.add(head);
  const barrel = new THREE.Group();
  head.add(barrel);
  const accent: THREE.Mesh[] = [];
  const flags: THREE.Object3D[] = [];
  let muzzle = new THREE.Vector3(0, 0.2, 0.3);
  let spin: THREE.Object3D | undefined;
  let crownY = 1.4;

  switch (type) {
    case 'pulse': { // Archer Tower
      put(root, cyl(0.29, 0.34, 0.66, 8), stone, 0, 0.47, 0);
      put(root, cyl(0.36, 0.36, 0.07, 8), stoneDark, 0, 0.8, 0);
      crenels(root, 0.31, 0.88, 8, stone);
      put(root, box(0.14, 0.2, 0.04), woodDark, 0, 0.24, 0.33);
      head.position.y = 0.84;
      put(head, cyl(0.24, 0.24, 0.04, 8), woodDark, 0, 0.02, 0);
      for (const [x, z] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) put(head, cyl(0.022, 0.022, 0.3, 5), wood, x, 0.17, z);
      const r = put(head, cone(0.33, 0.36, 4), roof, 0, 0.5, 0);
      r.rotation.y = Math.PI / 4;
      put(head, sph(0.045, 6, 4), gold, 0, 0.71, 0);
      barrel.position.y = 0.14;
      put(barrel, box(0.06, 0.06, 0.34), wood, 0, 0, 0.05);
      const bow = put(barrel, geo('archerBow', () => new THREE.TorusGeometry(0.15, 0.018, 4, 10, Math.PI).rotateX(Math.PI / 2)), woodDark, 0, 0, 0.12);
      put(barrel, rotX('arrowShaft', () => new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4)), M(0xe8dcc0), 0, 0.03, 0.08);
      muzzle = new THREE.Vector3(0, 0.17, 0.28);
      crownY = 0.84 + 0.86;
      break;
    }
    case 'cryo': { // Frost Spire
      put(root, cyl(0.25, 0.33, 0.5, 6), M(0xc6d6e2), 0, 0.39, 0);
      put(root, cyl(0.3, 0.27, 0.08, 6), M(PAL.snow), 0, 0.66, 0);
      for (let i = 0; i < 5; i++) { const a = i * 1.3; put(root, sph(0.07, 6, 4), M(PAL.snow), Math.cos(a) * 0.32, 0.16, Math.sin(a) * 0.32).scale.set(1, 0.6, 1); }
      head.position.y = 0.7;
      spin = new THREE.Group();
      spin.position.y = 0.32;
      head.add(spin);
      const ice = M(0xa8e8ff, 0.2, 0.05, 0x3ea8d8, 0.45);
      const iceDeep = M(0x6fcff0, 0.25, 0.05, 0x2a90c8, 0.35);
      const main = put(spin, oct(0.16), ice, 0, 0, 0);
      main.scale.set(1, 2.1, 1);
      accent.push(main);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const c = put(spin, oct(0.08), iceDeep, Math.cos(a) * 0.19, -0.12, Math.sin(a) * 0.19);
        c.scale.set(1, 2, 1);
        c.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
        accent.push(c);
      }
      muzzle = new THREE.Vector3(0, 0.32, 0);
      crownY = 1.6;
      break;
    }
    case 'arc': { // Storm Totem
      const paint = M(color, 0.75);
      const segs: [number, number, number][] = [[0.34, 0.24, PAL.wood], [0.3, 0.22, PAL.woodDark], [0.32, 0.22, PAL.wood]];
      let y = 0.14;
      segs.forEach(([w, h, c], i) => {
        put(root, box(w, h, w), M(c), 0, y + h / 2, 0);
        put(root, box(w + 0.02, 0.04, w + 0.02), paint, 0, y + h - 0.03, 0);
        put(root, box(0.06, 0.04, 0.02), M(PAL.black), -0.07, y + h * 0.55, w / 2 + 0.005);
        put(root, box(0.06, 0.04, 0.02), M(PAL.black), 0.07, y + h * 0.55, w / 2 + 0.005);
        if (i !== 1) put(root, box(0.14, 0.03, 0.02), M(0xf0e0c0), 0, y + h * 0.25, w / 2 + 0.005);
        y += h;
      });
      for (const sx of [-1, 1]) { const w = put(root, box(0.2, 0.05, 0.08), paint, sx * 0.25, 0.52, 0); w.rotation.z = sx * 0.4; }
      head.position.y = y;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const p = put(head, cyl(0.015, 0.02, 0.26, 4), M(0xc98a4a, 0.4, 0.6), Math.cos(a) * 0.1, 0.12, Math.sin(a) * 0.1);
        p.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
      }
      spin = new THREE.Group();
      spin.position.y = 0.32;
      head.add(spin);
      const orb = put(spin, ico(0.12, 1), M(0xd8c8ff, 0.3, 0, 0x9a70ff, 1.1), 0, 0, 0);
      orb.castShadow = false;
      accent.push(orb);
      for (let i = 0; i < 2; i++) {
        const s = put(spin, oct(0.035), M(0xffffff, 0.3, 0, 0xc0a8ff, 1.2), i ? 0.2 : -0.2, 0, 0);
        s.castShadow = false;
      }
      muzzle = new THREE.Vector3(0, 0.32, 0);
      crownY = y + 0.64;
      break;
    }
    case 'mortar': { // Cannon
      put(root, box(0.78, 0.2, 0.78), stone, 0, 0.17, 0);
      for (const [x, z] of [[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33]]) put(root, box(0.16, 0.14, 0.16), stoneMid, x, 0.33, z);
      head.position.y = 0.27;
      put(head, cyl(0.24, 0.26, 0.05, 10), woodDark, 0, 0.03, 0);
      put(head, box(0.3, 0.12, 0.34), wood, 0, 0.12, -0.02);
      for (const sx of [-1, 1]) {
        put(head, rotX('wheel', () => new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2)), woodDark, sx * 0.18, 0.12, 0.02);
      }
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.2, -0.04);
      pivot.rotation.x = -0.6;
      barrel.add(pivot);
      const iron = M(PAL.iron, 0.45, 0.55);
      put(pivot, rotX('cannonTube', () => new THREE.CylinderGeometry(0.1, 0.125, 0.5, 10)), iron, 0, 0, 0.15);
      put(pivot, geo('cannonLip', () => new THREE.TorusGeometry(0.105, 0.03, 6, 12)), iron, 0, 0, 0.4);
      const band = put(pivot, geo('cannonBand', () => new THREE.TorusGeometry(0.12, 0.024, 4, 12)), roof, 0, 0, 0.02);
      accent.push(band);
      put(pivot, sph(0.09, 8, 6), iron, 0, 0, -0.12);
      muzzle = new THREE.Vector3(0, 0.2 + Math.sin(0.6) * 0.42, -0.04 + Math.cos(0.6) * 0.42);
      const f = pennant(color, 0.5);
      f.position.set(-0.33, 0.4, -0.33);
      root.add(f); flags.push(f);
      crownY = 1.1;
      break;
    }
    case 'beacon': { // Lantern Shrine
      put(root, box(0.74, 0.1, 0.74), stone, 0, 0.19, 0);
      const lac = M(0xb5432f, 0.6);
      for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) put(root, cyl(0.04, 0.045, 0.52, 6), lac, x, 0.5, z);
      put(root, box(0.62, 0.05, 0.62), M(PAL.woodDark), 0, 0.77, 0);
      const r1 = put(root, cone(0.56, 0.24, 4), roof, 0, 0.9, 0);
      r1.rotation.y = Math.PI / 4;
      const r2 = put(root, cone(0.3, 0.22, 4), roof, 0, 1.1, 0);
      r2.rotation.y = Math.PI / 4;
      put(root, sph(0.05, 6, 4), gold, 0, 1.24, 0);
      head.position.y = 0.5;
      put(head, cyl(0.008, 0.008, 0.2, 3), M(PAL.black), 0, 0.16, 0);
      const lantern = put(head, cyl(0.09, 0.11, 0.16, 8), M(0xfff0b0, 0.4, 0, 0xffb040, 1.5), 0, 0, 0);
      lantern.castShadow = false;
      accent.push(lantern);
      put(head, cyl(0.06, 0.1, 0.05, 8), lac, 0, 0.1, 0);
      put(head, cyl(0.1, 0.06, 0.04, 8), lac, 0, -0.1, 0);
      muzzle = new THREE.Vector3(0, 0, 0);
      crownY = 1.45;
      break;
    }
    case 'rail': { // Ballista
      put(root, box(0.72, 0.08, 0.72), wood, 0, 0.18, 0);
      for (let i = -2; i <= 2; i++) put(root, box(0.72, 0.01, 0.015), woodDark, 0, 0.225, i * 0.14);
      head.position.y = 0.22;
      put(head, cyl(0.2, 0.22, 0.08, 10), woodDark, 0, 0.04, 0);
      put(head, box(0.08, 0.14, 0.08), woodDark, 0, 0.14, 0);
      barrel.position.y = 0.24;
      put(barrel, box(0.1, 0.08, 0.66), wood, 0, 0, 0.02);
      put(barrel, box(0.12, 0.03, 0.18), M(color, 0.8), 0, 0.05, -0.18);
      for (const sx of [-1, 1]) {
        const arm = put(barrel, box(0.3, 0.05, 0.05), woodDark, sx * 0.17, 0, 0.26);
        arm.rotation.y = sx * 0.35;
        put(barrel, oct(0.035), M(PAL.iron, 0.4, 0.6), sx * 0.31, 0, 0.21);
        const str = put(barrel, box(0.008, 0.008, 0.36), M(0xe8dcc0), sx * 0.15, 0.02, 0.05);
        str.rotation.y = -sx * 0.78;
      }
      put(barrel, rotX('ballistaBolt', () => new THREE.CylinderGeometry(0.02, 0.02, 0.56, 5)), M(0xdcc9a0), 0, 0.06, 0.08);
      put(barrel, rotX('ballistaTip', () => new THREE.ConeGeometry(0.04, 0.1, 4)), M(PAL.iron, 0.4, 0.6), 0, 0.06, 0.4);
      put(barrel, box(0.1, 0.005, 0.08), M(color), 0, 0.06, -0.17);
      muzzle = new THREE.Vector3(0, 0.3, 0.45);
      for (const sx of [-1, 1]) { const f = pennant(color, 0.5); f.position.set(sx * 0.3, 0.2, -0.3); root.add(f); flags.push(f); }
      crownY = 1.1;
      break;
    }
  }
  const crown = new THREE.Group();
  crown.position.y = crownY;
  const star = put(crown, geo('crownStar', () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.05 : 0.12;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }).translate(0, 0, -0.02);
  }), M(PAL.gold, 0.35, 0.4, 0xffa000, 0.35), 0, 0, 0);
  star.castShadow = false;
  crown.visible = false;
  root.add(crown);
  addOutlines(root, 0.03);
  return { root, head, barrel, muzzle, pips, accent, spin, crown, flags };
}

// ---------------------------------------------------------------- enemies

export interface EnemyModel {
  root: THREE.Group;
  body: THREE.Group;
  mats: THREE.MeshToonMaterial[];
  shield?: THREE.Mesh;
  extra?: THREE.Object3D;
  wings?: THREE.Object3D[];
  height: number;
  shadow: THREE.Mesh;
}

function emat(color: number, rough = 0.55) {
  return toon({ color, roughness: rough, metalness: 0, emissive: 0x000000, flatShading: true });
}

export function makeEnemy(type: EnemyId, color: number, size: number): EnemyModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mats: THREE.MeshToonMaterial[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.MeshToonMaterial, x = 0, y = 0, z = 0) => {
    const o = put(body, g, m, x, y, z);
    if (!mats.includes(m)) mats.push(m);
    return o;
  };
  const ghost = type === 'phantom';
  const eyeW = ghost ? emat(0x2a2440) : M(0xffffff, 0.3);
  const pupil = M(PAL.black, 0.3);
  if (ghost) mats.push(eyeW as THREE.MeshToonMaterial);
  // Big, cute cartoon eyes: oversized whites, a big pupil and a bright shine dot.
  const shine = basic(0xffffff);
  const eyes = (y: number, z: number, sp: number, r0: number) => {
    const r = r0 * 1.28;
    for (const sx of [-sp, sp]) {
      const e = put(body, sph(r, 10, 8), eyeW, sx, y, z);
      e.castShadow = false;
      if (!ghost) {
        const p = put(body, sph(r * 0.58, 8, 6), pupil, sx * 1.03, y - r * 0.04, z + r * 0.52);
        p.castShadow = false;
        const h = put(body, sph(r * 0.2, 6, 4), shine, sx * 1.03 + r * 0.18, y + r * 0.2, z + r * 0.88);
        h.castShadow = false;
      }
    }
  };
  let shield: THREE.Mesh | undefined;
  let extra: THREE.Object3D | undefined;
  let wings: THREE.Object3D[] | undefined;
  let height = 1.4;
  const m = emat(color);
  switch (type) {
    case 'mite': { // Slime
      add(sph(0.75, 14, 10), m, 0, 0.55, 0).scale.set(1, 0.78, 1);
      add(sph(0.3, 8, 6), emat(0xd8ffc8, 0.3), -0.3, 0.95, 0.25).scale.set(1, 0.6, 1);
      eyes(0.7, 0.55, 0.26, 0.17);
      height = 1.2;
      break;
    }
    case 'skitter': { // Beetle
      add(sph(0.7, 12, 8), m, 0, 0.45, -0.05).scale.set(0.95, 0.62, 1.15);
      add(box(0.04, 0.42, 1.3), emat(0x6a3a10), 0, 0.62, -0.05);
      const dark = emat(0x3a2a20);
      add(sph(0.36, 8, 6), dark, 0, 0.38, 0.72);
      eyes(0.48, 0.98, 0.15, 0.11);
      for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) {
        const leg = add(box(0.5, 0.07, 0.07), dark, sx * 0.62, 0.18, -0.35 + i * 0.35);
        leg.rotation.z = sx * -0.5;
      }
      for (const sx of [-1, 1]) { const a = add(cyl(0.02, 0.02, 0.5, 4), dark, sx * 0.14, 0.72, 0.95); a.rotation.set(0.9, 0, sx * -0.4); }
      height = 1.0;
      break;
    }
    case 'swarm': { // Bee
      add(sph(0.62, 10, 8), m, 0, 0.75, 0).scale.set(0.9, 0.85, 1.15);
      const stripe = emat(0x2a2028);
      for (const z of [-0.2, 0.15]) add(rotX('beeStripe', () => new THREE.CylinderGeometry(0.58, 0.58, 0.14, 12)), stripe, 0, 0.75, z).scale.set(0.98, 1, 0.86);
      add(rotX('beeSting', () => new THREE.ConeGeometry(0.12, 0.3, 6).rotateX(Math.PI)), stripe, 0, 0.72, -0.75);
      eyes(0.88, 0.58, 0.22, 0.15);
      const wingM = mat('beeWing', () => toon({ color: 0xffffff, transparent: true, opacity: 0.75, roughness: 0.2, side: THREE.DoubleSide }));
      wings = [];
      for (const sx of [-1, 1]) {
        const w = new THREE.Group();
        w.position.set(sx * 0.2, 1.3, -0.05);
        const wm = put(w, geo('beeWingG', () => new THREE.CircleGeometry(0.42, 10).scale(1, 0.55, 1).rotateX(-Math.PI / 2).translate(0.38, 0, 0)), wingM);
        wm.castShadow = false;
        w.scale.x = sx;
        body.add(w);
        wings.push(w);
      }
      height = 1.6;
      break;
    }
    case 'brute': { // Rock Golem
      add(dode(0.62), m, 0, 0.85, 0).scale.set(1.15, 1, 0.95);
      add(dode(0.34), m, 0, 1.45, 0.25).rotation.y = 0.4;
      const moss = emat(0x6fae4a, 0.9);
      add(sph(0.32, 7, 5), moss, -0.25, 1.32, -0.1).scale.set(1.2, 0.45, 1);
      add(sph(0.2, 7, 5), moss, 0.35, 1.2, 0.0).scale.set(1, 0.45, 1);
      for (const sx of [-1, 1]) {
        add(dode(0.28), m, sx * 0.78, 0.75, 0.15);
        add(dode(0.22), m, sx * 0.85, 0.38, 0.25);
        add(dode(0.26), m, sx * 0.32, 0.22, 0);
      }
      const glowEye = emat(0xffd860);
      glowEye.emissive.setHex(0xffb020); glowEye.emissiveIntensity = 0.9;
      for (const sx of [-0.12, 0.12]) add(box(0.1, 0.06, 0.04), glowEye, sx, 1.48, 0.55).castShadow = false;
      height = 1.9;
      break;
    }
    case 'warden': { // Shell Turtle
      const skin = emat(0x8ccf6a);
      add(sph(0.66, 12, 6), m, 0, 0.45, -0.05).scale.set(1, 0.75, 1.1);
      add(cyl(0.68, 0.72, 0.12, 12), emat(0xf0dca0), 0, 0.42, -0.05).scale.set(1, 1, 1.1);
      const plate = emat(0x2a78b8);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(cyl(0.14, 0.16, 0.06, 6), plate, Math.cos(a) * 0.36, 0.84, -0.05 + Math.sin(a) * 0.4).rotation.x = Math.sin(a) * 0.4; }
      add(sph(0.3, 10, 8), skin, 0, 0.55, 0.78);
      eyes(0.66, 0.98, 0.13, 0.11);
      for (const [x, z] of [[-0.5, 0.45], [0.5, 0.45], [-0.5, -0.5], [0.5, -0.5]]) add(cyl(0.13, 0.15, 0.36, 6), skin, x, 0.18, z);
      const sm = toon({ color: 0xa8dcff, emissive: 0x4aa8ff, emissiveIntensity: 0.35, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false, flatShading: true });
      shield = new THREE.Mesh(ico(1.25, 1), sm);
      shield.position.y = 0.6;
      shield.renderOrder = 6;
      body.add(shield);
      height = 1.5;
      break;
    }
    case 'splitter': { // Mama Slime
      add(sph(0.8, 14, 10), m, 0, 0.6, 0).scale.set(1, 0.8, 1);
      add(sph(0.3, 8, 6), emat(0xffd0e8, 0.3), -0.32, 1.05, 0.25).scale.set(1, 0.6, 1);
      eyes(0.78, 0.6, 0.27, 0.18);
      const baby = emat(0xf090c8, 0.4);
      for (let i = 0; i < 3; i++) add(sph(0.16, 8, 6), baby, Math.cos(i * 2.1) * 0.35, 0.4, Math.sin(i * 2.1) * 0.3 - 0.1);
      const bowM = emat(0xffe14d, 0.6);
      for (const sx of [-1, 1]) add(cone(0.14, 0.24, 4), bowM, sx * 0.13, 1.25, 0).rotation.z = sx * Math.PI / 2;
      add(sph(0.07, 6, 4), bowM, 0, 1.25, 0);
      height = 1.45;
      break;
    }
    case 'wisp': { // Bat
      add(sph(0.5, 10, 8), m, 0, 0.4, 0).scale.set(1, 1, 1.05);
      const ear = emat(0x6a3ea8);
      for (const sx of [-1, 1]) add(cone(0.14, 0.34, 4), ear, sx * 0.24, 0.9, 0.05).rotation.z = -sx * 0.25;
      eyes(0.5, 0.42, 0.17, 0.13);
      for (const sx of [-0.07, 0.07]) put(body, geo('fang', () => new THREE.ConeGeometry(0.03, 0.08, 3).rotateX(Math.PI)), M(0xffffff), sx, 0.25, 0.46);
      const wm = mat('batWing', () => toon({ color: 0x5a2f90, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }));
      wings = [];
      for (const sx of [-1, 1]) {
        const w = new THREE.Group();
        w.position.set(sx * 0.35, 0.5, 0);
        put(w, geo('batWingG', () => {
          const s = new THREE.Shape();
          s.moveTo(0, 0.25); s.lineTo(0.55, 0.4); s.lineTo(1.0, 0.15); s.lineTo(0.8, -0.05); s.lineTo(0.6, 0.05); s.lineTo(0.42, -0.12); s.lineTo(0.25, 0.0); s.lineTo(0, -0.2);
          return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
        }), wm);
        w.scale.x = sx;
        body.add(w);
        wings.push(w);
      }
      height = 1.2;
      break;
    }
    case 'phantom': { // Ghost
      add(geo('ghostBody', () => {
        const pts: THREE.Vector2[] = [];
        for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(t * Math.PI * 0.55) * 0.62), 1.5 - t * 1.4)); }
        pts.push(new THREE.Vector2(0.66, 0.0));
        const g = new THREE.LatheGeometry(pts, 14);
        const p = g.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.15) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) + Math.sin(a * 5) * 0.09); }
        g.computeVertexNormals();
        return g;
      }), m, 0, 0.1, 0).castShadow = false;
      eyes(1.05, 0.5, 0.18, 0.12);
      add(sph(0.08, 6, 4), eyeW as THREE.MeshToonMaterial, 0, 0.82, 0.58).scale.set(1, 1.4, 0.5);
      for (const sx of [-1, 1]) add(sph(0.16, 6, 5), m, sx * 0.6, 0.75, 0.1).scale.set(1.4, 0.7, 0.8);
      height = 1.8;
      break;
    }
    case 'medic': { // Mushroom Shaman
      const stem = emat(0xf3e3c3);
      add(cyl(0.3, 0.38, 0.7, 10), stem, 0, 0.38, 0);
      add(geo('mushCap', () => new THREE.SphereGeometry(0.72, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), m, 0, 0.7, 0).scale.set(1, 0.75, 1);
      add(cyl(0.7, 0.7, 0.05, 14), emat(0xf8ead0), 0, 0.71, 0);
      const dot = M(0xffffff, 0.6);
      for (let i = 0; i < 6; i++) { const a = i * 1.05; const d = put(body, sph(0.11, 6, 4), dot, Math.cos(a) * 0.45, 1.0, Math.sin(a) * 0.45); d.scale.set(1, 0.4, 1); d.lookAt(0, 0.4, 0); d.castShadow = false; }
      put(body, sph(0.12, 6, 4), dot, 0, 1.24, 0).scale.set(1, 0.4, 1);
      eyes(0.5, 0.33, 0.12, 0.1);
      add(cyl(0.03, 0.03, 1.0, 5), emat(0x7a5232), 0.45, 0.55, 0.15).rotation.z = -0.15;
      const tip = put(body, oct(0.1), mat('healTip', () => toon({ color: 0x9dffb0, emissive: 0x3ad86a, emissiveIntensity: 1, flatShading: true })), 0.53, 1.07, 0.15);
      tip.castShadow = false;
      const ring = new THREE.Mesh(geo('healRing', () => new THREE.RingGeometry(0.85, 1, 32).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0x5ae87a, transparent: true, opacity: 0.4, depthWrite: false }));
      ring.position.y = 0.05;
      body.add(ring);
      extra = ring;
      height = 1.45;
      break;
    }
    case 'colossus': { // Stone Giant
      add(dode(0.7), m, 0, 1.25, 0).scale.set(1.2, 1.15, 0.9);
      add(dode(0.42), m, 0, 0.55, 0).scale.set(1.3, 0.8, 1);
      add(box(0.55, 0.45, 0.5), m, 0, 2.05, 0.12);
      const brow = emat(0x5a4c6a);
      add(box(0.6, 0.1, 0.12), brow, 0, 2.17, 0.38);
      const eye = emat(0xffa040);
      eye.emissive.setHex(0xff7a10); eye.emissiveIntensity = 1.2;
      for (const sx of [-0.13, 0.13]) add(box(0.11, 0.08, 0.04), eye, sx, 2.05, 0.38).castShadow = false;
      const moss = emat(0x6fae4a, 0.9);
      for (const sx of [-1, 1]) {
        add(dode(0.36), m, sx * 0.95, 1.55, 0);
        add(sph(0.3, 7, 5), moss, sx * 0.95, 1.8, 0).scale.set(1, 0.4, 1);
        add(box(0.34, 0.9, 0.34), m, sx * 1.05, 0.95, 0.1).rotation.z = sx * 0.12;
        add(dode(0.3), brow, sx * 1.1, 0.4, 0.15);
        add(box(0.38, 0.5, 0.4), m, sx * 0.38, 0.25, 0);
      }
      const crys = mat('giantCrys', () => toon({ color: 0xc8a0ff, emissive: 0x9a50ff, emissiveIntensity: 0.8, roughness: 0.2, flatShading: true }));
      for (let i = 0; i < 3; i++) { const c = put(body, oct(0.14), crys, -0.25 + i * 0.25, 1.85 - Math.abs(i - 1) * 0.1, -0.5); c.scale.set(1, 2.2, 1); c.rotation.x = -0.4; }
      height = 2.6;
      break;
    }
  }
  addOutlines(body, Math.min(0.09, 0.024 / size));
  body.scale.setScalar(size);
  const shadow = blobShadow(size * 2.4, 0.28);
  root.add(shadow);
  return { root, body, mats, shield, extra, wings, height: height * size, shadow };
}

// ---------------------------------------------------------------- keep (core) & caves (spawns)

export function makeCore() {
  const root = new THREE.Group();
  const stone = M(PAL.stone), stoneMid = M(PAL.stoneMid), roof = M(0xd0503d, 0.7);
  root.add(blobShadow(1.8, 0.3));
  put(root, box(0.95, 0.12, 0.95), stoneMid, 0, 0.06, 0);
  put(root, box(0.78, 0.5, 0.78), stone, 0, 0.37, 0);
  for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) {
    put(root, box(0.12, 0.1, 0.08), stone, i * 0.26, 0.67, s * 0.36);
    put(root, box(0.08, 0.1, 0.12), stone, s * 0.36, 0.67, i * 0.26);
  }
  put(root, box(0.2, 0.26, 0.04), M(PAL.woodDark), 0, 0.25, 0.4);
  put(root, geo('doorArch', () => new THREE.CylinderGeometry(0.1, 0.1, 0.04, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2)), M(PAL.woodDark), 0, 0.38, 0.4);
  const flags: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
    put(root, cyl(0.13, 0.15, 0.82, 8), stone, x, 0.41, z);
    put(root, cone(0.19, 0.3, 8), roof, x, 0.97, z);
    const f = pennant(0x3f8fe0, 0.3);
    f.position.set(x, 1.06, z);
    root.add(f); flags.push(f);
  }
  put(root, cyl(0.22, 0.25, 0.55, 8), stone, 0, 0.88, 0);
  crenels(root, 0.22, 1.18, 6, stone, 0.08);
  const gemMat = toon({ color: 0xbff0ff, emissive: 0x3cc8ff, emissiveIntensity: 1.0, roughness: 0.15, flatShading: true });
  const gem = put(root, oct(0.2), gemMat, 0, 1.55, 0);
  gem.scale.set(1, 1.5, 1);
  gem.castShadow = false;
  const light = new THREE.PointLight(0x7fd8ff, 2.2, 4, 1.6);
  light.position.y = 1.5;
  root.add(light);
  addOutlines(root, 0.025);
  return { root, gem, gemMat, flags, light };
}

export function makeCave() {
  const root = new THREE.Group();
  const rock = M(0x8a7f74, 0.95), rockD = M(0x6e645c, 0.95);
  const rocks: [number, number, number, number, THREE.Material][] = [
    [-0.42, 0.25, -0.05, 0.34, rock], [0.42, 0.25, -0.05, 0.34, rock], [-0.3, 0.62, -0.08, 0.3, rockD],
    [0.3, 0.62, -0.08, 0.3, rockD], [0, 0.78, -0.1, 0.32, rock], [-0.05, 0.35, -0.4, 0.45, rockD],
  ];
  for (const [x, y, z, r, mm] of rocks) put(root, dode(r), mm, x, y, z).rotation.set(x * 3, y * 4, z * 2);
  const mouth = new THREE.Mesh(geo('caveMouth', () => new THREE.CircleGeometry(0.32, 16).scale(1, 1.25, 1)), basic(0x221a24));
  mouth.position.set(0, 0.36, 0.14);
  root.add(mouth);
  put(root, sph(0.22, 7, 5), M(PAL.moss, 0.9), 0.1, 1.0, -0.12).scale.set(1.4, 0.45, 1);
  root.add(blobShadow(1.6, 0.25));
  addOutlines(root, 0.03);
  return { root, mouth };
}

// ---------------------------------------------------------------- scenery

export function makeTree(kind: 'round' | 'pine' | 'snowpine', leaf: number, trunk = 0x8a5a36, scale = 1) {
  const g = new THREE.Group();
  put(g, cyl(0.06, 0.09, 0.4, 6), M(trunk), 0, 0.2, 0);
  const l = M(leaf, 0.85);
  if (kind === 'round') {
    put(g, ico(0.34, 0), l, 0, 0.62, 0).rotation.y = Math.random() * 3;
    put(g, ico(0.24, 0), l, 0.16, 0.5, 0.1).rotation.y = Math.random() * 3;
    put(g, ico(0.2, 0), l, -0.12, 0.8, -0.05).rotation.y = Math.random() * 3;
  } else {
    for (let i = 0; i < 3; i++) {
      put(g, cone(0.36 - i * 0.09, 0.42, 7), l, 0, 0.45 + i * 0.25, 0).rotation.y = i;
      if (kind === 'snowpine') put(g, cone(0.2 - i * 0.05, 0.16, 7), M(PAL.snow), 0, 0.6 + i * 0.25, 0).rotation.y = i;
    }
  }
  addOutlines(g, 0.028);
  g.scale.setScalar(scale);
  g.add(blobShadow(0.9, 0.2));
  return g;
}

export function makeRock(color = 0x9a9088, scale = 1) {
  const g = new THREE.Group();
  const a = put(g, dode(0.26), M(color, 0.95), 0, 0.14, 0);
  a.scale.set(1.2, 0.75, 1); a.rotation.y = Math.random() * 3;
  put(g, dode(0.15), M(color, 0.95), 0.22, 0.08, 0.1).rotation.set(1, 2, 0);
  addOutlines(g, 0.028);
  g.scale.setScalar(scale);
  return g;
}

export function makeBush(color: number, scale = 1) {
  const g = new THREE.Group();
  const l = M(color, 0.85);
  put(g, ico(0.18, 0), l, 0, 0.12, 0);
  put(g, ico(0.13, 0), l, 0.15, 0.08, 0.05);
  put(g, ico(0.12, 0), l, -0.13, 0.08, -0.04);
  addOutlines(g, 0.028);
  g.scale.setScalar(scale);
  return g;
}

export function makeCloud(scale = 1) {
  const g = new THREE.Group();
  const w = mat('cloudMat', () => toon({ color: 0xffffff, roughness: 1, flatShading: true, emissive: 0xdde8f5, emissiveIntensity: 0.45 }));
  const n = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const s = 0.6 + Math.random() * 0.6;
    const o = new THREE.Mesh(ico(1, 1), w);
    o.scale.set(s * 1.2, s * 0.8, s);
    o.position.set((i - n / 2) * 0.9, Math.random() * 0.4, (Math.random() - 0.5) * 0.6);
    g.add(o);
  }
  g.scale.setScalar(scale);
  return g;
}

// ---------------------------------------------------------------- hero: Sir Prickles, a hedgehog knight
export interface HeroModel { root: THREE.Group; body: THREE.Group; arm: THREE.Group; shieldArm: THREE.Group; shadow: THREE.Mesh; height: number }
export function makeHero(): HeroModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const fur = M(0x8a5a3a), spike = M(0x5a3826), cream = M(0xf3dcb8), nose = M(PAL.black, 0.3);
  const steel = M(0xcfd6de), gold = M(PAL.gold), cape = M(0xd04a3a), blue = M(0x3f6fd0);
  // round body and belly
  put(body, sph(0.62, 14, 10), fur, 0, 0.72, -0.05).scale.set(1, 1.02, 0.95);
  put(body, sph(0.5, 12, 8), cream, 0, 0.66, 0.2).scale.set(0.9, 0.95, 0.75);
  // spikes on the back
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) {
    const a = -1.1 + (i / 5) * 2.2;
    const y = 0.45 + r * 0.24;
    const s = put(body, cone(0.12, 0.42, 5), spike, Math.sin(a) * 0.55, y + 0.1, -0.15 - Math.cos(a) * 0.4);
    s.rotation.set(-1.15 + r * 0.25, 0, -a * 0.6);
  }
  // face: snout, nose, big eyes
  const snout = put(body, cone(0.2, 0.36, 8), cream, 0, 0.88, 0.62);
  snout.rotation.x = Math.PI / 2;
  put(body, sph(0.08, 8, 6), nose, 0, 0.88, 0.82);
  const white = M(0xffffff, 0.3), pupil = M(PAL.black, 0.3), shine = basic(0xffffff);
  for (const sx of [-0.2, 0.2]) {
    put(body, sph(0.15, 10, 8), white, sx, 1.07, 0.46).castShadow = false;
    put(body, sph(0.09, 8, 6), pupil, sx * 1.03, 1.06, 0.56).castShadow = false;
    put(body, sph(0.035, 6, 4), shine, sx * 1.03 + 0.03, 1.1, 0.64).castShadow = false;
  }
  // little helmet with a plume
  put(body, sph(0.36, 12, 8), steel, 0, 1.28, 0.05).scale.set(1, 0.55, 1);
  put(body, cyl(0.05, 0.05, 0.3, 6), gold, 0, 1.5, 0.0);
  put(body, sph(0.16, 8, 6), cape, 0, 1.68, -0.08).scale.set(0.6, 1, 1.6);
  // feet
  for (const sx of [-0.25, 0.25]) put(body, sph(0.16, 8, 6), spike, sx, 0.12, 0.12).scale.set(1, 0.6, 1.4);
  // sword arm (pivot at the shoulder)
  const arm = new THREE.Group();
  arm.position.set(0.55, 0.75, 0.15);
  put(arm, sph(0.13, 8, 6), fur, 0, 0, 0);
  const sword = new THREE.Group();
  sword.position.set(0.05, 0, 0.12);
  put(sword, box(0.08, 0.08, 0.2), M(PAL.woodDark), 0, 0, 0);
  put(sword, box(0.32, 0.06, 0.06), gold, 0, 0, 0.12);
  put(sword, box(0.1, 0.04, 0.8), steel, 0, 0, 0.55);
  arm.add(sword);
  body.add(arm);
  // shield arm
  const shieldArm = new THREE.Group();
  shieldArm.position.set(-0.58, 0.7, 0.2);
  const sh = put(shieldArm, cyl(0.3, 0.3, 0.07, 14), blue, 0, 0, 0.05);
  sh.rotation.x = Math.PI / 2;
  put(shieldArm, cyl(0.1, 0.1, 0.09, 10), gold, 0, 0, 0.07).rotation.x = Math.PI / 2;
  body.add(shieldArm);
  addOutlines(body, 0.05);
  body.scale.setScalar(0.42);
  const shadow = blobShadow(1.0, 0.3);
  root.add(shadow);
  return { root, body, arm, shieldArm, shadow, height: 0.8 };
}
