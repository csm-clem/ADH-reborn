"""Vectorisation de la guitare électrique 6 cordes (instruments/guitar6-anatomy.svg).

    python tools/anatomy/guitar6.py            # écrit le SVG et la géométrie mesurée
    python tools/anatomy/guitar6.py --debug D  # écrit aussi les masques dans le dossier D

Réglages : tools/anatomy/guitar6.json. Méthode : docs/ANIMATIONS.md (Vectorisation).
La photo sert à mesurer ; le vernis est un dégradé lisse calé sur elle, l'accastillage est
dessiné en formes nettes (tools/anatomy/parts.py).
"""

import json, math, sys
from pathlib import Path
import numpy as np
import cv2
from scipy.ndimage import (
    binary_fill_holes,
    distance_transform_edt,
    gaussian_filter,
    map_coordinates,
    minimum_filter,
)
import lib
import parts

ROOT = Path(__file__).resolve().parents[2]
CFG = json.loads((Path(__file__).with_suffix('.json')).read_text())
DEBUG = Path(sys.argv[sys.argv.index('--debug') + 1]) if '--debug' in sys.argv else None
S = CFG['scale']


def dbg(name, img):
    if DEBUG:
        DEBUG.mkdir(parents=True, exist_ok=True)
        a = img.astype(np.float32)
        if a.max() <= 1.0:
            a = a * 255
        cv2.imwrite(
            str(DEBUG / f'{name}.png'),
            cv2.cvtColor(np.clip(a, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR)
            if a.ndim == 3
            else np.clip(a, 0, 255).astype(np.uint8),
        )


def disk(r):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def morph(m, op, r):
    return cv2.morphologyEx(m.astype(np.uint8), op, disk(r)).astype(bool)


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
L = lib.luminance(rgb)
hsv = cv2.cvtColor(np.clip(rgb, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
SAT, VAL = hsv[..., 1] / 255, hsv[..., 2]
flat = lib.flatten(rgb, alpha)
if '--photo' in sys.argv:  # photo redressée, pour la page de validation du dessin
    from PIL import Image

    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA').save(
        sys.argv[sys.argv.index('--photo') + 1], quality=88
    )
print(f'redressement {angle:+.3f}°, manche haut {at:.5f}x+{bt:.2f}, bas {ab:.5f}x+{bb:.2f}')

# ---------------------------------------------------------------- 2. mesures
fc = CFG['frets']
xs = np.arange(*fc['x'])
prof = np.array([np.median(lib.luminance(flat)[int(top(x)) + 6 : int(bot(x)) - 6, x]) for x in xs])
frets = sorted(lib.dark_peaks(prof, xs, fc['prominence'], fc['distance']), reverse=True)
assert len(frets) == fc['count'], frets
ns = CFG['nut_search']
seg = [(x, p) for x, p in zip(xs, prof) if ns[0] <= x <= ns[1]]
bright = [x for x, p in seg if p > max(q for _, q in seg) - 30]
nut = [min(bright) - 0.5, max(bright) + 0.5]
fs = CFG['fretboard_start_search']
# Bout de touche côté corps : première colonne de la bande du manche qui n'est plus la plaque.
fb_start = next(
    x for x in range(fs[0], fs[1]) if np.median(SAT[int(top(x)) + 4 : int(bot(x)) - 4, x]) > 0.45
)

Hp = lib.highpass(lib.luminance(flat))
sc = CFG['strings']
rng = lambda spans: (
    np.concatenate([np.arange(a, b, 1.0) for a, b in spans]) if spans else np.array([])
)
strings = [
    lib.fit_string(
        Hp,
        sc['xa'],
        sc['xb'],
        sc['ya'][0] + sc['ya'][1] * i,
        sc['yb'][0] + sc['yb'][1] * i,
        rng(sc['bright']),
        rng(sc['dark']),
    )
    for i in range(sc['count'])
]

# Cordes dessinées : écartement constant au sillet et aux pontets (réalité de l'instrument), droites
# recalées sur les mesures ; les cordes relevées servent seulement à les effacer de la photo.
xb_, xn_ = CFG['bridge']['hole_x'], CFG['strings']['nut_x']
ii = np.arange(len(strings))
yb_ = np.polyval(np.polyfit(ii, [a * xb_ + b for a, b in strings], 1), ii)
yn_ = np.polyval(np.polyfit(ii, [a * xn_ + b for a, b in strings], 1), ii)
# Cordes centrées sur le manche (retour du 13 déc.) : même marge au-dessus de la corde aiguë et
# sous la grave, au sillet comme sur toute la touche (ligne médiane des cordes = celle du manche).
mid = lambda x: (at + ab) / 2 * x + (bt + bb) / 2
yb_, yn_ = yb_ + mid(xb_) - yb_.mean(), yn_ + mid(xn_) - yn_.mean()
print(
    'cordes : écart aux pontets',
    [round(float(a * xb_ + b - y), 2) for (a, b), y in zip(strings, yb_)],
    'au sillet',
    [round(float(a * xn_ + b - y), 2) for (a, b), y in zip(strings, yn_)],
)
string_lines = [((n - p) / (xn_ - xb_), p - (n - p) / (xn_ - xb_) * xb_) for p, n in zip(yb_, yn_)]

# Cordes effacées de la photo (inpainting) avant de relever le reste : elles creusent les bords.
smask = np.zeros((H, W), np.uint8)
for a, b in strings:
    cv2.line(
        smask,
        (0, int(round(b * 16))),
        (W * 16, int(round((a * W + b) * 16))),
        255,
        3,
        cv2.LINE_AA,
        shift=4,
    )
smask = (smask > 0) & (alpha > 0.5)
clean = cv2.inpaint(
    np.clip(flat, 0, 255).astype(np.uint8), smask.astype(np.uint8), 4, cv2.INPAINT_TELEA
).astype(np.float32)
Lc = lib.luminance(clean)

# Repères de touche : taches sombres rondes sur la touche.
inl = []
band = np.zeros((H, W), bool)
for x in range(int(fb_start), int(nut[0])):
    band[int(top(x)) + 3 : int(bot(x)) - 2, x] = True
dark = band & (Lc < CFG['inlays']['threshold'])
for m, st in lib.blobs(dark, 60):
    x0, y0, w, h, a = st
    if abs(w - h) > 5 or w > 20:
        continue
    ys_, xs_ = np.nonzero(m)
    inl.append([float(xs_.mean()), float(ys_.mean())])
inl.sort()
fret_of = lambda x: (
    next(k for k in range(1, len(frets) + 1) if frets[k - 1] < x) if x < frets[0] else 1
)
inlays = [[x, y, CFG['inlays']['radius'], fret_of(x)] for x, y in inl]
print(
    'frettes',
    len(frets),
    'sillet',
    nut,
    'bout de touche',
    fb_start,
    'repères',
    [(round(x), round(y), k) for x, y, r, k in inlays],
)

# ---------------------------------------------------------------- 3. masques
YY, XX = np.mgrid[0:H, 0:W]
sil = alpha > 0.5
strip = (YY >= top(XX) - 0.5) & (YY <= bot(XX) + 0.5)
# Bout de touche côté corps, arrondi : bord relevé ligne par ligne (fin de la plaque blanche).
guard_white = (SAT < 0.13) & (Lc > 205) & sil
end_x = []
for y in range(int(top(fb_start)) + 2, int(bot(fb_start)) - 1):
    row = SAT[y, fb_start - 25 : fb_start + 25] > 0.45
    if row.any():
        i = int(np.argmax(row))
        end_x.append(
            (
                y,
                fb_start
                - 25
                + i
                - 0.5
                + (0.45 - SAT[y, fb_start - 26 + i])
                / max(1e-3, SAT[y, fb_start - 25 + i] - SAT[y, fb_start - 26 + i]),
            )
        )
ey, ex = np.array(end_x).T.astype(float)
pf = np.polyfit(ey, ex, 4)
print('bout de touche, écart max', round(float(np.abs(np.polyval(pf, ey) - ex).max()), 2))
fb_end_x = lambda y: np.polyval(pf, y)
fretboard = strip & (XX >= fb_end_x(YY)) & (XX <= nut[0])
neck_all = strip & (XX >= fb_end_x(YY))


# Jonction corps/manche : là où les échancrures rejoignent le manche.
def junction(side):
    xs_ = range(int(fb_start) + 20, int(nut[0]))
    for x in xs_:
        y = int(top(x) - 3) if side == 'up' else int(bot(x) + 3)
        if alpha[y, x] < 0.5:
            return x
    return int(nut[0])


x_join = min(junction('up'), junction('down'))
head = sil & (XX > nut[1] - 0.5)
body = sil & ~(strip & (XX > x_join)) & ~(XX > nut[0])
body = morph(body, cv2.MORPH_OPEN, 7) & body  # sans les boutons de sangle
body = max(lib.blobs(body, 1000), key=lambda b: b[1][4])[0]

guard = binary_fill_holes(morph(guard_white & body, cv2.MORPH_CLOSE, 3))
guard = max(lib.blobs(guard, 1000), key=lambda b: b[1][4])[0]
guard = morph(guard, cv2.MORPH_OPEN, 3)
print(
    'jonction',
    x_join,
    'bout de touche (centre)',
    round(float(fb_end_x((top(fb_start) + bot(fb_start)) / 2)), 1),
)

if DEBUG:
    ov = clean.copy()
    for m, c in (
        (body, (255, 0, 0)),
        (guard, (0, 200, 0)),
        (fretboard, (0, 0, 255)),
        (head, (255, 0, 255)),
    ):
        ov[m] = ov[m] * 0.5 + np.array(c) * 0.5
    dbg('masks', ov)
    dbg('clean', clean)

# Logos et mentions effacés (remplissage flou depuis le bois autour).
emask = np.zeros((H, W), np.uint8)
for e in CFG['erase']:
    cv2.fillPoly(emask, [np.array(e['poly'], np.int32)], 255)
emask[~sil] = 0
clean = lib.fill_smooth(clean, emask.astype(bool), 10, valid=sil & (SAT > 0.35))
hsv = cv2.cvtColor(clean.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
SATc = hsv[..., 1] / 255
Lc = lib.luminance(clean)
CHROMA = gaussian_filter(clean.max(2) - clean.min(2), 0.8)
parts.S = S


def largest(m, min_area=10):
    b = lib.blobs(m, min_area)
    return max(b, key=lambda t: t[1][4])[0] if b else np.zeros_like(m, bool)


def axis_of(m):
    """Centre (milieu des étendues), axe principal (vers le bas ou la droite), demi-longueur,
    demi-largeur d'un masque."""
    ys, xs = np.nonzero(m)
    P = np.c_[xs, ys].astype(float)
    c = P.mean(0)
    ax = np.linalg.svd(P - c, full_matrices=False)[2][0]
    pe = np.array([-ax[1], ax[0]])
    t, p = (P - c) @ ax, (P - c) @ pe
    c = c + ax * (t.max() + t.min()) / 2 + pe * (p.max() + p.min()) / 2
    return c, ax, (t.max() - t.min()) / 2 + 0.5, (p.max() - p.min()) / 2 + 0.5


def refine_dark(x, y, r=6, it=2):
    """Recale une petite pièce (vis) sur le barycentre de ses pixels sombres."""
    for _ in range(it):
        xi, yi = int(round(x)), int(round(y))
        win = Lc[yi - r : yi + r + 1, xi - r : xi + r + 1]
        yy, xx = np.mgrid[-r : r + 1, -r : r + 1]
        wgt = np.clip(np.median(win) - win - 12, 0, None) * (np.hypot(xx, yy) <= r)
        if wgt.sum() < 1:
            break
        x, y = xi + (xx * wgt).sum() / wgt.sum(), yi + (yy * wgt).sum() / wgt.sum()
    return float(x), float(y)


# ---------------------------------------------------------------- 3b. accastillage mesuré
# Plaque de protection : tout ce qui n'a pas la couleur du vernis autour du blanc, chanfrein compris.
gc = CFG['guard']
g = (CHROMA < gc['chroma']) & sil & ~neck_all
bx0, by0, bx1, by1 = CFG['bridge']['plate']
_, _, ex1_, ey1_ = CFG['bridge']['plate_ext']
g &= ~(
    (XX < bx0 + CFG['bridge']['cut'][0])
    & (XX > bx0 - 10)
    & (YY > by0 - 10)
    & (YY < max(by1, ey1_) + 4)
)  # platine du chevalet
lab_n, lab = cv2.connectedComponents(g.astype(np.uint8))
best = np.bincount(lab[guard & g].ravel(), minlength=lab_n)
best[0] = 0
guard_full = binary_fill_holes(lab == int(np.argmax(best)))
guard_full = morph(morph(guard_full, cv2.MORPH_OPEN, 2), cv2.MORPH_CLOSE, 2)
guard_full = binary_fill_holes(largest(guard_full))
gx1 = int(np.nonzero(guard_full.any(0))[0].max())
guard_full |= strip & (XX >= fb_end_x(YY) - 4) & (XX <= gx1 + 6)  # sous le bout de la touche

# Micros : capot (crème) et plots (sombres), mêmes dimensions pour les trois.
pk = []
Lg = gaussian_filter(Lc, 2.5)
for cx, cy in CFG['pickups']['centers']:
    y0, y1, x0, x1 = cy - 90, cy + 86, cx - 34, cx + 35
    sub = (SATc[y0:y1, x0:x1] > 0.2) & (Lc[y0:y1, x0:x1] > 110)
    sub = largest(morph(binary_fill_holes(morph(sub, cv2.MORPH_CLOSE, 4)), cv2.MORPH_OPEN, 5), 300)
    m = np.zeros((H, W), bool)
    m[y0:y1, x0:x1] = sub
    c, ax, hl, hw_ = axis_of(m)
    if ax[1] < 0:
        ax = -ax
    pe = np.array([-ax[1], ax[0]])
    # plots : minima locaux nets de la luminance adoucie, dans le capot
    inner = morph(m, cv2.MORPH_ERODE, 3)
    mins = (Lg == minimum_filter(Lg, 13)) & inner & (Lg < np.median(Lc[inner]) - 40)
    found = []
    for yy, xx in zip(*np.nonzero(mins)):
        q = np.array([xx, yy], float) - c
        found.append((float(q @ ax), float(q @ pe), 0.0))
    found = sorted(f_ for f_ in found if abs(f_[0]) < hl - 10)
    print(
        '  micro',
        cx,
        'demi-longueur',
        round(hl, 1),
        'demi-largeur',
        round(hw_, 1),
        'taches',
        [(round(a), round(b, 1), round(r, 1)) for a, b, r in found],
    )
    assert len(found) == CFG['pickups']['poles'], (cx, found)
    t = np.array([f[0] for f in found])
    i = np.arange(len(t))
    dt, t0 = np.polyfit(i, t, 1)
    rs = []
    for tq, pq, _ in found:  # diamètre à mi-profondeur, en travers et en long
        X0, Y0 = c + ax * tq + pe * pq
        for d_ in (ax, pe):
            u = np.arange(-12, 12.5, 0.5)
            prof_ = map_coordinates(Lc, [Y0 + u * d_[1], X0 + u * d_[0]], order=1)
            half = (np.median(np.r_[prof_[:6], prof_[-6:]]) + prof_.min()) / 2
            idx = np.nonzero(prof_ < half)[0]
            rs.append((idx.max() - idx.min() + 1) * 0.25)
    pk.append(
        {
            'c': c,
            'ax': ax,
            'pe': pe,
            'hl': hl,
            'hw': hw_,
            't': t0 + dt * i,
            'p': float(np.median([f[1] for f in found])),
            'r': rs,
        }
    )
SATg = gaussian_filter(SATc, 1.0)
for (
    p
) in pk:  # longueur du capot : saturation le long de deux lignes parallèles à l'axe, hors des plots
    mid = (p['t'][0] + p['t'][-1]) / 2
    p['c'] = p['c'] + p['ax'] * mid
    p['t'] = p['t'] - mid
    ends = []
    for off in (-12, 12):
        u = np.arange(-100, 100.5, 0.5)
        Pp = p['c'] + np.outer(u, p['ax']) + p['pe'] * off
        pr_ = map_coordinates(SATg, [Pp[:, 1], Pp[:, 0]], order=1)
        half = (np.median(pr_[np.abs(u) < 50]) + np.median(np.r_[pr_[:20], pr_[-20:]])) / 2
        idx = np.nonzero(pr_ > half)[0]
        ends.append(
            (u[idx.max()] - u[idx.min()]) / 2
            if idx.min() > 0 and idx.max() < len(u) - 1
            else np.nan
        )
    p['hl'] = (
        float(np.nanmean(ends)) + p['hw'] - math.sqrt(p['hw'] ** 2 - 12**2)
        if not np.isnan(ends).all()
        else np.nan
    )
PK_HL = float(np.nanmedian([p['hl'] for p in pk]))
PK_HW = float(np.median([p['hw'] for p in pk]))
POLE_R = float(np.median(np.concatenate([p['r'] for p in pk])))
print(
    'micros',
    [
        (tuple(np.round(p['c'], 1)), round(math.degrees(math.atan2(-p['ax'][0], p['ax'][1])), 2))
        for p in pk
    ],
    'capot',
    round(2 * PK_HW, 1),
    '×',
    round(2 * PK_HL, 1),
    'plots r',
    round(POLE_R, 2),
    'pas',
    [round(float(np.diff(p['t']).mean()), 2) for p in pk],
)

screws = [refine_dark(x, y) for x, y in CFG['screws']['at']]
print(
    'vis',
    len(screws),
    'écart max au réglage',
    round(max(math.hypot(a - x, b - y) for (a, b), (x, y) in zip(screws, CFG['screws']['at'])), 1),
)

# Jack : plaque mesurée (axe, profil de largeur), mêmes proportions que la photo.
jc = CFG['jack']
zx0, zy0, zx1, zy1 = jc['zone']
zone = np.zeros((H, W), bool)
zone[zy0:zy1, zx0:zx1] = True
jm = zone & (SATc < 0.25) & (Lc > 60) & sil
jm = binary_fill_holes(largest(jm, 500))
jm = morph(jm, cv2.MORPH_OPEN, 1)
jcen, jax, jL, _ = axis_of(jm)
if jax[0] < 0:
    jax = -jax
jpe = np.array([-jax[1], jax[0]])
ys, xs = np.nonzero(jm)
Pj = np.c_[xs, ys] - jcen
tj, pj = Pj @ jax, Pj @ jpe
tt = np.arange(-jL, jL + 0.01, 1.0)
prof = np.array(
    [
        max(-pj[np.abs(tj - v) < 1.5].min(), pj[np.abs(tj - v) < 1.5].max())
        if (np.abs(tj - v) < 1.5).any()
        else 0
        for v in tt
    ]
)
prof = np.clip(
    gaussian_filter(np.r_[prof, prof[::-1]].reshape(2, -1).mean(0), 2.0), 0, None
)  # symétrique, lissé
prof[0] = prof[-1] = 0
JACK = {
    **jc,
    'center': [float(jcen[0]), float(jcen[1])],
    'angle': math.degrees(math.atan2(jax[1], jax[0])),
    'half_length': float(jL),
    'profile': [round(float(v), 2) for v in prof],
}
print(
    'jack',
    np.round(jcen, 1),
    round(JACK['angle'], 1),
    'longueur',
    round(2 * jL, 1),
    'largeur',
    round(2 * prof.max(), 1),
)

# Tête : bois seul (sans clés, tiges, bagues), bord supérieur, clés de mécaniques.
hwd = head & (CHROMA > 60) & (Lc > 80)
hwd = largest(morph(binary_fill_holes(morph(hwd, cv2.MORPH_CLOSE, 4)), cv2.MORPH_OPEN, 3), 1000)
hwd = binary_fill_holes(morph(hwd, cv2.MORPH_CLOSE, 5))
ex_, ey_ = [], []
for x in range(int(nut[1]) + 80, W - 40, 2):
    col = np.nonzero(hwd[:, x])[0]
    if len(col):
        ex_.append(x)
        ey_.append(col.min())
ex_, ey_ = np.array(ex_), np.array(ey_, float)
for _ in range(3):
    pe_ = np.polyfit(ex_, ey_, 1)
    ok_ = np.abs(np.polyval(pe_, ex_) - ey_) < 2.5
    ex_, ey_ = ex_[ok_], ey_[ok_]
edge_y = lambda x: np.polyval(pe_, x)
nrm = np.array([-pe_[0], 1.0]) / math.hypot(pe_[0], 1)  # vers l'intérieur de la tête
kmask = sil & ~hwd & (XX > nut[1] + 60) & (YY < edge_y(XX) - 2) & (CHROMA < 45) & (Lc > 110)
keys = []
for bm, st in lib.blobs(kmask, 150):
    bm = largest(morph(bm, cv2.MORPH_OPEN, 5), 100)  # sans la tige
    cs, _ = cv2.findContours(bm.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    (kx, ky), (a1, a2), ka = cv2.fitEllipse(max(cs, key=len))
    if a1 < a2:
        a1, a2, ka = a2, a1, ka + 90
    keys.append([kx, ky, a1 / 2 + 1.0, a2 / 2 + 1.0, ((ka + 90) % 180) - 90])
keys.sort()
assert len(keys) == len(CFG['tuner_posts']), keys
KRX, KRY, KANG = (float(np.median([k[i] for k in keys])) for i in (2, 3, 4))
print(
    'clés',
    [(round(k[0], 1), round(k[1], 1)) for k in keys],
    'taille',
    round(2 * KRX, 1),
    '×',
    round(2 * KRY, 1),
    'angle',
    round(KANG, 1),
    'bord de tête pente',
    round(pe_[0], 4),
)
posts = []
for px, py in CFG['tuner_posts']:
    win = (slice(py - 20, py + 21), slice(px - 20, px + 21))
    m = (CHROMA[win] < 50) & (Lc[win] > 120)
    yy, xx = np.nonzero(m)
    posts.append([float(px - 20 + xx.mean()), float(py - 20 + yy.mean())])
tr = max(lib.blobs(head & (Lc < 70) & (XX < nut[1] + 80), 30), key=lambda b: b[1][4])
tx0, ty0, tw, th_, _ = tr[1]
yy_, xx_ = np.nonzero(tr[0])
truss = (tx0, float(yy_.mean()), tx0 + tw, th_)

# Corps : contour lissé, boutons de sangle effacés (pont tangent).
bc = CFG['body']
Qb = lib.outline(body, bc['smooth'])
for z in CFG['strap_zones'].values():
    Qb = lib.bridge(Qb, z)
Qb = lib.resample(lib.gsmooth(Qb, 3, 1.0, True), 1.0, True)[0]
bodyS = lib.poly_mask(Qb, (H, W)) > 0.5
hwq = np.zeros((H, W), np.uint8)  # accastillage posé sur le vernis (exclu des mesures de couleur)
cv2.fillPoly(hwq, [np.round(parts.jack_polygon(JACK)).astype(np.int32)], 1)
cv2.rectangle(hwq, (bx0 - 2, by0 - 6), (bx1 + 6, by1 + 6), 1, -1)
cv2.rectangle(hwq, (int(bx0 - 2), int(by0)), (int(ex1_ + 2), int(ey1_ + 2)), 1, -1)
cv2.polylines(hwq, [np.array(CFG['arm']['path'], np.int32)], False, 1, 12)
hwq = hwq.astype(bool)
if DEBUG:
    ov = clean.copy()
    for m_, c_ in (
        (guard_full, (0, 200, 0)),
        (hwq, (0, 0, 255)),
        (hwd, (255, 0, 255)),
        (kmask, (255, 255, 0)),
    ):
        ov[m_] = ov[m_] * 0.5 + np.array(c_) * 0.5
    dbg('masks', ov)

# ---------------------------------------------------------------- 4. dessin
w = lambda v: round(v * S, 2)
out = []
A = out.append

# Vernis : dégradé « sunburst » = couleur fonction de la distance au bord (adoucie), calée sur la
# photo ; reflets et ombres du bord arrondi = écart à ce modèle, déroulé le long du bord et lissé.
D = distance_transform_edt(bodyS)
F = gaussian_filter(D, 25)
gl = (SATc < 0.45) & (Lc > 70)
keep_out = morph(guard_full, cv2.MORPH_DILATE, 4) | morph(hwq, cv2.MORPH_DILATE, 4) | neck_all
qc, med = lib.tone_curve(
    F, clean, bodyS & ~morph(keep_out, cv2.MORPH_DILATE, 6) & ~gl & (D > 2), q=0.6
)
med = np.maximum.accumulate(med, 0)
model = np.stack([np.interp(F, qc, med[:, k]) for k in range(3)], -1)
rr = lib.rim_residual(clean, model, Qb, D, bodyS & ~keep_out, R=bc['rim'], sig_s=bc['rim_smooth'])
cd = np.r_[0, np.cumsum(np.linalg.norm(np.diff(med, axis=0), axis=1))]
tl = np.interp(np.linspace(0, cd[-1], bc['levels'] + 1)[1:-1], cd, qc)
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
    [4, 9, 15, 22, 30, 40, 52, 66, 82, 100, 122, -5, -11],
    0.35,
    1.2,
    0.35,
    S,
    1,
    10,
)
amber = float(np.interp(0.6 * cd[-1], cd, qc))  # niveau à partir duquel le bois se voit
d_amber = lib.field_fit(Fx, amber, 4.0, 0.5, S, 1)
ys_b, xs_b = np.nonzero(bodyS & (F > amber))
ASH = [
    ('#b9540a', ('.1', '.16', '.22'), 90, 0.4, 1.6, 50, 220),
    ('#ffb54a', ('.1', '.16'), 40, 0.6, 2.2, 60, 200),
]
body_grain = lib.grain_lenses(
    47,
    w(xs_b.min()),
    w(xs_b.max()),
    lambda X: w(ys_b.min()),
    lambda X: w(ys_b.max()),
    ASH,
    slope=(-0.002, 0.002),
)
# Frêne sous le vernis : fibres longues en lignes de niveau (pores sombres, quelques fils clairs),
# par-dessus le dégradé (hors flou) ; vernis brillant = reflets doux en dégradés radiaux.
by_, bx_ = np.nonzero(bodyS)
BB = (w(bx_.min()), w(by_.min()), w(bx_.max()), w(by_.max()))
ASH_LINES = [
    ('#4a1000', '.16', '.32', 5),
    ('#5c1a00', '.12', '.7', 1.2),
    ('#ffc46a', '.13', '.45', 1.6),
]
body_grain = lib.iso_grain(
    47, BB, ASH_LINES, spacing=(3.0, 8.0), warp=((28.0, 110.0), (2.6, 30.0)), seg=(80.0, 320.0)
)
bw_, bh_ = BB[2] - BB[0], BB[3] - BB[1]
GLOSS = [
    (0.46, 0.15, 0.33, 0.045, 9, 1.0),
    (0.33, 0.9, 0.22, 0.03, 3, 0.8),
    (0.12, 0.55, 0.035, 0.2, 4, 0.7),
    (0.62, 0.58, 0.1, 0.03, -18, 0.5),
]
body_gloss = ''.join(
    f'<ellipse cx="{BB[0] + bw_ * gx:.1f}" cy="{BB[1] + bh_ * gy:.1f}" rx="{bw_ * rx:.1f}" ry="{bh_ * ry:.1f}" transform="rotate({ga} {BB[0] + bw_ * gx:.1f} {BB[1] + bh_ * gy:.1f})" fill="url(#ig-gloss)" opacity="{go}"/>'
    for gx, gy, rx, ry, ga, go in GLOSS
)
print('vernis', len(sun), 'paliers,', len(rim), 'reflets')

# Contours principaux (contrat avec le moteur : ia-body, ia-head, ia-fb ; ia-guard).
d_body = lib.fit_closed(Qb, 0.35, 2, S)
Pg = max(lib.contours(guard_full, 0.8), key=lambda c: abs(lib.area(c)))
d_guard = lib.smooth_fit(Pg, gc['smooth'], 0.35, 2, S)
# Tête : silhouette de la photo, prolongée sous le sillet et la touche (ses coins arrondis y restent
# cachés) ; au-dessus du bord droit, les clés et leurs tiges sont retirées (bord = droite mesurée).
kx0 = min(k[0] for k in keys) - KRX - 6
kx1 = min(max(k[0] for k in keys) + KRX * 0.6, ex_.max())
headS = (sil & (XX > nut[1] - 0.5)) | (strip & (XX > nut[0] - 20) & (XX <= nut[1] + 2))
headS &= ~((XX >= kx0) & (XX <= kx1) & (YY < edge_y(XX)))
headS = largest(morph(headS, cv2.MORPH_OPEN, 2), 1000)
Ph = max(lib.contours(headS, 0.8), key=lambda c: abs(lib.area(c)))
Ph, hh = lib.resample(Ph, 0.5, True)
Ph = lib.gsmooth(Ph, 3.0, hh, True)
# Le lissage arrondit le creux tête/manche vers l'extérieur : sous le sillet et la touche, le
# contour reste entre les bords mesurés du manche (sinon une marche dépasse de la touche).
u = Ph[:, 0] < nut[1]
Ph[u, 1] = np.clip(Ph[u, 1], top(Ph[u, 0]) + 0.6, bot(Ph[u, 0]) - 0.6)
d_head = lib.fit_closed(Ph, 0.3, 2, S)


def fb_outline():
    """Touche tracée depuis ses mesures : bords droits, bout arrondi côté corps (courbe relevée),
    coins légèrement arrondis côté sillet."""
    ys = np.linspace(top(fb_start), bot(fb_start), 40)
    end = [(fb_end_x(y), y) for y in ys]
    (ex0, ey0), (ex1, ey1) = end[0], end[-1]
    rc = 1.6
    d = f'M{w(ex0)} {w(top(ex0))}'
    d += f'L{w(nut[0] - rc)} {w(top(nut[0] - rc))}Q{w(nut[0])} {w(top(nut[0]))} {w(nut[0])} {w(top(nut[0]) + rc)}'
    d += f'L{w(nut[0])} {w(bot(nut[0]) - rc)}Q{w(nut[0])} {w(bot(nut[0]))} {w(nut[0] - rc)} {w(bot(nut[0] - rc))}'
    d += f'L{w(ex1)} {w(bot(ex1))}'
    E = np.array([[x, y] for x, y in end[::-1]]) * S
    return d + ''.join(lib.catmull(E, False, 2)) + 'Z'


d_fb = fb_outline()

# Touche et tête : érable clair, frettes, repères et logos retirés, veinage vectoriel.
fb_cover = np.zeros((H, W), np.uint8)
for f_ in frets:
    fb_cover[:, int(f_) - 4 : int(f_) + 5] = 1
for x, y, r, k in inlays:
    cv2.circle(fb_cover, (int(round(x)), int(round(y))), int(r + 3), 1, -1)
fb_cover = fb_cover.astype(bool) & fretboard
# Bois clair : dégradé lisse le long du manche, mesuré entre les frettes (aucune tache sombre :
# les résidus de frettes et de cordes effacées salissaient les cases).
fb_ramp = lib.color_ramp(
    clean,
    fretboard & ~morph(fb_cover, cv2.MORPH_DILATE, 3) & ~morph(~strip, cv2.MORPH_DILATE, 3),
    fretboard,
    axis=(1, 0),
    deg=2,
)
# Veinage discret : des bandes sombres larges ou trop opaques ternissent le bois clair.
MAPLE = [
    ('#c07a22', ('.06', '.09'), 10, 2.5, 6, 120, 260),
    ('#ffe2a8', ('.1', '.16'), 8, 2, 5, 100, 220),
    ('#9a5a14', ('.1', '.15', '.2'), 70, 0.2, 0.6, 40, 180),
    ('#a86a20', ('.08', '.12'), 50, 0.12, 0.4, 25, 120),
]
fb_grain = lib.grain_lenses(
    41, w(fb_start), w(nut[0]), lambda X: top(X / S) * S, lambda X: bot(X / S) * S, MAPLE
)
hcov = headS & ~(
    hwd & ~morph(head & ((CHROMA < 50) | (Lc < 70)), cv2.MORPH_DILATE, 3)
)  # bagues, guide, fente
# Même principe pour la tête (l'ombre de la jonction avec le manche et celles des bagues sont écartées).
head_ramp = lib.color_ramp(
    clean, hwd & ~hcov & ~morph(~headS, cv2.MORPH_DILATE, 4) & (XX > nut[1] + 3), headS, deg=2
)
hy = np.nonzero(headS)[0]
hx = np.nonzero(headS)[1]
HB = (w(nut[1]) - 2, w(hy.min()), w(hx.max()), w(hy.max()))
# Érable de la tête : fibres fines et serrées, légères ondes ; bord arrondi (liseré clair, ombre
# douce à l'intérieur) et vernis brillant.
MAPLE_LINES = [
    ('#9a5512', '.13', '.22', 5),
    ('#b0661a', '.1', '.5', 1.2),
    ('#fff0cc', '.2', '.35', 1.8),
]
head_grain = lib.iso_grain(
    43, HB, MAPLE_LINES, spacing=(2.2, 5.5), warp=((7.0, 70.0), (1.4, 20.0)), seg=(40.0, 200.0)
)
hw_, hh_ = HB[2] - HB[0], HB[3] - HB[1]
head_gloss = ''.join(
    f'<ellipse cx="{HB[0] + hw_ * gx:.1f}" cy="{HB[1] + hh_ * gy:.1f}" rx="{hw_ * rx:.1f}" ry="{hh_ * ry:.1f}" transform="rotate({ga} {HB[0] + hw_ * gx:.1f} {HB[1] + hh_ * gy:.1f})" fill="url(#ig-gloss)" opacity="{go}"/>'
    for gx, gy, rx, ry, ga, go in [
        (0.5, 0.42, 0.42, 0.07, 17, 0.9),
        (0.75, 0.82, 0.18, 0.05, 4, 0.6),
    ]
)
head_edge = (
    '<use href="#ia-head" fill="none" stroke="#7a3d08" stroke-opacity=".22" stroke-width="5"/>'
    '<use href="#ia-head" fill="none" stroke="#fff3d6" stroke-opacity=".45" stroke-width="1.1"/>'
)

# Cordes : y de chaque corde au chevalet (pontets).
string_y = [a * CFG['bridge']['hole_x'] + b for a, b in string_lines]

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
    f"<!-- {CFG['label']} dessinée d'après {CFG['photo']} par tools/anatomy/guitar6.py. Sans marque. Identifiants utiles : ia-body, ia-head, ia-fb, ia-guard (contours), ia-strings, ia-frets, ia-inlays, ia-nut. -->"
)
A('<defs>')
for i, d in (('ia-body', d_body), ('ia-guard', d_guard), ('ia-head', d_head), ('ia-fb', d_fb)):
    A(f'<path id="{i}" d="{d}"/>')
for i in ('body', 'guard', 'head', 'fb'):
    A(f'<clipPath id="ic-{i}"><use href="#ia-{i}"/></clipPath>')
A(f'<clipPath id="ic-amber"><path d="{d_amber}"/></clipPath>')
A(
    '<filter id="if-body" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2"/></filter>'
)
A(
    '<filter id="if-rim" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation=".9"/></filter>'
)
A(lib.ramp_svg('ig-fbwood', fb_ramp, S) + lib.ramp_svg('ig-headwood', head_ramp, S))
# Frettes : teinte unie et reflet très fin et discret (une âme claire large sur un fond sombre
# changeait de teinte d'une frette à l'autre selon sa position sur la grille des pixels).
A(
    '<linearGradient id="ig-fret" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6a6156"/><stop offset=".3" stop-color="#a59e93"/><stop offset=".5" stop-color="#d4cfc6"/><stop offset=".7" stop-color="#a59e93"/><stop offset="1" stop-color="#6a6156"/></linearGradient>'
)
A(
    '<radialGradient id="ig-gloss"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".5" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
)
A(
    '<filter id="ig-nacre" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".3 .55" numOctaves="2" seed="11" result="n"/><feColorMatrix in="n" type="matrix" values=".62 .25 0 0 -.3  .38 .75 0 0 -.36  .62 .44 0 0 -.3  0 0 0 0 1" result="cs"/><feTurbulence type="turbulence" baseFrequency=".45 .28" numOctaves="2" seed="3" result="v"/><feColorMatrix in="v" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.6 0 0 0 -.12" result="m0"/><feGaussianBlur in="m0" stdDeviation=".08" result="m"/><feComposite in="cs" in2="m" operator="in" result="nac"/><feColorMatrix in="v" type="matrix" values="0 0 0 0 .55  0 0 0 0 .64  0 0 0 0 .7  3.2 0 0 0 -1.45" result="sh"/><feMerge result="all"><feMergeNode in="nac"/><feMergeNode in="sh"/></feMerge><feComposite in="all" in2="SourceAlpha" operator="in" result="clip"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="clip"/></feMerge></filter>'
)
A(
    '<radialGradient id="ig-truss" cx=".3" cy=".45" r=".8"><stop offset="0" stop-color="#3b2a1e"/><stop offset=".6" stop-color="#160f0a"/><stop offset="1" stop-color="#0a0705"/></radialGradient>'
)
A(
    '<linearGradient id="ig-guard" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#f3f0e8"/><stop offset="1" stop-color="#e6e1d4"/></linearGradient>'
)
A(parts.DEFS)
A('</defs>')
# Corps
A(
    f'<g id="ia-body-art"><use href="#ia-body" fill="{col(qc[0])}"/><g clip-path="url(#ic-body)"><g filter="url(#if-body)">'
    + ''.join(f'<path d="{d}" fill="{c}"/>' for d, c in sun)
    + f'</g>{body_grain}<g filter="url(#if-rim)">'
    + ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in rim)
    + f'</g>{body_gloss}</g>'
)
A(
    parts.jack_plate(JACK)
    + ''.join(parts.strap_button(**b_) for b_ in CFG['strap_buttons'])
    + '</g>'
)
# Plaque : face claire, chanfrein (liseré clair puis pli noir).
A(
    f'<g id="ia-guard-art"><use href="#ia-guard" fill="url(#ig-guard)"/><g clip-path="url(#ic-guard)" fill="none">'
    f'<use href="#ia-guard" stroke="#35312d" stroke-width="{2 * (gc["bevel"] + gc["ply"]) * S:.2f}"/>'
    f'<use href="#ia-guard" stroke="#f7f4ee" stroke-width="{2 * gc["bevel"] * S:.2f}"/></g>'
    f'<use href="#ia-guard" fill="none" stroke="#5a1a10" stroke-opacity=".45" stroke-width=".3"/></g>'
)
# Accastillage du corps : chevalet, micros, boutons, sélecteur, vis, puis le levier par-dessus.
A('<g id="ia-hardware">' + parts.trem_bridge(CFG['bridge'], string_y))
for p in pk:
    ang = math.degrees(math.atan2(-p['ax'][0], p['ax'][1]))
    poles = [p['c'] + p['ax'] * t + p['pe'] * p['p'] for t in p['t']]
    A(parts.pickup(p['c'][0], p['c'][1], 2 * PK_HW, 2 * PK_HL, ang, poles, POLE_R))
A(''.join(parts.knob(x, y, CFG['knobs']['r']) for x, y in CFG['knobs']['at']))
A(parts.switch(CFG['switch']['slot'], CFG['switch']['tip']))
A(''.join(parts.screw(x, y, CFG['screws']['r']) for x, y in screws))
ar = CFG['arm']
A(parts.arm(ar['path'], ar['width'], ar['tip'], ar['tip_width']) + '</g>')
# Tête (sous la touche et le sillet)
tx0, tcy, tx1, tth = truss
r_ = tth / 2 * S
x0_, x1_, cy_ = w(tx0) + r_, w(tx1), w(tcy)
truss_svg = (
    f'<path d="M{x0_:.2f} {cy_ - r_:.2f}C{x0_ + (x1_ - x0_) * 0.45:.2f} {cy_ - r_:.2f} {x1_ - (x1_ - x0_) * 0.2:.2f} {cy_ - r_ * 0.25:.2f} {x1_:.2f} {cy_:.2f}'
    f'C{x1_ - (x1_ - x0_) * 0.2:.2f} {cy_ + r_ * 0.25:.2f} {x0_ + (x1_ - x0_) * 0.45:.2f} {cy_ + r_:.2f} {x0_:.2f} {cy_ + r_:.2f}A{r_:.2f} {r_:.2f} 0 0 1 {x0_:.2f} {cy_ - r_:.2f}Z" fill="url(#ig-truss)"/>'
    f'<ellipse cx="{x0_ + r_ * 0.6:.2f}" cy="{cy_ - r_ * 0.1:.2f}" rx="{r_ * 1.1:.2f}" ry="{r_ * 0.35:.2f}" fill="#8a7663" fill-opacity=".28"/>'
)
A(f'<g id="ia-head-art">')
for kx, ky, *_ in keys:
    ke = np.array([kx, ky])
    tt_ = (edge_y(kx) - ky) / nrm[1] + 3  # jusqu'un peu sous le bord de la tête
    A(parts.tuner_key(kx, ky, KRX, KRY, KANG, tuple(ke + nrm * tt_)))
A(
    f'<use href="#ia-head" fill="url(#ig-headwood)"/><g clip-path="url(#ic-head)">{head_grain}{head_edge}{head_gloss}</g>'
    + truss_svg
)
A(''.join(parts.bushing(x, y, CFG['head_hw']['bushing_r']) for x, y in posts) + '</g>')
# Touche
A(
    f'<g id="ia-neck"><use href="#ia-fb" fill="url(#ig-fbwood)"/><g clip-path="url(#ic-fb)"><g>{fb_grain}</g>'
)  # frettes dans la découpe
A('<g id="ia-frets">')
for f_ in frets:
    x = w(f_)
    y0, y1 = w(top(f_)) - 0.5, w(bot(f_)) + 0.5
    A(
        f'<rect x="{x - 1.0:.2f}" y="{y0:.2f}" width="2" height="{y1 - y0:.2f}" fill="#4f483f"/><rect x="{x - 0.3:.2f}" y="{y0:.2f}" width=".5" height="{y1 - y0:.2f}" fill="#d9d4ca" fill-opacity=".35"/>'
    )
A('</g></g>')
A(
    '<g id="ia-inlays" filter="url(#ig-nacre)">'
    + ''.join(
        f'<circle cx="{w(x)}" cy="{w(y)}" r="{w(r)}" fill="#0b0a0a"/>' for x, y, r, k in inlays
    )
    + '</g>'
)
A(
    f'<rect id="ia-nut" x="{w(nut[0])}" y="{w(top(nut[0])) - 0.4:.2f}" width="{w(nut[1] - nut[0])}" height="{w(bot(nut[0]) - top(nut[0])) + 0.8:.2f}" rx=".6" fill="#f4f0e4" stroke="#b9b09a" stroke-width=".3"/>'
)
A('</g>')
# Cordes : ombre portée sur le bois, âme sombre, reflet fin (lisibles même en vue entière).
# Cordes : des pontets au sillet, puis jusqu'à l'axe de leur mécanique ; guide-cordes par-dessus.
sc = CFG['strings']
A('<g id="ia-strings">')
for i, (a, b) in enumerate(string_lines):
    x0, xn = sc['start_x'], nut[1]
    px, py = posts[i]
    sw_ = CFG['string_widths'][i] * S
    d = f'M{w(x0)} {w(a * x0 + b)}L{w(xn)} {w(a * xn + b)}L{w(px)} {w(py)}'
    A(
        f'<g data-string="{sc["count"] - i}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="{d}" stroke="#2a1606" stroke-opacity=".3" stroke-width="{sw_ * 1.5:.2f}" transform="translate(0 {sw_ * 0.6:.2f})"/><path d="{d}" stroke="#7d848b" stroke-width="{sw_:.2f}"/><path d="{d}" stroke="#eef0f2" stroke-width="{sw_ * 0.35:.2f}" transform="translate(0 {-sw_ * 0.17:.2f})"/></g>'
    )
A('</g>')
A(parts.string_tree(*CFG['head_hw']['string_tree']))
A('</svg>')
svg = '\n'.join(out)
svg = lib.optimize_svg(svg, nd_keep=(d_body, d_guard, d_head, d_fb))
import xml.etree.ElementTree as ET

ET.fromstring(svg)  # XML strict : rendu en <img> (raster.py) et dans l'application
dest = ROOT / f'instruments/{CFG["id"]}-anatomy.svg'
dest.write_text(svg)
print(dest.relative_to(ROOT), len(svg) // 1024, 'Ko')

geo = {
    'bounds': vb,
    'nut': [w(nut[0]), w(nut[1])],
    'frets': [[w(f_), w(f_)] for f_ in frets],
    'neck': {'top': [round(at, 6), w(bt)], 'bottom': [round(ab, 6), w(bb)]},
    'stringLines': [[round(a, 6), w(b)] for a, b in string_lines],
    'bridge': w(sc['start_x']),
    'inlays': [[w(x), w(y), w(r), k] for x, y, r, k in inlays],
}
(Path(__file__).parent / f'{CFG["id"]}.geometry.json').write_text(json.dumps(geo, indent=1))
