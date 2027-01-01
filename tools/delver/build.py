"""Builds the player's model: assets/delver.bin and its baked textures.

    python3 -m venv .venv && .venv/bin/pip install numpy scipy scikit-image pillow xatlas fast-simplification
    .venv/bin/python tools/delver/build.py          (about a minute; then run node tools/precache.mjs)

Sculpt in body.py. Nothing here runs in the game: it only loads the results."""
import json, struct, sys, time
from multiprocessing import Pool
from pathlib import Path
import numpy as np, xatlas, fast_simplification
from PIL import Image
from scipy import ndimage as ndi
from skimage.measure import marching_cubes
from sdf import *
import body as B

OUT = Path(__file__).resolve().parents[2] / 'assets'; SIZE, SS = 1024, 2
BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'scab', 'sword', 'hair1', 'hair2', 'hair3', 'lamp']
I = {n: i for i, n in enumerate(BONES)}
COVER = ('jacket', 'cuirass', 'boots', 'scarf', 'bracer', 'cap', 'head', 'trousers', 'gloveL', 'gloveR', 'scabbard', 'fittings', 'hilt', 'grip')   # Only these may trim what they hide: loose kit swings away.
HARD = ('pauldron', 'knee', 'greave', 'vambrace', 'bracer', 'belt', 'strap', 'pouches')   # Plates keep their edges even where they dip under cloth.
zero = lambda p: np.zeros(len(p), np.float32); lh = lambda f: (lambda p: f(p * V(-1, 1, 1)))
lhm = lambda f: (lambda p, n, ao, cv: f(p * V(-1, 1, 1), n, ao, cv)); leather = B.leather_mat(B.HIDE, B.HIDE_D)
def plain(c, r, m=0.): return lambda p, n, ao, cv: (B.col(V(*c), np.ones(len(p))), np.full(len(p), r), np.full(len(p), m))

# name: surface, fine, material, grid size, triangles, rigid bone or None, texture density, skin, cloth, glow
L = {
    'head': (B.head, B.head_fine, B.head_mat, .0026, 5200, None, 1.75, 1, 0, 0), 'cap': (B.cap, zero, plain(B.HAIR * .6, .95), .0035, 900, 'head', .6, 0, 0, 0), 'eyes': (B.eyes, zero, B.eyes_mat, .002, 360, 'head', 2.4, 0, 0, 0),
    'jacket': (B.jacket, B.jacket_fine, B.cloth_mat(B.TEAL, B.TEAL_D), .0052, 7600, None, 1., 0, 1, 0), 'cuirass': (B.cuirass, B.cuirass_fine, B.cuirass_mat, .0042, 5200, 'soft', 1.2, 0, 0, 0),
    'pauldron': (B.pauldron, B.pauldron_fine, B.steel_mat(B.STEEL, B.pauldron_trim), .0030, 4400, 'plate', 1.15, 0, 0, 0), 'scarf': (B.scarf, B.scarf_fine, B.cloth_mat(B.OCHRE, B.OCHRE * .55, 0), .0034, 3600, None, 1.1, 0, 1, 0),
    'trousers': (B.trousers, B.trousers_fine, B.cloth_mat(B.WOOL, B.WOOL * .6), .0052, 4200, None, .9, 0, 1, 0), 'boots': (B.boots, B.boots_fine, B.boots_mat, .0040, 6000, None, .9, 0, 0, 0), 'straps': (B.straps, zero, leather, .0030, 1500, None, .7, 0, 0, 0),
    'buckles': (B.buckles, zero, B.steel_mat(B.BRASS), .0016, 700, None, .9, 0, 0, 0), 'knee': (B.knee, lambda p: fbm(p, 60, 9) * .0007, B.steel_mat(), .0026, 2000, None, .9, 0, 0, 0), 'greave': (B.greave, lambda p: fbm(p, 190, 9, 2) * .0004, leather, .0036, 1500, None, .9, 0, 0, 0),
    'bracer': (B.bracer, B.bracer_fine, leather, .0032, 2200, None, 1., 0, 0, 0), 'vambrace': (B.vambrace, lambda p: fbm(p, 60, 9) * .0008, B.steel_mat(), .0030, 1500, None, 1., 0, 0, 0), 'belt': (B.belt, B.belt_fine, leather, .0036, 2200, 'pelvis', 1., 0, 0, 0),
    'strap': (B.strap, lambda p: fbm(p, 190, 9, 2) * .0004, leather, .0036, 1300, 'soft', 1., 0, 0, 0), 'pouches': (B.pouches, lambda p: fbm(p, 190, 9, 2) * .0004 + fbm(p, 50, 3) * .0008, leather, .0028, 2400, 'pelvis', 1., 0, 0, 0),
    'metalwork': (B.metalwork, zero, B.steel_mat(B.BRASS), .0017, 1000, 'pelvis', 1., 0, 0, 0), 'lantern': (B.lantern, zero, B.steel_mat(B.STEEL * .55), .0019, 2400, 'lamp', .9, 0, 0, 0), 'flame': (B.flame, zero, plain((1., .50, .14), .3), .004, 200, 'lamp', .4, 0, 0, 1),
    'handR': (B.hand, zero, B.skin_mat, .0020, 2400, 'handR', .9, 1, 0, 0), 'gloveR': (B.glove, lambda p: fbm(p, 200, 9, 2) * .0004, B.leather_mat(B.HIDE * .8, B.HIDE_D), .0022, 2200, 'handR', .9, 0, 0, 0),
    'handL': (lh(B.hand), zero, lhm(B.skin_mat), .0020, 2400, 'handL', .9, 1, 0, 0), 'gloveL': (lh(B.glove), lambda p: fbm(p, 200, 9, 2) * .0004, B.leather_mat(B.HIDE * .8, B.HIDE_D), .0022, 2200, 'handL', .9, 0, 0, 0),
    'scabbard': (B.scabbard, B.scab_fine, leather, .0036, 1100, 'scab', 1.1, 0, 0, 0), 'fittings': (B.fittings, B.fit_fine, B.steel_mat(B.BRASS), .0026, 900, 'scab', 1.2, 0, 0, 0),
    'blade': (B.blade, zero, B.sword_rune_mat, .0022, 900, 'sword', .8, 0, 0, 2), 'hilt': (B.hilt, lambda p: fbm(p, 70, 9) * .0006, B.steel_mat(B.BRASS), .0024, 1500, 'sword', 1.2, 0, 0, 0), 'grip': (B.grip, lambda p: fbm(p, 200, 9, 2) * .0003, B.leather_mat(B.HIDE_D * 1.6, B.HIDE_D), .0024, 700, 'sword', 1.1, 0, 0, 0),
}
LOCAL = {'handR': ('handR', 'gloveR'), 'handL': ('handL', 'gloveL'), 'scab': ('scabbard', 'fittings'), 'sword': ('blade', 'hilt', 'grip')}; SPACE = {n: s for s, ns in LOCAL.items() for n in ns}
BOX = {'body': ((-.62, -.02, -.30), (.62, 1.90, .30)), 'handR': ((-.10, -.13, -.13), (.11, .09, .18)), 'handL': ((-.11, -.13, -.13), (.10, .09, .18)), 'scab': ((-.09, -.03, -.06), (.09, .92, .06)), 'sword': ((-.17, -.16, -.05), (.17, 1.04, .05))}
mates = lambda n: [k for k in L if SPACE.get(k, 'body') == SPACE.get(n, 'body')]

def grid(lo, hi, h): n = np.ceil((np.array(hi) - lo) / h).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]; return np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3).astype(np.float32), n
def chunks(f, p, k=400000): return np.concatenate([f(p[i:i + k]) for i in range(0, len(p), k)]) if len(p) else np.zeros(0, np.float32)

def shape(name):
    f, _, _, h, tris, *_ = L[name]; tris = int(tris * (.72 if tris > 1000 else 1)); lo, hi = BOX[SPACE.get(name, 'body')]; c = .016 if name not in SPACE else .008; p, n = grid(lo, hi, c); d = chunks(f, p); near = p[np.abs(d) < c * 1.8]; lo, hi = near.min(0) - c, near.max(0) + c
    m = h * 4; p, n = grid(lo, hi, m); d = chunks(f, p).reshape(n); fine, k = grid(lo, lo + (n - 1) * m, h); guess = ndi.zoom(d, k / n, order=1, grid_mode=False).ravel(); near = np.abs(guess) < m * 1.5 + .004; vol = guess.astype(np.float32); vol[near] = chunks(f, fine[near]); vol = vol.reshape(k)
    v, t, _, _ = marching_cubes(vol, 0, spacing=(h,) * 3); v = (v + lo).astype(np.float32); t = t[:, ::-1]
    # Skin never seen: whatever lies well inside another layer.
    hide = np.zeros(len(v), bool); others = [o for o in mates(name) if o != name and o in COVER]
    for o in others: hide |= L[o][0](v) < -(.030 if name in HARD else .006 if name == 'head' else .0045)
    t = t[~hide[t].all(1)]; used = np.unique(t); re = np.full(len(v), -1); re[used] = np.arange(len(used)); v, t = v[used], re[t]
    if len(t) > tris: v, t = fast_simplification.simplify(v, t.astype(np.int32), target_count=tris, agg=3)
    v = v.astype(np.float32)
    for _ in range(2): g = grad(f, v, .0015); d = f(v); l = length(g) + 1e-6; v = v - np.clip(d / l, -.003, .003)[:, None] * g / l[:, None]
    a, b, c_ = (v[t[:, i]] for i in range(3)); flip = ((np.cross(b - a, c_ - a) * grad(f, (a + b + c_) / 3, .002)).sum(1) < 0).mean(); t = t[:, ::-1] if flip > .5 else t
    return name, v, t.astype(np.uint32), length(np.cross(b - a, c_ - a)).sum() / 2

# --- skin weights ----------------------------------------------------------------
def weights(name, p):
    W = np.zeros((len(p), len(BONES)), np.float32); rigid = L[name][5]
    if rigid in I: W[:, I[rigid]] = 1; return W
    x, y, z = p.T; m = mirror(p); up = [1 - sstep(1.00, 1.16, y), 1 - sstep(1.14, 1.32, y), 1 - sstep(1.50, 1.60, y) * (1 - sstep(.075, .115, m[:, 0])), 1 - sstep(1.60, 1.68, y)]
    T = [up[0], (1 - up[0]) * up[1], (1 - up[0]) * (1 - up[1]) * up[2], (1 - up[2]) * up[3], (1 - up[2]) * (1 - up[3])]
    s, u, w = B.ARM1(m); s2, *_ = B.ARM2(m); r = np.minimum(cone(m, B.SHO, B.ELB, 0, 0), cone(m, B.ELB, B.WRI + B.fa * .1, 0, 0)); arm = sstep(-.055, .085, s) * (1 - sstep(.075, .125, r)) * sstep(.10, .17, m[:, 0] + .10 * sstep(.0, .12, s))
    if rigid == 'soft': arm = arm * .30
    if rigid == 'plate': arm = sstep(-.055, .085, s) * .9 + .05   # Bends with the sleeve below, so cloth never pokes through.
    fo = sstep(-.050, .050, s2) * (arm > 0); ls, lu, lw = B.LEG1(m); leg = sstep(-.045, .125, ls) * (1 - sstep(.0, .05, y - 1.0)); sh = sstep(-.065, .065, B.LEG2(m)[0]); ft = sstep(-.075, .010, B.LEG2(m)[0] - B.SH) * (y < .2); ft = np.maximum(ft, sstep(.10, .07, y))
    if name == 'greave': sh = np.ones(len(p))
    if name == 'knee': sh = np.full(len(p), .5); leg = np.ones(len(p)); ft = zero(p); arm = zero(p)
    if name in ('bracer', 'vambrace'): arm = np.ones(len(p)); fo = np.ones(len(p))
    right = sstep(-.030, .030, x); body = 1 - np.maximum(arm, leg)
    for i, b in enumerate(('pelvis', 'spine', 'chest', 'neck', 'head')): W[:, I[b]] = T[i] * body
    for q, k in (('R', right), ('L', 1 - right)): W[:, I['upperArm' + q]] = arm * (1 - fo) * k; W[:, I['foreArm' + q]] = arm * fo * k; W[:, I['thigh' + q]] = leg * (1 - sh) * k; W[:, I['shin' + q]] = leg * sh * (1 - ft) * k; W[:, I['foot' + q]] = leg * sh * ft * k
    return W
def top4(W): k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w = w / w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return k.astype(np.uint8), q.astype(np.uint8)

# --- baking ------------------------------------------------------------------------
def raster(uv, t, n):
    tid = np.full((n, n), -1, np.int32); bar = np.zeros((n, n, 3), np.float32); px = uv * n - .5
    for i, (a, b, c) in enumerate(px[t]):
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)) - 1, 0).astype(int); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)) + 2, n).astype(int); det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); v = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / det; w = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det; ok = (v >= -.02) & (w >= -.02) & (v + w <= 1.02); tid[y0:y1, x0:x1][ok] = i; bar[y0:y1, x0:x1][ok] = np.stack([1 - v - w, v, w], -1)[ok]
    return tid, bar
def field(space):
    lo, hi = BOX[space]; h = .011 if space == 'body' else .004; p, n = grid(np.array(lo) - .05, np.array(hi) + .05, h); return p, n, np.array(lo) - .05, h
def union_part(a): space, name = a; p, *_ = field(space); return space, chunks(L[name][0], p)
def occlusion(p, n, F):
    vol, lo, h = F; rng = np.random.default_rng(4); D = rng.normal(size=(18, 3)).astype(np.float32); D /= length(D)[:, None]; total = np.zeros(len(p), np.float32); wt = np.zeros(len(p), np.float32)
    for d in D:
        c = n @ d; e = np.where(c[:, None] < 0, -d, d); c = np.abs(c); open_ = np.ones(len(p), np.float32)
        for t in (.008, .020, .045, .09): q = ((p + n * .003 + e * t - lo) / h).T; s = ndi.map_coordinates(vol, q, order=1, mode='nearest'); open_ = np.minimum(open_, sat(s / (t * .55) + .12))
        total += open_ * (c + .25); wt += c + .25
    return total / wt
def bake(a):
    name, p, F = a; f, fine, mat, *_ = L[name]; full = lambda q: f(q) - fine(q)
    for _ in range(3): g = grad(full, p, .0009); l = length(g) + 1e-6; p = p - np.clip(full(p) / l, -.004, .004)[:, None] * g / l[:, None]
    n = grad(full, p, .00075); n /= length(n)[:, None] + 1e-6; soft = grad(f, p, .003); soft /= length(soft)[:, None] + 1e-6; e = .0045; cv = (sum(f(p + d * e) for d in np.concatenate([np.eye(3), -np.eye(3)]).astype(np.float32)) - 6 * f(p)) / (e * e); ao = occlusion(p, soft, F); cav = sat(1 + (full(p + soft * .0016) - .0016) * 260); ao = ao * mix(.62, 1, cav)
    c, r, m = mat(p, n, ao, np.nan_to_num(cv)); return name, n, c, r, m, ao

# --- hair -----------------------------------------------------------------------------
def hair():
    rng = np.random.default_rng(12); V_, N_, T_, U_, W_, F_ = [], [], [], [], [], []; H = B.HEAD; C = B.SKULL; G = V(0, .004, .128)
    def tube(path, width, thick, normal, wfun, sides=6):
        k = len(path); tan = np.gradient(path, axis=0); tan /= length(tan)[:, None] + 1e-9; nrm_ = normal - tan * (normal * tan).sum(1)[:, None]; nrm_ /= length(nrm_)[:, None] + 1e-9; side = np.cross(tan, nrm_); base = sum(len(v) for v in V_); run = np.concatenate([[0], np.cumsum(length(np.diff(path, axis=0)))]); ofs = rng.random()
        for i in range(k):
            a = np.arange(sides) / sides * 2 * np.pi; ca, sa = np.cos(a)[:, None], np.sin(a)[:, None]; V_.append(path[i] + side[i] * ca * width[i] + nrm_[i] * sa * thick[i]); m = side[i] * ca * thick[i] + nrm_[i] * sa * width[i]; N_.append(m / (length(m)[:, None] + 1e-9)); T_.append(np.repeat(tan[i][None], sides, 0)); U_.append(np.stack([ofs + np.minimum(np.arange(sides), sides - np.arange(sides)) / sides * 2, np.full(sides, run[i] * 9)], 1)); W_.append(np.repeat(wfun(i / (k - 1))[None], sides, 0))
        for i in range(k - 1):
            for j in range(sides): a, b = base + i * sides + j, base + i * sides + (j + 1) % sides; F_.extend([(a, b, a + sides), (b, b + sides, a + sides)])
    def surf(d, off):
        r = np.full(len(d), .2, np.float32)
        for _ in range(24): r -= (B.skull(C + d * r[:, None]) - off)
        return C + d * r[:, None]
    head = np.zeros(len(BONES), np.float32); head[I['head']] = 1; ga = norm(G - C); n = 0
    while n < 150:
        d = norm(rng.normal(size=3)); q = surf(d[None], .006)[0]
        if B.hairline((q + H)[None])[0] < .003 or d @ ga > .93: continue
        t = np.linspace(0, 1, 9); ang = np.arccos(np.clip(d @ ga, -1, 1)); D = (np.sin((1 - t) * ang)[:, None] * d + np.sin(t * ang)[:, None] * ga) / np.sin(ang); D /= length(D)[:, None]; lift = .0065 + rng.random() * .0060 * np.sin(t * np.pi * .9) + .004 * t; P = surf(D.astype(np.float32), lift.astype(np.float32)) + H
        P = P + np.cross(D, ga) * (.004 * np.sin(t * 5 + rng.random() * 6) * (1 - t))[:, None]; w = (.0074 + rng.random() * .0060) * (1 - .45 * t) * np.minimum(1, .25 + t * 5); tube(P, w, w * .42, D, lambda k: head); n += 1
    chain_ = np.array([G + H, (0, 1.672, .150), (0, 1.600, .158), (0, 1.520, .150)]); pts = lambda t: np.stack([np.interp(t, [0, .33, .66, 1], chain_[:, i]) for i in range(3)], 1)
    def tailw(t): w = np.zeros(len(BONES), np.float32); k = np.clip(t * 3, 0, 2.999); a = [('head', 0.), ('hair1', .45), ('hair2', 1.45), ('hair3', 2.5)]; c = np.array([max(0, 1 - abs(k - s) / 1.0) for _, s in a]) + 1e-5; c /= c.sum(); [w.__setitem__(I[b], c[i]) for i, (b, _) in enumerate(a)]; return w
    for i in range(30):
        t = np.linspace(0, 1, 9); a = i * 2.4; r = np.sqrt((i + .5) / 30); end = .78 + rng.random() * .22; c = ndi.gaussian_filter1d(pts(t * end), .8, axis=0, mode='nearest'); sp = r * (.010 + .020 * np.sin(np.minimum(t * 1.25, 1) * np.pi * .8)) * (1 - .35 * t); o = np.stack([np.cos(a + t * .9) * sp, np.zeros(9), np.sin(a + t * .9) * sp * .8], 1); nn = np.stack([np.cos(a + t * .9), np.zeros(9), np.sin(a + t * .9)], 1); w = (.0066 + rng.random() * .003) * np.minimum(1, (1.02 - t) * 2.2) + .0003; tube((c + o).astype(np.float32), w, w * .5, nn, lambda k, e=end: tailw(k * e))
    for q in (-1, 1): # Loose strands at the temples and nape.
        for i in range(4, 6): s = V(q * (.030 + .02 * (i - 4)), -.045, .088); d = norm(s - C); p0 = surf(d[None], .006)[0] + H; L_ = .060 + rng.random() * .05; t = np.linspace(0, 1, 9); P = p0 + np.outer(t, V(q * .010, -L_, .004 if i < 4 else .018)) + np.outer(np.sin(t * 3 + i), V(q * .006, 0, -.005)) + np.outer(t * (1 - t) * 4, d * .010); w = .0026 * (1.03 - t); tube(P.astype(np.float32), w, w * .6, np.repeat(d[None], 9, 0), lambda k: head, 4)
    return [np.concatenate(a).astype(np.float32) for a in (V_, N_, T_, U_, W_)] + [np.array(F_, np.uint32)]

def main():
    t0 = time.time(); say = lambda *a: print(f'{time.time() - t0:5.1f}s', *a, flush=True); OUT.mkdir(exist_ok=True); order = sorted(L, key=lambda n: -L[n][4])
    with Pool(4) as pool:
        S = {n: (v, t, a) for n, v, t, a in pool.imap_unordered(shape, order)}; say('shapes', {n: len(S[n][1]) for n in L})
        fields = {s: None for s in BOX}
        for s, d in pool.imap_unordered(union_part, [(SPACE.get(n, 'body'), n) for n in L if n != 'flame']): fields[s] = d if fields[s] is None else np.minimum(fields[s], d)
        F = {s: (fields[s].reshape(field(s)[1]), field(s)[2].astype(np.float32), field(s)[3]) for s in BOX}; say('fields')
        atlas = xatlas.Atlas(); names = list(L)
        for n in names: atlas.add_mesh(S[n][0] * L[n][6], S[n][1])
        po = xatlas.PackOptions(); po.resolution = SIZE; po.padding = 3; po.bilinear = True; po.create_image = False; co = xatlas.ChartOptions(); co.max_iterations = 3; co.max_cost = 4.5; co.normal_deviation_weight = 1.2; atlas.generate(co, po); say('atlas', atlas.width, atlas.height, f'{atlas.utilization:.2f}', atlas.chart_count)
        P, Nn, UV, K, Wt, Fl, T, Lid = [], [], [], [], [], [], [], []; base = 0; side = max(atlas.width, atlas.height)
        for i, n in enumerate(names):
            vm, t, uv = atlas[i]; v = S[n][0][vm]; g = grad(L[n][0], v, .002); g /= length(g)[:, None] + 1e-6; k, w = top4(weights(n, v)); P.append(v); Nn.append(g); UV.append(uv * np.array([atlas.width, atlas.height]) / side); K.append(k); Wt.append(w); glow = L[n][9]; Fl.append(np.tile(np.array([255 * L[n][7], 255 * L[n][8], 255 * (glow == 1), 255 * (glow == 2)], np.uint8), (len(v), 1))); T.append(t + base); Lid.append(np.full(len(t), i)); base += len(v)
        P, Nn, UV, K, Wt, Fl, T, Lid = (np.concatenate(a) for a in (P, Nn, UV, K, Wt, Fl, T, Lid)); R = SIZE * SS; tid, bar = raster(UV, T, R); say('raster', f'{(tid >= 0).mean():.2f}')
        on = tid >= 0; pos = (P[T[tid[on]]] * bar[on][:, :, None]).sum(1).astype(np.float32); which = Lid[tid[on]]; jobs = []
        for i, n in enumerate(names):
            k = np.nonzero(which == i)[0]
            for part in np.array_split(k, max(1, len(k) // 60000)): jobs.append((part, (n, pos[part], F[SPACE.get(n, 'body')])))
        N = np.zeros((len(pos), 3), np.float32); C = np.zeros_like(N); M = np.zeros_like(N)
        for (part, _), (n, nn, c, r, m, ao) in zip(jobs, pool.imap(bake, [j[1] for j in jobs])): N[part] = nn; C[part] = c; M[part] = np.stack([ao, r, m], 1)
    say('baked', len(pos))
    def image(vals, srgb=False, unit=False):
        im = np.zeros((R, R, 3), np.float32); im[on] = vals; ix = ndi.distance_transform_edt(~on, return_distances=False, return_indices=True); im = im[ix[0], ix[1]]; im = im.reshape(SIZE, SS, SIZE, SS, 3).mean((1, 3))
        if unit: im = im / (length(im.reshape(-1, 3)).reshape(SIZE, SIZE, 1) + 1e-6) * .5 + .5
        if srgb: im = np.where(im < .0031308, im * 12.92, 1.055 * np.maximum(im, 1e-6) ** (1 / 2.4) - .055)
        return Image.fromarray((sat(im) * 255 + .5).astype(np.uint8))
    image(C, srgb=True).save(OUT / 'delver-colour.webp', quality=90, method=6); image(N, unit=True).save(OUT / 'delver-normal.webp', quality=94, method=6); image(M).save(OUT / 'delver-surface.webp', quality=88, method=6)
    hv, hn, ht, hu, hw, hf = hair(); hk, hw = top4(hw); i8 = lambda a: np.concatenate([np.round(a * 127), np.zeros((len(a), 1))], 1).astype(np.int8)
    i16 = lambda a: np.concatenate([np.round(a * 16000), np.zeros((len(a), 1))], 1).astype('<i2')   # millimetre / 16
    parts = {'position': i16(P), 'normal': i8(Nn), 'uv': np.round(UV * 65535).astype('<u2'), 'bones': K, 'weights': Wt, 'kind': Fl, 'index': T.ravel().astype('<u4' if len(P) > 65535 else '<u2'), 'hairPosition': i16(hv), 'hairNormal': i8(hn), 'hairTangent': i8(ht), 'hairUv': hu.astype('<f4'), 'hairBones': hk, 'hairWeights': hw, 'hairIndex': hf.ravel().astype('<u2')}
    blob = b''; meta = {}
    for k, a in parts.items(): blob += b'\0' * (-len(blob) % 4); meta[k] = [len(blob), a.size, a.dtype.str[1:]]; blob += a.tobytes()
    head = json.dumps({'bones': BONES, 'joints': np.round(np.concatenate(B.JOINTS), 5).tolist(), 'hair': [[0, 1.716, .083], [0, 1.672, .150], [0, 1.600, .158], [0, 1.520, .150]], 'hook': np.round(B.LAN + V(0, .090, 0) - B.PELVIS, 4).tolist(), 'parts': meta}).encode(); head += b' ' * (-len(head) % 4)
    (OUT / 'delver.bin').write_bytes(struct.pack('<I', len(head)) + head + blob); say('done', len(P), 'vertices', len(T), 'triangles, hair', len(hf), {f.name: f.stat().st_size // 1024 for f in OUT.iterdir()})
if __name__ == '__main__': main()
