"""Vectorisation de la basse électrique 5 cordes (instruments/bass5-anatomy.svg).

    python tools/anatomy/bass5.py            # écrit le SVG et la géométrie mesurée
    python tools/anatomy/bass5.py --debug D  # écrit aussi les masques dans le dossier D

Réglages : bass5.json. Méthode v2 (docs/ANIMATIONS.md, Vectorisation) : la photo sert seulement à
mesurer ; vernis en dégradé lisse calé sur elle, accastillage en formes nettes (bass5_parts.py).
"""

import json, math, sys, os
from pathlib import Path
import numpy as np
import cv2
from scipy.ndimage import (
    binary_fill_holes,
    distance_transform_edt,
    gaussian_filter,
    map_coordinates,
)
from scipy.signal import find_peaks
import lib
import parts
import bass5_parts as bp

ROOT = Path(os.environ.get('DFT_ROOT') or Path(__file__).resolve().parents[2])
CFG = json.loads((Path(__file__).with_suffix('.json')).read_text())
DEBUG = Path(sys.argv[sys.argv.index('--debug') + 1]) if '--debug' in sys.argv else None
S = CFG['scale']
parts.S = bp.S = S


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


def axis_of(m):
    ys, xs = np.nonzero(m)
    P = np.c_[xs, ys].astype(float)
    c = P.mean(0)
    ax = np.linalg.svd(P - c, full_matrices=False)[2][0]
    pe = np.array([-ax[1], ax[0]])
    t, p = (P - c) @ ax, (P - c) @ pe
    c = c + ax * (t.max() + t.min()) / 2 + pe * (p.max() + p.min()) / 2
    return c, ax, (t.max() - t.min()) / 2 + 0.5, (p.max() - p.min()) / 2 + 0.5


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
flat = lib.flatten(rgb, alpha)
L = lib.luminance(flat)
hsv = cv2.cvtColor(np.clip(flat, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
SAT = hsv[..., 1] / 255
sil = alpha > 0.5
if '--photo' in sys.argv:
    from PIL import Image

    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA').save(
        sys.argv[sys.argv.index('--photo') + 1], quality=88
    )
print(f'redressement {angle:+.3f}°, manche haut {at:.5f}x+{bt:.2f}, bas {ab:.5f}x+{bb:.2f}')

# ---------------------------------------------------------------- 2. mesures du manche
fc = CFG['frets']
xs = np.arange(*fc['x'])
prof = np.array([np.median(L[int(top(x)) + 8 : int(bot(x)) - 8, x]) for x in xs])
pk, _ = find_peaks(prof, prominence=fc['prominence'], distance=fc['distance'])
frets = []
for i in pk:  # frettes claires sur touche sombre : barycentre du relief
    wi = np.arange(max(0, i - 4), min(len(xs), i + 5))
    d = np.clip(prof[wi] - np.median(prof), 0, None)
    frets.append(float((xs[wi] * d).sum() / d.sum()))
frets = sorted(frets, reverse=True)
assert len(frets) == fc['count'], len(frets)
# Sillet : bande entre la fin de la touche et la tête noire (creux sombre au bord de la tête).
ns = CFG['nut_search']
seg = np.array([np.median(L[int(top(x)) + 8 : int(bot(x)) - 8, x]) for x in range(*ns)])
board = float(np.median(prof[-60:-20]))
x_head = ns[0] + int(np.argmax(seg < 20))  # creux noir au pied de la tête
x_nut0 = ns[0] + int(np.argmax(seg < board - 9))  # le sillet, gris plus sombre que la touche
nut = [x_nut0 - 0.5, x_head - 0.5]
fs = CFG['fretboard_start_search']
fb_start = next(
    x for x in range(fs[0], fs[1]) if np.median(SAT[int(top(x)) + 6 : int(bot(x)) - 6, x]) < 0.4
)
print(
    'frettes',
    len(frets),
    [round(f, 1) for f in frets[-3:]],
    '…',
    'sillet',
    nut,
    'bout de touche',
    fb_start,
)

# Cordes relevées (droites), puis redessinées à écartement constant au chevalet et au sillet.
Hp = lib.highpass(L)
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
        np.array([]),
    )
    for i in range(sc['count'])
]
print(
    'cordes relevées', [(round(a * 300 + b, 1), round(a * sc['nut_x'] + b, 1)) for a, b in strings]
)
xb_, xn_ = CFG['bridge']['saddle_x'], nut[0]
ii = np.arange(len(strings))
yb_ = np.polyval(np.polyfit(ii, [a * xb_ + b for a, b in strings], 1), ii)
yn_ = np.polyval(np.polyfit(ii, [a * xn_ + b for a, b in strings], 1), ii)
print(
    'cordes : écart aux pontets',
    [round(float(a * xb_ + b - y), 2) for (a, b), y in zip(strings, yb_)],
    'au sillet',
    [round(float(a * xn_ + b - y), 2) for (a, b), y in zip(strings, yn_)],
)
# Centrage (retour de Clément sur la basse 6) : même marge au-dessus de la corde aiguë et sous la
# corde grave, au sillet comme le long de la touche → milieu des cordes = axe du manche.
mid = lambda x: (top(x) + bot(x)) / 2
yb_ = yb_ - yb_.mean() + mid(xb_)
yn_ = yn_ - yn_.mean() + mid(xn_)
string_lines = [((n - p) / (xn_ - xb_), p - (n - p) / (xn_ - xb_) * xb_) for p, n in zip(yb_, yn_)]
print(
    'marges au sillet',
    round(yn_[0] - top(xn_), 2),
    round(bot(xn_) - yn_[-1], 2),
    'au bout de touche',
    round(np.polyval([string_lines[0][0], string_lines[0][1]], fb_start) - top(fb_start), 2),
    round(bot(fb_start) - np.polyval(list(string_lines[-1]), fb_start), 2),
)

smask = np.zeros((H, W), np.uint8)
for a, b in strings:
    cv2.line(
        smask,
        (0, int(round(b * 16))),
        (int(nut[1]) * 16, int(round((a * nut[1] + b) * 16))),
        255,
        5,
        cv2.LINE_AA,
        shift=4,
    )
smask = (smask > 0) & sil
clean = cv2.inpaint(
    np.clip(flat, 0, 255).astype(np.uint8), smask.astype(np.uint8), 4, cv2.INPAINT_TELEA
).astype(np.float32)
Lc = lib.luminance(clean)

# Repères : taches claires rondes entre deux frettes (simple ou double), sur la touche nettoyée.
band = np.zeros((H, W), bool)
for x in range(int(fb_start) + 2, int(nut[0])):
    band[int(top(x)) + 3 : int(bot(x)) - 2, x] = True
fcov = np.zeros((H, W), bool)
for f_ in frets:
    fcov[:, int(f_) - 4 : int(f_) + 5] = True
inl = []
for m, st in lib.blobs(band & ~fcov & (Lc > 120), 40):
    x0, y0, w_, h_, a_ = st
    if abs(w_ - h_) > 4 or w_ > 20:
        continue
    yy, xx = np.nonzero(m)
    inl.append([float(xx.mean()), float(yy.mean())])
inl.sort()
fret_of = lambda x: next(k for k in range(1, len(frets) + 1) if frets[k - 1] < x)
inlays = [[x, y, CFG['inlays']['radius'], fret_of(x)] for x, y in inl]
print('repères', [(round(x), round(y), k) for x, y, r, k in inlays])

# ---------------------------------------------------------------- 3. masques
YY, XX = np.mgrid[0:H, 0:W]
strip = (YY >= top(XX) - 0.5) & (YY <= bot(XX) + 0.5)
fretboard = strip & (XX >= fb_start) & (XX <= nut[0])


def junction(side):
    for x in range(int(fb_start) + 20, int(nut[0])):
        y = int(top(x) - 3) if side == 'up' else int(bot(x) + 3)
        if alpha[y, x] < 0.5:
            return x
    return int(nut[0])


x_join = max(
    junction('up'), junction('down')
)  # le corps passe sous la touche jusqu'à la seconde échancrure
head = sil & (XX > nut[1] - 0.5)
body = sil & ~(strip & (XX > x_join)) & ~(XX > nut[0])
body = morph(body, cv2.MORPH_OPEN, 6) & body
body = largest(body, 1000)
print('jonction corps/manche', x_join)
CHROMA = gaussian_filter(clean.max(2) - clean.min(2), 0.8)

# ---------------------------------------------------------------- 3b. accastillage mesuré
bc_ = CFG['bridge']
pkc = CFG['pickups']
pk = []
for zx0, zy0, zx1, zy1 in pkc['zones']:
    z = np.zeros((H, W), bool)
    z[zy0:zy1, zx0:zx1] = True
    m = z & (CHROMA < 40) & (Lc < 110) & sil
    m = largest(morph(binary_fill_holes(morph(m, cv2.MORPH_CLOSE, 3)), cv2.MORPH_OPEN, 5), 2000)
    c, ax, hl, hw_ = axis_of(m)
    if ax[1] < 0:
        ax = -ax
    pk.append((c, math.degrees(math.atan2(-ax[0], ax[1]))))
print('micros', [(tuple(np.round(c, 1)), round(a, 2)) for c, a in pk])

hwh = CFG['head_hw']
bush = []
for x, y in hwh['bushings']:  # recentre chaque bague sur son anneau clair
    r = int(hwh['bushing_r'])
    win = (slice(int(y) - r - 4, int(y) + r + 5), slice(int(x) - r - 4, int(x) + r + 5))
    yy, xx = np.mgrid[win]
    m = (Lc[win] > 120) & (CHROMA[win] < 40) & (np.hypot(xx - x, yy - y) < r + 3)
    bush.append([float(xx[m].mean()), float(yy[m].mean())])
print('bagues', [tuple(np.round(b, 1)) for b in bush])

# Tête : silhouette sans les clés ni leurs tiges (ouverture), tiges effacées du bord (pont tangent).
hb = largest(morph(head, cv2.MORPH_OPEN, 9), 1000)
keys_m = head & ~morph(hb, cv2.MORPH_DILATE, 2)
keys = []
for m, st in lib.blobs(keys_m, 200):
    c, ax, hl, hw_ = axis_of(m)
    up = c[1] < (top(c[0]) + bot(c[0])) / 2
    if (up and ax[1] < 0) or (not up and ax[1] > 0):
        ax = -ax  # vers la tête
    ys_, xs_ = np.nonzero(m)
    P = np.c_[xs_, ys_].astype(float)
    t = (P - c) @ ax
    tip0 = c + ax * t.min()
    # Axe de la clé = axe de sa tige (relevé sur la tige, pas sur la palette vue de biais).
    tt = (P - tip0) @ ax
    pe = np.array([-ax[1], ax[0]])
    mids = [
        (v, float(((P[np.abs(tt - v) < 1.0] - tip0) @ pe).mean()))
        for v in np.arange(44, 64, 2.0)
        if (np.abs(tt - v) < 1.0).any()
    ]
    mv, mp = np.array(mids).T
    sl, ic = np.polyfit(mv, mp, 1)
    ax2 = ax + pe * sl
    ax2 /= np.hypot(*ax2)
    tip = tip0 + pe * ic
    keys.append({'c': c, 'ax': ax2, 'tip': tip, 'up': up})
keys.sort(key=lambda k: k['c'][0])
print(
    'clés',
    [
        (tuple(np.round(k['tip'], 1)), round(math.degrees(math.atan2(k['ax'][0], k['ax'][1])), 1))
        for k in keys
    ],
)
# Bords haut et bas relevés colonne par colonne, interpolés sous les tiges des clés, lissés.
hb2 = hb | (strip & (XX > nut[0]) & (XX <= nut[1] + 3))
cols = np.nonzero(hb2.any(0))[0]
yt = np.array([np.nonzero(hb2[:, x])[0].min() for x in cols], float)
yb = np.array([np.nonzero(hb2[:, x])[0].max() for x in cols], float)
for k in keys:
    p = k['tip'] + k['ax'] * 75
    bad = np.abs(cols - p[0]) < 22
    arr = yt if k['up'] else yb
    arr[bad] = np.interp(cols[bad], cols[~bad], arr[~bad])
near = (
    cols < nut[1] + 22
)  # contour de la tête aligné sur les bords du manche au sillet (pas de marche)
yt[near], yb[near] = top(cols[near]), bot(cols[near])
x_end = cols.max() - 25  # au-delà : bout de la tête, contour relevé tel quel
sm = lambda a: gaussian_filter(a, 6.0, mode='nearest')
yt, yb = sm(yt), sm(yb)
# Bord supérieur après les clés : droite légèrement évasée (photo compressée = petites bosses).
far = (cols > 2290) & (cols < cols.max() - 12)
yt[far] = np.polyval(np.polyfit(cols[far], yt[far], 2), cols[far])
yt = gaussian_filter(yt, 1.5, mode='nearest')
hcl = np.zeros((H, W), bool)
for x, a, b in zip(cols, yt, yb):
    hcl[int(np.ceil(a)) : int(b) + 1, x] = True
Qh = lib.outline(hcl, 2.5)
headS = lib.poly_mask(Qh, (H, W)) > 0.5

# Corps : contour lissé, boutons de sangle effacés (pont tangent).
bo = CFG['body']
Qb = lib.outline(body, bo['smooth'])
for z in CFG['strap_zones'].values():
    Qb = lib.bridge(Qb, z)
Qb = lib.resample(lib.gsmooth(Qb, 3, 1.0, True), 1.0, True)[0]
bodyS = lib.poly_mask(Qb, (H, W)) > 0.5
hwq = np.zeros((H, W), np.uint8)  # accastillage posé sur le vernis (exclu des mesures de couleur)
x0, y0, x1, y1 = bc_['plate']
cv2.rectangle(hwq, (int(x0) - 12, int(y0) - 6), (int(x1) + 6, int(y1) + 6), 1, -1)
for zx0, zy0, zx1, zy1 in pkc['zones']:
    cv2.rectangle(hwq, (zx0, zy0), (zx1, zy1), 1, -1)
for x, y in CFG['knobs']['at']:
    cv2.circle(hwq, (int(x), int(y)), int(CFG['knobs']['r'] + 10), 1, -1)
hwq = hwq.astype(bool) & bodyS

if DEBUG:
    ov = clean.copy()
    for m_, c_ in (
        (bodyS, (255, 0, 0)),
        (hwq, (0, 255, 0)),
        (fretboard, (0, 0, 255)),
        (headS, (255, 0, 255)),
    ):
        ov[m_] = ov[m_] * 0.5 + np.array(c_) * 0.5
    dbg('masks', ov)

# ---------------------------------------------------------------- 4. dessin
w = lambda v: round(v * S, 2)
out = []
A = out.append

# Vernis : couleur fonction de la distance au bord (adoucie), calée sur la photo ; reflets du bord
# arrondi = écart à ce modèle, déroulé le long du bord et lissé (lib.rim_residual).
D = distance_transform_edt(bodyS)
F = gaussian_filter(D, 25)
keep_out = morph(hwq, cv2.MORPH_DILATE, 4) | strip
qc, med = lib.tone_curve(F, clean, bodyS & ~keep_out & (D > 2), q=0.5)
model = np.stack([np.interp(F, qc, med[:, k]) for k in range(3)], -1)
rr = lib.rim_residual(clean, model, Qb, D, bodyS & ~keep_out, R=bo['rim'], sig_s=bo['rim_smooth'])
cd = np.r_[0, np.cumsum(np.linalg.norm(np.diff(med, axis=0), axis=1))]
tl = np.interp(np.linspace(0, cd[-1], bo['levels'] + 1)[1:-1], cd, qc)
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
# Grands reflets du vernis (lumière du studio sur la table) : écart photo − modèle à l'intérieur,
# très lissé, clairs seulement (jamais d'ombre recopiée), hors accastillage et hors bande du bord.
gres = lib.luminance(clean) - lib.luminance(model)
okg = bodyS & ~morph(keep_out, cv2.MORPH_DILATE, 8) & (D > bo['rim'] * 0.6)
num = gaussian_filter(np.where(okg, gres, 0), 9)
den = gaussian_filter(okg.astype(np.float32), 9)
gl = np.where(den > 0.3, num / np.maximum(den, 1e-3), 0) * np.clip((D - bo['rim'] * 0.5) / 12, 0, 1)
gloss = []
for t, a in ((8, 0.10), (16, 0.12), (26, 0.14), (40, 0.16), (58, 0.2)):
    d_ = lib.field_fit(lib.extend(gl, bodyS) * bodyS, t, 3.0, 0.4, S, 1, 40)
    if d_:
        gloss.append((d_, a))
print('grands reflets', len(gloss), 'max', round(float(gl.max()), 1))
print('vernis', len(sun), 'paliers,', len(rim), 'reflets', 'couleurs', col(qc[0]), col(qc[-1]))

d_body = lib.fit_closed(Qb, 0.35, 2, S)
d_head = lib.fit_closed(Qh, 0.3, 2, S)


def fb_outline():
    """Touche depuis ses mesures : bords droits, bout côté corps arrondi (arc, charte [C]),
    coins légèrement arrondis côté sillet."""
    rc, sag = 1.6, CFG.get('fb_end_sagitta', 8.0)
    x0, x1 = fb_start, nut[0]
    yt0, yb0 = top(x0), bot(x0)
    ym = (yt0 + yb0) / 2
    return (
        f'M{w(x0)} {w(yt0)}L{w(x1 - rc)} {w(top(x1 - rc))}Q{w(x1)} {w(top(x1))} {w(x1)} {w(top(x1) + rc)}'
        f'L{w(x1)} {w(bot(x1) - rc)}Q{w(x1)} {w(bot(x1))} {w(x1 - rc)} {w(bot(x1 - rc))}'
        f'L{w(x0)} {w(yb0)}C{w(x0 - sag * 1.33)} {w(yb0 - (yb0 - ym) * 0.45)} {w(x0 - sag * 1.33)} {w(yt0 + (ym - yt0) * 0.45)} {w(x0)} {w(yt0)}Z'
    )


d_fb = fb_outline()
# Touche : couleur unie mesurée (médiane hors frettes, repères et cordes), veinage vectoriel discret.
# Aucune ombre de la photo (retour de Clément sur la guitare : ombres = couleur terne et sale).
fb_px = fretboard & ~fcov & ~smask & (Lc < 110)
for x, y, r, k in inlays:
    fb_px &= np.hypot(XX - x, YY - y) > r + 4
fb_col = np.median(clean[fb_px], 0)
fb_ramp = lib.color_ramp(
    clean, fb_px & ~morph(~strip, cv2.MORPH_DILATE, 3), fretboard, axis=(1, 0), deg=2
)
EBONY = [
    ('#1d1d1e', ('.25', '.35'), 70, 0.25, 0.8, 40, 200),
    ('#6a6a68', ('.12', '.2'), 50, 0.2, 0.6, 30, 160),
    ('#101011', ('.3',), 25, 0.4, 1.1, 60, 220),
]
fb_grain = lib.grain_lenses(
    53, w(fb_start), w(nut[0]), lambda X: top(X / S) * S, lambda X: bot(X / S) * S, EBONY
)
string_y = [a * bc_['saddle_x'] + b for a, b in string_lines]
print('touche', lib.hexcol(fb_col), 'cordes au chevalet', [round(y, 1) for y in string_y])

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
    f"<!-- {CFG['label']} dessinée d'après {CFG['photo']} par tools/anatomy/bass5.py. Sans marque. Identifiants utiles : ia-body, ia-head, ia-fb (contours), ia-strings, ia-frets, ia-inlays, ia-nut. -->"
)
A('<defs>')
for i, d in (('ia-body', d_body), ('ia-head', d_head), ('ia-fb', d_fb)):
    A(f'<path id="{i}" d="{d}"/>')
for i in ('body', 'head', 'fb'):
    A(f'<clipPath id="ic-{i}"><use href="#ia-{i}"/></clipPath>')
A(
    '<filter id="if-body" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2"/></filter>'
)
A(
    '<filter id="if-rim" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation=".9"/></filter>'
)
A(
    '<linearGradient id="ig-fret" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a8f94"/><stop offset=".5" stop-color="#f4f5f6"/><stop offset="1" stop-color="#9ca1a6"/></linearGradient>'
)
A(
    '<radialGradient id="ig-dot" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#e4e4e1"/><stop offset=".7" stop-color="#cfcfcb"/><stop offset="1" stop-color="#a9a9a4"/></radialGradient>'
)
A(
    '<linearGradient id="ig-headface" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2b2e"/><stop offset=".25" stop-color="#0d0d0e"/><stop offset=".75" stop-color="#0a0a0b"/><stop offset="1" stop-color="#1f2023"/></linearGradient>'
)
A(
    '<linearGradient id="ig-nut" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#56575a"/><stop offset=".4" stop-color="#3b3c3e"/><stop offset="1" stop-color="#232325"/></linearGradient>'
)
rs = np.random.default_rng(5)
flake = ''.join(
    f'<circle cx="{rs.uniform(0, 18):.1f}" cy="{rs.uniform(0, 18):.1f}" r="{rs.uniform(0.12, 0.32):.2f}" fill="{c}" fill-opacity="{rs.uniform(0.06, 0.2):.2f}"/>'
    for c in ['#d6e2ff'] * 34 + ['#020a2e'] * 22
)
A(f'<pattern id="ip-flake" width="18" height="18" patternUnits="userSpaceOnUse">{flake}</pattern>')
A(
    '<linearGradient id="ig-headgloss" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff" stop-opacity=".16"/><stop offset=".38" stop-color="#fff" stop-opacity=".03"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/><stop offset=".86" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
)
A(lib.ramp_svg('ig-fbwood', fb_ramp, S) + parts.DEFS + bp.DEFS)
A('</defs>')
# Corps
A(
    f'<g id="ia-body-art"><use href="#ia-body" fill="{col(qc[0])}"/><g clip-path="url(#ic-body)"><g filter="url(#if-body)">'
    + ''.join(f'<path d="{d}" fill="{c}"/>' for d, c in sun)
    + '</g><g filter="url(#if-rim)">'
    + ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in rim)
    + '</g><use href="#ia-body" fill="url(#ip-flake)"/><g filter="url(#if-body)" fill="#c9d8ff">'
    + ''.join(f'<path d="{d}" fill-opacity="{a}"/>' for d, a in gloss)
    + '</g></g>'
)
A(''.join(parts.strap_button(**b_) for b_ in CFG['strap_buttons']) + '</g>')
# Accastillage du corps : chevalet, micros, boutons.
A('<g id="ia-hardware">' + bp.bridge(bc_, string_y))
PKW = pkc['width']
for c, ang in pk:
    A(bp.soapbar(c[0], c[1], pkc['width'], pkc['length'], ang, pkc['screw_dt'], pkc['screw_r']))
A(''.join(bp.dome_knob(x, y, CFG['knobs']['r']) for x, y in CFG['knobs']['at']) + '</g>')
# Tête : clés (dessous), face noire brillante, chants en bois, plaque de réglage, bagues.
kc = CFG['key']
A('<g id="ia-head-art">')
for k in keys:
    base = k['tip'] + k['ax'] * 100
    A(bp.bass_key(tuple(k['tip']), tuple(base), kc['prof'], kc['inner'], kc['collar']))
A(
    '<use href="#ia-head" fill="url(#ig-headface)"/><use href="#ia-head" fill="url(#ip-flake)" opacity=".35"/><use href="#ia-head" fill="url(#ig-headgloss)"/>'
)
wz = ''.join(
    f'<rect x="{w(a)}" y="{w(b)}" width="{w(c - a)}" height="{w(d - b)}"/>'
    for a, b, c, d in hwh['wood_zones']
)
A(
    f'<clipPath id="ic-wood">{wz}</clipPath><g clip-path="url(#ic-head)"><g clip-path="url(#ic-wood)"><use href="#ia-head" fill="none" stroke="#c9a77a" stroke-width="{6 * S}"/></g>'
    f'<use href="#ia-head" fill="none" stroke="#8d9096" stroke-opacity=".55" stroke-width=".7"/></g>'
)
tr = hwh['truss']
A(bp.truss_cover(tr['poly'], tr['screws'], tr['screw_r']))
A(''.join(parts.bushing(x, y, hwh['bushing_r']) for x, y in bush) + '</g>')
# Touche
A(
    f'<g id="ia-neck"><use href="#ia-fb" fill="url(#ig-fbwood)"/><g clip-path="url(#ic-fb)">{fb_grain}'
)
A('<g id="ia-frets">')
for f_ in frets:
    x = w(f_)
    y0, y1 = w(top(f_)) - 0.3, w(bot(f_)) + 0.3
    A(
        f'<rect x="{x - 1.4:.2f}" y="{y0:.2f}" width="2.8" height="{y1 - y0:.2f}" fill="#161617" fill-opacity=".55"/><rect x="{x - 0.85:.2f}" y="{y0:.2f}" width="1.7" height="{y1 - y0:.2f}" rx=".6" fill="url(#ig-fret)"/>'
    )
A('</g></g>')
A(
    '<g id="ia-inlays">'
    + ''.join(
        f'<circle cx="{w(x)}" cy="{w(y)}" r="{w(r)}" fill="url(#ig-dot)" stroke="#8d8d89" stroke-width=".3"/>'
        for x, y, r, k in inlays
    )
    + '</g>'
)
A(
    f'<rect id="ia-nut" x="{w(nut[0])}" y="{w(top(nut[0])) - 0.3:.2f}" width="{w(nut[1] - nut[0])}" height="{w(bot(nut[0]) - top(nut[0])) + 0.6:.2f}" rx=".5" fill="url(#ig-nut)" stroke="#111" stroke-width=".25"/>'
)
A('</g>')
# Cordes : de l'œillet au sillet, puis jusqu'à l'axe de leur mécanique.
sc = CFG['strings']
A('<g id="ia-strings">')
for i, (a, b) in enumerate(string_lines):
    x0, xn = bc_['eyelet'][0], nut[1]
    px, py = bush[hwh['string_post'][i]]
    sw_ = CFG['string_widths'][i] * S
    d = f'M{w(x0)} {w(a * x0 + b)}L{w(xn)} {w(a * xn + b)}L{w(px)} {w(py)}'
    A(
        f'<g data-string="{sc["count"] - i}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="{d}" stroke="#2a1606" stroke-opacity=".3" stroke-width="{sw_ * 1.5:.2f}" transform="translate(0 {sw_ * 0.6:.2f})"/><path d="{d}" stroke="#7d848b" stroke-width="{sw_:.2f}"/><path d="{d}" stroke="#eef0f2" stroke-width="{sw_ * 0.35:.2f}" transform="translate(0 {-sw_ * 0.17:.2f})"/></g>'
    )
A('</g>')
A(
    '<g id="ia-posts">'
    + ''.join(
        f'<circle cx="{w(x)}" cy="{w(y)}" r="{w(6.5)}" fill="url(#ig-screw)" stroke="#5f656b" stroke-width=".3"/><path d="M{w(x - 5)} {w(y)}H{w(x + 5)}" stroke="#3c4146" stroke-width=".9"/>'
        for x, y in bush
    )
    + '</g>'
)
A('</svg>')
svg = '\n'.join(out)
svg = lib.optimize_svg(svg, nd_keep=(d_body, d_head, d_fb))
dest = Path(os.environ.get('DFT_OUT') or ROOT / 'instruments') / f'{CFG["id"]}-anatomy.svg'
dest.write_text(svg)
print(dest, len(svg) // 1024, 'Ko')

geo = {
    'bounds': vb,
    'nut': [w(nut[0]), w(nut[1])],
    'frets': [[w(f_), w(f_)] for f_ in frets],
    'neck': {'top': [round(at, 6), w(bt)], 'bottom': [round(ab, 6), w(bb)]},
    'stringLines': [[round(a, 6), w(b)] for a, b in string_lines],
    'bridge': w(bc_['eyelet'][0]),
    'inlays': [[w(x), w(y), w(r), k] for x, y, r, k in inlays],
}
(Path(__file__).parent / f'{CFG["id"]}.geometry.json').write_text(json.dumps(geo, indent=1))
