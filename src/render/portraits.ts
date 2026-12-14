import * as THREE from 'three';
import { ENEMIES, EnemyId, TOWER_ORDER } from '../sim/data';
import { makeEnemy, makeHero, makeTower } from './models';

/** Small pictures of each tower and enemy, rendered once from the real 3D models. */
const cache: Record<string, string> = {};
export const portrait = (key: string) => cache[key] || '';

export function buildPortraits() {
  let r: THREE.WebGLRenderer | null = null;
  try {
    const S = 144;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = S;
    r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setSize(S, S, false);
    r.toneMapping = THREE.NeutralToneMapping;
    r.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9a70, 1.7));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    sun.position.set(-3, 5, 4);
    const rim = new THREE.DirectionalLight(0xcfe6ff, 1.2);
    rim.position.set(4, 2, -3);
    scene.add(sun, rim);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
    const box = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3();
    const shoot = (obj: THREE.Object3D, key: string, tilt = 0.45) => {
      scene.add(obj);
      obj.updateMatrixWorld(true);
      box.setFromObject(obj);
      box.getCenter(c); box.getSize(sz);
      const rad = sz.length() / 2;
      const d = rad / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * 0.92;
      const dir = new THREE.Vector3(0.45, tilt, 1).normalize();
      cam.position.copy(c).addScaledVector(dir, d);
      cam.lookAt(c);
      r!.render(scene, cam);
      const url = canvas.toDataURL('image/png');
      if (typeof url === 'string' && url.startsWith('data:image/png') && url.length > 300) cache[key] = url;
      scene.remove(obj);
    };
    for (const t of TOWER_ORDER) {
      const m = makeTower(t);
      m.pips.forEach((p) => { p.visible = false; });
      m.crown.visible = false;
      m.head.rotation.y = 0.35;
      shoot(m.root, 'tower:' + t, 0.55);
    }
    for (const e of Object.keys(ENEMIES) as EnemyId[]) {
      const d = ENEMIES[e];
      const m = makeEnemy(e, d.color, 1);
      m.shadow.removeFromParent();
      if (m.extra) m.extra.removeFromParent();
      for (const mt of m.mats) if (d.cloaked) { mt.transparent = true; mt.opacity = 0.85; }
      m.root.rotation.y = 0.5;
      shoot(m.root, 'enemy:' + e, 0.3);
    }
    const h = makeHero();
    h.shadow.removeFromParent();
    h.body.scale.setScalar(1);
    h.root.rotation.y = 0.45;
    shoot(h.root, 'hero', 0.3);
  } catch { /* no WebGL: the UI falls back to coloured dots */ }
  try { r?.dispose(); r?.forceContextLoss(); } catch { /* ignore */ }
}
