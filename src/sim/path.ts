export interface P2 { x: number; z: number }

/** A polyline in world space with distance lookup. */
export class Path {
  pts: P2[];
  cum: number[] = [0];
  length = 0;
  constructor(pts: P2[]) {
    this.pts = pts;
    for (let i = 1; i < pts.length; i++) {
      this.length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      this.cum.push(this.length);
    }
  }
  sample(d: number, out: { x: number; z: number; dx: number; dz: number }) {
    if (d <= 0) d = 0;
    if (d >= this.length) d = this.length;
    let i = 1;
    // binary search segment
    let lo = 1, hi = this.cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] < d) lo = mid + 1; else hi = mid;
    }
    i = lo;
    const a = this.pts[i - 1], b = this.pts[i];
    const seg = this.cum[i] - this.cum[i - 1] || 1;
    const t = (d - this.cum[i - 1]) / seg;
    out.x = a.x + (b.x - a.x) * t;
    out.z = a.z + (b.z - a.z) * t;
    out.dx = (b.x - a.x) / seg;
    out.dz = (b.z - a.z) / seg;
    return out;
  }
}

/** Expand waypoint list (tile coords) into every tile along it. */
export function rasterize(wps: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < wps.length - 1; i++) {
    const [x0, z0] = wps[i], [x1, z1] = wps[i + 1];
    const sx = Math.sign(x1 - x0), sz = Math.sign(z1 - z0);
    let x = x0, z = z0;
    if (i === 0) out.push([x, z]);
    while (x !== x1 || z !== z1) {
      x += sx; z += sz;
      out.push([x, z]);
    }
  }
  return out;
}
