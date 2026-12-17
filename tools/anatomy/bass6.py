"""Vectorisation de la basse électrique 6 cordes (instruments/bass6-anatomy.svg).

    python tools/anatomy/bass6.py [--root R] [--out D] [--debug D] [--photo P]

Réglages : bass6.json (à côté du script). Méthode : docs/ANIMATIONS.md (Vectorisation), méthode v2
de la guitare 6 cordes : la photo sert seulement à mesurer. Vernis et bois de tête = dégradé lisse
fonction de la distance au bord, calé sur la photo, + reflets du bord déroulés le long du contour
+ figure ondée vectorielle ; accastillage noir dessiné en formes nettes, pièces identiques de même
taille ; touche d'une couleur unie (aucune ombre de la photo).
"""

import json, math, sys, random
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
arg = lambda k, d=None: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
ROOT = Path(arg('--root', HERE.parents[1]))
OUT = Path(arg('--out', ROOT / 'instruments'))
DEBUG = Path(arg('--debug')) if '--debug' in sys.argv else None
CFG = json.loads((HERE / 'bass6.json').read_text())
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


def largest(m, min_area=10):
    b = lib.blobs(m, min_area)
    return max(b, key=lambda t: t[1][4])[0] if b else np.zeros_like(m, bool)


def f(v, nd=2):
    s = f'{v:.{nd}f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


w = lambda v: f(v * S)
wn = lambda v: round(v * S, 2)

# ---------------------------------------------------------------- 1. photo redressée
rgb, alpha = lib.load_photo(ROOT / CFG['photo'])
nm = CFG['neck_measure']
(at, bt), (ab, bb) = lib.edge_lines(alpha, *nm['x'], *nm['y'])
angle = math.degrees((math.atan(at) + math.atan(ab)) / 2)
cx0 = (nm['x'][0] + nm['x'][1]) / 2
rgb, alpha = lib.rotate(
    rgb, alpha, angle, (cx0, float(np.polyval([(at + ab) / 2, (bt + bb) / 2], cx0)))
)
(at, bt), (ab, bb) = lib.edge_lines(alpha, *nm['x'], *nm['y'])
top = lambda x: at * x + bt
bot = lambda x: ab * x + bb
H, W = alpha.shape
flat = lib.flatten(rgb, alpha)
L = lib.luminance(flat)
CH = flat.max(2) - flat.min(2)
if '--photo' in sys.argv:
    from PIL import Image

    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA').save(
        arg('--photo'), quality=90
    )
print(f'redressement {angle:+.3f}°, manche haut {at:.5f}x+{bt:.2f}, bas {ab:.5f}x+{bb:.2f}')

# ---------------------------------------------------------------- 2. mesures
fc = CFG['frets']
xs = np.arange(*fc['x'])
prof = np.array([np.median(L[int(top(x)) + 8 : int(bot(x)) - 8, x]) for x in xs])
frets = sorted(
    lib.dark_peaks(-prof, xs, fc['prominence'], fc['distance']), reverse=True
)  # frettes claires
assert len(frets) == fc['count'], (len(frets), frets)
ns = CFG['nut_search']
seg = np.array([np.median(L[int(top(x)) + 8 : int(bot(x)) - 8, x]) for x in range(*ns)])
half = (seg.max() + np.median(prof)) / 2
idx = np.nonzero(seg > half)[0]
i0, i1 = idx.min(), idx.max()
nut = [
    ns[0] + i0 - (seg[i0] - half) / (seg[i0] - seg[i0 - 1]),
    ns[0] + i1 + (seg[i1] - half) / (seg[i1] - seg[i1 + 1]),
]
fs = CFG['fretboard_start_search']
col = np.array([np.median(L[int(top(x)) + 8 : int(bot(x)) - 8, x]) for x in range(*fs)])
thr = (col[:5].mean() + col[-5:].mean()) / 2
k = int(np.argmax(col < thr))
fb_x0 = fs[0] + k - 1 + (col[k - 1] - thr) / (col[k - 1] - col[k])

Hp = lib.highpass(L)
sc = CFG['strings']
spans = np.concatenate([np.arange(a, b, 1.0) for a, b in sc['spans']])
strings = [
    lib.fit_string(
        Hp,
        sc['xa'],
        sc['xb'],
        sc['ya'][0] + sc['ya'][1] * i,
        sc['yb'][0] + sc['yb'][1] * i,
        spans,
        np.array([]),
        span=(4, 4),
    )
    for i in range(sc['count'])
]
xs_, xn_ = sc['saddle_x'], nut[0]
ii = np.arange(len(strings))
ys_ = np.polyval(np.polyfit(ii, [a * xs_ + b for a, b in strings], 1), ii)
yn_ = np.polyval(np.polyfit(ii, [a * xn_ + b for a, b in strings], 1), ii)
mid = lambda x: (top(x) + bot(x)) / 2  # cordes centrées sur l'axe du manche (demande de Clément)
ys_ = ys_ - ys_.mean() + mid(xs_)
yn_ = yn_ - yn_.mean() + mid(xn_)
print(
    'cordes : écart aux pontets',
    [round(float(a * xs_ + b - y), 2) for (a, b), y in zip(strings, ys_)],
    'au sillet',
    [round(float(a * xn_ + b - y), 2) for (a, b), y in zip(strings, yn_)],
)
string_lines = [((n - p) / (xn_ - xs_), p - (n - p) / (xn_ - xs_) * xs_) for p, n in zip(ys_, yn_)]

smask = np.zeros((H, W), np.uint8)
for a, b in strings:
    cv2.line(
        smask,
        (0, int(round(b * 16))),
        (W * 16, int(round((a * W + b) * 16))),
        255,
        5,
        cv2.LINE_AA,
        shift=4,
    )
smask = (smask > 0) & (alpha > 0.5)
clean = cv2.inpaint(
    np.clip(flat, 0, 255).astype(np.uint8), smask.astype(np.uint8), 4, cv2.INPAINT_TELEA
).astype(np.float32)
Lc = lib.luminance(clean)

YY, XX = np.mgrid[0:H, 0:W]
sil = alpha > 0.5
strip = (YY >= top(XX) - 0.5) & (YY <= bot(XX) + 0.5)
fretboard = strip & (XX >= fb_x0) & (XX <= nut[0])

# Repères : taches claires rondes sur la touche.
inl = []
band = fretboard & (YY > top(XX) + 3) & (YY < bot(XX) - 3)
for m, st in lib.blobs(band & (Lc > CFG['inlays']['threshold']), 25):
    x0, y0, ww, hh, a = st
    if abs(ww - hh) > 4 or ww > 18:
        continue
    yy, xx = np.nonzero(m)
    inl.append([float(xx.mean()), float(yy.mean()), (ww + hh) / 4])
inl.sort()
INL_R = float(np.median([r for *_, r in inl])) + 0.3
fret_of = lambda x: (
    next(k for k in range(1, len(frets) + 1) if frets[k - 1] < x) if x < frets[0] else 1
)
inlays = [[x, y, INL_R, fret_of(x)] for x, y, r in inl]
print(
    'frettes',
    len(frets),
    'sillet',
    np.round(nut, 2),
    'bout de touche',
    round(fb_x0, 2),
    'repères',
    [(round(x), round(y), k) for x, y, r, k in inlays],
    'r',
    round(INL_R, 2),
)

# ---------------------------------------------------------------- 3. masques


def junction(side):
    for x in range(int(fb_x0) + 20, int(nut[0])):
        y = int(top(x) - 3) if side == 'up' else int(bot(x) + 3)
        if alpha[y, x] < 0.5:
            return x
    return int(nut[0])


x_join = min(junction('up'), junction('down'))
body = sil & ~(strip & (XX > x_join)) & ~(XX > nut[0])
body = largest(morph(body, cv2.MORPH_OPEN, 3) & body, 1000)
print('jonction', x_join)

# Logos effacés de la tête.
emask = np.zeros((H, W), np.uint8)
for e in CFG['erase']:
    cv2.fillPoly(emask, [np.array(e['poly'], np.int32)], 255)
emask = emask.astype(bool) & sil

# Corps : contour lissé, boutons de sangle effacés (pont tangent).
bc = CFG['body']
Qb = lib.outline(body, bc['smooth'])
for z in CFG['strap_zones'].values():
    Qb = lib.bridge(Qb, z)
Qb = lib.resample(lib.gsmooth(Qb, 3, 1.0, True), 1.0, True)[0]
bodyS = lib.poly_mask(Qb, (H, W)) > 0.5

# Accastillage posé sur le vernis (exclu des mesures de couleur).
br = CFG['bridge']
hwq = np.zeros((H, W), np.uint8)
px0, py0, px1, py1 = br['plate']
cv2.rectangle(hwq, (px0 - 4, py0 - 4), (px1 + 4, py1 + 4), 1, -1)
for x0, y0, x1, y1 in CFG['pickups']['boxes']:
    cv2.rectangle(hwq, (x0 - 4, y0 - 4), (x1 + 4, y1 + 4), 1, -1)
kc = CFG['knobs']
for x, y, back in kc['at']:
    for c_ in ([x, y], back) if back else ([x, y],):
        cv2.circle(hwq, (int(c_[0]), int(c_[1])), int(kc['r_back'] + 6), 1, -1)
        cv2.circle(
            hwq,
            (int(c_[0] + kc['side'][0]), int(c_[1] + kc['side'][1])),
            int(kc['r_back'] + 8),
            1,
            -1,
        )
for x, y, tx, ty in CFG['toggles']['at']:
    cv2.circle(hwq, (x, y), 12, 1, -1)
    cv2.line(hwq, (x, y), (tx, ty), 1, 10)
for z in CFG['strap_zones'].values():
    cv2.rectangle(hwq, (z[0], z[1]), (z[2], z[3]), 1, -1)
hwq = hwq.astype(bool) | strip & (XX > fb_x0 - 4)

# Tête : bois seul (sans clés), prolongé sous le sillet et la touche.
head = sil & (XX > nut[1] - 0.5)
CHc = gaussian_filter(clean.max(2) - clean.min(2), 0.8)
hwd = head & (CHc > 32)
hwd = largest(morph(binary_fill_holes(morph(hwd, cv2.MORPH_CLOSE, 5)), cv2.MORPH_OPEN, 6), 1000)
hwd = binary_fill_holes(morph(hwd, cv2.MORPH_CLOSE, 8))
headS = hwd | (strip & (XX > nut[0] - 20) & (XX <= nut[1] + 4))
headS = largest(morph(headS, cv2.MORPH_OPEN, 2), 1000)
Qh = lib.outline(headS, 3.0)
headS = lib.poly_mask(Qh, (H, W)) > 0.5

# Clés : taches sombres hors du bois de la tête.
keys = []
keym = np.zeros((H, W), bool)
for m, st in lib.blobs(
    sil & ~morph(headS, cv2.MORPH_DILATE, 1) & (XX > nut[1] + 20) & (Lc < 110), 800
):
    keym |= m
    yy, xx = np.nonzero(m)
    up = yy.mean() < (top(xx.mean()) + bot(xx.mean())) / 2
    keys.append(
        {
            'x': float(np.median(xx)),
            'tip': float(yy.min() if up else yy.max()),
            'up': bool(up),
            'w': int(st[2]),
            'area': int(st[4]),
        }
    )
# bois de tête : silhouette de la photo, clés retirées par un pont tangent au contour (comme les
# boutons de sangle), maintenue entre les bords du manche sous le sillet.
kboxes = [lib.blobs(keym, 800)[i][1] for i in range(len(lib.blobs(keym, 800)))]
hsil = (sil & (XX > nut[0] - 20)) & ~(~strip & (XX < nut[1] + 3))
hsil = largest(morph(hsil, cv2.MORPH_OPEN, 1), 1000)
Qh = lib.outline(hsil, 2.0)
for x0, y0, ww, hh, _ in kboxes:
    Qh = lib.bridge(Qh, (x0 - 1, y0 - 1, x0 + ww + 1, y0 + hh + 1), pad=2.0, tension=0.4)
Qh = lib.resample(lib.gsmooth(Qh, 2.0, 1.0, True), 1.0, True)[0]
headS = lib.poly_mask(Qh, (H, W)) > 0.5
keys.sort(key=lambda k: (not k['up'], k['x']))
assert len(keys) == 6, keys
print('clés', [(round(k['x']), round(k['tip']), k['up'], k['w']) for k in keys])

# Cache de tige de réglage : tache noire contre le sillet.
tz = np.zeros((H, W), bool)
tz[int(top(nut[1])) + 18 : int(bot(nut[1])) - 18, int(nut[1]) + 1 : int(nut[1]) + 80] = True
truss_m = largest(morph(morph(tz & (Lc < 45), cv2.MORPH_CLOSE, 3), cv2.MORPH_OPEN, 2), 100)
truss_m = binary_fill_holes(truss_m)
Pt = max(lib.contours(truss_m, 0.8), key=lambda c: abs(lib.area(c)))

posts = []
for px, py in CFG['tuner_posts']:
    win = (slice(py - 18, py + 19), slice(px - 18, px + 19))
    m = Lc[win] < 45
    yy, xx = np.nonzero(m)
    posts.append([float(px - 18 + xx.mean()), float(py - 18 + yy.mean())])
print('axes', [(round(x, 1), round(y, 1)) for x, y in posts])

if DEBUG:
    ov = clean.copy()
    for m_, c_ in (
        (bodyS, (255, 0, 0)),
        (headS, (255, 0, 255)),
        (fretboard, (0, 0, 255)),
        (hwq & bodyS, (0, 200, 0)),
        (truss_m, (255, 255, 0)),
    ):
        ov[m_] = ov[m_] * 0.55 + np.array(c_) * 0.45
    dbg('masks', ov)


# ---------------------------------------------------------------- 4. matières
# Vernis : couleur = fonction de la distance au bord adoucie, calée sur la photo (quantile haut,
# pour ne pas recopier les veines sombres) ; reflets du bord déroulés le long du contour.
D = distance_transform_edt(bodyS)
F = gaussian_filter(D, 25)
keep_out = morph(hwq, cv2.MORPH_DILATE, 4)
fit = bodyS & ~keep_out & (D > 2) & (Lc < 235)
qc, med = lib.tone_curve(F, clean, fit, q=0.55)
med = gaussian_filter(med, (1.2, 0))
med = np.clip(
    med.mean(1, keepdims=True) + 1.12 * (med - med.mean(1, keepdims=True)), 0, 255
)  # mélange des veines → un peu gris
model = np.stack([np.interp(F, qc, med[:, k]) for k in range(3)], -1)
rr = lib.rim_residual(clean, model, Qb, D, bodyS & ~keep_out, R=bc['rim'], sig_s=bc['rim_smooth'])
cd = np.r_[0, np.cumsum(np.linalg.norm(np.diff(med, axis=0), axis=1))]
tl = np.interp(np.linspace(0, cd[-1], bc['levels'] + 1)[1:-1], cd, qc)
col_of = lambda v: lib.hexcol(np.array([np.interp(v, qc, med[:, k]) for k in range(3)]))
Fx = lib.extend(F, bodyS)
sun = [
    (
        lib.field_fit(Fx, t, 2.0, 0.35, S, 1),
        col_of((t + (tl[i + 1] if i + 1 < len(tl) else qc[-1])) / 2),
    )
    for i, t in enumerate(tl)
]
rim = lib.overlay_levels(
    model,
    np.clip(model + rr, 0, 255),
    lib.extend(lib.luminance(rr), bodyS),
    bodyS,
    [5, 11, 18, 27, 38, 52, 68, 88, 110, -6, -13, -22],
    0.35,
    1.2,
    0.35,
    S,
    1,
    10,
)
inner_t = float(np.interp(0.25 * cd[-1], cd, qc))
d_inner = lib.field_fit(Fx, inner_t, 4.0, 0.5, S, 1)
print('vernis', len(sun), 'paliers,', len(rim), 'reflets')


def flames(seed, mask, specs, scale=1.0):
    """Figure d'érable ondé : traits verticaux irréguliers, légèrement ondulés, posés dans mask
    (coordonnées monde), regroupés par couleur, opacité et épaisseur (un chemin par groupe).
    specs : [(couleur, (opacités…), pas horizontal, (épaisseurs…), longueur min, max)]."""
    rnd = random.Random(seed)
    ys, xs = np.nonzero(mask)
    x0, x1 = xs.min() * S, xs.max() * S
    y0, y1 = ys.min() * S, ys.max() * S
    ok = lambda x, y: 0 <= y / S < H and 0 <= x / S < W and mask[int(y / S), int(x / S)]
    layers = {}
    for col_, ops, pitch, widths, lmin, lmax in specs:
        x = x0 + rnd.uniform(0, pitch)
        while x < x1:
            y = y0 - rnd.uniform(0, lmax)
            while y < y1:
                Lg = rnd.uniform(lmin, lmax) * scale
                xa = x + rnd.uniform(-pitch * 0.35, pitch * 0.35)
                sl = rnd.uniform(-0.1, 0.1)
                amp = rnd.uniform(0.25, 1.0) * scale
                pts_ = [
                    (
                        xa
                        + sl * Lg * t
                        + amp * math.sin(t * 6.283 * rnd.uniform(0.6, 1.4) + rnd.uniform(0, 6.3)),
                        y + Lg * t,
                    )
                    for t in (0, 0.25, 0.5, 0.75, 1)
                ]
                if ok(*pts_[2]):
                    d = (
                        'M'
                        + ' '.join(f'{p[0]:.1f} {p[1]:.1f}' for p in pts_[:1])
                        + 'Q'
                        + f'{pts_[1][0]:.1f} {pts_[1][1]:.1f} {pts_[2][0]:.1f} {pts_[2][1]:.1f}'
                        + 'T'
                        + f'{pts_[4][0]:.1f} {pts_[4][1]:.1f}'
                    )
                    layers.setdefault((col_, rnd.choice(ops), rnd.choice(widths)), []).append(d)
                y += Lg + rnd.uniform(1, 8) * scale
            x += pitch * rnd.uniform(0.7, 1.3)
    return ''.join(
        f'<path d="{"".join(ds)}" stroke="{c}" stroke-opacity="{o}" stroke-width="{wd}"/>'
        for (c, o, wd), ds in sorted(layers.items())
    )


def ribbons(seed, mask, pitch, length, wmax, wave, layers_spec, step=6.0):
    """Figure d'érable ondé (coordonnées monde) : rubans verticaux effilés, ondulant tous ensemble
    (champ d'ondulation commun, phase lentement variable en x) ; chaque ruban sombre est bordé
    d'un ruban clair décalé (le chatoiement de l'ondé). Rien n'est relevé sur la photo.
    layers_spec : {'dark': (couleur, opacités), 'light': (couleur, opacités), 'wide': (couleur, opacités)}."""
    rnd = random.Random(seed)
    ys, xs = np.nonzero(mask)
    x0, x1 = xs.min() * S, xs.max() * S
    y0, y1 = ys.min() * S, ys.max() * S
    A1, P1, A2, P2 = wave
    ph = [rnd.uniform(0, 6.3) for _ in range(4)]
    phi1 = lambda x: 2.5 * math.sin(x / 37 + ph[0]) + 1.5 * math.sin(x / 11 + ph[1])
    phi2 = lambda x: 3.0 * math.sin(x / 19 + ph[2]) + 2.0 * math.sin(x / 7 + ph[3])
    disp = lambda x, y: (
        A1 * math.sin(6.283 * y / P1 + phi1(x)) + A2 * math.sin(6.283 * y / P2 + phi2(x))
    )
    ok = lambda x, y: 0 <= y / S < H and 0 <= x / S < W and mask[int(y / S), int(x / S)]
    out = {}

    def poly(cx, ya, yb, wd, shift=0.0):
        n = max(4, int((yb - ya) / step))
        Y = np.linspace(ya, yb, n)
        t = np.linspace(0, 1, n)
        wv = (
            wd
            * np.sin(np.pi * t) ** 0.7
            * (0.75 + 0.25 * np.sin(Y / rnd.uniform(9, 20) + rnd.uniform(0, 6.3)))
        )
        C = np.array([cx + disp(cx, y) for y in Y]) + shift
        le, ri = np.c_[C - wv / 2, Y], np.c_[C + wv / 2, Y][::-1]
        return (
            'M'
            + lib._pt(le[0], 1)
            + ''.join(lib.catmull(le, False, 1))
            + 'L'
            + lib._pt(ri[0], 1)
            + ''.join(lib.catmull(ri, False, 1))
            + 'Z'
        )

    x = x0 + rnd.uniform(0, pitch)
    while x < x1:
        y = y0 - rnd.uniform(0, length[1])
        while y < y1:
            Lg = rnd.uniform(*length)
            cx = x + rnd.uniform(-pitch * 0.2, pitch * 0.2)
            if ok(cx + disp(cx, y + Lg / 2), y + Lg / 2):
                wd = rnd.uniform(wmax * 0.45, wmax)
                k = 'dark'
                out.setdefault(
                    (*layers_spec['dark'][:1], rnd.choice(layers_spec['dark'][1])), []
                ).append(poly(cx, y, y + Lg, wd))
                if rnd.random() < 0.85:
                    lw = wd * rnd.uniform(0.5, 0.9)
                    out.setdefault(
                        (*layers_spec['light'][:1], rnd.choice(layers_spec['light'][1])), []
                    ).append(
                        poly(
                            cx,
                            y + Lg * rnd.uniform(0, 0.15),
                            y + Lg * rnd.uniform(0.85, 1),
                            lw,
                            shift=(wd + lw) / 2 * 0.9,
                        )
                    )
                if rnd.random() < 0.3:
                    out.setdefault(
                        (*layers_spec['wide'][:1], rnd.choice(layers_spec['wide'][1])), []
                    ).append(poly(cx + pitch / 2, y, y + Lg * 1.3, wd * 2.5))
            y += Lg * rnd.uniform(0.55, 0.95)
        x += pitch * rnd.uniform(0.75, 1.25)
    return ''.join(
        f'<path d="{"".join(ds)}" fill="{c}" fill-opacity="{o}"/>'
        for (c, o), ds in sorted(out.items())
    )


def band_chains(G, valid, sign, dy, prom, dist=5, link=3.5, min_pts=3):
    """Bandes verticales de la figure : extrema (minima si sign=-1) de G ligne par ligne tous les dy
    pixels, reliés d'une ligne à l'autre en chaînes (écart ≤ link). Sert à placer les rubans là où
    sont les vraies bandes de l'ondé, sans recopier les pixels."""
    from scipy.signal import find_peaks

    ys, xs = np.nonzero(valid)
    chains, open_ = [], []
    for y in range(int(ys.min()), int(ys.max()) + 1, dy):
        row = valid[y]
        if not row.any():
            continue
        g = np.where(row, sign * G[y], -1e9)
        pk, pr = find_peaks(g, prominence=prom, distance=dist)
        pts = [(float(x), float(g[x])) for x in pk if row[x]]
        nxt = []
        used = set()
        for ch in open_:
            lx = ch[-1][0]
            best = min(
                ((abs(px - lx), i) for i, (px, _) in enumerate(pts) if i not in used), default=None
            )
            if best and best[0] <= link:
                used.add(best[1])
                ch.append((pts[best[1]][0], y, pts[best[1]][1]))
                nxt.append(ch)
            else:
                chains.append(ch)
        for i, (px, v) in enumerate(pts):
            if i not in used:
                nxt.append([(px, y, v)])
        open_ = nxt
    chains += open_
    return [c for c in chains if len(c) >= min_pts]


def figure(img, region, sig_y, sig_x, dy, prom, cols, seed, wscale=1.0):
    """Rubans vectoriels nets posés sur les bandes mesurées de l'ondé (coordonnées monde)."""
    rnd = random.Random(seed)
    Lf = lib.luminance(img)
    G = gaussian_filter(Lf, (sig_y, sig_x)) - gaussian_filter(Lf, (sig_y, sig_x * 5))
    out = {}
    for sign, key in ((-1, 'dark'), (1, 'light')):
        chains = band_chains(G, region, sign, dy, prom)
        depth = np.array([np.mean([p[2] for p in c]) for c in chains])
        qs = np.quantile(depth, [0.33, 0.66])
        col_, ops = cols[key]
        for c, dep in zip(chains, depth):
            P = np.array([(p[0], p[1]) for p in c], float)
            if len(P) >= 3:
                P[:, 0] = gaussian_filter(P[:, 0], 0.8, mode='nearest')
            # prolonge d'un demi-pas aux deux bouts (pointes effilées)
            P = np.vstack([P[0] + (P[0] - P[1]) * 0.5, P, P[-1] + (P[-1] - P[-2]) * 0.5])
            n = len(P)
            t = np.linspace(0, 1, n)
            wd = np.clip(dep / qs[1], 0.5, 1.6) * (6.0 if key == 'dark' else 4.0) * wscale
            wv = (
                wd
                * np.sin(np.pi * t) ** 0.6
                * (0.8 + 0.2 * np.sin(np.arange(n) * rnd.uniform(0.6, 1.4) + rnd.uniform(0, 6.3)))
            )
            le, ri = (
                np.c_[P[:, 0] - wv / 2, P[:, 1]] * S,
                np.c_[P[:, 0] + wv / 2, P[:, 1]][::-1] * S,
            )
            d = (
                'M'
                + lib._pt(le[0], 1)
                + ''.join(lib.catmull(le, False, 1))
                + 'L'
                + lib._pt(ri[0], 1)
                + ''.join(lib.catmull(ri, False, 1))
                + 'Z'
            )
            o = ops[int(np.searchsorted(qs, dep))]
            out.setdefault((col_, o), []).append(d)
    print('  figure', {k: len(v) for k, v in out.items()})
    return ''.join(
        f'<path d="{"".join(ds)}" fill="{c}" fill-opacity="{o}"/>'
        for (c, o), ds in sorted(out.items())
    )


fig_valid = bodyS & ~morph(hwq, cv2.MORPH_DILATE, 5) & (D > 4)
FIG_COL = {'dark': ('#021a3a', ('.2', '.32', '.46')), 'light': ('#b4ecf3', ('.1', '.16', '.24'))}
body_flame = figure(clean, fig_valid, 6, 1.6, 6, 2.5, FIG_COL, 51)

# Tête : même méthode (bois teinté), logos et accastillage remplacés par le bois autour.
Dh = distance_transform_edt(headS)
Fh = gaussian_filter(Dh, 10)
hcov = (Lc < 70) | emask | (CHc < 32)
h_img = lib.fill_smooth(
    clean,
    morph(hcov, cv2.MORPH_DILATE, 3) & headS,
    6,
    valid=headS & ~morph(hcov, cv2.MORPH_DILATE, 3),
)
hfit = headS & ~morph(hcov, cv2.MORPH_DILATE, 3) & (Dh > 2) & (XX > nut[1] + 4)
hq, hmed = lib.tone_curve(Fh, h_img, hfit, bins=30, q=0.35)
hmed = gaussian_filter(hmed, (1.2, 0))
hmed = np.clip(hmed.mean(1, keepdims=True) + 1.2 * (hmed - hmed.mean(1, keepdims=True)), 0, 255)
hmodel = np.stack([np.interp(Fh, hq, hmed[:, k]) for k in range(3)], -1)
hrr = lib.rim_residual(h_img, hmodel, Qh, Dh, headS & (XX > nut[1] + 6), R=9, sig_s=14)
hcd = np.r_[0, np.cumsum(np.linalg.norm(np.diff(hmed, axis=0), axis=1))]
htl = np.interp(np.linspace(0, hcd[-1], 16)[1:-1], hcd, hq)
hcol = lambda v: lib.hexcol(np.array([np.interp(v, hq, hmed[:, k]) for k in range(3)]))
Fhx = lib.extend(Fh, headS)
head_sun = [
    (
        lib.field_fit(Fhx, t, 1.5, 0.3, S, 1),
        hcol((t + (htl[i + 1] if i + 1 < len(htl) else hq[-1])) / 2),
    )
    for i, t in enumerate(htl)
]
head_rim = lib.overlay_levels(
    hmodel,
    np.clip(hmodel + hrr, 0, 255),
    lib.extend(lib.luminance(hrr), headS),
    headS & (XX > nut[1] + 2),
    [6, 14, 26, 42, 62, -8, -18, -32],
    0.4,
    1.0,
    0.3,
    S,
    1,
    6,
)
# Épaisseur de la tête : chant de bois clair visible sur les bords (épaules, pointe). Largeur
# relevée le long du contour (distance jusqu'au vernis bleu), lissée ; la face vernie est le
# contour décalé vers l'intérieur de cette largeur.
Th = np.roll(Qh, -1, 0) - np.roll(Qh, 1, 0)
Th /= np.linalg.norm(Th, axis=1)[:, None]
Nh = np.c_[-Th[:, 1], Th[:, 0]]
if not headS[int(Qh[0, 1] + Nh[0, 1] * 4), int(Qh[0, 0] + Nh[0, 0] * 4)]:
    Nh = -Nh
sw = np.zeros(len(Qh))
for k_, (p, nv) in enumerate(zip(Qh, Nh)):
    if p[0] < nut[1] + 4:
        continue
    for d_ in np.arange(0.5, 16.5, 0.5):
        x_, y_ = p + nv * d_
        c_ = clean[int(round(y_)), int(round(x_))]
        if c_[2] - c_[0] > 25:
            break
    sw[k_] = d_
from scipy.ndimage import median_filter

sw = median_filter(sw, 15, mode='wrap')
sw = gaussian_filter(np.clip(sw - 2.5, 0, 13), 10, mode='wrap')
sw[sw < 0.8] = 0
Qf = Qh + Nh * sw[:, None]
Qf = lib.resample(lib.gsmooth(lib.resample(Qf, 1.0, True)[0], 2.0, 1.0, True), 1.0, True)[0]
faceS = lib.poly_mask(Qf, (H, W)) > 0.5
side_px = clean[
    headS
    & ~morph(faceS, cv2.MORPH_DILATE, 1)
    & (XX > nut[1] + 6)
    & (lib.luminance(clean) > 60)
    & (clean[..., 0] > clean[..., 2])
]
SIDE = (
    np.clip(np.median(side_px, 0) * 1.25, 0, 255)
    if len(side_px) > 20
    else np.array([176, 140, 104])
)
print('chant de tête : largeur max', round(float(sw.max()), 1), 'couleur', lib.hexcol(SIDE))
hdk = morph((Lc < 70) | emask, cv2.MORPH_DILATE, 3) & headS
h_tex = lib.fill_smooth(clean, hdk, 6, valid=headS & ~hdk)
head_flame = ribbons(
    53,
    headS & (Dh > 2) & (XX > nut[1] + 6),
    4.0,
    (50, 120),
    4.8,
    (0.25, 90, 0.12, 22),
    {
        'dark': ('#021a3a', ('.18', '.28', '.38')),
        'light': ('#b8eef5', ('.12', '.18', '.24')),
        'wide': ('#c8f2f7', ('.06',)),
    },
)

# Touche : couleur unie (aucune ombre recopiée), veinage vectoriel discret.
fb_cover = np.zeros((H, W), np.uint8)
for f_ in frets:
    fb_cover[:, int(f_) - 4 : int(f_) + 5] = 1
for x, y, r, k in inlays:
    cv2.circle(fb_cover, (int(round(x)), int(round(y))), int(r + 3), 1, -1)
fb_ok = (
    fretboard
    & ~morph(fb_cover.astype(bool) | smask | (Lc > 110), cv2.MORPH_DILATE, 3)
    & ~morph(~strip, cv2.MORPH_DILATE, 3)
    & (XX > fb_x0 + 6)
)
fb_ramp = lib.color_ramp(clean, fb_ok, fretboard, axis=(1, 0), deg=2)
fbmean = fb_ramp[2][len(fb_ramp[2]) // 2][1]
EBONY = [
    ('#5a3a2a', ('.18', '.26'), 60, 0.25, 0.8, 60, 240),
    ('#120b08', ('.2', '.3'), 60, 0.3, 1.0, 60, 260),
    ('#7a5440', ('.1', '.16'), 25, 0.2, 0.5, 40, 160),
]
fb_grain = lib.grain_lenses(
    41, wn(fb_x0), wn(nut[0]), lambda X: top(X / S) * S, lambda X: bot(X / S) * S, EBONY
)
print('touche', fbmean)

# ---------------------------------------------------------------- 5. pièces (formes nettes, noir mat)
DEFS = (
    '<linearGradient id="ig-sheen" x1="0" y1="0" x2="1" y2=".35"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".35" stop-color="#fff" stop-opacity=".03"/><stop offset=".55" stop-color="#fff" stop-opacity=".1"/><stop offset=".62" stop-color="#fff" stop-opacity=".02"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
    '<radialGradient id="ig-nut" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#77777d"/><stop offset=".45" stop-color="#2a2a2e"/><stop offset="1" stop-color="#0b0b0c"/></radialGradient>'
    '<linearGradient id="ig-lever" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a8a90"/><stop offset=".35" stop-color="#2c2c30"/><stop offset="1" stop-color="#0b0b0c"/></linearGradient>'
    '<linearGradient id="ig-blk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b3b3f"/><stop offset=".45" stop-color="#1d1d20"/><stop offset="1" stop-color="#0c0c0d"/></linearGradient>'
    '<linearGradient id="ig-pk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#29292c"/><stop offset=".12" stop-color="#1c1c1e"/><stop offset=".88" stop-color="#151517"/><stop offset="1" stop-color="#0b0b0c"/></linearGradient>'
    '<radialGradient id="ig-pole" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="#d9d9d4"/><stop offset=".55" stop-color="#9c9d99"/><stop offset="1" stop-color="#5d5f5d"/></radialGradient>'
    '<radialGradient id="ig-knobtop" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#3f3f43"/><stop offset=".6" stop-color="#1e1e21"/><stop offset="1" stop-color="#101012"/></radialGradient>'
    '<linearGradient id="ig-rail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#55555a"/><stop offset=".5" stop-color="#3c3c40"/><stop offset="1" stop-color="#2a2a2e"/></linearGradient>'
    '<linearGradient id="ig-saddle" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a3e"/><stop offset=".25" stop-color="#232326"/><stop offset="1" stop-color="#121214"/></linearGradient>'
    '<linearGradient id="ig-strap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3c3c40"/><stop offset=".35" stop-color="#6a6a70"/><stop offset=".6" stop-color="#1c1c1f"/><stop offset="1" stop-color="#0a0a0b"/></linearGradient>'
    '<linearGradient id="ig-fret" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d8f8f"/><stop offset=".45" stop-color="#f1f1ee"/><stop offset="1" stop-color="#a3a5a4"/></linearGradient>'
    '<radialGradient id="ig-dot" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fbfbf8"/><stop offset=".7" stop-color="#dcdcd6"/><stop offset="1" stop-color="#b9bab5"/></radialGradient>'
    '<linearGradient id="ig-key" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2c2c30"/><stop offset=".35" stop-color="#404045"/><stop offset=".6" stop-color="#1a1a1d"/><stop offset="1" stop-color="#0b0b0c"/></linearGradient>'
    '<radialGradient id="ig-post" cx=".38" cy=".34" r=".8"><stop offset="0" stop-color="#4a4a4f"/><stop offset=".6" stop-color="#1b1b1e"/><stop offset="1" stop-color="#09090a"/></radialGradient>'
)


def tr(x, y, rot=0):
    return f'translate({w(x)} {w(y)})' + (f' rotate({f(rot, 1)})' if rot else '')


def hexscrew(x, y, r):
    R = r * S
    return f'<circle cx="{w(x)}" cy="{w(y)}" r="{f(R)}" fill="#0b0b0c" stroke="#4b4b50" stroke-width=".2"/><circle cx="{f(x * S - R * 0.2)}" cy="{f(y * S - R * 0.25)}" r="{f(R * 0.35)}" fill="#c9c9ce" fill-opacity=".7"/>'


def bridge(c, sy):
    """Chevalet à pontets individuels : platine noire, rail gauche, six pontets identiques
    (deux vis de hauteur, contact de corde, ressort de réglage d'octave)."""
    x0, y0, x1, y1 = c['plate']
    g = [
        f'<rect x="{w(x0)}" y="{w(y0)}" width="{w(x1 - x0)}" height="{w(y1 - y0)}" rx="1.2" fill="#121214" stroke="#050506" stroke-width=".35"/>',
        f'<rect x="{w(x0)}" y="{w(y0)}" width="{w(c["rail"])}" height="{w(y1 - y0)}" rx="1.2" fill="url(#ig-rail)"/>',
        f'<path d="M{w(x0 + 1.5)} {w(y0 + 3)}V{w(y1 - 3)}" stroke="#8a8a90" stroke-opacity=".6" stroke-width=".45"/>',
        f'<path d="M{w(x0 + 1)} {w(y0 + 0.8)}H{w(x1 - 2)}" stroke="#56565c" stroke-opacity=".7" stroke-width=".4"/>',
    ]
    sx0, sx1 = c['saddle']
    h = c['saddle_h']
    a, b = c['spring']
    for y in sy:
        g.append(
            f'<rect x="{w(sx0)}" y="{w(y - h / 2)}" width="{w(sx1 - sx0)}" height="{w(h)}" rx=".8" fill="url(#ig-saddle)" stroke="#050506" stroke-width=".3"/>'
        )
        g.append(
            f'<path d="M{w(sx0 + 2)} {w(y - h / 2 + 1)}H{w(sx1 - 2)}" stroke="#6a6a70" stroke-opacity=".55" stroke-width=".35"/>'
        )
        g.append(hexscrew(sx0 + 22, y - 5.5, 3.3) + hexscrew(sx0 + 62, y - 5.5, 3.3))
        g.append(
            f'<rect x="{w(sx0 + 37)}" y="{w(y - 3.2)}" width="{w(9)}" height="{w(6.4)}" rx=".5" fill="#c9cac6" stroke="#55565a" stroke-width=".2"/>'
            f'<rect x="{f((sx0 + 38) * S)}" y="{f((y - 2.6) * S)}" width="{f(7 * S)}" height="{f(1.6 * S)}" rx=".3" fill="#fff" fill-opacity=".9"/>'
            f'<path d="M{w(sx0 + 3)} {w(y + h / 2 - 2)}H{w(sx1 - 3)}" stroke="#000" stroke-opacity=".6" stroke-width=".4"/>'
            f'<rect x="{w(sx0)}" y="{w(y - h / 2)}" width="{w(sx1 - sx0)}" height="{w(h)}" rx=".8" fill="url(#ig-sheen)"/>'
        )
        ys_ = y + c['spring_dy']
        g.append(
            f'<path d="M{w(a)} {w(ys_)}H{w(b)}" stroke="#2a2a2c" stroke-width="{f(3.6 * S)}"/>'
            f'<path d="M{w(a)} {w(ys_)}H{w(b)}" stroke="#eeeeea" stroke-width="{f(3.2 * S)}" stroke-dasharray=".55 .5"/>'
        )
    g.append(
        f'<rect x="{w(x0)}" y="{w(y0)}" width="{w(x1 - x0)}" height="{w(y1 - y0)}" rx="1.2" fill="url(#ig-sheen)"/>'
        f'<path d="M{w(x0 + c["rail"])} {w(y0 + 1)}V{w(y1 - 1)}" stroke="#000" stroke-opacity=".7" stroke-width=".5"/>'
        f'<path d="M{w(x1 - 0.8)} {w(y0 + 3)}V{w(y1 - 3)}" stroke="#6e6e74" stroke-opacity=".6" stroke-width=".35"/>'
    )
    return ''.join(g)


def pickup(box, sy, xc, dy, r, dx):
    """Micro double bobinage à capot noir : 2 colonnes de plots, une paire de plots de part et
    d'autre de chaque corde ; vis de fixation en haut et en bas."""
    x0, y0, x1, y1 = box
    g = f'<rect x="{w(x0)}" y="{w(y0)}" width="{w(x1 - x0)}" height="{w(y1 - y0)}" rx="2.2" fill="url(#ig-pk)" stroke="#050506" stroke-width=".35"/>'
    g += f'<rect x="{f(x0 * S + 0.5)}" y="{f(y0 * S + 0.5)}" width="{f((x1 - x0) * S - 1)}" height="{f((y1 - y0) * S - 1)}" rx="1.8" fill="none" stroke="#4a4a50" stroke-opacity=".55" stroke-width=".3"/>'
    for y in sy:
        for xx in (xc - dx, xc + dx):
            for yy in (y - dy, y + dy):
                g += (
                    f'<circle cx="{w(xx)}" cy="{w(yy)}" r="{w(r)}" fill="url(#ig-pole)" stroke="#2c2d2e" stroke-width=".22"/>'
                    f'<circle cx="{f((xx - r * 0.3) * S)}" cy="{f((yy - r * 0.35) * S)}" r="{f(r * S * 0.22)}" fill="#fff" fill-opacity=".55"/>'
                )
    for yy in (y0 + 7, y1 - 7):
        g += hexscrew(xc, yy, 3.2)
    g += (
        f'<rect x="{w(x0)}" y="{w(y0)}" width="{w(x1 - x0)}" height="{w(y1 - y0)}" rx="2.2" fill="url(#ig-sheen)"/>'
        f'<path d="M{f(x0 * S + 1.6)} {f(y0 * S + 0.55)}H{f(x1 * S - 1.6)}" stroke="#fff" stroke-opacity=".45" stroke-width=".35" stroke-linecap="round"/>'
        f'<path d="M{f(x0 * S + 0.55)} {f(y0 * S + 1.6)}V{f(y1 * S - 1.6)}" stroke="#fff" stroke-opacity=".22" stroke-width=".3" stroke-linecap="round"/>'
    )
    return g


def knob(x, y, r, side, back=None, rb=None):
    """Bouton noir cylindrique vu de biais (flanc décalé de side), repère crème ; bouton double :
    une jupe plus large derrière."""
    g = ''
    for cx_, cy_, R in ([(back[0], back[1], rb)] if back else []) + [(x, y, r)]:
        sx_, sy_ = cx_ + side[0], cy_ + side[1]
        g += (
            f'<circle cx="{w(sx_ + 1.5)}" cy="{w(sy_ + 2)}" r="{w(R + 1)}" fill="#04131f" fill-opacity=".35"/>'
            f'<path d="M{w(cx_)} {w(cy_)}L{w(sx_)} {w(sy_)}" stroke="#0e0e10" stroke-width="{w(2 * R)}" stroke-linecap="round"/>'
            f'<circle cx="{w(cx_)}" cy="{w(cy_)}" r="{w(R)}" fill="url(#ig-knobtop)" stroke="#050506" stroke-width=".3"/>'
            f'<path d="M{w(cx_ - R * 0.72)} {w(cy_ + R * 0.55)}A{w(R * 0.9)} {w(R * 0.9)} 0 0 0 {w(cx_ + R * 0.2)} {w(cy_ + R * 0.88)}" fill="none" stroke="#c9d6dc" stroke-opacity=".55" stroke-width=".45" stroke-linecap="round"/>'
            f'<path d="M{w(cx_)} {w(cy_ - R * 0.88)}V{w(cy_ - R * 0.42)}" stroke="#efe3b8" stroke-width="{f(R * S * 0.16)}" stroke-linecap="round"/>'
        )
    return g


def toggle(x, y, tx, ty, r):
    """Mini-interrupteur : ombre portée, rondelle, écrou hexagonal bombé, levier effilé brillant
    terminé par une olive."""
    R = r * S
    a = math.atan2(ty - y, tx - x)
    L_ = math.hypot(tx - x, ty - y) * S
    hexp = ' '.join(
        f'{f(R * math.cos(math.radians(30 + 60 * i)))} {f(R * math.sin(math.radians(30 + 60 * i)))}'
        for i in range(6)
    )
    lev = f'M0 {f(-R * 0.3)}L{f(L_)} {f(-R * 0.2)}L{f(L_)} {f(R * 0.2)}L0 {f(R * 0.3)}Z'
    return (
        f'<g transform="{tr(x, y)}">'
        f'<ellipse cx="{f(R * 0.35)}" cy="{f(R * 0.45)}" rx="{f(R * 1.2)}" ry="{f(R * 1.05)}" fill="#021428" fill-opacity=".35"/>'
        f'<g transform="rotate({f(math.degrees(a), 1)})"><path d="{lev}" transform="translate(.5 .6)" fill="#021428" fill-opacity=".35"/></g>'
        f'<circle r="{f(R * 1.12)}" fill="#141416" stroke="#5c5c62" stroke-width=".25"/>'
        f'<polygon points="{hexp}" fill="url(#ig-nut)" stroke="#000" stroke-width=".25"/>'
        f'<path d="M{f(-R * 0.75)} {f(-R * 0.45)}L0 {f(-R * 0.87)}L{f(R * 0.75)} {f(-R * 0.45)}" fill="none" stroke="#c4c4ca" stroke-opacity=".7" stroke-width=".3" stroke-linejoin="round"/>'
        f'<g transform="rotate({f(math.degrees(a), 1)})"><path d="{lev}" fill="url(#ig-lever)" stroke="#000" stroke-width=".25"/>'
        f'<path d="M{f(R * 0.3)} {f(-R * 0.14)}L{f(L_ - 0.4)} {f(-R * 0.1)}" stroke="#d0d0d6" stroke-opacity=".75" stroke-width=".28" stroke-linecap="round"/>'
        f'<circle cx="{f(L_)}" r="{f(R * 0.38)}" fill="url(#ig-nut)" stroke="#000" stroke-width=".2"/>'
        f'<circle cx="{f(L_ - R * 0.12)}" cy="{f(-R * 0.14)}" r="{f(R * 0.12)}" fill="#fff" fill-opacity=".8"/></g>'
        f'<circle r="{f(R * 0.28)}" fill="#050506"/></g>'
    )


def strap_button(base, angle, length, head, neck):
    bx, by = base
    L_, Hh, Nn = length * S, head * S / 2, neck * S / 2
    hd = min(L_ * 0.35, 3.4)
    d = (
        f'M0 {f(-Nn)}L{f(L_ - hd)} {f(-Hh * 0.55)}L{f(L_ - hd)} {f(-Hh)}Q{f(L_)} {f(-Hh)} {f(L_)} 0Q{f(L_)} {f(Hh)} {f(L_ - hd)} {f(Hh)}'
        f'L{f(L_ - hd)} {f(Hh * 0.55)}L0 {f(Nn)}Z'
    )
    return (
        f'<g transform="{tr(bx, by, angle)}"><path d="{d}" fill="url(#ig-strap)" stroke="#050506" stroke-width=".35"/>'
        f'<path d="M{f(L_ * 0.1)} {f(-Nn * 0.4)}L{f(L_ - hd)} {f(-Hh * 0.35)}" stroke="#9a9aa0" stroke-opacity=".7" stroke-width="{f(Nn * 0.3)}" stroke-linecap="round"/></g>'
    )


def tuner_key(x, tip, up, edge):
    """Clé papillon noire (vue de dessus) : tige jusque sous la tête, ailes concaves."""
    Lk = abs(edge - tip) + 6
    sgn = 1 if up else -1
    P = f'M-8 {f(Lk)}L-8 34C-12 32-24 30.5-29.5 22.5C-33.5 15.5-32.5 4-25.5 1C-17-1.5-8 3 0 3C8 3 17-1.5 25.5 1C32.5 4 33.5 15.5 29.5 22.5C24 30.5 12 32 8 34L8 {f(Lk)}Z'
    tf = f'translate({w(x)} {w(tip)}) scale({f(S, 3)} {f(sgn * S, 3)})'
    return (
        f'<g transform="{tf}"><path d="{P}" fill="url(#ig-key)" stroke="#000" stroke-width=".7"/>'
        f'<path d="M-24 5C-16 2.5-8 6.5 0 7" fill="none" stroke="#8a8a90" stroke-opacity=".6" stroke-width="1.4" stroke-linecap="round"/>'
        f'<path d="M-2.5 12V{f(Lk - 2)}" stroke="#6a6a70" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/></g>'
    )


def bushing(x, y, r):
    R = r * S
    return (
        f'<g transform="{tr(x, y)}"><circle cx=".35" cy=".5" r="{f(R + 0.4)}" fill="#04131f" fill-opacity=".4"/><circle r="{f(R)}" fill="url(#ig-blk)" stroke="#050506" stroke-width=".3"/>'
        f'<circle r="{f(R * 0.7)}" fill="#0b0b0c" stroke="#4a4a50" stroke-opacity=".6" stroke-width=".25"/></g>'
    )


def post_cap(x, y, r, wrap_r, sw, side=(8, 1)):
    """Axe de mécanique vu de biais (comme les boutons) : cylindre noir, cordes enroulées, fente."""
    R = r * S
    ex, ey = x + side[0], y + side[1]
    return (
        f'<path d="M{w(x)} {w(y)}L{w(ex)} {w(ey)}" stroke="#000" stroke-width="{f(2 * R + 0.5)}" stroke-linecap="round"/>'
        f'<path d="M{w(x)} {w(y)}L{w(ex - 2.5)} {w(ey)}" stroke="#7d8287" stroke-width="{f(2 * R + 0.2)}"/>'
        f'<path d="M{w(x)} {w(y)}L{w(ex - 2.5)} {w(ey)}" stroke="#e8eaec" stroke-width="{f(2 * R - 0.3)}" stroke-dasharray="{f(sw * 0.55)} {f(sw * 0.45)}"/>'
        f'<g transform="{tr(ex, ey)}"><circle r="{f(R)}" fill="url(#ig-post)" stroke="#000" stroke-width=".25"/>'
        f'<path d="M0 {f(-R * 0.75)}V{f(R * 0.75)}" stroke="#000" stroke-width="{f(R * 0.3)}" stroke-linecap="round"/></g>'
    )


# ---------------------------------------------------------------- 6. SVG
out = []
A = out.append
d_body = lib.fit_closed(Qb, 0.35, 2, S)
d_head = lib.fit_closed(Qh, 0.3, 2, S)
d_face = lib.fit_closed(Qf, 0.3, 2, S)
rc = 1.6


def fb_outline():
    """Touche : bords droits, coins arrondis côté sillet, bout arrondi côté corps (arc convexe
    dont le sommet est le bout mesuré)."""
    x0, x1 = fb_x0, nut[0]
    dep = CFG['fretboard_end']['depth']
    yt, yb = top(x0 + dep), bot(x0 + dep)
    ym, hh = (yt + yb) / 2, (yb - yt) / 2
    ys = np.linspace(yb, yt, 25)
    E = np.c_[x0 + dep * ((ys - ym) / hh) ** 2, ys] * S
    d = f'M{wn(x0 + dep)} {wn(yt)}L{wn(x1 - rc)} {wn(top(x1 - rc))}Q{wn(x1)} {wn(top(x1))} {wn(x1)} {wn(top(x1) + rc)}'
    d += f'L{wn(x1)} {wn(bot(x1) - rc)}Q{wn(x1)} {wn(bot(x1))} {wn(x1 - rc)} {wn(bot(x1 - rc))}L{wn(x0 + dep)} {wn(yb)}'
    return d + ''.join(lib.catmull(E, False, 2)) + 'Z'


d_fb = fb_outline()
d_truss = lib.smooth_fit(Pt, 1.2, 0.3, 2, S)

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
    f"<!-- {CFG['label']} dessinée d'après {CFG['photo']} par tools/anatomy/bass6.py. Sans marque. Identifiants utiles : ia-body, ia-head, ia-fb (contours), ia-strings, ia-frets, ia-inlays, ia-nut. -->"
)
A('<defs>')
for i, d in (('ia-body', d_body), ('ia-head', d_head), ('ia-fb', d_fb)):
    A(f'<path id="{i}" d="{d}"/>')
for i in ('body', 'head', 'fb'):
    A(f'<clipPath id="ic-{i}"><use href="#ia-{i}"/></clipPath>')
A(f'<clipPath id="ic-inner"><path d="{d_inner}"/></clipPath>')
A(
    f'<path id="ia-head-face" d="{d_face}"/><clipPath id="ic-hface"><use href="#ia-head-face"/></clipPath>'
)
A(
    f'<linearGradient id="ig-side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{lib.hexcol(SIDE * 1.08)}"/><stop offset=".5" stop-color="{lib.hexcol(SIDE)}"/><stop offset="1" stop-color="{lib.hexcol(SIDE * 0.8)}"/></linearGradient>'
)
A(
    '<filter id="if-body" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2"/></filter>'
)
A(
    '<filter id="if-rim" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation=".9"/></filter>'
)
A(
    '<filter id="if-flame" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation=".6"/></filter>'
)
A(lib.ramp_svg('ig-fbwood', fb_ramp, S))
A(DEFS)
A('</defs>')
# Corps
A(
    f'<g id="ia-body-art"><use href="#ia-body" fill="{col_of(qc[0])}"/><g clip-path="url(#ic-body)"><g filter="url(#if-body)">'
    + ''.join(f'<path d="{d}" fill="{c}"/>' for d, c in sun)
    + f'</g><g filter="url(#if-flame)">{body_flame}</g><g filter="url(#if-rim)">'
    + ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in rim)
    + '</g></g>'
)
A(''.join(strap_button(**b_) for b_ in CFG['strap_buttons']) + '</g>')
# Accastillage du corps
string_y = lambda x: [a * x + b for a, b in string_lines]
pc = CFG['pickups']
A('<g id="ia-hardware">')
A(bridge(br, string_y(br['saddle'][0] + 41)))
for box in pc['boxes']:
    xc = (box[0] + box[2]) / 2
    A(pickup(box, string_y(xc), xc, pc['pole_dy'], pc['pole_r'], pc['col_dx']))
A(''.join(toggle(*t, CFG['toggles']['r']) for t in CFG['toggles']['at']))
A(''.join(knob(x, y, kc['r'], kc['side'], back, kc['r_back']) for x, y, back in kc['at']))
A('</g>')
# Tête (clés dessous)
head_edge = lambda x, up: float(
    np.nonzero(headS[:, int(round(x))])[0].min()
    if up
    else np.nonzero(headS[:, int(round(x))])[0].max()
)
A(
    '<g id="ia-head-art">'
    + ''.join(tuner_key(k['x'], k['tip'], k['up'], head_edge(k['x'], k['up'])) for k in keys)
)
A(
    f'<use href="#ia-head" fill="url(#ig-side)"/><g clip-path="url(#ic-head)"><use href="#ia-head" fill="none" stroke="#5a3a1c" stroke-opacity=".55" stroke-width="1.2"/>'
    + ''.join(
        f'<path d="{d}" stroke="#4a2e14" stroke-opacity=".14" stroke-width=".35" fill="none"/>'
        for d in [lib.fit_closed(Qh + Nh * (sw[:, None] * t), 0.4, 1, S) for t in (0.35, 0.7)]
    )
    + '</g>'
)
A(
    f'<use href="#ia-head-face" fill="{hcol(hq[0])}"/><g clip-path="url(#ic-hface)"><g filter="url(#if-body)">'
    + ''.join(f'<path d="{d}" fill="{c}"/>' for d, c in head_sun)
    + f'</g><g filter="url(#if-flame)">{head_flame}</g><g filter="url(#if-rim)">'
    + ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in head_rim)
    + '</g></g>'
    + '<use href="#ia-head-face" fill="none" stroke="#021a3a" stroke-opacity=".45" stroke-width=".7"/><use href="#ia-head-face" fill="none" stroke="#e6f7fb" stroke-opacity=".5" stroke-width=".3"/>'
)
A(f'<path d="{d_truss}" fill="url(#ig-blk)" stroke="#000" stroke-width=".3"/>')
A(''.join(bushing(x, y, CFG['head_hw']['bushing_r']) for x, y in posts) + '</g>')
# Touche : dégradé lisse mesuré au milieu des cases, veinage discret, aucune ombre.
A(
    f'<g id="ia-neck"><use href="#ia-fb" fill="url(#ig-fbwood)"/><g clip-path="url(#ic-fb)">{fb_grain}'
)
A('<g id="ia-frets">')
for f_ in frets:
    y0, y1 = wn(top(f_)), wn(bot(f_))
    A(
        f'<rect x="{f(f_ * S - 0.75)}" y="{f(y0)}" width="1.5" height="{f(y1 - y0)}" rx=".5" fill="#b9bab6"/><rect x="{f(f_ * S - 0.25)}" y="{f(y0)}" width=".5" height="{f(y1 - y0)}" fill="#fff" fill-opacity=".45"/>'
    )
A('</g></g>')
A(
    '<g id="ia-inlays">'
    + ''.join(
        f'<circle cx="{w(x)}" cy="{w(y)}" r="{w(r)}" fill="url(#ig-dot)"/>' for x, y, r, k in inlays
    )
    + '</g>'
)
A(
    f'<rect id="ia-nut" x="{w(nut[0])}" y="{f(wn(top(nut[0])) - 0.3)}" width="{w(nut[1] - nut[0])}" height="{f(wn(bot(nut[0]) - top(nut[0])) + 0.6)}" rx=".6" fill="#f1eee6" stroke="#b5ae9c" stroke-width=".3"/>'
)
A('</g>')
# Cordes : du chevalet au sillet, puis jusqu'à l'axe de leur mécanique ; enroulement et axe par-dessus.
A('<g id="ia-strings">')
for i, (a, b) in enumerate(string_lines):
    x0, xn = sc['start_x'], nut[1]
    px, py = posts[i]
    sw_ = CFG['string_widths'][i] * S
    d = f'M{w(x0)} {w(a * x0 + b)}L{w(xn)} {w(a * xn + b)}L{w(px)} {w(py)}'
    wound = (
        f'<path d="{d}" stroke="#4d5257" stroke-opacity=".45" stroke-width="{f(sw_ * 0.8)}" stroke-dasharray=".22 .3"/>'
        if i < 5
        else ''
    )
    A(
        f'<g data-string="{sc["count"] - i}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="{d}" stroke="#03101f" stroke-opacity=".3" stroke-width="{f(sw_ * 1.5)}" transform="translate(0 {f(sw_ * 0.6)})"/><path d="{d}" stroke="#aab0b6" stroke-width="{f(sw_)}"/>{wound}'
        f'<path d="{d}" stroke="#f7f8f9" stroke-width="{f(sw_ * 0.38)}" transform="translate(0 {f(-sw_ * 0.18)})"/></g>'
    )
A('</g>')
A(
    '<g id="ia-posts">'
    + ''.join(
        post_cap(x, y, CFG['head_hw']['post_r'], 9.5, CFG['string_widths'][i] * S)
        for i, (x, y) in enumerate(posts)
    )
    + '</g>'
)
A('</svg>')
svg = '\n'.join(out)
svg = lib.optimize_svg(svg, nd_keep=(d_body, d_head, d_fb))
OUT.mkdir(parents=True, exist_ok=True)
dest = OUT / f'{CFG["id"]}-anatomy.svg'
dest.write_text(svg)
print(dest, len(svg) // 1024, 'Ko')
geo = {
    'bounds': vb,
    'nut': [wn(nut[0]), wn(nut[1])],
    'frets': [[wn(f_), wn(f_)] for f_ in frets],
    'neck': {'top': [round(at, 6), wn(bt)], 'bottom': [round(ab, 6), wn(bb)]},
    'stringLines': [[round(a, 6), wn(b)] for a, b in string_lines],
    'bridge': wn(sc['start_x']),
    'inlays': [[wn(x), wn(y), wn(r), k] for x, y, r, k in inlays],
}
(HERE / f'{CFG["id"]}.geometry.json').write_text(json.dumps(geo, indent=1))
