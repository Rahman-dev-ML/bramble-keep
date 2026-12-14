export * from '../node_modules/three/build/three.module.js';
import * as T from '../node_modules/three/build/three.module.js';
// Fake renderer so the scene code runs in Node without WebGL.
export class WebGLRenderer {
  domElement: any; toneMapping = 0; toneMappingExposure = 1; autoClear = true; outputColorSpace = 'srgb';
  private pr = 1; private w = 1; private h = 1; calls = 0;
  constructor(o: any) {
    this.domElement = o?.canvas;
    return new Proxy(this, { get: (t: any, k) => (k in t ? t[k] : () => undefined) });
  }
  setPixelRatio(p: number) { this.pr = p; }
  getPixelRatio() { return this.pr; }
  setSize(w: number, h: number) { this.w = w; this.h = h; }
  getSize(v: any) { return v.set(this.w, this.h); }
  getDrawingBufferSize(v: any) { return v.set(this.w * this.pr, this.h * this.pr); }
  getClearColor(c: any) { return c.set(0); }
  getClearAlpha() { return 1; }
  getRenderTarget() { return null; }
  render(scene: any, cam: any) {
    this.calls++;
    // walk the scene like a real renderer would, to catch broken objects
    scene.updateMatrixWorld?.();
    cam?.updateMatrixWorld?.();
    scene.traverseVisible?.((o: any) => { if (o.isMesh && !o.geometry) throw new Error('mesh without geometry'); });
  }
}
void T;
