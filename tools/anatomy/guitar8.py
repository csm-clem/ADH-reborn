"""Vectorisation de la guitare électrique 8 cordes sans tête (instruments/guitar8-anatomy.svg).

    python tools/anatomy/guitar8.py            # écrit le SVG et la géométrie mesurée
    python tools/anatomy/guitar8.py --debug D  # écrit aussi les masques dans le dossier D
    python tools/anatomy/guitar8.py --photo P  # écrit aussi la photo redressée (page de validation)

Réglages : tools/anatomy/guitar8.json. Méthode : docs/ANIMATIONS.md (Vectorisation), méthode v2
de la guitare 6 : la photo sert seulement à mesurer. Vernis et bois = dégradés lisses calés sur
la photo ; accastillage = formes géométriques nettes, pièces identiques de même taille.
Particularités : frettes en éventail (chaque frette = une droite oblique mesurée), sillet = frette
zéro, chevalet à huit mécaniques individuelles, tête réduite à un bloc de serrage.
"""

import json, math, os, sys
from pathlib import Path
import numpy as np
import cv2
from scipy.ndimage import (
    binary_fill_holes,
    distance_transform_edt,
    gaussian_filter,
    map_coordinates,
)
import lib

HERE = Path(__file__).resolve().parent
ROOT = Path(os.environ.get('DFT_ROOT', HERE.parents[1]))
CFG = json.loads(HERE.joinpath('guitar8.json').read_text())
DEBUG = Path(sys.argv[sys.argv.index('--debug') + 1]) if '--debug' in sys.argv else None
OUT = (
    Path(sys.argv[sys.argv.index('--out') + 1])
    if '--out' in sys.argv
    else ROOT / f'instruments/{CFG["id"]}-anatomy.svg'
)
S = CFG['scale']


def dbg(name, img):
    if DEBUG:
        DEBUG.mkdir(parents=True, exist_ok=True)
        a = np.clip(img.astype(np.float32) * (255 if img.max() <= 1 else 1), 0, 255).astype(
            np.uint8
        )
        cv2.imwrite(
            str(DEBUG / f'{name}.png'), cv2.cvtColor(a, cv2.COLOR_RGB2BGR) if a.ndim == 3 else a
        )


def disk(r):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def morph(m, op, r):
    return cv2.morphologyEx(m.astype(np.uint8), op, disk(r)).astype(bool)


def largest(m, min_area=10):
    b = lib.blobs(m, min_area)
    return max(b, key=lambda t: t[1][4])[0] if b else np.zeros_like(m, bool)


def runs(row, x0=0, min_len=1):
    """Plages vraies d'une ligne booléenne : [(début, fin)] (fin incluse)."""
    d = np.diff(np.r_[0, row.astype(np.int8), 0])
    s, e = np.nonzero(d == 1)[0], np.nonzero(d == -1)[0] - 1
    return [(a + x0, b + x0) for a, b in zip(s, e) if b - a + 1 >= min_len]


def robust_line(u, v, tol=1.5, deg=1, it=4):
    """Ajustement polynomial v(u) qui écarte les points à plus de tol."""
    u, v = np.asarray(u, float), np.asarray(v, float)
    for _ in range(it):
        p = np.polyfit(u, v, deg)
        ok = np.abs(np.polyval(p, u) - v) < tol
        if ok.all() or ok.sum() < deg + 3:
            break
        u, v = u[ok], v[ok]
    return p, float(np.abs(np.polyval(p, u) - v).max())


# ---------------------------------------------------------------- 1. photo redressée
rgb, alpha = lib.load_photo(ROOT / CFG['photo'])
nm = CFG['neck_measure']
(at, bt), (ab, bb) = lib.edge_lines(alpha, *nm['x'], *nm['y'])
angle = math.degrees((math.atan(at) + math.atan(ab)) / 2)
cx = (nm['x'][0] + nm['x'][1]) / 2
rgb, alpha = lib.rotate(
    rgb, alpha, angle, (cx, float(np.polyval([(at + ab) / 2, (bt + bb) / 2], cx)))
)
(at, bt), (ab, bb) = lib.edge_lines(alpha, *nm['x'], *nm['y'])
top = lambda x: at * x + bt
bot = lambda x: ab * x + bb
H, W = alpha.shape
YY, XX = np.mgrid[0:H, 0:W]
sil = alpha > 0.5
flat = lib.flatten(rgb, alpha)
L = lib.luminance(flat)
V, MN = flat.max(2), flat.min(2)
CH = V - MN  # chroma : faible sur le noir, le chrome et le blanc
if '--photo' in sys.argv:
    from PIL import Image

    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA').save(
        sys.argv[sys.argv.index('--photo') + 1], quality=90
    )
print(
    f"redressement {angle:+.3f}°, manche haut {at:.5f}x+{bt:.2f}, bas {ab:.5f}x+{bb:.2f} (le manche s'affine vers la tête)"
)

# ---------------------------------------------------------------- 2. manche : frettes en éventail, sillet, cordes
fc = CFG['frets']
strip_in = (YY > top(XX) + 3) & (YY < bot(XX) - 3) & (XX > fc['x'][0]) & (XX < fc['x'][1])
dk = cv2.morphologyEx(
    ((L < fc['dark']) & strip_in).astype(np.uint8),
    cv2.MORPH_CLOSE,
    cv2.getStructuringElement(cv2.MORPH_RECT, (1, 15)),
)
frets = []  # chaque frette : droite x = p[0] * y + p[1]
for m, st in lib.blobs(dk, 200):
    if st[3] < fc['min_height']:
        continue
    ys, xs = np.nonzero(m)
    p, err = robust_line(ys, xs, 2.0)
    frets.append(p)
frets.sort(key=lambda p: -np.polyval(p, 560))  # frette 1 (côté tête) en premier
assert len(frets) == fc['count'], len(frets)


def on_edges(p):
    """Abscisses d'une droite x = p0 y + p1 sur les bords haut et bas du manche."""
    xt = (p[0] * bt + p[1]) / (1 - p[0] * at)
    xb = (p[0] * bb + p[1]) / (1 - p[0] * ab)
    return xt, xb


fret_x = [on_edges(p) for p in frets]
# Contrôle : écart à la loi 2^(-n/12) sur chaque bord (frettes en éventail = deux diapasons).
for k, name in ((0, 'haut'), (1, 'bas')):
    xs_ = np.array([f[k] for f in fret_x])
    n = np.arange(1, len(xs_) + 1)
    A_ = np.c_[np.ones(len(n)), 2.0 ** (-n / 12)]
    c_, *_ = np.linalg.lstsq(A_, xs_, rcond=None)
    print(
        f'frettes, bord {name} : diapason {2 * (c_[1]):.0f} px, écart max à la loi {np.abs(A_ @ c_ - xs_).max():.2f} px'
    )

# Sillet = frette zéro : première plage sombre après la frette 1 ; puis la barre guide-cordes.
Hp = lib.highpass(L)
sc = CFG['strings']
rng = lambda spans: np.concatenate([np.arange(a, b, 1.0) for a, b in spans])
strings_m = [
    lib.fit_string(
        Hp,
        sc['xa'],
        sc['xb'],
        sc['ya'][i],
        sc['yb'][i],
        rng(sc['bright']),
        np.array([]),
        span=(2, 3),
    )
    for i in range(sc['count'])
]
near_string = lambda y, x: min(abs(a * x + b - y) for a, b in strings_m) < 4
zs = CFG['zero_fret_search']
z_pts, bl_pts, br_pts = [], [], []
for y in range(int(top(2500)) + 4, int(bot(2500)) - 3):
    x1 = np.polyval(frets[0], y)
    if near_string(y, x1 + 100):
        continue
    x0 = int(x1 + zs[0])
    rr = runs(np.median(L[y - 1 : y + 2, x0 : int(x1 + zs[1])], 0) < 70, x0)
    if len(rr) >= 2:
        z_pts.append((y, (rr[0][0] + rr[0][1]) / 2))
        bl_pts.append((y, rr[1][0] - 0.5))
        # bord droit de la barre : fin de la plage sombre qui commence à rr[1]
        br_pts.append((y, rr[1][1] + 0.5))
zp, zerr = robust_line(*np.array(z_pts).T, 1.5)
# Barre guide-cordes parallèle à la frette zéro (retour de Clément) : seul son décalage est mesuré.
_bl = np.array(bl_pts)
blp = np.array([zp[0], float(np.median(_bl[:, 1] - zp[0] * _bl[:, 0]))])
bar_w = float(np.median([b - a for (_, a), (_, b) in zip(bl_pts, br_pts) if 8 < b - a < 22]))
print(
    f'sillet (frette zéro) {on_edges(zp)[0]:.1f}→{on_edges(zp)[1]:.1f}, barre {on_edges(blp)[0]:.1f}→{on_edges(blp)[1]:.1f} largeur {bar_w:.1f}'
)
nut_x = on_edges(zp)

# Bout de touche côté corps : passage rouge → érable (rapport bleu/rouge), courbe de degré 2.
br_ratio = cv2.GaussianBlur(flat[..., 2] / np.maximum(flat[..., 0], 1), (0, 0), 0.7)
fe0, thr = CFG['fb_end_search']
pts = []
for y in range(int(top(fe0 + 40)) + 3, int(bot(fe0 + 40)) - 2):
    r = br_ratio[y, fe0 : int(np.polyval(frets[-1], y)) - 7]
    i = len(r) - 1
    while i > 0 and r[i] >= thr:
        i -= 1
    if 3 < i < len(r) - 2 and r[max(0, i - 4) : i + 1].max() < thr:
        pts.append((y, fe0 + i + (thr - r[i]) / (r[i + 1] - r[i])))
fbe, fbe_err = robust_line(*np.array(pts).T, 1.5, deg=2)
fb_end_x = lambda y: np.polyval(fbe, y)
print(
    f'bout de touche : {fb_end_x(top(870)):.1f}→{fb_end_x(bot(900)):.1f} (écart max {fbe_err:.2f})'
)

# Cordes : écartement constant aux deux bouts (droites recalées sur les mesures).
xr0, xr1 = sc['ref_x']
ii = np.arange(sc['count'])
y0_ = np.polyval(np.polyfit(ii, [a * xr0 + b for a, b in strings_m], 1), ii)
y1_ = np.polyval(np.polyfit(ii, [a * xr1 + b for a, b in strings_m], 1), ii)
print(
    "cordes : écart à l'écartement régulier",
    [round(float(a * xr0 + b - y), 2) for (a, b), y in zip(strings_m, y0_)],
    [round(float(a * xr1 + b - y), 2) for (a, b), y in zip(strings_m, y1_)],
)
string_lines = [((q - p) / (xr1 - xr0), p - (q - p) / (xr1 - xr0) * xr0) for p, q in zip(y0_, y1_)]


# Centrage sur le manche (retour de Clément sur la basse 6) : même marge au-dessus de la corde 1
# et au-dessous de la corde 8, au sillet comme au bout de la touche.
def recenter(lines, xs_):
    off = [
        (top(x) + bot(x)) / 2
        - (lines[0][0] * x + lines[0][1] + lines[-1][0] * x + lines[-1][1]) / 2
        for x in xs_
    ]
    da = (off[1] - off[0]) / (xs_[1] - xs_[0])
    db = off[0] - da * xs_[0]
    print('cordes recentrées : décalage', [round(o, 2) for o in off], 'px (bout de touche, sillet)')
    return [(a + da, b + db) for a, b in lines]


string_lines = recenter(string_lines, (885.0, 2520.0))

# Cordes effacées de la photo (inpainting) avant de relever le reste.
smask = np.zeros((H, W), np.uint8)
for a, b in strings_m:
    cv2.line(
        smask,
        (0, int(round(b * 16))),
        (W * 16, int(round((a * W + b) * 16))),
        255,
        4,
        cv2.LINE_AA,
        shift=4,
    )
smask = (smask > 0) & sil
clean = cv2.inpaint(
    np.clip(flat, 0, 255).astype(np.uint8), smask.astype(np.uint8), 4, cv2.INPAINT_TELEA
).astype(np.float32)
Lc = lib.luminance(clean)
MNc = clean.min(2)

# Masques du manche.
strip = (YY >= top(XX) - 0.5) & (YY <= bot(XX) + 0.5)
nut_line = lambda y: np.polyval(zp, y)
fretboard = strip & (XX >= fb_end_x(YY)) & (XX <= nut_line(YY))

# Repères de touche : petits ronds blancs.
ic = CFG['inlays']
wm = morph(
    fretboard
    & (MN > ic['min_light'])
    & (XX > fb_end_x(YY) + 4)
    & (YY > top(XX) + 6)
    & (YY < bot(XX) - 6)
    & ~morph(smask, cv2.MORPH_DILATE, 1),
    cv2.MORPH_OPEN,
    1,
)  # sans les cordes
inlays = []
for m, st in lib.blobs(wm, ic['area'][0]):
    x0, y0, w_, h_, a_ = st
    if a_ > ic['area'][1] or abs(w_ - h_) > 4:
        continue
    ys, xs = np.nonzero(m)
    xc, yc = float(xs.mean()), float(ys.mean())
    k = next(
        (n for n, p in enumerate(frets, 1) if np.polyval(p, yc) < xc), len(frets) + 1
    )  # case k : entre frette k-1 et k
    inlays.append([xc, yc, k])
inlays.sort()
# rayon commun : diamètre à mi-luminance mesuré en croix sur chaque repère
rad = []
for xc, yc, k in inlays:
    for d_ in ((1, 0), (0, 1)):
        u = np.arange(-9, 9.25, 0.25)
        pr = map_coordinates(Lc, [yc + u * d_[1], xc + u * d_[0]], order=1)
        half = (pr.max() + np.median(np.r_[pr[:8], pr[-8:]])) / 2
        idx = np.nonzero(pr > half)[0]
        rad.append((idx.max() - idx.min() + 1) * 0.25 / 2)
INLAY_R = float(np.median(rad))
print(
    'repères',
    len(inlays),
    'rayon',
    round(INLAY_R, 2),
    [(round(x), round(y), k) for x, y, k in inlays],
)

# ---------------------------------------------------------------- 3. accastillage du corps
# Mécaniques du chevalet : bout droit du boîtier de chaque mécanique (plages sombres).
tc = CFG['tuners']
tR = []
for i, (a, b) in enumerate(strings_m):
    ends = []
    for dy in (-13, -12, -11, 11, 12, 13):
        y = int(round(a * 250 + b + dy))
        rr = runs(V[y, tc['search_x'][0] : tc['search_x'][1]] < 80, tc['search_x'][0], 4)
        rr = [r_ for r_ in rr if r_[1] < tc['search_x'][1] - 12]
        if rr:
            ends.append(rr[-1][1] + 0.5)
    tR.append(float(np.median(ends)))
tp, terr = robust_line(ii, tR, 3.0)
# Molettes : leur sortie dépend de l'accord, chacune est mesurée (bout gauche, moitié haute, la
# moitié basse est éclairée).
KNOB_L = []
for i, (a, b) in enumerate(strings_m):
    y = a * 250 + b
    KNOB_L.append(
        float(
            np.median(
                [np.nonzero(V[int(y + dy), 80:300] < 90)[0].min() + 80 for dy in range(-11, -4)]
            )
        )
    )
print('molettes, bout gauche', KNOB_L)
TUNER_R = list(np.polyval(tp, ii))
print(
    'mécaniques : bout droit',
    [round(v, 1) for v in tR],
    'pas',
    round(tp[0], 2),
    'écart max',
    round(terr, 2),
)

# Micros : capot noir mat (chroma faible), rectangle incliné.
pkc = CFG['pickups']
pk = []
dpk = ((CH < 45) & (V < 150)).astype(np.uint8)
for x0, x1 in pkc['zones']:
    m = np.zeros_like(dpk)
    m[pkc['y'][0] : pkc['y'][1], x0:x1] = dpk[pkc['y'][0] : pkc['y'][1], x0:x1]
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 13)))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    mm = largest(m.astype(bool), 1000)
    cs, _ = cv2.findContours(mm.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    (pcx, pcy), (pw, ph), pa = cv2.minAreaRect(max(cs, key=len))
    if pw > ph:
        pw, ph, pa = ph, pw, pa - 90
    pk.append([pcx, pcy, pw, ph, pa])
PK_W = float(np.mean([p[2] for p in pk]))
PK_L = float(np.mean([p[3] for p in pk]))
print(
    'micros',
    [(round(p[0], 1), round(p[1], 1), round(p[4], 2)) for p in pk],
    'taille commune',
    round(PK_W, 1),
    '×',
    round(PK_L, 1),
)

# Boutons : cercle ajusté sur le contour du noir (face et flanc).
kn = []
dkn = ((CH < 60) & (V < 130)).astype(np.uint8)
for x, y in CFG['knobs']['at']:
    win = cv2.morphologyEx(
        dkn[y - 45 : y + 45, x - 45 : x + 45], cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)
    )
    cs, _ = cv2.findContours(win, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    (ex, ey), (ea, eb), _ = cv2.fitEllipse(max(cs, key=cv2.contourArea))
    kn.append([ex + x - 45, ey + y - 45, (ea + eb) / 4])
KNOB_R = float(np.median([k[2] for k in kn]))
print('boutons', [(round(k[0], 1), round(k[1], 1)) for k in kn], 'rayon commun', round(KNOB_R, 1))


def refine_dark(x, y, r=7, it=3):
    for _ in range(it):
        xi, yi = int(round(x)), int(round(y))
        win = V[yi - r : yi + r + 1, xi - r : xi + r + 1]
        yy, xx = np.mgrid[-r : r + 1, -r : r + 1]
        wgt = np.clip(
            np.median(V[yi - 2 * r : yi + 2 * r, xi - 2 * r : xi + 2 * r]) - win - 20, 0, None
        ) * (np.hypot(xx, yy) <= r)
        if wgt.sum() < 1:
            break
        x, y = xi + (xx * wgt).sum() / wgt.sum(), yi + (yy * wgt).sum() / wgt.sum()
    return float(x), float(y)


sw = CFG['switch']
sw_screws = [refine_dark(x, y) for x, y in sw['screws']]
print('sélecteur, vis', [(round(x, 1), round(y, 1)) for x, y in sw_screws])

# Tête (bloc de serrage) : vis chromées, bloc noir.
hc = CFG['head']
zx0, zx1, zy0, zy1 = hc['screw_zone']
zone = (XX >= zx0) & (XX <= zx1) & (YY >= zy0) & (YY <= zy1)
bright = zone & sil & (MN > 140) & (CH < 45) & (alpha > 0.98)
bright = morph(bright, cv2.MORPH_CLOSE, 1)
hscrews = []
for m, st in lib.blobs(bright, 80):
    if st[4] > 400 or min(st[2], st[3]) < 12 or abs(st[2] - st[3]) > 5:
        continue
    ys, xs = np.nonzero(m)
    hscrews.append([float(xs.mean()), float(ys.mean())])
hscrews.sort(key=lambda p: p[1])
assert len(hscrews) == sc['count'], hscrews
# les vis serrent chacune sa corde : y recalé sur la corde, x alterné (deux rangées décalées)
for i, (a, b) in enumerate(string_lines):
    hscrews[i][1] = a * hscrews[i][0] + b
print('vis de tête', [(round(x, 1), round(y, 1)) for x, y in hscrews])
blk = (
    (V < 75) & sil & (XX > np.polyval(blp, YY) + bar_w + 3) & (XX < zx1 + 20)
)  # après la barre guide-cordes (sinon le bloc la mange)
blk = binary_fill_holes(largest(morph(blk, cv2.MORPH_CLOSE, 4), 500))
blk = morph(blk, cv2.MORPH_OPEN, 2)
# Bloc de serrage dessiné en forme nette : bords gauche et droit = droites ajustées (les encoches
# du bord droit, où sortent les cordes, sont écartées puis redessinées une par corde).
by_ = np.nonzero(blk.any(1))[0]
rows = [(y, np.nonzero(blk[y])[0]) for y in range(by_.min() + 3, by_.max() - 2)]
_ly = np.array([y for y, r in rows], float)
_lx = np.array([r.min() for y, r in rows], float)
blp_l = np.array(
    [zp[0], max(float(np.median(_lx - zp[0] * _ly)), blp[1] + bar_w + 5)]
)  # bord gauche parallèle à la frette zéro, jour visible après la barre
blp_r, _ = robust_line([y for y, r in rows], [r.max() for y, r in rows], 2.0)
BLK_Y = (float(by_.min()), float(by_.max()))
print(
    'bloc de serrage : y',
    BLK_Y,
    'gauche',
    np.round(np.polyval(blp_l, BLK_Y), 1),
    'droite',
    np.round(np.polyval(blp_r, BLK_Y), 1),
)

# ---------------------------------------------------------------- 4. masques du corps et de la tête
head = sil & (XX > nut_line(YY) - 0.5) & (XX > 2300)


# Jonction corps/manche : premier x où la bande au-dessus et au-dessous du manche est vide.
def junction(side):
    for x in range(int(fb_end_x(560)) + 20, int(nut_x[0])):
        y = int(top(x) - 3) if side == 'up' else int(bot(x) + 3)
        if alpha[y, x] < 0.5:
            return x
    return int(nut_x[0])


x_join = min(junction('up'), junction('down'))
body = sil & ~(strip & (XX > x_join)) & (XX < 2300)
# Bord du corps sous les mécaniques : relevé dans les interstices entre elles, puis courbe lisse.
tyc_m = [a * 250 + b for a, b in strings_m]
y_lo, y_hi = int(tyc_m[0] - 24), int(tyc_m[-1] + 15)
lx = np.array(
    [np.nonzero(alpha[y, 60:330] > 0.5)[0].min() + 60 for y in range(y_lo, y_hi + 1)], float
)
pitch = int(round((tyc_m[-1] - tyc_m[0]) / (len(tyc_m) - 1)))
ey, ex = [], []
for y in range(y_lo, y_hi + 1 - pitch // 2, pitch // 2):  # enveloppe droite : les interstices
    j = int(np.argmax(lx[y - y_lo : y - y_lo + pitch])) + y - y_lo
    if (j + y_lo) not in ey:
        ey.append(j + y_lo)
        ex.append(lx[j])
pe_, _ = robust_line(ey, ex, 4.0, deg=2)
print('bord sous les mécaniques', [(round(y), round(x)) for x, y in zip(ex, ey)])
ya_, yb_ = y_lo, y_hi
band = (YY >= ya_) & (YY <= yb_) & (XX < 330)
body = (body & ~band) | (band & (XX >= np.polyval(pe_, YY)))
body = morph(body, cv2.MORPH_OPEN, 7) & body
body = largest(body, 1000)
print('jonction corps/manche', x_join)

emask = np.zeros((H, W), np.uint8)
for e in CFG['erase']:
    cv2.fillPoly(emask, [np.array(e['poly'], np.int32)], 255)
emask = emask.astype(bool) & sil

bcf = CFG['body']
Qb = lib.outline(body, bcf['smooth'])
for z in CFG['strap_zones'].values():
    Qb = lib.bridge(Qb, z)
Qb = lib.resample(lib.gsmooth(Qb, 3, 1.0, True), 1.0, True)[0]
bodyS = lib.poly_mask(Qb, (H, W)) > 0.5

# accastillage posé sur le vernis : exclu des mesures de couleur
hwq = np.zeros((H, W), np.uint8)
for p in pk:
    box = cv2.boxPoints(((p[0], p[1]), (PK_W + 10, PK_L + 10), p[4]))
    cv2.fillPoly(hwq, [np.round(box).astype(np.int32)], 1)
for x, y, r in kn:
    cv2.circle(hwq, (int(x), int(y)), int(KNOB_R + 9), 1, -1)
for i, (a, b) in enumerate(strings_m):
    cv2.rectangle(
        hwq,
        (int(TUNER_R[i] - tc['length'] - 4), int(a * 250 + b - 24)),
        (int(TUNER_R[i] + 6), int(a * 250 + b + 24)),
        1,
        -1,
    )
x0p, y0p, x1p, y1p = tc['plate']
cv2.rectangle(hwq, (x0p - 4, y0p - 4), (x1p + 4, y1p), 1, -1)
cv2.rectangle(
    hwq,
    (int(sw['slot'][0][0] - 30), int(sw['screws'][1][1] - 20)),
    (int(sw['screws'][1][0] + 16), int(sw['screws'][0][1] + 16)),
    1,
    -1,
)
hwq = hwq.astype(bool) | emask

if DEBUG:
    ov = clean.copy()
    for m_, c_ in (
        (bodyS, (255, 0, 0)),
        (fretboard, (0, 0, 255)),
        (head, (255, 0, 255)),
        (hwq, (0, 200, 0)),
        (blk, (255, 255, 0)),
    ):
        ov[m_] = ov[m_] * 0.55 + np.array(c_) * 0.45
    dbg('masks', ov)

# ---------------------------------------------------------------- 5. matières
w = lambda v: round(float(v) * S, 2)
f2 = lambda v, nd=2: (
    (f'{v:.{nd}f}'.rstrip('0').rstrip('.') or '0').replace('-0', '0') if abs(v) >= 10**-nd else '0'
)

# Vernis : couleur fonction de la distance au bord (adoucie), calée sur la photo ; reflets et
# assombrissement du bord arrondi = écart à ce modèle, déroulé le long du bord et lissé.
D = distance_transform_edt(bodyS)
F = gaussian_filter(D, 25)
keep_out = morph(hwq, cv2.MORPH_DILATE, 4) | strip
fit_ok = (
    bodyS & ~morph(keep_out, cv2.MORPH_DILATE, 6) & (D > 8) & (CH > 60)
)  # le liseré du bord est tracé à part
qc, med = lib.tone_curve(F, clean, fit_ok, q=0.6)
model = np.stack([np.interp(F, qc, med[:, k]) for k in range(3)], -1)
rr = lib.rim_residual(
    clean, model, Qb, D, bodyS & ~keep_out & (D > 7), R=bcf['rim'], sig_s=bcf['rim_smooth']
)
cd = np.r_[0, np.cumsum(np.linalg.norm(np.diff(med, axis=0), axis=1))]
tl = np.interp(np.linspace(0, cd[-1], bcf['levels'] + 1)[1:-1], cd, qc)
col = lambda v: lib.hexcol(np.array([np.interp(v, qc, med[:, k]) for k in range(3)]))
Fx = lib.extend(F, bodyS)
sun = [
    (
        lib.field_fit(Fx, t, 2.0, 0.35, S, 1),
        col((t + (tl[i + 1] if i + 1 < len(tl) else qc[-1])) / 2),
    )
    for i, t in enumerate(tl)
]
rim = lib.overlay_levels(
    model,
    np.clip(model + rr, 0, 255),
    lib.extend(lib.luminance(rr), bodyS),
    bodyS,
    [-5, -11, -18, -26, -36],
    0.35,
    1.2,
    0.35,
    S,
    1,
    10,
)
# Liseré du bord arrondi : couleur mesurée sur les 2–6 premiers pixels du bord.
EDGE_W = 5.0
em_ = bodyS & ~keep_out & (D > 2) & (D <= 6)
edge_col = lib.hexcol(np.median(clean[em_], 0))
print('liseré', edge_col)
print('vernis', len(sun), 'paliers,', len(rim), 'reflets')

# Figure du bois (érable ondé) : veines vectorielles presque verticales, irrégulières, très
# légères ; tracées dans un repère tourné de 90° (les lentilles de lib suivent l'axe x).
ys_b, xs_b = np.nonzero(bodyS)


def flame_figure(seed, x0, x1, y0, y1):
    """Figure d'érable ondé, en deux échelles comme sur la photo : (1) larges bandes claires et
    sombres, douces (le « moiré » qui change avec la lumière) ; (2) fines lignes nettes, sombres et
    claires, serrées le long des bandes. Toutes ondulent ensemble (champ d'ondulation commun) et
    sont coupées en tronçons de longueur variable : aucun motif régulier. Coordonnées monde."""
    import random

    rnd = random.Random(seed)
    wig = lambda x, y: (
        2.4 * math.sin(y / 46 + x * 0.021)
        + 0.5 * math.sin(y / 19 + x * 0.05 + 1.3)
        + 0.2 * math.sin(y / 9 + x * 0.11)
        + 0.012 * (y - y0)
    )

    def lens_v(x, ya, L_, th, nseg=9):
        n = max(6, int(L_ / nseg))
        ys = np.linspace(ya, ya + L_, n)
        t = np.linspace(0, 1, n)
        h = th / 2 * np.sin(np.pi * t) ** 0.6
        xc = np.array([x + wig(x, yv) for yv in ys])
        P = np.r_[np.c_[xc - h, ys], np.c_[xc + h, ys][::-1]]
        return 'M' + ' '.join(f'{px:.1f} {py:.1f}' for px, py in P) + 'Z'

    broad, fine = {}, {}
    x, k = x0, 0
    while x < x1:  # larges bandes
        light = k % 2 == 0
        pitch = rnd.uniform(4.5, 9)
        ya = y0 + rnd.uniform(-60, 40)
        while ya < y1:
            L_ = rnd.uniform(60, 220)
            key = (
                (rnd.choice(('#ffb444', '#ffcf6e')), rnd.choice(('.22', '.3', '.38')))
                if light
                else ('#8a0a14', rnd.choice(('.16', '.24', '.32')))
            )
            broad.setdefault(key, []).append(lens_v(x, ya, L_, pitch * rnd.uniform(0.6, 0.95), 12))
            ya += L_ + rnd.uniform(5, 50)
        x += pitch
        k += 1
    x = x0
    while x < x1:  # fines lignes
        dark = rnd.random() < 0.62
        ya = y0 + rnd.uniform(-60, 40)
        while ya < y1:
            L_ = rnd.uniform(25, 140)
            key = (
                ('#5e0510', rnd.choice(('.22', '.32', '.45')))
                if dark
                else ('#ffe3a0', rnd.choice(('.25', '.38')))
            )
            fine.setdefault(key, []).append(lens_v(x, ya, L_, rnd.uniform(0.35, 0.9), 8))
            ya += L_ + rnd.uniform(8, 70)
        x += rnd.uniform(1.4, 3.2)
    out = lambda layers: ''.join(
        f'<path d="{"".join(ds)}" fill="{c}" fill-opacity="{o}"/>' for (c, o), ds in layers.items()
    )
    return out(broad), out(fine)


ys_b, xs_b = np.nonzero(bodyS)


def vfill(a, hole, valid=None):
    """Remplit les trous colonne par colonne avec la valeur valide la plus proche au-dessus et
    au-dessous, pondérées par la distance (les veines sont verticales)."""
    Hh = hole.shape[0]
    valid = ~hole if valid is None else valid & ~hole
    idx = np.arange(Hh)[:, None] * np.ones(hole.shape[1], int)[None, :]
    up = np.maximum.accumulate(np.where(valid, idx, -1), axis=0)
    dn = np.flip(np.minimum.accumulate(np.flip(np.where(valid, idx, Hh), 0), axis=0), 0)
    cols = np.arange(hole.shape[1])[None, :] * np.ones((Hh, 1), int)
    ok_u, ok_d = up >= 0, dn < Hh
    au = a[np.clip(up, 0, Hh - 1), cols]
    ad = a[np.clip(dn, 0, Hh - 1), cols]
    wu = np.where(ok_u, 1.0 / (idx - up + 1), 0)
    wd = np.where(ok_d, 1.0 / (dn - idx + 1), 0)
    f = (au * wu[..., None] + ad * wd[..., None]) / np.maximum(wu + wd, 1e-9)[..., None]
    out = a.copy()
    out[hole] = f[hole]
    return out


def flowfill(a, hole, valid, sig=30.0, kmax=260, omask=None):
    """Remplit les trous en suivant le fil du bois : orientation des veines estimée autour (tenseur de
    structure lissé, calculé sur les seules zones valides), puis, pour chaque point du trou, miroir
    de la figure le long de ce fil depuis le bord du dessus et depuis le bord du dessous, mêlés selon
    la distance. Les veines gardent leur pente et leur courbure, sans étirement ni couture."""
    L_ = lib.luminance(a)
    gy, gx = np.gradient(gaussian_filter(L_, 1.5))
    vm = (valid if omask is None else omask).astype(
        float
    )  # orientation mesurée loin du bord (reflets obliques)
    nz = gaussian_filter(vm, sig) + 1e-6
    Jxx = gaussian_filter(gx * gx * vm, sig) / nz
    Jyy = gaussian_filter(gy * gy * vm, sig) / nz
    Jxy = gaussian_filter(gx * gy * vm, sig) / nz
    th = 0.5 * np.arctan2(2 * Jxy, Jxx - Jyy)  # direction du gradient dominant
    tx, ty = -np.sin(th), np.cos(th)  # le fil lui est perpendiculaire
    flip = ty > 0
    tx, ty = np.where(flip, -tx, tx), np.where(flip, -ty, ty)  # orienté vers le haut
    phi = np.clip(
        np.arctan2(tx, -ty), -np.radians(22), np.radians(22)
    )  # le fil reste proche de la verticale
    coh = np.sqrt((Jxx - Jyy) ** 2 + 4 * Jxy**2) / (Jxx + Jyy + 1e-6)  # netteté de l'orientation
    phi *= np.clip(coh / 0.3, 0, 1)  # orientation floue : verticale
    tx, ty = np.sin(phi), -np.cos(phi)
    ys, xs = np.nonzero(hole)
    Tx, Ty = tx[ys, xs], ty[ys, xs]
    Hh, Ww = hole.shape

    def first_valid(sign):
        d = np.full(len(ys), -1.0)
        for k in range(1, kmax):
            px = np.clip(np.rint(xs + sign * k * Tx).astype(int), 0, Ww - 1)
            py = np.clip(np.rint(ys + sign * k * Ty).astype(int), 0, Hh - 1)
            hit = (d < 0) & valid[py, px]
            d[hit] = k
            if (d >= 0).all():
                break
        return d

    du, dd = (
        first_valid(1),
        first_valid(-1),
    )  # distances au bord valide, vers le haut et vers le bas
    out = a.copy()
    acc = np.zeros((len(ys), a.shape[2]))
    wsum = np.zeros(len(ys))
    for d_, sign, d_other in ((du, 1, dd), (dd, -1, du)):
        ok_ = d_ >= 0
        sx = xs + sign * 2 * d_ * Tx  # miroir le long du fil
        sy = ys + sign * 2 * d_ * Ty
        ix = np.clip(np.rint(sx).astype(int), 0, Ww - 1)
        iy = np.clip(np.rint(sy).astype(int), 0, Hh - 1)
        ok_ &= valid[iy, ix]
        wgt = np.where(ok_, np.where(d_other >= 0, d_other / np.maximum(d_ + d_other, 1), 1.0), 0.0)
        vals = np.stack(
            [
                map_coordinates(a[..., c], [sy, sx], order=1, mode='nearest')
                for c in range(a.shape[2])
            ],
            -1,
        )
        acc += vals * wgt[:, None]
        wsum += wgt
    fb_ = vfill(a, hole, valid)[ys, xs]  # repli si aucun miroir possible
    res_ = np.where(wsum[:, None] > 1e-6, acc / np.maximum(wsum, 1e-6)[:, None], fb_)
    out[ys, xs] = res_
    return out


def figure(
    region,
    base,
    Dm,
    keep,
    levels,
    sig1=(1.6, 0.8),
    sig2=7.0,
    gain=1.0,
    patch=None,
    vivid=0.0,
    fill_keep=False,
):
    """Figure du bois relevée sur la photo : écart photo − vernis lisse, passe-bande (ni le bruit de
    compression, ni le dégradé ; flou plus fort dans le sens des veines), nul au bord et autour de
    l'accastillage, puis tracée en courbes lissées : calques translucides clairs et sombres."""
    ok = region & ~morph(keep, cv2.MORPH_DILATE, 2) & (Dm > 3)
    res = np.stack([lib.extend(clean[..., k] - base[..., k], ok) for k in range(3)], -1)
    res = np.where(
        morph(smask, cv2.MORPH_DILATE, 2)[..., None], gaussian_filter(res, (4.0, 0, 0)), res
    )  # traînées des cordes effacées
    bp = np.stack(
        [gaussian_filter(res[..., k], sig1) - gaussian_filter(res[..., k], sig2) for k in range(3)],
        -1,
    )
    fade = np.clip((Dm - 12) / 18, 0, 1) * np.clip(
        distance_transform_edt(~morph(keep, cv2.MORPH_DILATE, 1)) / 4, 0, 1
    )
    if patch is not None:  # zone effacée (logo) : figure reprise de la bande voisine, à gauche
        pm, sh = patch
        ys_, xs_ = np.nonzero(pm)
        bp[ys_, xs_] = bp[ys_, np.clip(xs_ - sh, 0, W - 1)]
    if (
        fill_keep
    ):  # sous l'accastillage : veines prolongées verticalement (dans leur sens), sans trou autour
        hole = (
            morph(keep, cv2.MORPH_DILATE, 9) | morph(emask, cv2.MORPH_DILATE, 8)
        ) & region  # ombres portées et logo effacé compris
        hs = np.zeros(hole.shape, np.uint8)  # sélecteur : son ombre portée descend sous la fente
        cv2.rectangle(
            hs,
            (int(sw['slot'][0][0] - 40), int(sw['screws'][1][1] - 25)),
            (int(sw['screws'][1][0] + 25), int(sw['screws'][0][1] + 60)),
            1,
            -1,
        )
        hole |= hs.astype(bool) & region
        for kx, ky, _ in kn:  # ombre portée des boutons, large et douce sur la photo
            hk = np.zeros(hole.shape, np.uint8)
            cv2.circle(hk, (int(kx), int(ky - KNOB_R * 0.35)), int(KNOB_R * 1.9), 1, -1)
            hole |= hk.astype(bool) & region
        bp = flowfill(
            bp, hole, region & (Dm > 14) & ~hole, omask=region & (Dm > 34) & ~hole
        )  # sources : vraie figure, loin du bord
        fade = np.clip(
            (distance_transform_edt(region | strip) - 12) / 18, 0, 1
        )  # la touche n'est pas un bord : la figure va jusque sous elle
    bp *= (fade * gain)[..., None]
    v = lib.luminance(bp)
    tgt = base + bp
    if vivid:  # « en beauté » : clairs du flammé tirés vers l'or, creux vers le cramoisi
        lt = (np.clip(v / 28, 0, 1) * np.clip((lib.luminance(base) - 100) / 40, 0.25, 1))[
            ..., None
        ]  # surtout dans l'or du centre
        dk = np.clip(-v / 28, 0, 1)[..., None]
        tgt = (
            tgt
            + lt * (np.array([255.0, 206, 72]) - tgt) * vivid
            + dk * (np.array([150.0, 8, 28]) - tgt) * vivid * 0.6
        )
    return lib.overlay_levels(
        base, np.clip(tgt, 0, 255), v, region, levels, 0.5, 1.0, FIG_TOL, S, 1, FIG_MIN
    )


FIG_GAIN = float(os.environ.get('FIG_GAIN', 2.1))
FIG_TOL = float(os.environ.get('FIG_TOL', 1.6))
FIG_MIN = float(os.environ.get('FIG_MIN', 80))
b_fig = figure(
    bodyS,
    np.clip(model + rr, 0, 255),
    D,
    morph(hwq & ~emask, cv2.MORPH_DILATE, 4),
    [int(v) for v in os.environ.get('FIG_LV', '10,22,-10,-22').split(',')],
    gain=FIG_GAIN,
    sig1=tuple(float(v) for v in os.environ.get('FIG_S1', '3.5,0.9').split(',')),
    sig2=tuple(float(v) for v in os.environ.get('FIG_S2', '14,6').split(',')),
    fill_keep=True,
    vivid=float(os.environ.get('FIG_VIVID', 0.45)),
)
flame_fine = ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in b_fig)
flame_broad = ''
print('figure du corps', len(flame_fine) // 1024, 'Ko')

# Bois clair de la touche et de la tête : dégradés lisses mesurés au milieu des cases (aucune
# ombre ni tache recopiée de la photo), veinage et « yeux » d'érable vectoriels discrets.
fb_cover = np.zeros((H, W), np.uint8)
for p in frets:
    for y in range(int(top(800)) - 2, int(bot(800)) + 3):
        x = np.polyval(p, y)
        fb_cover[y, int(x) - 5 : int(x) + 6] = 1
for x, y, k in inlays:
    cv2.circle(fb_cover, (int(round(x)), int(round(y))), int(INLAY_R + 4), 1, -1)
fb_cover = fb_cover.astype(bool) | morph(smask, cv2.MORPH_DILATE, 2)
fb_ok = fretboard & ~fb_cover & ~morph(~strip, cv2.MORPH_DILATE, 3) & (XX > fb_end_x(YY) + 5)
fb_ramp = lib.color_ramp(clean, fb_ok, fretboard, axis=(1, 0), deg=2)
# Érable torréfié « œil d'oiseau » (photo) : bandes longues plus marquées que sur la guitare 6,
# fibres fines plus nombreuses, taches brunes serrées (birdseye ci-dessous).
MAPLE = [
    ('#a85c14', ('.1', '.15', '.2'), 30, 2, 6, 140, 360),
    ('#ffe6b0', ('.16', '.24'), 22, 1.5, 4.5, 100, 280),
    ('#7a420c', ('.18', '.26', '.34'), 150, 0.25, 0.7, 50, 260),
    ('#8e5214', ('.14', '.2'), 90, 0.15, 0.45, 30, 150),
    ('#fff0c8', ('.2', '.3'), 50, 0.2, 0.5, 40, 180),
]


def fibers(seed, x0, x1, top_, bot_, specs):
    """Veinage léger (remplace lib.grain_lenses, trop lourd ici) : chaque fibre = fuseau de deux
    courbes quadratiques qui suit le fil entre les deux bords ; jamais de lignes régulières."""
    import random

    rnd = random.Random(seed)
    layers = {}
    for col, ops, cnt, tmin, tmax, lmin, lmax in specs:
        for _ in range(cnt):
            L_ = rnd.uniform(lmin, lmax)
            xa = rnd.uniform(x0 - L_ * 0.5, x1 - L_ * 0.3)
            xb = xa + L_
            f = rnd.uniform(-0.05, 1.05)
            yf = lambda x: top_(x) + f * (bot_(x) - top_(x))
            xm = (xa + xb) / 2
            bend = rnd.uniform(-0.6, 0.6)
            th = rnd.uniform(tmin, tmax)
            ya, yb, ym = yf(xa), yf(xb), yf(xm) + bend
            cy = 2 * ym - (ya + yb) / 2
            layers.setdefault((col, rnd.choice(ops)), []).append(
                f'M{xa:.1f} {ya:.1f}Q{xm:.1f} {cy - th:.1f} {xb:.1f} {yb:.1f}Q{xm:.1f} {cy + th:.1f} {xa:.1f} {ya:.1f}Z'
            )
    return ''.join(
        f'<path d="{"".join(ds)}" fill="{c}" fill-opacity="{o}"/>' for (c, o), ds in layers.items()
    )


fb_grain = fibers(
    41,
    w(fb_end_x(560) - 20),
    w(nut_x[0] + 20),
    lambda X: top(X / S) * S,
    lambda X: bot(X / S) * S,
    MAPLE,
)


def birdseye(seed, x0, x1, ytop, ybot, n, k=1.0, ops=('.12', '.18', '.25')):
    """« Yeux » de l'érable : petites taches ovales irrégulières (monde)."""
    import random

    rnd = random.Random(seed)
    layers = {}
    for _ in range(n):
        x = rnd.uniform(x0, x1)
        y = rnd.uniform(ytop(x) + 1, ybot(x) - 1)
        rx, ry = rnd.uniform(0.6, 1.6) * k, rnd.uniform(0.4, 1.0) * k
        c = rnd.choice(('#7a440e', '#6e3d0c', '#5a300a'))
        o = rnd.choice(ops)
        a = rnd.uniform(-14, 14)
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        # ellipse en deux arcs (chemin compact, une seule balise par teinte)
        dx, dy = rx * ca, rx * sa
        layers.setdefault((c, o), []).append(
            f'M{x - dx:.1f} {y - dy:.1f}a{rx:.1f} {ry:.1f} {a:.0f} 1 0 {2 * dx:.1f} {2 * dy:.1f}a{rx:.1f} {ry:.1f} {a:.0f} 1 0 {-2 * dx:.1f} {-2 * dy:.1f}z'
        )
    return ''.join(
        f'<path d="{"".join(ds)}" fill="{c}" fill-opacity="{o}"/>' for (c, o), ds in layers.items()
    )


fb_eyes = birdseye(
    7,
    w(fb_end_x(560)),
    w(nut_x[0]),
    lambda X: top(X / S) * S,
    lambda X: bot(X / S) * S,
    1300,
    0.72,
    ('.22', '.32', '.45'),
)

# Tête : silhouette au-delà du sillet, tenue entre les bords du manche jusqu'à la marche du dessus.
headS = sil & (XX > nut_line(YY) - 8) & (XX > 2300)
headS = largest(morph(headS, cv2.MORPH_OPEN, 2), 1000)
h_ok = (
    headS
    & ~morph(blk, cv2.MORPH_DILATE, 5)
    & ~morph(smask, cv2.MORPH_DILATE, 2)
    & ~morph(~headS, cv2.MORPH_DILATE, 4)
    & (XX > nut_line(YY) + bar_w + 6)
    & (CH > 50)
)
head_ramp = lib.color_ramp(clean, h_ok, headS, deg=2)
hy = np.nonzero(headS)[0]
hx = np.nonzero(headS)[1]
# Bout arrondi de la tête : face de chant plus sombre, bande de largeur constante le long du bord
# droit (mesurée sur la photo : couleur médiane de la bande).
HEAD_BAND = 14
xmax_row = np.full(H, -1)
for y in range(hy.min(), hy.max() + 1):
    r_ = np.nonzero(headS[y])[0]
    if len(r_):
        xmax_row[y] = r_.max()
hband = headS & (XX > xmax_row[:, None] - HEAD_BAND) & (YY > hy.min() + 6) & (YY < hy.max() - 3)
hband = morph(hband, cv2.MORPH_OPEN, 2)
hb_col = lib.hexcol(np.median(clean[hband & ~smask], 0))
hb_in = lib.hexcol(np.median(clean[h_ok], 0))
Pb = max(lib.contours(hband, 0.8), key=lambda c: abs(lib.area(c)))
d_hband = lib.smooth_fit(Pb, 2.0, 0.3, 2, S)
print('chant de la tête', hb_col, 'dessus', hb_in)
# Texture de la tête : yeux d'érable sur le dessus ; sur le chant, fines couches du bois lamellé
# (lignes presque horizontales irrégulières) et deux veines sombres.
head_eyes = birdseye(
    19,
    w(hx.min()),
    w(hx.max()),
    lambda X: w(hy.min()),
    lambda X: w(hy.max()),
    160,
    1.3,
    ('.22', '.32', '.42'),
)
import random as _r

_rnd = _r.Random(23)
yy_ = hy.min() + 4.0
lam = []
while yy_ < hy.max():
    th_ = _rnd.uniform(0.25, 0.9)
    lam.append(
        (yy_, th_, _rnd.choice(('#5e3a12', '#7a4c1c', '#f0c27a')), _rnd.choice(('.2', '.3', '.4')))
    )
    yy_ += _rnd.uniform(2.5, 9)
lam_svg = {}
for y_, th_, c_, o_ in lam:
    x_a, x_b = w(hx.max() - HEAD_BAND - 25), w(hx.max() + 2)
    lam_svg.setdefault((c_, o_), []).append(
        f'M{x_a} {w(y_) - th_ / 2:.2f}L{x_b} {w(y_ + 1.2) - th_ / 2:.2f}L{x_b} {w(y_ + 1.2) + th_ / 2:.2f}L{x_a} {w(y_) + th_ / 2:.2f}Z'
    )
# Figure réelle du dessus de la tête (yeux d'érable), relevée sur la photo comme celle du corps.
(_p0, _p1, _stops) = head_ramp
_d = np.array(_p1, float) - np.array(_p0, float)
_t = np.clip(((XX - _p0[0]) * _d[0] + (YY - _p0[1]) * _d[1]) / (_d @ _d), 0, 1)
_hex = lambda c: [int(c[i : i + 2], 16) for i in (1, 3, 5)]
_so = np.array([o for o, c in _stops])
_sc = np.array([_hex(c) for o, c in _stops], float)
h_model = np.stack([np.interp(_t, _so, _sc[:, k]) for k in range(3)], -1)
htop = headS & ~hband & (XX > nut_line(YY) + bar_w + 6)
h_fig = figure(
    htop,
    h_model,
    distance_transform_edt(htop),
    morph(blk, cv2.MORPH_DILATE, 4),
    [5, 11, 18, -5, -11, -18],
    sig1=(1.0, 1.0),
    sig2=6.0,
    gain=1.2,
)
head_fig = ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in h_fig)
print('figure de la tête', len(head_fig) // 1024, 'Ko')
head_lam = ''.join(
    f'<path d="{"".join(ds)}" fill="{c}" fill-opacity="{o}"/>' for (c, o), ds in lam_svg.items()
)
head_grain = fibers(
    43,
    w(hx.min()),
    w(hx.max()),
    lambda X: w(hy.min()),
    lambda X: w(hy.max()),
    [(c, o, n // 2, a, b, l0 / 3, l1 / 3) for c, o, n, a, b, l0, l1 in MAPLE],
)

# ---------------------------------------------------------------- 6. contours principaux
d_body = lib.fit_closed(Qb, 0.35, 2, S)
# Épaisseur du corps : la photo est prise un peu de la droite, on voit le chant naturel (clair) là où le
# bord regarde vers la droite (mesuré : jusqu'à 6,7 px dans l'échancrure près du manche). Largeur
# = SIDE_W × (normale · direction de vue), lissée ; le dessus du corps est le contour décalé d'autant.
from scipy.ndimage import gaussian_filter1d

SIDE_W, SIDE_V = 7.0, np.array([0.97, 0.24]) / np.hypot(0.97, 0.24)
_T = np.roll(Qb, -1, 0) - np.roll(Qb, 1, 0)
_T /= np.linalg.norm(_T, axis=1)[:, None]
_N = np.c_[_T[:, 1], -_T[:, 0]]
if (
    map_coordinates(bodyS.astype(float), [(Qb + _N * 4)[:, 1], (Qb + _N * 4)[:, 0]], order=0).mean()
    > 0.5
):
    _N = -_N  # normale sortante
# Largeur mesurée : en chaque point du contour, longueur de la bande claire et peu saturée (le bois
# naturel du chant, beige) qui part du bord vers l'intérieur ; le vernis rouge est très saturé.
_ts = np.arange(1.5, 16, 0.5)
_P = Qb[:, None, :] - _N[:, None, :] * _ts[None, :, None]
_CHs = map_coordinates(CH.astype(float), [_P[..., 1], _P[..., 0]], order=1)
_Vs = map_coordinates(V.astype(float), [_P[..., 1], _P[..., 0]], order=1)
_Gs = map_coordinates(flat[..., 1].astype(float), [_P[..., 1], _P[..., 0]], order=1)
_lead = (
    np.cumprod((_CHs < 75) & (_Vs > 95) & (_Gs > 0.8 * _Vs), axis=1).sum(1) * 0.5
)  # beige, pas le reflet rose du bord
_lead = np.where(_lead >= 1.5, _lead + 1.5, 0)
from scipy.ndimage import median_filter

side_w = gaussian_filter1d(median_filter(_lead, 15, mode='wrap'), 5, mode='wrap')
side_w = np.where(side_w < 1.5, 0, side_w)
if os.environ.get('SIDE_MODEL'):
    side_w = gaussian_filter1d(SIDE_W * np.clip(_N @ SIDE_V, 0, 1) ** 1.3, 8, mode='wrap')
Qtop = Qb - _N * side_w[:, None]
d_top = lib.fit_closed(Qtop, 0.35, 2, S)
_sm = bodyS & ~(lib.poly_mask(Qtop, (H, W)) > 0.5) & (D > 1.5)
side_col = (
    lib.hexcol(np.median(clean[_sm & (CH < 80)], 0)) if (_sm & (CH < 80)).sum() > 50 else '#b9afa3'
)
print(
    'chant du corps : largeur max',
    round(float(side_w.max()), 1),
    'px, visible sur',
    round(float((side_w > 0).mean() * 100)),
    '% du contour, couleur',
    side_col,
)
Ph = max(lib.contours(headS, 0.8), key=lambda c: abs(lib.area(c)))
d_head = lib.smooth_fit(Ph, 2.5, 0.3, 2, S)


def fb_outline():
    """Touche tracée depuis ses mesures : bords droits, bout côté corps relevé (courbe), coins
    arrondis ; côté tête, elle s'arrête sur la frette zéro (oblique)."""

    def cross(px):
        yt = (np.polyval(px, 0) * at + bt) if False else None

    # intersections du bout de touche (x = fbe(y)) avec les bords : point fixe
    yt = top(fb_end_x(top(870)))
    for _ in range(5):
        yt = top(fb_end_x(yt))
    yb = bot(fb_end_x(bot(900)))
    for _ in range(5):
        yb = bot(fb_end_x(yb))
    nt, nb = nut_x
    rc = 2.5
    ys = np.linspace(yt + rc, yb - rc, 30)
    E = np.array([[fb_end_x(y), y] for y in ys[::-1]]) * S
    xt0 = fb_end_x(yt)
    d = f'M{w(xt0 + rc)} {w(top(xt0 + rc))}L{w(nt)} {w(top(nt))}L{w(nb)} {w(bot(nb))}L{w(fb_end_x(yb) + rc)} {w(bot(fb_end_x(yb) + rc))}'
    d += f'Q{w(fb_end_x(yb))} {w(yb)} {E[0][0]:.2f} {E[0][1]:.2f}' + ''.join(
        lib.catmull(E, False, 2)
    )
    d += f'Q{w(xt0)} {w(yt)} {w(xt0 + rc)} {w(top(xt0 + rc))}Z'
    return d


d_fb = fb_outline()

# ---------------------------------------------------------------- 7. pièces dessinées (formes nettes)
f = lambda v, nd=2: (
    (f'{v:.{nd}f}'.rstrip('0').rstrip('.') if '.' in f'{v:.{nd}f}' else f'{v:.{nd}f}') or '0'
)
DEFS = (
    '<linearGradient id="ig-cyl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2c2f"/><stop offset=".18" stop-color="#9aa0a6"/><stop offset=".27" stop-color="#4a4e53"/><stop offset=".5" stop-color="#1d1f21"/><stop offset=".85" stop-color="#0c0d0e"/><stop offset="1" stop-color="#3a3d41"/></linearGradient>'
    '<linearGradient id="ig-knurl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34373a"/><stop offset=".22" stop-color="#a3a8ad"/><stop offset=".34" stop-color="#55595e"/><stop offset=".6" stop-color="#26282a"/><stop offset=".9" stop-color="#111213"/><stop offset="1" stop-color="#46494d"/></linearGradient>'
    '<linearGradient id="ig-blk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55595e"/><stop offset=".14" stop-color="#2f3134"/><stop offset=".5" stop-color="#18191b"/><stop offset=".9" stop-color="#0d0e0f"/><stop offset="1" stop-color="#2c2e31"/></linearGradient>'
    '<linearGradient id="ig-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff" stop-opacity=".16"/><stop offset=".42" stop-color="#fff" stop-opacity=".04"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
    '<linearGradient id="ig-rod" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1b1d"/><stop offset=".3" stop-color="#8d9298"/><stop offset=".5" stop-color="#2a2c2f"/><stop offset="1" stop-color="#0b0c0d"/></linearGradient>'
    '<linearGradient id="ig-cover" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3d41"/><stop offset=".35" stop-color="#1f2022"/><stop offset=".7" stop-color="#18191b"/><stop offset="1" stop-color="#2e3033"/></linearGradient>'
    '<radialGradient id="ig-chrome" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#d6d9dc"/><stop offset=".8" stop-color="#9aa1a8"/><stop offset="1" stop-color="#6d747b"/></radialGradient>'
    '<linearGradient id="ig-ring" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9aa0a6"/><stop offset=".35" stop-color="#f2f3f4"/><stop offset="1" stop-color="#6f767c"/></linearGradient>'
    '<radialGradient id="ig-knobtop" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#3a3c3f"/><stop offset=".7" stop-color="#1e1f21"/><stop offset="1" stop-color="#141516"/></radialGradient>'
    '<radialGradient id="ig-gold" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(330 285) rotate(-75) scale(230 170)"><stop offset="0" stop-color="#ffb21e" stop-opacity=".26"/><stop offset=".5" stop-color="#ffa21a" stop-opacity=".14"/><stop offset="1" stop-color="#ff9a18" stop-opacity="0"/></radialGradient><radialGradient id="ig-key" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(265 175) rotate(-18) scale(300 150)"><stop offset="0" stop-color="#ffd884" stop-opacity=".2"/><stop offset=".35" stop-color="#ffd884" stop-opacity=".12"/><stop offset=".7" stop-color="#ffd884" stop-opacity=".04"/><stop offset="1" stop-color="#ffd884" stop-opacity="0"/></radialGradient>'
    '<linearGradient id="ig-keyshade" x1="0" y1="0" x2=".35" y2="1"><stop offset=".5" stop-color="#3a0006" stop-opacity="0"/><stop offset="1" stop-color="#3a0006" stop-opacity=".22"/></linearGradient>'
    '<linearGradient id="ig-sidesh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>'
    '<radialGradient id="ig-ball" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#7d8288"/><stop offset=".35" stop-color="#2c2e31"/><stop offset="1" stop-color="#0a0a0b"/></radialGradient>'
    '<pattern id="ig-mesh" width="1.6" height="1.6" patternUnits="userSpaceOnUse"><path d="M0 0H1.6M0 0V1.6" stroke="#000" stroke-opacity=".35" stroke-width=".35"/></pattern>'
    '<radialGradient id="ig-knobface" cx=".45" cy=".4" r=".75"><stop offset="0" stop-color="#4a4c50"/><stop offset="1" stop-color="#36383b"/></radialGradient>'
    '<radialGradient id="ig-bscrew" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#6a6e72"/><stop offset=".5" stop-color="#26282a"/><stop offset="1" stop-color="#0e0f10"/></radialGradient>'
    '<linearGradient id="ig-fret" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6d6a66"/><stop offset=".5" stop-color="#eceae6"/><stop offset="1" stop-color="#85817b"/></linearGradient>'
    '<radialGradient id="ig-dot" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f1efe9"/><stop offset="1" stop-color="#d9d5cb"/></radialGradient>'
)


def tuner(R, yc, KL):
    """Mécanique de chevalet sans tête, vue de face : boîtier (bout droit arrondi), fût, bague,
    molette crantée (KL : son bout gauche, qui varie avec l'accord)."""
    g = [f'<g transform="translate({w(R)} {w(yc)})">']
    s = lambda v: f(v * S)
    k = KL - R
    g.append(
        f'<rect x="{s(k + 50)}" y="{s(-12)}" width="{s(-118 - k - 48)}" height="{s(24)}" rx="{s(3)}" fill="url(#ig-cyl)"/>'
    )
    g.append(
        f'<rect x="{s(k + 49)}" y="{s(-13)}" width="{s(12)}" height="{s(26)}" rx="{s(2)}" fill="url(#ig-cyl)"/>'
    )
    g.append(
        f'<rect x="{s(k + 46)}" y="{s(-13.5)}" width="{s(3)}" height="{s(27)}" fill="url(#ig-ring)"/>'
    )
    g.append(
        f'<rect x="{s(k)}" y="{s(-14)}" width="{s(46)}" height="{s(28)}" rx="{s(4)}" fill="url(#ig-knurl)"/>'
    )
    ribs = ''.join(f'M{s(k + 3 + 3.6 * j)} {s(-12.5)}V{s(12.5)}' for j in range(12))
    g.append(
        f'<path d="{ribs}" stroke="#000" stroke-opacity=".45" stroke-width="{s(1.1)}" fill="none"/>'
    )
    g.append(
        f'<rect x="{s(-120)}" y="{s(-17.5)}" width="{s(120)}" height="{s(35)}" rx="{s(16)}" fill="url(#ig-blk)" stroke="#000" stroke-opacity=".55" stroke-width=".35"/>'
    )
    g.append(
        f'<rect x="{s(-120)}" y="{s(-17.5)}" width="{s(30)}" height="{s(35)}" rx="{s(4)}" fill="url(#ig-blk)"/>'
    )
    g.append(
        f'<rect x="{s(-120)}" y="{s(-17.5)}" width="{s(120)}" height="{s(35)}" rx="{s(16)}" fill="url(#ig-sheen)"/>'
    )
    g.append(
        f'<path d="M{s(-114)} {s(-16.2)}H{s(-16)}" stroke="#b9bec3" stroke-opacity=".75" stroke-width=".4" fill="none"/>'
    )
    g.append(
        f'<path d="M{s(-8)} {s(-13)}A{s(16)} {s(16)} 0 0 1 {s(-1)} {s(2)}" stroke="#c3c8cc" stroke-opacity=".55" stroke-width=".45" fill="none"/>'
    )
    g.append(
        f'<rect x="{s(-116)}" y="{s(-2.2)}" width="{s(80)}" height="{s(4.4)}" rx="{s(2.2)}" fill="#050505"/>'
    )
    g.append(
        f'<circle cx="{s(-64)}" cy="{s(-10)}" r="{s(3)}" fill="#050505"/><circle cx="{s(-68)}" cy="{s(9)}" r="{s(3.4)}" fill="#050505"/>'
    )
    g.append('</g>')
    return ''.join(g)


def saddle(R, yc):
    """Sabot chromé d'une mécanique (posé sur la corde) : bague chromée, creux, plot central."""
    s = lambda v: f(v * S)
    return (
        f'<g transform="translate({w(R - 41)} {w(yc - 1)})"><ellipse rx="{s(13.5)}" ry="{s(11)}" fill="url(#ig-chrome)" stroke="#3d4146" stroke-width=".3"/>'
        f'<ellipse cx="{s(0.8)}" cy="{s(0.8)}" rx="{s(8)}" ry="{s(6.6)}" fill="#1b1c1e"/><ellipse cx="{s(0.8)}" cy="{s(0.8)}" rx="{s(3.4)}" ry="{s(3.2)}" fill="url(#ig-chrome)"/>'
        f'<ellipse cx="{s(-5)}" cy="{s(-7.2)}" rx="{s(4)}" ry="{s(1.5)}" fill="#fff" fill-opacity=".75"/></g>'
    )


def bscrew(x, y, r):
    """Vis noire cruciforme."""
    R = r * S
    a = (x * 7.3 + y * 3.1) % 90
    k = R * 0.62
    return (
        f'<g transform="translate({w(x)} {w(y)}) rotate({a:.0f})"><circle r="{f(R)}" fill="url(#ig-bscrew)" stroke="#000" stroke-width=".25"/>'
        f'<path d="M{f(-k)} 0H{f(k)}M0 {f(-k)}V{f(k)}" stroke="#000" stroke-width="{f(R * 0.28)}" stroke-linecap="round"/></g>'
    )


def cscrew(x, y, r):
    """Vis chromée à six pans creux (tête)."""
    R = r * S
    hx = ' '.join(
        f'{f(R * 0.42 * math.cos(math.radians(30 + 60 * k)))} {f(R * 0.42 * math.sin(math.radians(30 + 60 * k)))}'
        for k in range(6)
    )
    return (
        f'<g transform="translate({w(x)} {w(y)})"><circle r="{f(R + 0.3)}" fill="#0b0b0c"/><circle r="{f(R)}" fill="url(#ig-chrome)"/>'
        f'<polygon points="{hx}" fill="#2a2c2f"/><ellipse cx="{f(-R * 0.35)}" cy="{f(-R * 0.45)}" rx="{f(R * 0.3)}" ry="{f(R * 0.14)}" fill="#fff" fill-opacity=".8"/></g>'
    )


def pickup(cx, cy, wd, ln, ang, inset):
    """Micro double bobinage à capot noir mat, deux vis sur l'axe."""
    s = lambda v: f(v * S)
    g = f'<g transform="translate({w(cx)} {w(cy)}) rotate({ang:.2f})">'
    g += f'<rect x="{s(-wd / 2)}" y="{s(-ln / 2)}" width="{s(wd)}" height="{s(ln)}" rx="{s(9)}" fill="#0f1011"/>'
    g += f'<rect x="{s(-wd / 2 + 4)}" y="{s(-ln / 2 + 4)}" width="{s(wd - 8)}" height="{s(ln - 8)}" rx="{s(6)}" fill="url(#ig-cover)"/>'
    g += f'<rect x="{s(-wd / 2 + 4)}" y="{s(-ln / 2 + 4)}" width="{s(wd - 8)}" height="{s(ln - 8)}" rx="{s(6)}" fill="url(#ig-mesh)"/>'
    g += f'<rect x="{s(-wd / 2 + 4)}" y="{s(-ln / 2 + 4)}" width="{s(wd - 8)}" height="{s(ln - 8)}" rx="{s(6)}" fill="url(#ig-sheen)"/>'
    g += f'<path d="M{s(-wd / 2 + 1.3)} {s(ln / 2 - 12)}V{s(-ln / 2 + 9)}Q{s(-wd / 2 + 1.3)} {s(-ln / 2 + 1.3)} {s(-wd / 2 + 9)} {s(-ln / 2 + 1.3)}H{s(wd / 2 - 12)}" fill="none" stroke="#a9aeb3" stroke-opacity=".75" stroke-width=".5"/>'
    g += f'<path d="M{s(wd / 2 - 1.3)} {s(-ln / 2 + 12)}V{s(ln / 2 - 9)}Q{s(wd / 2 - 1.3)} {s(ln / 2 - 1.3)} {s(wd / 2 - 9)} {s(ln / 2 - 1.3)}H{s(-wd / 2 + 12)}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width=".5"/>'
    g += '</g>'
    a = math.radians(ang)
    ax = np.array([-math.sin(a), math.cos(a)])
    for sgn in (-1, 1):
        px, py = np.array([cx, cy]) + ax * sgn * (ln / 2 - inset)
        g += bscrew(px, py, 6.2)
    return g


def knob(x, y, r):
    """Bouton noir cylindrique vu un peu de biais : flanc visible en haut à droite, face mate
    décalée en bas à gauche (comme sur la photo), ombre portée douce vers le haut à droite."""
    R = r * S
    return (
        f'<g transform="translate({w(x)} {w(y)})"><circle cx="{f(R * 0.22)}" cy="{f(-R * 0.2)}" r="{f(R)}" fill="#000" fill-opacity=".28" filter="url(#if-body)"/>'
        f'<circle cx="{f(R * 0.05)}" cy="{f(-R * 0.05)}" r="{f(R)}" fill="#0d0e0f" stroke="#000" stroke-width=".3"/>'
        f'<path d="M{f(-R * 0.55)} {f(-R * 0.78)}A{f(R)} {f(R)} 0 0 1 {f(R * 0.98)} {f(R * 0.35)}" fill="none" stroke="#5b5f64" stroke-opacity=".6" stroke-width=".45"/>'
        f'<circle cx="{f(-R * 0.06)}" cy="{f(R * 0.07)}" r="{f(R * 0.86)}" fill="url(#ig-knobface)"/>'
        f'<circle cx="{f(-R * 0.06)}" cy="{f(R * 0.07)}" r="{f(R * 0.86)}" fill="none" stroke="#6a6e73" stroke-opacity=".5" stroke-width=".3"/></g>'
    )


def switch_svg():
    """Sélecteur à lame : fente noire à bord éclairé, levier cylindrique (reflet le long du fût),
    embout rond brillant, deux vis."""
    (x0, y0), (x1, y1) = sw['slot']
    bx, by = sw['ball']
    ang = math.degrees(math.atan2(y1 - y0, x1 - x0))
    L_ = math.hypot(x1 - x0, y1 - y0)
    s = lambda v: f(v * S)
    out = (
        f'<g transform="translate({w(x0)} {w(y0)}) rotate({ang:.1f})">'
        f'<rect x="{s(-5)}" y="{s(-4.2)}" width="{s(L_ + 10)}" height="{s(8.4)}" rx="{s(4.2)}" fill="#3a0a10" fill-opacity=".35"/>'
        f'<rect x="{s(-4)}" y="{s(-3)}" width="{s(L_ + 8)}" height="{s(6)}" rx="{s(3)}" fill="#050505"/>'
        f'<path d="M{s(-1)} {s(3.1)}H{s(L_ + 1)}" stroke="#ff9a7a" stroke-opacity=".35" stroke-width=".35"/></g>'
    )
    # levier : du milieu de la fente à l'embout, ombre portée, fût à reflet
    mx, my = x0 + (x1 - x0) * 0.55, y0 + (y1 - y0) * 0.55
    la = math.degrees(math.atan2(by - my, bx - mx))
    ll = math.hypot(bx - mx, by - my)
    out += f'<path d="M{w(mx + 2)} {w(my + 3)}L{w(bx + 3)} {w(by + 4)}" stroke="#2a0306" stroke-opacity=".35" stroke-width="{s(5)}" stroke-linecap="round"/>'
    out += f'<g transform="translate({w(mx)} {w(my)}) rotate({la:.1f})"><rect x="0" y="{s(-2.6)}" width="{s(ll)}" height="{s(5.2)}" rx="{s(2.6)}" fill="url(#ig-rod)"/></g>'
    r_ = sw['ball_r']
    out += (
        f'<circle cx="{w(bx + 2)}" cy="{w(by + 3)}" r="{s(r_)}" fill="#2a0306" fill-opacity=".3" filter="url(#if-rim)"/>'
        f'<circle cx="{w(bx)}" cy="{w(by)}" r="{s(r_)}" fill="url(#ig-ball)" stroke="#000" stroke-width=".3"/>'
        f'<ellipse cx="{w(bx - 3.5)}" cy="{w(by - 4)}" rx="{s(4)}" ry="{s(2.2)}" fill="#fff" fill-opacity=".55" transform="rotate(-30 {w(bx - 3.5)} {w(by - 4)})"/>'
    )
    return out + ''.join(bscrew(x, y, 8) for x, y in sw_screws)


def strap_button():
    c = CFG['strap_button']
    (x0, x1), (y0, y1) = c['x'], c['y']
    yc = (y0 + y1) / 2
    return (
        f'<rect x="{w(x0 + 8)}" y="{w(yc - c["stem"] / 2)}" width="{w(x1 - x0 - 8)}" height="{w(c["stem"])}" fill="url(#ig-cyl)"/>'
        f'<ellipse cx="{w(x0 + 6)}" cy="{w(yc)}" rx="{w(6)}" ry="{w((y1 - y0) / 2)}" fill="url(#ig-cyl)" stroke="#000" stroke-width=".3"/>'
    )


def plate_teardrop(x, y, tip_dx, r):
    """Patin de serrage en goutte : rond autour de la vis, pointe vers tip_dx (gauche ou droite)."""
    s = lambda v: f(v * S)
    sgn = 1 if tip_dx > 0 else -1
    L_ = abs(tip_dx)
    ang = math.asin(min(0.95, r / L_))
    px, py = r * math.sin(ang), r * math.cos(ang)
    d = (
        f'M{s(sgn * px)} {s(-py)}L{s(sgn * L_)} {s(-2)}Q{s(sgn * (L_ + 2))} 0 {s(sgn * L_)} {s(2)}L{s(sgn * px)} {s(py)}'
        f'A{s(r)} {s(r)} 0 1 {1 if sgn > 0 else 0} {s(sgn * px)} {s(-py)}Z'
    )
    return (
        f'<g transform="translate({w(x)} {w(y)})"><path d="{d}" fill="#1b1c1e" stroke="#4c5055" stroke-width=".35"/>'
        f'<path d="{d}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width=".25" transform="translate(0 .4)"/></g>'
    )


# ---------------------------------------------------------------- 8. SVG
out = []
A = out.append
xmin, ymin = np.nonzero(sil)[1].min(), np.nonzero(sil)[0].min()
xmax, ymax = np.nonzero(sil)[1].max(), np.nonzero(sil)[0].max()
vb = [
    math.floor(xmin * S) - 4,
    math.floor(ymin * S) - 4,
    math.ceil(xmax * S) + 4,
    math.ceil(ymax * S) + 4,
]
A(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb[0]} {vb[1]} {vb[2] - vb[0]} {vb[3] - vb[1]}" role="img" aria-label="{CFG["label"]}">'
)
A(
    f"<!-- {CFG['label']} dessinée d'après {CFG['photo']} par tools/anatomy/guitar8.py. Sans marque. Identifiants utiles : ia-body, ia-headpiece, ia-fb (contours), ia-strings, ia-frets, ia-inlays, ia-nut (frette zéro). Instrument sans tête : pas d'étape « tête ». -->"
)
A('<defs>')
for i, d in (('ia-body', d_body), ('ia-headpiece', d_head), ('ia-fb', d_fb)):
    A(f'<path id="{i}" d="{d}"/>')
A(f'<path id="ia-bodytop" d="{d_top}"/>')
for i in ('body', 'headpiece', 'fb', 'bodytop'):
    A(f'<clipPath id="ic-{i}"><use href="#ia-{i}"/></clipPath>')
A(f'<clipPath id="ic-hband"><path d="{d_hband}"/></clipPath>')
A(
    '<filter id="if-body" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2"/></filter>'
)
A(
    '<filter id="if-rim" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.6"/></filter>'
)
A(
    '<filter id="if-flame" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation=".3"/></filter>'
)
A(lib.ramp_svg('ig-fbwood', fb_ramp, S) + lib.ramp_svg('ig-headwood', head_ramp, S))
A(DEFS)
A('</defs>')
# Corps (le bouton de sangle passe sous le bord)
A('<g id="ia-body-art">' + strap_button())
A(
    f'<use href="#ia-body" fill="{side_col}"/><use href="#ia-body" fill="url(#ig-sidesh)"/>'
    f'<use href="#ia-bodytop" fill="{col(qc[0])}"/><g clip-path="url(#ic-bodytop)"><g filter="url(#if-body)">'
    + ''.join(f'<path d="{d}" fill="{c}"/>' for d, c in sun)
    + f'</g><g filter="url(#if-body)">{flame_broad}</g><g filter="url(#if-flame)">{flame_fine}</g><g filter="url(#if-rim)">'
    + ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in rim)
    + f'<use href="#ia-bodytop" fill="none" stroke="{edge_col}" stroke-opacity=".6" stroke-width="{2 * EDGE_W * S:.2f}"/></g>'
    + f'<rect x="{vb[0]}" y="{vb[1]}" width="{vb[2] - vb[0]}" height="{vb[3] - vb[1]}" fill="url(#ig-gold)"/>'
    + f'<rect x="{vb[0]}" y="{vb[1]}" width="{vb[2] - vb[0]}" height="{vb[3] - vb[1]}" fill="url(#ig-key)"/>'
    + f'<rect x="{vb[0]}" y="{vb[1]}" width="{vb[2] - vb[0]}" height="{vb[3] - vb[1]}" fill="url(#ig-keyshade)"/></g>'
    + '<use href="#ia-bodytop" fill="none" stroke="#3a0508" stroke-opacity=".45" stroke-width=".35"/>'
    + '<use href="#ia-body" fill="none" stroke="#4a0508" stroke-opacity=".55" stroke-width=".45"/></g>'
)
# Accastillage du corps : micros, boutons, sélecteur, plaque du chevalet, mécaniques (du bas vers le haut).
A('<g id="ia-hardware">')
for p in pk:
    A(pickup(p[0], p[1], PK_W, PK_L, p[4], pkc['screw_inset']))
A(''.join(knob(x, y, KNOB_R) for x, y, _ in kn))
A(switch_svg())
A(
    f'<rect x="{w(x0p)}" y="{w(y0p)}" width="{w(x1p - x0p)}" height="{w(y1p - y0p)}" rx="{w(6)}" fill="url(#ig-blk)" stroke="#000" stroke-opacity=".5" stroke-width=".3"/>'
)
tyc = [a * 250 + b for a, b in string_lines]
for i in reversed(range(sc['count'])):
    A(tuner(TUNER_R[i], tyc[i], KNOB_L[i]))
A('</g>')
# Tête (sous la touche), puis touche, frettes, repères, sillet
A(
    f'<g id="ia-headpiece-art"><use href="#ia-headpiece" fill="url(#ig-headwood)"/><g clip-path="url(#ic-headpiece)">{head_fig}{head_grain}<path d="{d_hband}" fill="{hb_col}" stroke="#4a2e10" stroke-opacity=".5" stroke-width=".4"/><g clip-path="url(#ic-hband)">{head_lam}</g></g>'
    '<use href="#ia-headpiece" fill="none" stroke="#5a3a14" stroke-opacity=".4" stroke-width=".3"/></g>'
)
A(
    f'<g id="ia-neck"><use href="#ia-fb" fill="url(#ig-fbwood)"/><g clip-path="url(#ic-fb)">{fb_grain}{fb_eyes}</g>'
)
A('<g id="ia-frets">')
for p, (xt, xb_) in zip(frets, fret_x):
    yt_, yb_ = top(xt), bot(xb_)
    q = lambda dx: f'M{w(xt + dx)} {w(yt_) - 0.3:.2f}L{w(xb_ + dx)} {w(yb_) + 0.3:.2f}'
    A(
        f'<path d="{q(0.9)}" stroke="#1e1a16" stroke-opacity=".45" stroke-width="1.6"/><path d="{q(0)}" stroke="#5f5850" stroke-width="2.7"/><path d="{q(-0.35)}" stroke="#fff" stroke-opacity=".4" stroke-width=".55"/>'
        f'<circle cx="{w(xt)}" cy="{w(yt_) + 0.5:.2f}" r=".85" fill="#e7e5e0" stroke="#4a4540" stroke-width=".25"/><circle cx="{w(xb_)}" cy="{w(yb_) - 0.5:.2f}" r=".85" fill="#e7e5e0" stroke="#4a4540" stroke-width=".25"/>'
    )
A('</g>')
A(
    '<g id="ia-inlays">'
    + ''.join(
        f'<circle cx="{w(x)}" cy="{w(y)}" r="{w(INLAY_R * 1.2 + 0.75)}" fill="url(#ig-dot)" stroke="#2a1d10" stroke-width=".8"/>'
        for x, y, k in inlays
    )
    + '</g>'
)
nt, nb = nut_x
# Frette zéro : même métal que les frettes ; son ombre la détache de la barre guide-cordes.
A(
    f'<path d="M{w(nt + 1.8)} {w(top(nt)) - 0.4:.2f}L{w(nb + 1.8)} {w(bot(nb)) + 0.4:.2f}" stroke="#1e1a16" stroke-opacity=".45" stroke-width="1.6"/>'
)
A(
    f'<path id="ia-nut" d="M{w(nt)} {w(top(nt)) - 0.4:.2f}L{w(nb)} {w(bot(nb)) + 0.4:.2f}" stroke="#5f5850" stroke-width="2.7"/>'
)
A(
    f'<path d="M{w(nt - 0.7)} {w(top(nt)) - 0.4:.2f}L{w(nb - 0.7)} {w(bot(nb)) + 0.4:.2f}" stroke="#fff" stroke-opacity=".4" stroke-width=".55"/>'
)
bt_, bb_ = on_edges(blp)
A(
    f'<path d="M{w(bt_)} {w(top(bt_)) - 1:.2f}L{w(bt_ + bar_w)} {w(top(bt_ + bar_w)) - 1:.2f}L{w(bb_ + bar_w)} {w(bot(bb_ + bar_w)) + 0.5:.2f}L{w(bb_)} {w(bot(bb_)) + 0.5:.2f}Z" fill="#3b3b41" stroke="#111" stroke-width=".3"/>'
)
A(
    f'<path d="M{w(bt_ + bar_w - 1.2)} {w(top(bt_ + bar_w)) - 1:.2f}L{w(bb_ + bar_w - 1.2)} {w(bot(bb_ + bar_w)) + 0.5:.2f}" stroke="#141417" stroke-width="1.1"/>'
)
A(
    f'<path d="M{w(bt_ + 2)} {w(top(bt_ + 2)) - 1:.2f}L{w(bb_ + 2)} {w(bot(bb_ + 2)) + 0.5:.2f}" stroke="#fff" stroke-opacity=".28" stroke-width=".6"/>'
)
A('</g>')
# Cordes : de la fente de leur mécanique au bloc de serrage.
A('<g id="ia-strings">')
sw_ = CFG['string_widths']
for i, (a, b) in enumerate(string_lines):
    x0 = TUNER_R[i] - 108
    x1 = hscrews[i][0]
    d = f'M{w(x0)} {w(a * x0 + b)}L{w(x1)} {w(a * x1 + b)}'
    s_ = sw_[i] * S
    A(
        f'<g data-string="{sc["count"] - i}" fill="none" stroke-linecap="round"><path d="{d}" stroke="#2a1606" stroke-opacity=".3" stroke-width="{s_ * 1.5:.2f}" transform="translate(0 {s_ * 0.6:.2f})"/><path d="{d}" stroke="#7d848b" stroke-width="{s_:.2f}"/><path d="{d}" stroke="#eef0f2" stroke-width="{s_ * 0.35:.2f}" transform="translate(0 {-s_ * 0.17:.2f})"/></g>'
    )
A('</g>')
# Sabots chromés sur les cordes ; bloc de serrage et ses patins sur la tête.
A('<g id="ia-saddles">' + ''.join(saddle(TUNER_R[i], tyc[i]) for i in range(sc['count'])) + '</g>')
(y_a, y_b), rc = BLK_Y, 3
xl = lambda y: np.polyval(blp_l, y)
xr = lambda y: np.polyval(blp_r, y)
A(
    f'<g id="ia-clamp"><path d="M{w(xl(y_a) + rc)} {w(y_a)}L{w(xr(y_a) - rc)} {w(y_a)}Q{w(xr(y_a))} {w(y_a)} {w(xr(y_a + rc))} {w(y_a + rc)}'
    f'L{w(xr(y_b - rc))} {w(y_b - rc)}Q{w(xr(y_b))} {w(y_b)} {w(xr(y_b) - rc)} {w(y_b)}L{w(xl(y_b) + rc)} {w(y_b)}Q{w(xl(y_b))} {w(y_b)} {w(xl(y_b - rc))} {w(y_b - rc)}'
    f'L{w(xl(y_a + rc))} {w(y_a + rc)}Q{w(xl(y_a))} {w(y_a)} {w(xl(y_a) + rc)} {w(y_a)}Z" fill="url(#ig-blk)" stroke="#000" stroke-width=".3"/>'
)
for i, (a, b) in enumerate(string_lines):  # encoches et bouts de corde
    x2 = xr(a * xr(560) + b)
    y2 = a * x2 + b
    A(
        f'<rect x="{w(x2 - 10)}" y="{w(y2 - 3)}" width="{w(10.5)}" height="{w(6)}" fill="url(#ig-headwood)"/>'
        f'<path d="M{w(x2 - 10)} {w(y2)}L{w(x2 + 7)} {w(a * (x2 + 7) + b)}" stroke="#c9cdd1" stroke-width="{sw_[i] * S:.2f}" stroke-linecap="round"/>'
    )
xs_h = np.array([p[0] for p in hscrews])
for i, (x, y) in enumerate(hscrews):
    nb_ = [xs_h[j] for j in (i - 1, i + 1) if 0 <= j < len(xs_h)]
    tip = -26 if x > np.mean(nb_) else 26
    A(plate_teardrop(x, y, tip, hc['screw_r'] + 3.5))
A(''.join(cscrew(x, y, hc['screw_r']) for x, y in hscrews) + '</g>')
A('</svg>')
svg = '\n'.join(out)
svg = lib.optimize_svg(svg, nd_keep=(d_body, d_head, d_fb))
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(svg)
print(OUT, len(svg) // 1024, 'Ko')

geo = {
    'bounds': vb,
    'nut': [w(nt), w(nb)],
    'frets': [[w(a), w(b)] for a, b in fret_x],
    'neck': {'top': [round(at, 6), w(bt)], 'bottom': [round(ab, 6), w(bb)]},
    'stringLines': [[round(a, 6), w(b)] for a, b in string_lines],
    'bridge': [w(TUNER_R[i] - 41) for i in range(sc['count'])],
    'inlays': [[w(x), w(y), w(INLAY_R * 1.2 + 0.75), k] for x, y, k in inlays],
}
HERE.joinpath(f'{CFG["id"]}.geometry.json').write_text(json.dumps(geo, indent=1))
if '--margins' in sys.argv or '--rimdbg' in sys.argv:
    for d0, d1 in ((0, 2), (2, 4), (4, 7), (7, 12), (12, 20), (20, 35), (35, 60)):
        m = bodyS & ~keep_out & (D > d0) & (D <= d1)
        print(
            d0,
            d1,
            'photo',
            np.round(clean[m].mean(0)),
            'modèle',
            np.round(model[m].mean(0)),
            'reflet',
            np.round(rr[m].mean(0)),
        )
if '--rimdbg2' in sys.argv:
    R_ = cv2.cvtColor(cv2.imread('/tmp/r.png'), cv2.COLOR_BGR2RGB).astype(np.float32)[:H, :W]
    for d0, d1 in ((0, 2), (2, 4), (4, 7), (7, 12), (12, 20), (20, 35), (35, 60)):
        m = bodyS & ~keep_out & (D > d0) & (D <= d1) & (YY > 800)
        print(
            d0,
            d1,
            'photo',
            np.round(clean[m].mean(0)),
            'dessin',
            np.round(R_[m].mean(0)),
            'modèle',
            np.round(model[m].mean(0)),
        )
for x_ in (fb_end_x(560), nut_x[0], nut_x[1]):
    a1, b1 = string_lines[0]
    a8, b8 = string_lines[-1]
    print(
        f'marges à x={x_:.0f} : dessus {a1 * x_ + b1 - top(x_):.2f} px, dessous {bot(x_) - a8 * x_ - b8:.2f} px'
    )
if '--side' in sys.argv:
    side = bodyS & (D < 16) & (CH < 70) & (L > 110) & ~morph(hwq, cv2.MORPH_DILATE, 6)
    side = morph(side, cv2.MORPH_OPEN, 1)
    for m_, st_ in lib.blobs(side, 30):
        print(
            'chant visible',
            st_,
            'largeur max',
            round(float(D[m_].max()), 1),
            'couleur',
            lib.hexcol(np.median(clean[m_], 0)),
        )
    dbg_ = clean.copy()
    dbg_[side] = (0, 255, 0)
    cv2.imwrite(
        '/home/user/g8/out/side_mask.png',
        cv2.cvtColor(np.clip(dbg_, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR)[0:1126:2, 0:1400:2],
    )
