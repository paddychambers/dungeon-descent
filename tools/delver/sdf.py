"""Small sculpting kit: every shape is a distance field over an (N, 3) array."""
import numpy as np
from scipy.interpolate import PchipInterpolator

V = lambda *a: np.array(a, np.float32)
norm = lambda v: np.asarray(v, np.float32) / (np.linalg.norm(v) + 1e-9)
sat = lambda x: np.clip(x, 0, 1)
def sstep(a, b, x): t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def length(p): return np.sqrt((p * p).sum(-1))

def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def mirror(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return q

def ell(p, c, r, R=None):
    q = p - V(*c)
    if R is not None: q = q @ R
    r = V(*r); k0 = length(q / r); k1 = length(q / (r * r)); return k0 * (k0 - 1) / (k1 + 1e-6)
def cone(p, a, b, ra, rb):
    a, b = V(*a), V(*b); pa = p - a; ba = b - a; h = sat((pa @ ba) / (ba @ ba)); return length(pa - h[:, None] * ba) - mix(ra, rb, h)
def chain(p, pts, rad, k=.006):
    d = None
    for i in range(len(pts) - 1): e = cone(p, pts[i], pts[i + 1], rad[i], rad[i + 1]); d = e if d is None else smin(d, e, k)
    return d
def rbox(p, c, half, r, R=None):
    q = p - V(*c)
    if R is not None: q = q @ R
    q = np.abs(q) - (V(*half) - r); return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def rot(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = np.cos(rx), np.sin(rx), np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
    return (np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])).astype(np.float32)

class Loft:
    """Elliptical sections stacked along an axis: rows of (s, half width, half depth, depth offset)."""
    def __init__(self, rows, n=2.2): r = np.array(rows, float); self.f = [PchipInterpolator(r[:, 0], r[:, i], extrapolate=False) for i in (1, 2, 3)]; self.lo, self.hi, self.n = r[0, 0], r[-1, 0], n
    def __call__(self, s, u, w, grow=0., ends=.01):
        t = np.clip(s, self.lo, self.hi); a, b, c = (f(t).astype(np.float32) for f in self.f); a = a + grow; b = b + grow; w = w - c
        n = self.n; k = ((np.abs(u) / a) ** n + (np.abs(w) / b) ** n + 1e-9) ** (1 / n); gx = (np.abs(u) / a) ** (n - 1) / a; gz = (np.abs(w) / b) ** (n - 1) / b
        d = (k - 1) * k ** (n - 1) / np.sqrt(gx * gx + gz * gz + 1e-6) * (k > .15) + (k - 1) * np.minimum(a, b) * (k <= .15)
        d = np.clip(d, -np.minimum(a, b), None); return d if ends is None else smax(d, np.maximum(s - self.hi, self.lo - s), ends)

class Limb:
    """Cylinder-like coordinates along a bone: s along it, u to the side, w to the back."""
    def __init__(self, a, b, back): self.a, self.b = V(*a), V(*b); self.d = norm(self.b - self.a); self.len = float(np.linalg.norm(self.b - self.a)); self.w = norm(V(*back) - self.d * np.dot(back, self.d)); self.u = np.cross(self.d, self.w).astype(np.float32)
    def __call__(self, p): q = p - self.a; return q @ self.d, q @ self.u, q @ self.w
    def at(self, s, u=0, w=0): return self.a + self.d * s + self.u * u + self.w * w

def _h(i, j, k, s):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff).astype(np.float32) / 32767.5 - 1
def noise(p, f=1., seed=0):
    f = np.asarray(f, np.float32); q = p * f + 100.; i = np.floor(q).astype(np.int64); t = q - i; t = (t * t * (3 - 2 * t)).astype(np.float32); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o + _h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c, seed) * (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2])
    return o
def fbm(p, f, seed=0, n=3): return sum(noise(p, np.asarray(f) * 2 ** i, seed + i) * .5 ** i for i in range(n)) / (2 - .5 ** (n - 1))
def ridge(x): return 1 - 2 * np.sqrt(np.sin(x * .5) ** 2 + .02)          # rounded ridges, sharper valleys: reads as cloth

def grad(f, p, e=.001):
    k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], np.float32); g = sum(k[i] * f(p + k[i] * e)[:, None] for i in range(4)) / (4 * e); return g
