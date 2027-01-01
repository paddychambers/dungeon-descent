// The player's body: one smooth skinned mesh, sculpted offline by
// tools/delver/build.py, bent by the same 15 joints as the rest of the game.
import * as THREE from '../../lib/three.min.js';
import { bone } from './rig.js';
import { bodyMaterial, hairMaterial } from './skin.js';

const TYPES = { f4: Float32Array, u4: Uint32Array, u2: Uint16Array, u1: Uint8Array, i2: Int16Array, i1: Int8Array };

export async function loadDelver(base = 'assets/') {
  const tex = (n, srgb) => new THREE.TextureLoader().loadAsync(`${base}delver-${n}.webp`).then(t => { t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
  const [buf, colour, normal, surface] = await Promise.all([fetch(`${base}delver.bin`).then(r => { if (!r.ok) throw new Error('delver.bin ' + r.status); return r.arrayBuffer(); }), tex('colour', true), tex('normal'), tex('surface')]);
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), part = {};
  for (const k in head.parts) { const [at, len, type] = head.parts[k]; part[k] = new TYPES[type](buf, 4 + n + at, len); }
  return { ...head, part, maps: { colour, normal, surface } };
}

// Where the wrist sits in a hand's own space, whose origin is the grip.
export const WRIST = { L: new THREE.Vector3(-0.012, -0.03, 0.098), R: new THREE.Vector3(0.012, -0.03, 0.098) };

const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), v = new THREE.Vector3(), w = new THREE.Vector3();

export class Delver {
  constructor(data) {
    const B = data.bones, n = B.length; this.count = n; this.raw = new Float32Array(n * 16); this.skin = new Float32Array(n * 16); this.inv = B.map(() => new THREE.Matrix4()); this.M = {}; this.hook = data.hook;
    B.forEach((name, i) => { this.M[name] = this.raw.subarray(i * 16, i * 16 + 16); new THREE.Matrix4().toArray(this.M[name]); });
    this.ref = { L: new THREE.Vector3(0, 0, 1), R: new THREE.Vector3(0, 0, 1) };

    // Record the sculpted pose, so only the change from it moves the mesh. Hands,
    // scabbard and sword were sculpted in their own space and need no offset.
    this.pose(Float32Array.from(data.joints), { sharp: true }); const H = data.hair; for (let i = 0; i < 3; i++) this.hairBone(i, H[i], H[i + 1], [0, 0, 1]); new THREE.Matrix4().makeTranslation(...data.hook).setPosition(v.fromArray(data.hook).add(w.fromArray(data.joints))).toArray(this.M.lamp);
    B.forEach((name, i) => { if (!/^(hand|scab|sword)/.test(name)) this.inv[i].fromArray(this.M[name]).invert(); });
    this.rest = { L: this.ref.L.clone().transformDirection(this.inv[B.indexOf('chest')]), R: this.ref.R.clone().transformDirection(this.inv[B.indexOf('chest')]) };

    const P = data.part, geo = (p, parts) => { const g = new THREE.BufferGeometry(); for (const [name, key, size, unit] of parts) g.setAttribute(name, new THREE.BufferAttribute(P[key], size, unit)); g.setIndex(new THREE.BufferAttribute(P[p], 1)); return g; };
    this.bones = { value: this.skin }; this.mat = bodyMaterial(data.maps, this.bones, n, B.indexOf('sword')); this.hairMat = hairMaterial(this.bones, n, this.mat.uniforms);
    this.body = new THREE.Mesh(geo('index', [['position', 'position', 4], ['normal', 'normal', 4, true], ['uv', 'uv', 2, true], ['aBone', 'bones', 4], ['aWeight', 'weights', 4, true], ['aKind', 'kind', 4, true]]), this.mat);
    this.hair = new THREE.Mesh(geo('hairIndex', [['position', 'hairPosition', 4], ['normal', 'hairNormal', 4, true], ['aTangent', 'hairTangent', 4, true], ['uv', 'hairUv', 2], ['aBone', 'hairBones', 4], ['aWeight', 'hairWeights', 4, true]]), this.hairMat);
    this.body.frustumCulled = this.hair.frustumCulled = false; this.group = new THREE.Group(); this.group.add(this.body, this.hair);
  }

  // Bones from joints P. `o.headAt` looks along a direction; `o.feet` lifts toes.
  pose(P, o = {}) {
    const M = this.M; let ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], rx = P[18] - P[9], ry = P[19] - P[10], rz = P[20] - P[11];
    const bx = ry * uz - rz * uy, by = rz * ux - rx * uz, bz = rx * uy - ry * ux; rx = P[36] - P[27]; ry = P[37] - P[28]; rz = P[38] - P[29]; const hx = ry * uz - rz * uy, hy = rz * ux - rx * uz, hz = rx * uy - ry * ux;
    const lb = Math.hypot(bx, by, bz) || 1, lh = Math.hypot(hx, hy, hz) || 1, mx = bx / lb + hx / lh, my = by / lb + hy / lh, mz = bz / lb + hz / lh; this.back = [bx / lb, by / lb, bz / lb]; this.hipBack = [hx / lh, hy / lh, hz / lh];
    bone(M.pelvis, 0, P[0], P[1], P[2], P[0] - ux, P[1] - uy, P[2] - uz, hx, hy, hz, 0, 1); bone(M.chest, 0, P[3], P[4], P[5], P[0], P[1], P[2], bx, by, bz, 0, 1); const k = 0.42; bone(M.spine, 0, P[0] + ux * k, P[1] + uy * k, P[2] + uz * k, P[0], P[1], P[2], mx, my, mz, 0, 1);
    const h = o.headAt; h ? bone(M.head, 0, P[6], P[7], P[8], P[6] - h.ux, P[7] - h.uy, P[8] - h.uz, h.bx, h.by, h.bz, 0, 1) : o.limp ? bone(M.head, 0, P[6], P[7], P[8], P[3], P[4], P[5], bx, by, bz, 0, 1) : bone(M.head, 0, P[6], P[7], P[8], P[6], P[7] - 1, P[8], 0, 0, 1, 0, 1);
    bone(M.neck, 0, P[3], P[4], P[5], P[3] * 2 - P[6], P[4] * 2 - P[7], P[5] * 2 - P[8], M.head[8] + bx / lb, M.head[9] + by / lb, M.head[10] + bz / lb, 0, 1);
    for (const q of ['L', 'R']) {
      // Limbs turn about the plane they bend in, so elbows and knees never twist.
      const a = q === 'R' ? 18 : 9, l = q === 'R' ? 36 : 27, E = this.ref[q]; v.set(P[a + 3] - (P[a] + P[a + 6]) / 2, P[a + 4] - (P[a + 1] + P[a + 7]) / 2, P[a + 5] - (P[a + 2] + P[a + 8]) / 2); const e = v.length(); v.divideScalar(e || 1); if (o.limp) { const r = this.rest[q], c = M.chest; w.set(c[0] * r.x + c[4] * r.y + c[8] * r.z, c[1] * r.x + c[5] * r.y + c[9] * r.z, c[2] * r.x + c[6] * r.y + c[10] * r.z); v.addScaledVector(w, Math.max(0, 0.6 - v.dot(w)) * 1.6).normalize(); } // A limp arm can only twist as far as a shoulder allows.
      o.sharp ? E.copy(v) : E.lerp(v, Math.min(1, e * 9)).normalize();
      bone(M['upperArm' + q], 0, P[a], P[a + 1], P[a + 2], P[a + 3], P[a + 4], P[a + 5], E.x, E.y, E.z, 0, 1); bone(M['foreArm' + q], 0, P[a + 3], P[a + 4], P[a + 5], P[a + 6], P[a + 7], P[a + 8], E.x, E.y, E.z, 0, 1);
      let kx = (P[l] + P[l + 6]) / 2 - P[l + 3], ky = (P[l + 1] + P[l + 7]) / 2 - P[l + 4], kz = (P[l + 2] + P[l + 8]) / 2 - P[l + 5]; const s = Math.min(1, Math.hypot(kx, ky, kz) * 7), kl = Math.hypot(kx, ky, kz) || 1; kx = kx / kl * s + hx / lh * (1.05 - s); ky = ky / kl * s + hy / lh * (1.05 - s); kz = kz / kl * s + hz / lh * (1.05 - s);
      bone(M['thigh' + q], 0, P[l], P[l + 1], P[l + 2], P[l + 3], P[l + 4], P[l + 5], kx, ky, kz, 0, 1); bone(M['shin' + q], 0, P[l + 3], P[l + 4], P[l + 5], P[l + 6], P[l + 7], P[l + 8], kx, ky, kz, 0, 1);
      if (o.limp) bone(M['foot' + q], 0, P[l + 6], P[l + 7], P[l + 8], P[l + 6] * 2 - P[l + 3], P[l + 7] * 2 - P[l + 4], P[l + 8] * 2 - P[l + 5], kx, ky, kz, 0, 1); else { const t = o.feet && o.feet[q], fx = t ? t.x : hx / lh, fz = t ? t.z : hz / lh, f = t ? t.lift : 0, a = f * 0.8, b = f * 0.22, L = 1 / 0.45; // Flat on the ground; in the air it hangs from the shin, toes a little down.
        bone(M['foot' + q], 0, P[l + 6], P[l + 7], P[l + 8], P[l + 6] + (P[l + 6] - P[l + 3]) * L * a + fx * b, P[l + 7] - (1 - a) + (P[l + 7] - P[l + 4]) * L * a, P[l + 8] + (P[l + 8] - P[l + 5]) * L * a + fz * b, fx, 0, fz, 0, 1); }
    }
  }

  // A hand whose grip faces `quat`, placed so that its wrist meets the forearm.
  hand(q, quat, wx, wy, wz) { v.copy(WRIST[q]).applyQuaternion(quat); m1.makeRotationFromQuaternion(quat).setPosition(wx - v.x, wy - v.y, wz - v.z).toArray(this.M['hand' + q]); }
  // An empty hand simply continues the forearm.
  limpHand(q, P) { const a = q === 'R' ? 21 : 12, E = this.ref[q], M = this.M['hand' + q]; bone(M, 0, 0, 0, 0, P[a] - P[a + 3], P[a + 1] - P[a + 4], P[a + 2] - P[a + 5], E.x, E.y, E.z, 0, 1); m1.fromArray(M); m2.makeRotationX(Math.PI / 2); m1.multiply(m2); v.copy(WRIST[q]).applyMatrix4(m1); m1.setPosition(P[a + 3] - v.x, P[a + 4] - v.y, P[a + 5] - v.z).toArray(M); }

  hairBone(i, a, b, back) { bone(this.M['hair' + (i + 1)], 0, a[0], a[1], a[2], b[0], b[1], b[2], back[0], back[1], back[2], 0, 1); }

  flush() { for (let i = 0; i < this.count; i++) m2.multiplyMatrices(m1.fromArray(this.raw, i * 16), this.inv[i]).toArray(this.skin, i * 16); }
}
