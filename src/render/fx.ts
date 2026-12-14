import * as THREE from 'three';
import { geo, softTexture } from './models';

/** GPU particle pool: one draw call for every spark in the game. */
export class Particles {
  max: number;
  points: THREE.Points;
  pos: Float32Array; col: Float32Array; size: Float32Array; alpha: Float32Array;
  vel: Float32Array; life: Float32Array; maxLife: Float32Array; grav: Float32Array; baseSize: Float32Array; grow: Float32Array;
  next = 0;
  constructor(max = 2500) {
    this.max = max;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.baseSize = new Float32Array(max);
    this.grow = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: softTexture() }, scale: { value: 300 } },
      vertexShader: `
        attribute float size; attribute float alpha; attribute vec3 color;
        varying vec3 vColor; varying float vAlpha; uniform float scale;
        void main(){
          vColor = color; vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = size * scale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D map; varying vec3 vColor; varying float vAlpha;
        void main(){
          vec4 t = texture2D(map, gl_PointCoord);
          if (t.a * vAlpha < 0.02) discard;
          gl_FragColor = vec4(vColor, t.a * vAlpha);
        }`,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }
  setScale(h: number) { (this.points.material as THREE.ShaderMaterial).uniforms.scale.value = h * 0.5; }
  emit(x: number, y: number, z: number, n: number, color: number, o: { speed?: number; up?: number; size?: number; life?: number; grav?: number; spread?: number; grow?: number } = {}) {
    const c = new THREE.Color(color);
    const speed = o.speed ?? 2, up = o.up ?? 1.5, size = o.size ?? 0.18, life = o.life ?? 0.6, grav = o.grav ?? 4, spread = o.spread ?? 0;
    for (let i = 0; i < n; i++) {
      const k = this.next;
      this.next = (this.next + 1) % this.max;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.pos[k * 3] = x + (Math.random() - 0.5) * spread;
      this.pos[k * 3 + 1] = y;
      this.pos[k * 3 + 2] = z + (Math.random() - 0.5) * spread;
      this.vel[k * 3] = Math.cos(a) * s;
      this.vel[k * 3 + 1] = up * (0.4 + Math.random());
      this.vel[k * 3 + 2] = Math.sin(a) * s;
      this.col[k * 3] = c.r; this.col[k * 3 + 1] = c.g; this.col[k * 3 + 2] = c.b;
      this.baseSize[k] = size * (0.6 + Math.random() * 0.8);
      this.life[k] = this.maxLife[k] = life * (0.6 + Math.random() * 0.6);
      this.grav[k] = grav;
      this.grow[k] = o.grow ?? 0;
    }
  }
  update(dt: number) {
    for (let k = 0; k < this.max; k++) {
      if (this.life[k] <= 0) { if (this.alpha[k] !== 0) { this.alpha[k] = 0; this.size[k] = 0; } continue; }
      this.life[k] -= dt;
      const i = k * 3;
      this.vel[i + 1] -= this.grav[k] * dt;
      this.vel[i] *= 0.97; this.vel[i + 2] *= 0.97;
      this.pos[i] += this.vel[i] * dt;
      this.pos[i + 1] += this.vel[i + 1] * dt;
      this.pos[i + 2] += this.vel[i + 2] * dt;
      if (this.pos[i + 1] < 0.03) { this.pos[i + 1] = 0.03; this.vel[i + 1] *= -0.4; }
      const t = Math.max(0, this.life[k] / this.maxLife[k]);
      this.alpha[k] = Math.min(1, t * 2.2);
      this.size[k] = this.baseSize[k] * (this.grow[k] ? 0.5 + (1 - t) * this.grow[k] : 0.4 + 0.6 * t);
    }
    const g = this.points.geometry;
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.size as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.alpha as THREE.BufferAttribute).needsUpdate = true;
  }
}

interface Timed { obj: THREE.Object3D; t: number; T: number; update: (k: number) => void; done?: () => void }

/** Short-lived meshes: beams, rings, flashes. */
export class Effects {
  group = new THREE.Group();
  items: Timed[] = [];
  private beamGeo = geo('beamBox', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5));
  private ringGeo = geo('fxRing', () => new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2));
  private sphereGeo = geo('fxSphere', () => new THREE.SphereGeometry(1, 20, 12));
  private pools = new Map<string, THREE.Mesh[]>();

  private take(kind: string, make: () => THREE.Mesh) {
    const pool = this.pools.get(kind) || [];
    this.pools.set(kind, pool);
    const m = pool.pop() || make();
    m.visible = true;
    this.group.add(m);
    return m;
  }
  private give(kind: string, m: THREE.Mesh) {
    m.visible = false;
    this.group.remove(m);
    this.pools.get(kind)!.push(m);
  }

  private add(obj: THREE.Object3D, T: number, update: (k: number) => void, done?: () => void) {
    this.items.push({ obj, t: 0, T, update, done });
    update(0);
  }

  beam(a: THREE.Vector3, b: THREE.Vector3, color: number, width: number, T: number) {
    const m = this.take('beam', () => new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })));
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.setHex(color);
    m.position.copy(a);
    m.lookAt(b);
    const len = a.distanceTo(b);
    this.add(m, T, (k) => {
      const w = width * (1 - k);
      m.scale.set(w, w, len);
      mat.opacity = 1 - k;
    }, () => this.give('beam', m));
  }

  lightning(pts: number[], color: number) {
    const v = (i: number) => new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
    for (let i = 0; i < pts.length / 3 - 1; i++) {
      const a = v(i), b = v(i + 1);
      // jagged: 3 sub segments with jitter
      let prev = a;
      for (let s = 1; s <= 3; s++) {
        const p = a.clone().lerp(b, s / 3);
        if (s < 3) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.35));
        this.beam(prev, p, color, 0.07, 0.18);
        this.beam(prev, p, 0xffffff, 0.025, 0.12);
        prev = p;
      }
    }
  }

  ring(x: number, y: number, z: number, r: number, color: number, T = 0.45, from = 0.2) {
    const m = this.take('ring', () => new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })));
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.setHex(color);
    m.position.set(x, y, z);
    this.add(m, T, (k) => {
      const e = 1 - (1 - k) * (1 - k);
      m.scale.setScalar(r * (from + (1 - from) * e));
      mat.opacity = 1 - k;
    }, () => this.give('ring', m));
  }

  flash(x: number, y: number, z: number, r: number, color: number, T = 0.3) {
    const m = this.take('flash', () => new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })));
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.setHex(color);
    m.position.set(x, y, z);
    this.add(m, T, (k) => {
      m.scale.setScalar(r * (0.3 + 0.7 * Math.sqrt(k)));
      mat.opacity = (1 - k) * 0.8;
    }, () => this.give('flash', m));
  }

  /** Move an object from a to b (with an optional arc) and drop it when done. */
  fly(obj: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, T: number, arc = 0, done?: () => void) {
    this.group.add(obj);
    const p = new THREE.Vector3();
    this.add(obj, T, (k) => {
      p.copy(a).lerp(b, k);
      p.y += Math.sin(k * Math.PI) * arc;
      obj.position.copy(p);
      obj.lookAt(b.x, b.y, b.z);
    }, () => { this.group.remove(obj); done?.(); });
  }

  update(dt: number) {
    for (const it of this.items) {
      it.t += dt;
      const k = Math.min(1, it.t / it.T);
      it.update(k);
      if (k >= 1 && it.done) { it.done(); it.done = undefined; }
    }
    this.items = this.items.filter((i) => i.t < i.T);
  }
}

/** Floating DOM text (credits, crits) projected from world space. */
export class FloatText {
  layer: HTMLElement;
  items: { el: HTMLElement; p: THREE.Vector3; t: number; T: number }[] = [];
  pool: HTMLElement[] = [];
  constructor(layer: HTMLElement) { this.layer = layer; }
  add(text: string, p: THREE.Vector3, cls: string, T = 1.0) {
    if (this.items.length > 40) return;
    const el = this.pool.pop() || document.createElement('div');
    el.className = 'ft ' + cls;
    el.textContent = text;
    this.layer.appendChild(el);
    this.items.push({ el, p: p.clone(), t: 0, T });
  }
  update(dt: number, cam: THREE.Camera, w: number, h: number) {
    const v = new THREE.Vector3();
    for (const it of this.items) {
      it.t += dt;
      const k = it.t / it.T;
      v.copy(it.p); v.y += k * 0.8;
      v.project(cam);
      it.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%,-50%) scale(${k < 0.15 ? 0.6 + k * 2.6 : 1})`;
      it.el.style.opacity = String(k > 0.6 ? (1 - k) / 0.4 : 1);
      if (k >= 1) { it.el.remove(); this.pool.push(it.el); }
    }
    this.items = this.items.filter((i) => i.t < i.T);
  }
  clear() { for (const it of this.items) it.el.remove(); this.items = []; }
}
