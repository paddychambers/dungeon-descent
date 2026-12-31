// Small modelling kit: chiselled, flat-shaded shapes with painted vertices.
// Colours are linear RGB; `glow` (0..1) marks surfaces that emit light.
import * as THREE from '../../lib/three.min.js';

let seed = 1;
const jr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };

export class Sculpt {
  constructor(s = 1) { this.p = []; this.c = []; this.scale = s; this.rough = 0; seed = s; }

  tri(a, b, c, col, glow, shade) {
    for (const v of [a, b, c]) {
      this.p.push(v[0], v[1], v[2]);
      const k = shade ? shade(v) : 1; this.c.push(col[0] * k, col[1] * k, col[2] * k, glow);
    }
  }
  quad(a, b, c, d, col, glow, shade) { this.tri(a, b, c, col, glow, shade); this.tri(a, c, d, col, glow, shade); }

  // Tapered box centred at (x, y, z). `top` scales width and depth of the top face.
  box(x, y, z, w, h, d, col, o = {}) {
    const tw = (o.topW === undefined ? 1 : o.topW) * w / 2, td = (o.topD === undefined ? 1 : o.topD) * d / 2, bw = w / 2, bd = d / 2, hh = h / 2, sk = o.skewZ || 0, sx = o.skewX || 0;
    const j = this.rough * Math.min(w, h, d);
    let v = [[-bw, -hh, bd], [bw, -hh, bd], [bw, -hh, -bd], [-bw, -hh, -bd], [-tw + sx, hh, td + sk], [tw + sx, hh, td + sk], [tw + sx, hh, -td + sk], [-tw + sx, hh, -td + sk]];
    const cx = Math.cos(o.rx || 0), snx = Math.sin(o.rx || 0), cy = Math.cos(o.ry || 0), sy = Math.sin(o.ry || 0), cz = Math.cos(o.rz || 0), sz = Math.sin(o.rz || 0);
    v = v.map(([a, b, c]) => {
      a += jr() * j; b += jr() * j; c += jr() * j;
      let t = b * cx - c * snx; c = b * snx + c * cx; b = t;
      t = a * cy + c * sy; c = -a * sy + c * cy; a = t;
      t = a * cz - b * sz; b = a * sz + b * cz; a = t;
      return [a + x, b + y, c + z];
    });
    const g = o.glow || 0, lo = y - hh, sh = o.flat || g ? null : q => 0.72 + 0.34 * Math.max(0, Math.min(1, (q[1] - lo) / h));
    const f = (i, k, l, m) => this.quad(v[i], v[k], v[l], v[m], col, g, sh);
    f(0, 1, 5, 4); f(2, 3, 7, 6); f(1, 2, 6, 5); f(3, 0, 4, 7); f(4, 5, 6, 7); f(3, 2, 1, 0);
    return this;
  }

  // Stack of rings: [[y, radius], ...] from bottom to top around (x, z).
  lathe(x, z, rings, sides, col, o = {}) {
    const g = o.glow || 0, sq = o.squash || 1, tw = o.twist || 0;
    const pt = (y, r, k, i) => { const a = (k + tw * i) / sides * Math.PI * 2; return [x + Math.sin(a) * r, y, z + Math.cos(a) * r * sq]; };
    const y0 = rings[0][0], y1 = rings[rings.length - 1][0], sh = g ? null : q => 0.74 + 0.3 * (q[1] - y0) / ((y1 - y0) || 1);
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
      const a = pt(rings[i][0], rings[i][1], k, i), b = pt(rings[i][0], rings[i][1], k + 1, i), c = pt(rings[i + 1][0], rings[i + 1][1], k + 1, i + 1), d = pt(rings[i + 1][0], rings[i + 1][1], k, i + 1);
      if (rings[i][1] > 1e-4) this.tri(a, b, c, col, g, sh); if (rings[i + 1][1] > 1e-4) this.tri(a, c, d, col, g, sh);
    }
    const cap = (i, up) => { const [y, r] = rings[i]; if (r < 1e-3) return; for (let k = 0; k < sides; k++) { const a = pt(y, r, k, i), b = pt(y, r, k + 1, i); up ? this.tri([x, y, z], a, b, col, g, sh) : this.tri([x, y, z], b, a, col, g, sh); } };
    cap(0, false); cap(rings.length - 1, true);
    return this;
  }

  // Cylinder along Z (gun barrels).
  tube(x, y, z0, z1, r, sides, col, o = {}) {
    const g = o.glow || 0, r1 = o.r1 || r;
    for (let k = 0; k < sides; k++) {
      const a = (k + 0.5) / sides * Math.PI * 2, b = (k + 1.5) / sides * Math.PI * 2;
      const A = [x + Math.cos(a) * r, y + Math.sin(a) * r, z0], B = [x + Math.cos(b) * r, y + Math.sin(b) * r, z0];
      const C = [x + Math.cos(b) * r1, y + Math.sin(b) * r1, z1], D = [x + Math.cos(a) * r1, y + Math.sin(a) * r1, z1];
      this.quad(A, D, C, B, col, g); this.tri([x, y, z0], A, B, col, g); this.tri([x, y, z1], C, D, col, g);
    }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry(), n = this.p.length, nor = new Float32Array(n);
    for (let i = 0; i < n; i += 9) {
      const p = this.p, ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      for (let k = 0; k < 9; k += 3) { nor[i + k] = x; nor[i + k + 1] = y; nor[i + k + 2] = z; }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4));
    return g;
  }
}
