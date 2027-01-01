"""The Delver, sculpted in layers in a relaxed bind pose. x right, y up, -z ahead.

Each layer is (surface, fine detail, material). `surface` shapes the mesh;
`fine` is carved only into the baked normal map; `material` paints it."""
import numpy as np
from sdf import *

# --- bind pose: the same 15 joints the game animates --------------------------
UP, FO, TH, SH = .29, .31, .44, .45
NECK, HEAD, PELVIS = V(0, 1.52, 0), V(0, 1.712, -.045), V(0, 1.02, 0)
ua, fa = norm(V(.60, -.79, .06)), norm(V(.40, -.80, -.44))
SHO = V(.21, 1.47, 0); ELB = SHO + ua * UP; WRI = ELB + fa * FO; HIP = V(.10, .98, 0); KNE = HIP + V(0, -TH, 0); ANK = KNE + V(0, -SH, 0)
flip = lambda v: v * V(-1, 1, 1)
JOINTS = [PELVIS, NECK, HEAD, flip(SHO), flip(ELB), flip(WRI), SHO, ELB, WRI, flip(HIP), flip(KNE), flip(ANK), HIP, KNE, ANK]
elbow_back = ELB - (SHO + WRI) / 2
ARM1, ARM2 = Limb(SHO, ELB, elbow_back), Limb(ELB, WRI, elbow_back); LEG1, LEG2 = Limb(HIP, KNE, V(0, 0, 1)), Limb(KNE, ANK, V(0, 0, 1))

# --- colours (linear) ------------------------------------------------------------
TEAL, TEAL_D = V(.050, .088, .104), V(.026, .046, .056); HIDE, HIDE_D = V(.105, .052, .026), V(.045, .022, .012); STEEL, BRASS = V(.50, .51, .53), V(.62, .39, .15)
OCHRE, WOOL, SKIN = V(.52, .115, .022), V(.060, .050, .042), V(.46, .262, .172); BLACK = V(.008, .008, .009)
col = lambda c, k: np.broadcast_to(c, (len(k), 3)) * k[:, None]
blend = lambda a, b, t: a + (b - a) * t[:, None]

# --- torso profiles -----------------------------------------------------------------
TORSO = Loft([(.90, .168, .122, .004), (1.0, .166, .120, .004), (1.08, .150, .110, .0), (1.14, .144, .107, -.002), (1.24, .160, .116, .0), (1.34, .180, .126, .004), (1.42, .182, .122, .010), (1.48, .150, .100, .012), (1.53, .088, .078, .006), (1.57, .066, .068, 0)], 2.35)
COAT = Loft([(.885, .197, .152, .012), (.93, .191, .147, .011), (.975, .181, .137, .008), (1.02, .164, .120, .003), (1.08, .150, .110, .0), (1.14, .144, .107, -.002), (1.24, .160, .116, .0), (1.34, .180, .126, .004), (1.42, .182, .122, .010), (1.48, .150, .100, .012), (1.53, .088, .078, .006), (1.57, .066, .068, 0)], 2.35)
SLEEVE1 = Loft([(-.05, .060, .066, 0), (.02, .066, .070, 0), (.10, .060, .064, .002), (.19, .053, .056, .002), (.29, .047, .050, 0), (.34, .046, .048, 0)], 2)
SLEEVE2 = Loft([(-.05, .046, .050, 0), (.0, .047, .051, 0), (.07, .049, .053, -.002), (.16, .043, .045, 0), (.26, .034, .036, 0), (.33, .031, .032, 0)], 2)
THIGH = Loft([(-.08, .084, .094, .008), (.04, .086, .096, .006), (.14, .083, .091, .0), (.28, .072, .076, -.004), (.40, .060, .063, -.004), (.50, .056, .060, 0)], 2.1)
CALF = Loft([(-.06, .056, .060, -.004), (.04, .056, .060, .004), (.13, .057, .064, .014), (.22, .050, .056, .012), (.33, .040, .044, .006), (.42, .037, .043, .004), (.46, .037, .045, .004)], 2.1)
chest_up = lambda p: sstep(1.22, 1.40, p[:, 1])

def sleeves(p, grow=0.):
    m = mirror(p); a = SLEEVE1(*ARM1(m), grow=grow); b = SLEEVE2(*ARM2(m), grow=grow); return smin(a, b, .03)
def folds_arm(p):
    m = mirror(p); s, u, w = ARM1(m); th = np.arctan2(u, w); s2, u2, w2 = ARM2(m); t2 = np.arctan2(u2, w2); warp = fbm(p, 9, 3) * 2.2
    near = np.exp(-((s - .27) / .075) ** 2); inside = sat(-np.cos(t2) * .6 + .6); a = ridge(s * 2 * np.pi / .034 + 1.5 * np.sin(th + .6) + warp) * near * (.35 + .65 * inside) * .0052
    b = ridge(s * 2 * np.pi / .062 + 2.3 * np.sin(th - .5) + warp * 1.3) * sstep(.02, .10, s) * sstep(.24, .16, s) * .0042
    c = ridge(s2 * 2 * np.pi / .038 + 1.7 * np.sin(t2 + 2) + warp) * sstep(.0, .03, s2) * sstep(.12, .05, s2) * .0045; return a + b + c
def jacket(p):
    d = smin(COAT(p[:, 1], p[:, 0], p[:, 2], ends=.006), sleeves(p), .055); th = np.arctan2(p[:, 0], p[:, 2]); warp = fbm(p, 7, 11) * 2.4
    hang = ridge(th * 13 + warp * 1.3 + p[:, 1] * 9) * sstep(1.06, .95, p[:, 1]) * .0055; pull = ridge(p[:, 1] * 2 * np.pi / .05 + 2.2 * np.cos(th * 2) + warp) * sstep(1.0, 1.05, p[:, 1]) * sstep(1.19, 1.1, p[:, 1]) * .003
    m = mirror(p); s, u, w = ARM1(m); d = d + .009 * sstep(-.10, -.05, s) * sstep(.10, .05, s) * sstep(.14, .17, m[:, 0]); d = smax(d, 1.018 - p[:, 1], .004); return d - folds_arm(p) - (hang + pull) * (1 - sstep(.19, .25, np.abs(p[:, 0])))
def weave(p): return noise(p, 420, 5) * .00022 + fbm(p, 60, 6) * .0006
def seam(d, w=.0016): return np.exp(-(d / w) ** 2)
def stitch(d, along, off=.006, step=.011): return np.exp(-((np.abs(d) - off) / .0014) ** 2) * sstep(-.1, .5, np.sin(along * 2 * np.pi / step))
def jacket_fine(p):
    m = mirror(p); s, u, w = ARM1(m); s2, u2, w2 = ARM2(m); d = np.where(s < .28, u, u2); run = np.where(s < .28, s, s2 + .29); arm = sstep(.2, .24, m[:, 0]); return weave(p) + arm * (stitch(d, run, .005) * .0007 - seam(d) * .0016) * (w < 0)
def cloth_mat(c, c2, dirt=.5):
    def f(p, n, ao, cv): g = fbm(p, 14, 21); k = (.86 + .26 * g + .10 * noise(p, 260, 9)) * mix(.62, 1.12, sat(ao * 1.1)); low = sstep(.95, .55, p[:, 1]) * dirt; a = blend(col(c, k), col(c2, k), sat(.35 + .6 * fbm(p, 5, 8))); return blend(a, col(V(.05, .038, .026), k), low * sat(.5 + fbm(p, 22, 4))), mix(.93, .80, sat(g * .5 + .5)), np.zeros(len(p))
    return f

# --- leather cuirass over the jacket ---------------------------------------------------
def cuirass_edge(p):
    m = mirror(p); arm = .112 - length((m - V(.235, 1.455, .0)) * V(1, .86, .8)); neck = .100 - length((p - V(0, 1.565, -.012)) * V(1, .82, 1)); return np.maximum(np.maximum(arm, neck), np.maximum(1.045 - p[:, 1], p[:, 1] - 1.55))
def cuirass(p):
    y = p[:, 1]; e = cuirass_edge(p); d = TORSO(y, p[:, 0], p[:, 2], grow=.0115, ends=None); lame = sat((1.205 - y) / .052); k = np.floor((1.205 - y) / .052); fr = (1.205 - y) / .052 - k; band = np.where(y < 1.205, .0022 + .0052 * fr + .0012 * k, .0)
    bust = .006 * np.exp(-(((np.abs(p[:, 0]) - .075) / .06) ** 2 + ((y - 1.37) / .07) ** 2)) * (p[:, 2] < 0); blades = .0055 * np.exp(-(((np.abs(p[:, 0]) - .082) / .045) ** 2 + ((y - 1.385) / .065) ** 2)) * (p[:, 2] > 0)
    spine = .0055 * np.exp(-(p[:, 0] / .02) ** 2) * (p[:, 2] > 0) * sstep(1.2, 1.26, y); rim = .0042 * np.exp(-((e + .006) / .0048) ** 2); return smax(d - band - bust - blades + spine - rim, e, .005)
def cuirass_fine(p):
    y, x = p[:, 1], np.abs(p[:, 0]); back = p[:, 2] > 0; panel = x - (.052 + .05 * sstep(1.22, 1.45, y)); up = sstep(1.205, 1.215, y); grain = (fbm(p, 210, 31, 2) * .00038 + fbm(p, 45, 30) * .0006)
    low = (1.205 - y) / .052 % 1; rivet = np.maximum(0, .0030 - np.sqrt((((x + .012) % .046) - .023) ** 2 + ((low - .5) * .052) ** 2) * .55) * (1 - up) * 1.2; d = np.where(y > 1.21, p[:, 0], 9)
    return grain + up * (stitch(panel, y) * .0011 - seam(panel, .002) * .0034 - seam(d, .0022) * .0030 + stitch(d, y, .0065) * .0011) + rivet - stitch(cuirass_edge(p) + .017, np.arctan2(p[:, 0], y - 1.45) * .11, 0, .010) * -.0009
def leather_mat(c, c2, wear=1.):
    def f(p, n, ao, cv): g = fbm(p, 26, 41); k = (.9 + .25 * g) * mix(.45, 1.1, sat(ao * 1.15)); w = sat(cv * .012 * wear + .25 * fbm(p, 60, 44) - .05); scuff = sat(fbm(p * V(1, .35, 1), 120, 47) - .25) * .6; a = blend(col(c, k), col(c2, k), sat(.4 + .8 * g)); return blend(a, col(c * 2.3 + .02, k), sat(w * .75 + scuff * .35)), np.clip(.52 + .16 * g + .18 * scuff + .1 * (1 - ao), .3, .95), np.zeros(len(p))
    return f
def cuirass_mat(p, n, ao, cv):
    a, r, m = leather_mat(HIDE, HIDE_D)(p, n, ao, cv); y, x = p[:, 1], np.abs(p[:, 0]); low = (1.205 - y) / .052 % 1; rv = (np.sqrt((((x + .012) % .046) - .023) ** 2 + ((low - .5) * .052) ** 2) < .0046) & (y < 1.205); a[rv] = BRASS * .8; r = np.where(rv, .38, r); return a, r, rv * 1.

# --- steel shoulders --------------------------------------------------------------------------
# Three plates, each flaring over the one below, so the edges cast real steps.
PLATES = [(-.110, .046, Loft([(-.108, .010, .012, 0), (-.100, .034, .038, 0), (-.080, .058, .064, 0), (-.045, .077, .084, 0), (.0, .085, .092, 0), (.030, .086, .093, 0), (.060, .0905, .0975, 0)], 2)),
          (.020, .086, Loft([(.0, .070, .076, 0), (.04, .0765, .0830, 0), (.10, .0850, .0915, 0)], 2)), (.060, .124, Loft([(.04, .064, .070, 0), (.08, .0685, .0745, 0), (.14, .0775, .0835, 0)], 2))]
def plate_edge(s, u, w, i): return s + .012 * np.cos(np.arctan2(u, w) * 2) + .010 * np.sin(np.arctan2(u, w)) - PLATES[i][1]
def plate_side(m): return -.030 - (m - SHO) @ norm(V(.86, .50, 0))
def lame(p, i):
    m = mirror(p); s, u, w = ARM1(m); lo, hi, f = PLATES[i]; e = plate_edge(s, u, w, i); d = f(s, u, w, ends=None if i else .004); side = plate_side(m); lip = .0042 * np.exp(-((np.maximum(e, side if i == 0 else -1) + .0045) / .0040) ** 2); ridge_ = .0035 * np.exp(-(u / .010) ** 2) * (i == 0)
    inner = -(f(s - .010, u, w, grow=-.0065, ends=None) if i == 0 else f(s, u, w, grow=-.0065, ends=None) + lip); return smax(smax(smax(d - lip, np.maximum(e, lo - s), .003), inner, .002), side, .004)
def pauldron(p): return np.minimum(np.minimum(lame(p, 0), lame(p, 1)), lame(p, 2))
def pauldron_trim(p):
    m = mirror(p); s, u, w = ARM1(m); e = np.stack([np.abs(np.maximum(plate_edge(s, u, w, i), plate_side(m) if i == 0 else -1) + .0055) for i in range(3)]); which = np.stack([lame(p, i) for i in range(3)]).argmin(0); return np.take_along_axis(e, which[None], 0)[0]
def pauldron_fine(p): t = pauldron_trim(p); return fbm(p, 55, 51) * .0009 - seam(t - .0095, .0013) * .0016 + np.minimum(noise(p * V(1, .2, 1), 300, 52), 0) * .0004
def steel_mat(tint=STEEL, trim=None):
    def f(p, n, ao, cv):
        g = fbm(p, 18, 61); rust = sat(.9 * fbm(p, 38, 63) + .9 * (1 - ao) - .42); k = (.82 + .2 * g) * mix(.5, 1.05, sat(ao * 1.1)); a = col(tint, k); r = np.clip(.36 + .16 * g + .12 * noise(p * V(1, .15, 1), 260, 64) - .05 * sat(cv * .01), .18, .9); m = np.ones(len(p)) * .98
        if trim is not None: t = sstep(.0075, .0055, trim(p)); a = blend(a, col(BRASS, k), t); r = mix(r, .34, t); rust = rust * (1 - t * .7)
        a = blend(a, col(V(.10, .042, .020), np.ones(len(p))), rust * .8); return a, mix(r, .85, rust), m * (1 - rust * .85)
    return f

# --- scarf ------------------------------------------------------------------------------------------
def scarf(p):
    th = np.arctan2(p[:, 0], -p[:, 2]); warp = fbm(p, 12, 71) * 1.5; d = None
    for i, (y, R, r, tilt, ph) in enumerate([(1.522, .094, .027, .026, .0), (1.553, .083, .023, .018, 1.9)]):
        yc = y - tilt * np.cos(th) + .006 * np.sin(th * 2 + ph); rr = np.sqrt((p[:, 0] / 1.06) ** 2 + (p[:, 2] + .004) ** 2); q = np.sqrt((rr - R) ** 2 + ((p[:, 1] - yc) * .86) ** 2); a = np.arctan2(p[:, 1] - yc, rr - R)
        e = q - r * (1 + .10 * np.sin(th * 3 + ph)) - .0060 * ridge(a * 4 + th * 2.2 + ph * 3 + warp); d = e if d is None else smin(d, e, .006)
    return smin(d, ell(p, (-.055, 1.512, .098), (.030, .024, .022)) - .003 * ridge(p[:, 0] * 220 + warp), .012)
scarf_fine = lambda p: noise(p, 380, 72) * .00035 + fbm(p, 80, 73) * .0007

# --- legs ---------------------------------------------------------------------------------------------
def trousers(p):
    m = mirror(p); s, u, w = LEG1(m); s2, u2, w2 = LEG2(m); d = smin(THIGH(s, u, w), CALF(s2, u2, w2, grow=.004), .03); hips = smax(TORSO(p[:, 1], p[:, 0], p[:, 2], grow=-.008), p[:, 1] - 1.06, .01); seat = smax(ell(m, (.070, .915, .050), (.080, .090, .070)), p[:, 1] - .985, .03); d = smax(smin(smin(d, hips, .05), seat, .04), TORSO(p[:, 1], p[:, 0], p[:, 2], grow=.004, ends=None) + (p[:, 1] < .995) * .0 - sstep(1.0, .95, p[:, 1]) * .09, .006)
    th = np.arctan2(u, w); warp = fbm(p, 9, 81) * 2.3; f = ridge(s * 2 * np.pi / .046 + 1.6 * np.cos(th - .4) + warp) * np.exp(-((s - .41) / .085) ** 2) * .0060 + ridge(s * 2 * np.pi / .085 + 2.4 * np.sin(th + .9) + warp) * sstep(.02, .1, s) * sstep(.36, .26, s) * .0042 + ridge(s * 2 * np.pi / .05 + 3 * th + warp) * np.exp(-((s - .02) / .05) ** 2) * sat(-np.cos(th)) * .004
    return d - f
trousers_fine = lambda p: weave(p) * 1.2 + (-seam(LEG1(mirror(p))[2], .0016) * .0016 + stitch(LEG1(mirror(p))[2], p[:, 1], .005) * .0006) * (mirror(p)[:, 0] > .12)

def foot(m): # Ankle to toe, in the foot's own space (ankle at the origin).
    q = m - ANK; d = smin(cone(q, (0, .02, .004), (0, -.030, .018), .046, .043), cone(q, (.0, -.018, -.01), (.004, -.048, -.105), .043, .037), .04); return smin(d, cone(q, (.004, -.050, -.105), (.002, -.056, -.150), .037, .029), .03), q
def boots(p):
    m = mirror(p); s, u, w = LEG2(m); d, q = foot(m); th = np.arctan2(u, w); warp = fbm(p, 11, 91) * 2; shaft = smax(CALF(s, u, w, grow=.0095, ends=None), .135 - s, .004); cr = ridge(s * 2 * np.pi / .036 + 1.1 * np.cos(th) + warp) * np.exp(-((s - .385) / .05) ** 2) * .0044 + ridge(s * 2 * np.pi / .07 + 2 * np.sin(th) + warp) * sstep(.2, .25, s) * sstep(.36, .3, s) * .0024
    cuff = smax(CALF(s, u, w, grow=.0165, ends=None), np.maximum(.120 - s, s - .172), .006); d = smin(smin(d, shaft, .03) - cr, cuff, .004)
    out = length(np.stack([q[:, 0] - .002, (q[:, 2] + .048) * .42], 1)) - .049 + .010 * sstep(-.02, .02, q[:, 2]) * sstep(.06, .0, q[:, 2]); y = q[:, 1]; sole = smax(out, np.abs(y + .078) - .009, .004); heel = smax(smax(out, np.abs(y + .083) - .0125, .004), .012 - q[:, 2], .004); return np.minimum(np.minimum(d, sole), heel)
def straps(p):
    m = mirror(p); s, u, w = LEG2(m); d = None
    for c in (.215, .300): e = smax(CALF(s, u, w, grow=.0165, ends=None), np.abs(s - c - .006 * np.sin(np.arctan2(u, w))) - .0095, .004); d = e if d is None else np.minimum(d, e)
    return d
def buckles(p):
    m = mirror(p); d = None
    for c in (.215, .300):
        r = float(CALF.f[0](c)) + .0175; q = m - LEG2.at(c, 0, 0); q = q - V(r if LEG2.u[0] > 0 else r, 0, 0); e = np.maximum(rbox(q, (0, 0, 0), (.0035, .0135, .0125), .003), -rbox(q, (0, 0, 0), (.02, .0085, .0075), .002)); d = e if d is None else np.minimum(d, e)
    return d
def boots_fine(p): m = mirror(p); s, u, w = LEG2(m); return fbm(p, 190, 92, 2) * .0004 + fbm(p, 40, 93) * .0008 + (stitch(w - .004, p[:, 1]) * .0010 - seam(w - .004, .002) * .003) * (s > .18) * (s < .42)
def boots_mat(p, n, ao, cv):
    a, r, m = leather_mat(HIDE * .72, HIDE_D * .8)(p, n, ao, cv); y = p[:, 1]; sole = sstep(.024, .020, y); mud = sstep(.13, .02, y) * sat(.55 + .9 * fbm(p, 30, 95)); a = blend(a, col(V(.060, .047, .033), .8 + .3 * fbm(p, 70, 96)), mud * .7); return blend(a, col(V(.034, .027, .020), .8 + .3 * fbm(p, 40, 97)), sole), mix(mix(r, .9, mud), .88, sole), m
def knee(p):
    m = mirror(p); c = KNE + V(0, .008, -.030); q = m - c; d = ell(m, c, (.067, .078, .056)); e = np.maximum(q[:, 2] - .016 + 2.2 * q[:, 1] ** 2, np.abs(q[:, 1]) - .060); wing = ell(m, KNE + V(.064, .006, .000), (.011, .036, .034)); d = d - .0035 * np.exp(-(q[:, 0] / .006) ** 2) - .0035 * np.exp(-((e + .0055) / .0040) ** 2) - .0025 * np.exp(-((np.abs(q[:, 1]) - .030) / .003) ** 2); return smin(smax(d, e, .004), wing, .006)
def greave(p):
    m = mirror(p); s, u, w = LEG2(m); th = np.abs(np.arctan2(u, -w)); e = np.maximum(np.maximum(.060 - s, s - .335), (th - 1.05 + .5 * sstep(.2, .34, s) * .5) * .05); return smax(CALF(s, u, w, grow=.0200, ends=None) - .004 * np.exp(-(u / .008) ** 2) - .003 * np.exp(-((e + .005) / .004) ** 2), e, .004)

# --- forearms and belt -------------------------------------------------------------------------------------------
def bracer(p):
    m = mirror(p); s, u, w = ARM2(m); e = np.maximum(.085 - s, s - .292); return smax(SLEEVE2(s, u, w, grow=.0085, ends=None) - .0035 * np.exp(-((e + .006) / .0042) ** 2), e, .004)
def vambrace(p):
    m = mirror(p); s, u, w = ARM2(m); th = np.abs(np.arctan2(u, w)); e = np.maximum(np.maximum(.105 - s, s - .262), (th - 1.0) * .042); return smax(SLEEVE2(s, u, w, grow=.0140, ends=None) - .0025 * np.exp(-((e + .004) / .0035) ** 2), e, .003)
def bracer_fine(p): m = mirror(p); s, u, w = ARM2(m); th = np.arctan2(u, -w); lace = np.maximum(0, .0035 - np.abs(np.abs(th) * .035 - .011 * np.abs(((s / .022) % 1) * 2 - 1))) * .5; return fbm(p, 200, 101, 2) * .0004 + lace * (np.abs(th) < .5)
def belt(p):
    y = p[:, 1]; d = smax(TORSO(y, p[:, 0], p[:, 2], grow=.0165, ends=None), np.abs(y - 1.026) - .0215, .004); t = y - .992 + p[:, 0] * .16; e = smax(TORSO(y, p[:, 0], p[:, 2], grow=.0150, ends=None), np.abs(t) - .0125, .004); return np.minimum(d, e)
belt_fine = lambda p: fbm(p, 190, 111, 2) * .0004 + stitch(np.abs(p[:, 1] - 1.026) - .0165, np.arctan2(p[:, 0], p[:, 2]) * .15, 0, .009) * .0009
def strap(p):
    nrm = norm(V(.80, .60, 0)); off = (p - V(0, 1.30, 0)) @ nrm; d = smax(TORSO(p[:, 1], p[:, 0], p[:, 2], grow=.0205, ends=None), np.abs(off) - .019, .004); return smax(d, np.maximum(1.03 - p[:, 1], p[:, 1] - 1.53), .006)
POUCH = [((.118, .965, .112), (.044, .046, .024), rot(0, .42, 0)), ((.175, .968, .020), (.022, .040, .036), rot(0, .08, 0)), ((-.085, .970, .128), (.034, .034, .020), rot(0, -.3, 0))]
def pouches(p):
    d = None
    for c, h, R in POUCH:
        q = (p - V(*c)) @ R; e = rbox(q, (0, 0, 0), h, .013) - .0025 * noise(q, 40, 7); flap = rbox(q, (0, h[1] * .52, .002), (h[0] + .003, h[1] * .52, h[2] + .004), .010); e = np.minimum(e, flap); e = np.minimum(e, rbox(q, (0, -.002, h[2] + .003), (.007, h[1] * .62, .0035), .002)); d = e if d is None else np.minimum(d, e)
    return d
def metalwork(p): # Buckle, pouch studs and the strap's rings.
    q = p - V(0, 1.026, -.140); d = np.maximum(rbox(q, (0, 0, 0), (.031, .0275, .0055), .005), -rbox(q, (0, 0, 0), (.020, .0165, .02), .003)); d = np.minimum(d, rbox(q, (.004, 0, -.003), (.018, .0028, .003), .002))
    for c, h, R in POUCH: k = (p - V(*c)) @ R; d = np.minimum(d, ell(k, (0, -h[1] * .30, h[2] + .0065), (.0062, .0062, .0040)))
    return d
LAN = V(-.226, .905, .035)
def lantern(p):
    q = p - LAN; r = np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2); y = q[:, 1]; cap = smax(r - .040 + sat(y - .050) * 1.15, np.abs(y - .062) - .014, .003); base = smax(r - .038, np.abs(y + .055) - .008, .003); a = np.arctan2(q[:, 0], q[:, 2]); k = np.round(a / (np.pi / 3)) * np.pi / 3; bar = np.sqrt((q[:, 0] - .034 * np.sin(k)) ** 2 + (q[:, 2] - .034 * np.cos(k)) ** 2); bar = np.maximum(bar - .0032, np.abs(y) - .056)
    ring = np.sqrt((np.sqrt(q[:, 0] ** 2 + (y - .088) ** 2) - .014) ** 2 + q[:, 2] ** 2) - .0028; hook = cone(q, (.0, .098, .0), (.045, .108, -.004), .0035, .0045); return np.minimum(np.minimum(np.minimum(cap, base), np.minimum(bar, ring)), hook)
def flame(p): q = p - LAN; return smax(np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2) - .027, np.abs(q[:, 1]) - .050, .004)

# --- head ----------------------------------------------------------------------------------------------------------------
SKULL = V(0, .026, .030)
def skull(q, g=0.): return smin(ell(q, SKULL, (.0735 + g, .0960 + g, .0930 + g)), ell(q, (0, .012, .052), (.066 + g, .074 + g, .076 + g)), .03)
def head(p):
    q = p - HEAD; m = mirror(q); d = skull(q); d = smin(d, ell(q, (0, -.045, -.012), (.0560, .066, .068)), .035); d = smin(d, cone(m, (.0535, -.046, .014), (.018, -.096, -.046), .0185, .017), .028); d = smin(d, ell(q, (0, -.095, -.054), (.021, .016, .016)), .022)
    d = smin(d, cone(m, (.010, .0235, -.0665), (.044, .0200, -.0470), .0118, .0105), .016); d = smin(d, ell(m, (.043, -.022, -.038), (.022, .017, .020)), .025); d = smax(d, -ell(m, (.0300, .004, -.0720), (.0185, .0120, .0165)), .016)
    d = smin(d, cone(q, (0, .016, -.064), (0, -.024, -.090), .0075, .0095), .014); d = smin(d, ell(m, (.0095, -.028, -.078), (.0072, .0062, .0090)), .008); d = smin(d, cone(m, (0, -.0505, -.0745), (.0235, -.0530, -.0580), .0058, .0034), .006); d = smin(d, cone(m, (0, -.0610, -.0725), (.0205, -.0580, -.0590), .0070, .0040), .007); d = smax(d, -cone(m, (0, -.0556, -.0835), (.0265, -.0556, -.0610), .0016, .0012), .004)
    lid = ell(m, (.0300, .0045, -.0560), (.0150, .0130, .0135)); gap = np.abs(m[:, 1] - .0028 - .0016 * np.cos((m[:, 0] - .032) * 80)) - .0036 * np.sqrt(sat(1 - ((m[:, 0] - .030) / .0138) ** 2)); d = smin(d, smax(lid, -np.maximum(gap, m[:, 2] + .055), .0025), .004)
    e = m - V(.0735, -.004, .030); R = rot(0, .36, -.10); k = e @ R; ear = ell(k, (.004, 0, 0), (.0085, .0315, .0190)); ear = smax(ear, -ell(k, (.0125, .002, -.001), (.0075, .0205, .0115)), .004); ear = smin(ear, ell(k, (.004, -.012, -.010), (.006, .008, .006)), .005); d = smin(d, ear, .006)
    neck = cone(p, (0, 1.49, .008), (0, 1.668, -.012), .0585, .0530); scm = cone(mirror(p), (.020, 1.515, -.045), (.055, 1.665, -.004), .011, .013); return smin(smin(d, neck, .028), scm, .016)
def head_fine(p): return noise(p, 420, 121) * .00016 + fbm(p, 90, 122) * .00035
def head_mat(p, n, ao, cv):
    q = p - HEAD; m = mirror(q); g = fbm(p, 45, 123); k = (.95 + .12 * g) * mix(.55, 1.05, sat(ao * 1.1)); a = col(SKIN, k); red = np.exp(-length((m - V(.045, -.022, -.05)) / V(.028, .022, .04)) ** 2) * .30 + np.exp(-length((q - V(0, -.026, -.09)) / V(.018, .016, .02)) ** 2) * .32 + np.exp(-length((m - V(.08, -.004, .03)) / V(.02, .034, .03)) ** 2) * .55; a = blend(a, a * V(1.12, .70, .62), sat(red))
    lip = np.exp(-(length((m - V(.004, -.0560, -.074)) / V(.0235, .0080, .020))) ** 4); a = blend(a, a * V(.74, .56, .54), lip); brow = sstep(1.15, .7, length((m - V(.030, .0245, -.066)) / V(.0225, .0046, .03))) * sat(.75 + noise(p, 500, 125) * .5); scalp = sstep(.0, .012, hairline(p)); beard = sstep(-.030, -.062, q[:, 1]) * sstep(.045, .0, q[:, 2]) * sstep(-.125, -.10, q[:, 1]) * .30 * sat(.7 + noise(p, 600, 126))
    eye = sstep(1.1, .8, length((m - V(.030, .0045, -.0640)) / V(.0175, .0095, .012))) * .45; a = blend(a, col(HAIR, np.ones(len(p))), np.maximum(np.maximum(brow * .9, scalp), beard)); a = a * (1 - eye)[:, None]; return a, np.clip(.50 + .10 * g - .12 * lip + .1 * scalp, .3, .9), np.zeros(len(p))
HAIR = V(.060, .030, .015)
def hairline(p): # Positive where hair grows.
    q = p - HEAD; z, y, x = q[:, 2], q[:, 1], np.abs(q[:, 0]); front = np.interp(z, [-.075, -.045, -.01, .012, .035, .07, .12], [.078, .066, .030, .004, .000, -.050, -.066]); return y - front + .004 * noise(p, 90, 131)
def cap(p): q = p - HEAD; return smax(skull(q, .0075) - .0012 * np.sin(q[:, 0] * 420 + 14 * fbm(p, 20, 133)), -hairline(p) + .004, .008)
def eyes(p): return ell(mirror(p - HEAD), (.0300, .0045, -.0545), (.0122, .0122, .0122))
def eyes_mat(p, n, ao, cv): q = mirror(p - HEAD) - V(.0300, .0045, -.0545); r = np.sqrt(q[:, 0] ** 2 + q[:, 1] ** 2) + (q[:, 2] > 0) * .05; a = blend(col(V(.30, .26, .23), np.ones(len(p))), col(V(.09, .11, .07), np.ones(len(p))), sstep(.0068, .0058, r)); return blend(a, col(BLACK, np.ones(len(p))), sstep(.0030, .0024, r)), np.full(len(p), .12), np.zeros(len(p))

# --- hands: in the grip's own space (right hand; the left is mirrored) ----------------------------------------------------------
FING = [[(.040, .010, .012), (.041, .013, -.030), (.037, .010, -.068), (.030, .006, -.088)], [(.041, -.014, .010), (.040, -.016, -.030), (.012, -.018, -.050), (-.022, -.018, -.040)], [(.040, -.036, .012), (.039, -.038, -.026), (.012, -.040, -.044), (-.021, -.040, -.034)], [(.037, -.057, .018), (.035, -.059, -.015), (.011, -.060, -.032), (-.016, -.060, -.024)]]
THUMB = [(.006, -.004, .060), (-.026, .010, .036), (-.037, .016, .006), (-.036, .016, -.020)]; WRIST = V(.012, -.030, .098)
def palm(p, g=0.): d = rbox(p, (.033, -.022, .034), (.0165 + g, .044 + g, .036 + g), .014); d = smin(d, cone(p, (.018, -.026, .064), (WRIST[0], WRIST[1], WRIST[2] + .02), .032 + g, .031 + g), .03); return smin(d, cone(p, THUMB[0], THUMB[1], .020 + g, .0135 + g), .02)
def hand(p):
    d = palm(p)
    for i, f in enumerate(FING): r = (.0104, .0106, .0100, .0088)[i]; d = smin(d, chain(p, f, [r * 1.12, r * 1.04, r, r * .86]), .007)
    return smin(d, chain(p, THUMB[1:], [.0135, .0120, .0100]), .008)
def glove_edge(p): d = [np.minimum((p - V(*mix(V(*f[1]), V(*f[2]), .35))) @ norm(V(*f[2]) - V(*f[1])), 1) for f in FING]; return d
def glove(p):
    d = palm(p, .0028)
    for i, f in enumerate(FING): r = (.0104, .0106, .0100, .0088)[i] + .0030; e = mix(V(*f[1]), V(*f[2]), .25); d = smin(d, chain(p, [f[0], f[1], e], [r * 1.12, r * 1.06, r * 1.03]), .006)
    d = smin(d, cone(p, THUMB[0], mix(V(*THUMB[1]), V(*THUMB[2]), .5), .0225, .0155), .008); cuff = smax(cone(p, WRIST + V(0, 0, -.012), WRIST + V(0, 0, .022), .0365, .0385), np.abs(p[:, 2] - WRIST[2] - .004) - .013, .004); kn = None
    for f in FING: kn = np.maximum(0, .0035 - length(p - V(*f[0]) - V(.011, 0, 0)) * .22) if kn is None else kn + np.maximum(0, .0035 - length(p - V(*f[0]) - V(.011, 0, 0)) * .22)
    return np.minimum(d - kn - .0016 * ridge(p[:, 2] * 330 + 2 * fbm(p, 30, 141)) * sstep(.05, .09, p[:, 2]), cuff)
def skin_mat(p, n, ao, cv): g = fbm(p, 60, 143); k = (.95 + .15 * g) * mix(.5, 1.05, sat(ao * 1.1)); return col(SKIN * V(.96, .88, .84), k), np.clip(.55 + .1 * g, .3, .9), np.zeros(len(p))

# --- sword and scabbard: along +y from the chape / the grip ---------------------------------------------------------------------------
SCAB = Loft([(.0, .012, .010, 0), (.03, .030, .016, 0), (.10, .036, .018, 0), (.50, .040, .020, 0), (.86, .043, .022, 0)], 2.6)
def scabbard(p):
    y = p[:, 1]; d = SCAB(y, p[:, 0], p[:, 2], ends=.004)
    for c, h in ((.30, .010), (.62, .012), (.67, .008)): d = np.minimum(d, smax(SCAB(y, p[:, 0], p[:, 2], grow=.004, ends=None), np.abs(y - c) - h, .003))
    return d
def scab_fine(p): y = p[:, 1]; return fbm(p, 200, 151, 2) * .0004 - seam(np.abs(p[:, 0]) - .012, .0016) * .0016 * (np.abs(((y - .46) / .30)) < .5) + (stitch(p[:, 0], y, .0) * .0008) * (p[:, 2] < 0)
def fittings(p): # Chape, throat and hangers.
    y = p[:, 1]; a = smax(SCAB(y, p[:, 0], p[:, 2], grow=.0055, ends=None), np.maximum(-y - .004, y - .115 - .035 * np.cos(p[:, 0] * 70)), .004); b = smax(SCAB(np.minimum(y, .86), p[:, 0], p[:, 2], grow=.0060, ends=None), np.maximum(.800 + .018 * np.cos(p[:, 0] * 70) - y, y - .872), .004); return np.minimum(a, b) - .0015 * np.exp(-((y - .104) / .004) ** 2)
def fit_fine(p): y, x = p[:, 1], p[:, 0]; return .0009 * np.sin(x * 260) * np.sin(y * 210) * ((y > .815) | ((y > .03) & (y < .095))) + fbm(p, 60, 153) * .0005
BLADE = Loft([(.10, .0310, .0068, 0), (.45, .0285, .0062, 0), (.78, .0240, .0054, 0), (.90, .0170, .0042, 0), (.965, .0015, .0012, 0)], 1.35)
def blade(p): y = p[:, 1]; d = BLADE(y, p[:, 0], p[:, 2], ends=.001); return smax(d, -cone(np.stack([p[:, 0], y, np.abs(p[:, 2])], 1), (0, .10, .0092), (0, .74, .0082), .0056, .0040), .002)
def hilt(p):
    q = p.copy(); x = np.abs(p[:, 0]); g = cone(np.stack([x, p[:, 1], p[:, 2]], 1), (0, .100, 0), (.100, .108 + .0, 0), .0140, .0095); tip = ell(np.stack([x, p[:, 1], p[:, 2]], 1), (.112, .114, 0), (.0155, .0140, .0125)); pom = smin(ell(p, (0, -.108, 0), (.024, .022, .019)), cone(p, (0, -.085, 0), (0, -.078, 0), .0150, .0150), .006); col_ = rbox(p, (0, .100, 0), (.024, .019, .0150), .006); return np.minimum(np.minimum(smin(g, tip, .006), pom), smin(col_, g, .006))
def grip(p): return smax(length(p[:, [0, 2]] * V(1, 1.2)) - .0158 - .0014 * np.cos(p[:, 1] * 50), np.abs(p[:, 1] - .002) - .086, .003) - .0016 * ridge(p[:, 1] * 2 * np.pi / .0135 + np.arctan2(p[:, 0], p[:, 2]))
def rune(p): return sstep(.0042, .0030, np.abs(p[:, 0])) * (p[:, 1] > .14) * (p[:, 1] < .70)
def blade_mat(p, n, ao, cv): g = fbm(p * V(1, .25, 1), 60, 161); edge = sat((np.abs(p[:, 0]) / .024 - .72) * 4); return col(STEEL * 1.1, .85 + .15 * g), np.clip(.24 + .14 * g - .08 * edge, .12, .8), np.ones(len(p))
def sword_rune_mat(p, n, ao, cv): a, r, m = blade_mat(p, n, ao, cv); t = rune(p); return blend(a, col(V(1., .46, .11), np.ones(len(p))), t), r, m * (1 - t)
