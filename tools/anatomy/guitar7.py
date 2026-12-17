"""Vectorisation de la guitare électrique 7 cordes (instruments/guitar7-anatomy.svg).

    python tools/anatomy/guitar7.py            # écrit le SVG et la géométrie mesurée
    python tools/anatomy/guitar7.py --debug D  # écrit aussi les masques dans le dossier D
    python tools/anatomy/guitar7.py --photo P  # écrit aussi la photo redressée (page de validation)

Réglages : tools/anatomy/guitar7.json. Méthode : docs/ANIMATIONS.md (Vectorisation) et méthode v2
de la guitare 6 cordes : la photo sert seulement à mesurer ; le vernis est un dégradé lisse calé
sur elle, la touche reste d'une couleur propre (aucune ombre recopiée), l'accastillage est dessiné
en formes nettes (parts.py, parts7.py).
"""

import json, math, random, sys
from pathlib import Path
import numpy as np
import cv2
from scipy.ndimage import binary_fill_holes, distance_transform_edt, gaussian_filter
import lib
import parts
import parts7

ROOT = Path(__file__).resolve().parents[2]
CFG = json.loads((Path(__file__).with_suffix('.json')).read_text())
DEBUG = Path(sys.argv[sys.argv.index('--debug') + 1]) if '--debug' in sys.argv else None
S = CFG['scale']
parts.S = parts7.S = S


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


def linfit(P):
    """Points à pas régulier sur une droite (pièces identiques régulièrement espacées)."""
    P = np.asarray(P, float)
    i = np.arange(len(P))
    return np.c_[np.polyval(np.polyfit(i, P[:, 0], 1), i), np.polyval(np.polyfit(i, P[:, 1], 1), i)]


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
if '--photo' in sys.argv:
    from PIL import Image

    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA').save(
        sys.argv[sys.argv.index('--photo') + 1], quality=88
    )
print(f'redressement {angle:+.3f}°, manche haut {at:.5f}x+{bt:.2f}, bas {ab:.5f}x+{bb:.2f}')

# ---------------------------------------------------------------- 2. mesures
L0 = lib.luminance(flat)
fc = CFG['frets']
xs = np.arange(*fc['x'])
prof = np.array([np.median(L0[int(top(x)) + 6 : int(bot(x)) - 6, x]) for x in xs])
frets = sorted(lib.dark_peaks(prof, xs, fc['prominence'], fc['distance']), reverse=True)
frets = [x for x in frets if x < CFG['nut_search'][0]]
assert len(frets) == fc['count'], (len(frets), frets)
ns = CFG['nut_search']
seg = [(x, p) for x, p in zip(xs, prof) if ns[0] <= x <= ns[1]]
dk = [
    x for x, p in seg if 52 < p < 100
]  # sillet gris foncé (graphite), plus clair que la plaque noire qui le suit
nut = [min(dk) - 0.5, max(dk) + 0.5]
fb_start = CFG['fretboard_start']

Hp = lib.highpass(L0)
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
        span=(3, 4),
    )
    for i in range(sc['count'])
]
# Cordes dessinées : écartement constant au sillet et au chevalet, droites recalées sur les mesures.
xb_, xn_ = sc['start_x'], nut[0]
ii = np.arange(len(strings))
yb_ = np.polyval(np.polyfit(ii, [a * xb_ + b for a, b in strings], 1), ii)
yn_ = np.polyval(np.polyfit(ii, [a * xn_ + b for a, b in strings], 1), ii)
print(
    'cordes : écart au chevalet',
    [round(float(a * xb_ + b - y), 2) for (a, b), y in zip(strings, yb_)],
    'au sillet',
    [round(float(a * xn_ + b - y), 2) for (a, b), y in zip(strings, yn_)],
)
# Centrage : la nappe de cordes est centrée sur la touche au sillet et au bout de la touche (même
# marge au-dessus de la corde aiguë et sous la corde grave), écartements mesurés conservés.
xf_ = fb_start + 10
yf_ = np.polyval(np.polyfit(ii, [a * xf_ + b for a, b in strings], 1), ii)
yn_ = yn_ - yn_.mean() + (top(xn_) + bot(xn_)) / 2
yf_ = yf_ - yf_.mean() + (top(xf_) + bot(xf_)) / 2
string_lines = [((n - p) / (xn_ - xf_), p - (n - p) / (xn_ - xf_) * xf_) for p, n in zip(yf_, yn_)]
print(
    'marges au sillet',
    round(yn_[0] - top(xn_), 2),
    round(bot(xn_) - yn_[-1], 2),
    'au bout de touche',
    round(yf_[0] - top(xf_), 2),
    round(bot(xf_) - yf_[-1], 2),
)
# Bout de chaque corde au pontet : première colonne claire le long de la corde, sur la platine noire.
ends = []
for a, b in strings:
    xx = np.arange(270, 300, 0.5)
    v = np.array(
        [L0[int(round(a * x + b)) - 1 : int(round(a * x + b)) + 2, int(x)].max() for x in xx]
    )
    ends.append(float(xx[np.argmax(v > 120)]))
ends = list(np.polyval(np.polyfit(ii, ends, 1), ii))  # intonation : décalage régulier
print('bouts des cordes', [round(e, 1) for e in ends])

# Cordes de la photo, à effacer : droites jusqu'au sillet, puis vers leur mécanique (tête inversée).
posts0 = np.array(CFG['tuner_posts'])
smask = np.zeros((H, W), np.uint8)
for i, (a, b) in enumerate(strings):
    xn = CFG['nut_search'][1]
    px, py = posts0[len(strings) - 1 - i]
    P = np.array([[0, b], [xn, a * xn + b], [px, py - CFG['head_hw']['bushing_r'] * 0.42]])
    cv2.polylines(smask, [np.round(P * 16).astype(np.int32)], False, 255, 3, cv2.LINE_AA, shift=4)
sil = alpha > 0.5
smask = (smask > 0) & sil
clean = cv2.inpaint(
    np.clip(flat, 0, 255).astype(np.uint8), smask.astype(np.uint8), 4, cv2.INPAINT_TELEA
).astype(np.float32)
Lc = lib.luminance(clean)

# Repères de touche : taches sombres rondes sur la touche (décalées vers les bords).
band = np.zeros((H, W), bool)
for x in range(int(fb_start) + 4, int(nut[0])):
    band[int(top(x)) + 3 : int(bot(x)) - 2, x] = True
inl = []
for m, st in lib.blobs(band & (Lc < CFG['inlays']['threshold']), 60):
    x0, y0, w_, h_, a_ = st
    if abs(w_ - h_) > 4 or w_ > 18 or w_ < 8:
        continue
    ys_, xs_ = np.nonzero(m)
    inl.append([float(xs_.mean()), float(ys_.mean())])
inl.sort()
fret_of = lambda x: next(k for k in range(1, len(frets) + 1) if frets[k - 1] < x)
inlays = [[x, y, CFG['inlays']['radius'], fret_of(x)] for x, y in inl]
print(
    'frettes',
    len(frets),
    'sillet',
    nut,
    'repères',
    [(round(x), round(y), k) for x, y, r, k in inlays],
)

# ---------------------------------------------------------------- 3. masques
YY, XX = np.mgrid[0:H, 0:W]
strip = (YY >= top(XX) - 0.5) & (YY <= bot(XX) + 0.5)
hsv = cv2.cvtColor(clean.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
SATc = hsv[..., 1] / 255
CHROMA = gaussian_filter(clean.max(2) - clean.min(2), 0.8)


def junction(side):
    for x in range(int(fb_start) + 20, int(nut[0])):
        y = int(top(x) - 3) if side == 'up' else int(bot(x) + 3)
        if alpha[y, x] < 0.5:
            return x
    return int(nut[0])


x_join = min(junction('up'), junction('down'))
body = sil & ~(strip & (XX > x_join)) & ~(XX > nut[0])
body = morph(body, cv2.MORPH_OPEN, 5) & body
body = largest(body, 1000)
head = sil & (XX > nut[1] - 0.5)
print('jonction corps/manche', x_join)

# Logo effacé (remplissage flou depuis le bois autour).
emask = np.zeros((H, W), np.uint8)
for e in CFG['erase']:
    cv2.fillPoly(emask, [np.array(e['poly'], np.int32)], 255)
emask = emask.astype(bool) & sil
clean = lib.fill_smooth(clean, emask, 8, valid=head & (CHROMA > 80) & ~emask)
Lc = lib.luminance(clean)
CHROMA = gaussian_filter(clean.max(2) - clean.min(2), 0.8)


def axis_box(m):
    ys, xs = np.nonzero(m)
    return [float(xs.min()), float(ys.min()), float(xs.max() + 1), float(ys.max() + 1)]


# Micros : cadre (sans les pattes) et pattes, mêmes dimensions pour les deux.
pk = []
for zx0, zy0, zx1, zy1 in CFG['pickups']['zones']:
    m = np.zeros((H, W), bool)
    m[zy0:zy1, zx0:zx1] = Lc[zy0:zy1, zx0:zx1] < 60
    m = binary_fill_holes(largest(morph(m, cv2.MORPH_CLOSE, 2), 300))
    rows = m.sum(1)
    frame_rows = np.nonzero(rows > 0.75 * rows.max())[0]
    fy0, fy1 = frame_rows.min(), frame_rows.max() + 1
    cols = m[fy0 + 10 : fy1 - 10].sum(0)
    fcols = np.nonzero(cols > 0.75 * cols.max())[0]
    fx0, fx1 = fcols.min(), fcols.max() + 1
    ear_t = m[: fy0 - 2].any(1)
    ear_b = m[fy1 + 2 :].any(1)
    et0 = np.nonzero(ear_t)[0].min()
    eb1 = fy1 + 2 + np.nonzero(ear_b)[0].max() + 1
    ecols = np.nonzero(m[et0 + 3 : fy0 - 3].any(0))[0]
    pk.append(
        dict(box=[fx0, fy0, fx1, fy1], ear_y=[et0, eb1], ear_x=[ecols.min(), ecols.max() + 1])
    )
PW = float(np.median([p['box'][2] - p['box'][0] for p in pk]))
PH = float(np.median([p['box'][3] - p['box'][1] for p in pk]))
EW = float(np.median([p['ear_x'][1] - p['ear_x'][0] for p in pk]))
EH = float(
    np.median([np.mean([p['box'][1] - p['ear_y'][0], p['ear_y'][1] - p['box'][3]]) for p in pk])
)
for p in pk:
    cx_ = (p['box'][0] + p['box'][2]) / 2
    cy_ = (p['box'][1] + p['box'][3]) / 2
    p['c'] = (cx_, cy_)
print(
    'micros',
    [tuple(round(v, 1) for v in p['c']) for p in pk],
    'cadre',
    round(PW, 1),
    '×',
    round(PH, 1),
    'pattes',
    round(EW, 1),
    '×',
    round(EH, 1),
)

# Tête : bois (sans clés ni tiges), bord inférieur droit sous les clés.
hwd = head & (CHROMA > 60) & (Lc > 60)
hwd = largest(morph(binary_fill_holes(morph(hwd, cv2.MORPH_CLOSE, 4)), cv2.MORPH_OPEN, 3), 1000)
hwd = binary_fill_holes(morph(hwd, cv2.MORPH_CLOSE, 5))
keys = np.array(CFG['tuner_keys'])
# Bord inférieur : bas de la silhouette entre deux clés (là où ne passe aucune tige).
ex_, ey_ = [], []
for k in range(len(keys) - 1):
    for x in np.arange(keys[k, 0] + 13, keys[k + 1, 0] - 13, 1.0):
        col = np.nonzero(alpha[: int(keys[k + 1, 1]) - 8, int(x)] > 0.5)[0]
        if len(col):
            c_ = col.max()
            ex_.append(x)
            ey_.append(c_ + 0.5 - (0.5 - alpha[c_ + 1, int(x)]))
ex_, ey_ = np.array(ex_), np.array(ey_, float)
for _ in range(3):
    pe_ = np.polyfit(ex_, ey_, 1)
    ok_ = np.abs(np.polyval(pe_, ex_) - ey_) < 1.5
    ex_, ey_ = ex_[ok_], ey_[ok_]
edge_y = lambda x: np.polyval(pe_, x)
print('bord inférieur de la tête : pente', round(pe_[0], 4), 'points', len(ex_))

# Clés : ellipses identiques, régulièrement espacées.
kmask = sil & ~hwd & (YY > edge_y(XX) + 2) & (Lc < 70)
kk = []
for kx, ky in keys:
    win = np.zeros((H, W), bool)
    win[int(ky) - 18 : int(ky) + 19, int(kx) - 20 : int(kx) + 21] = True
    bm = largest(morph(kmask & win, cv2.MORPH_OPEN, 3), 50)
    cs, _ = cv2.findContours(bm.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    (ex, ey), (a1, a2), ka = cv2.fitEllipse(max(cs, key=len))
    if a1 < a2:
        a1, a2, ka = a2, a1, ka + 90
    kk.append([ex, ey, a1 / 2 + 0.5, a2 / 2 + 0.5, ((ka + 90) % 180) - 90])
KRX, KRY, KANG = (float(np.median([k[i] for k in kk])) for i in (2, 3, 4))
KC = linfit([k[:2] for k in kk])
posts = linfit(CFG['tuner_posts'])
print(
    'clés',
    round(2 * KRX, 1),
    '×',
    round(2 * KRY, 1),
    'angle',
    round(KANG, 1),
    'pas',
    np.round(np.diff(KC, axis=0).mean(0), 2),
    'axes pas',
    np.round(np.diff(posts, axis=0).mean(0), 2),
)

# Plaque de la tige de réglage (noire) : polygone net (côtés droits, coins à peine arrondis).
tb = CFG['head_hw']['truss_box']
tm = np.zeros((H, W), bool)
tm[tb[1] : tb[3], tb[0] : tb[2]] = (
    (Lc[tb[1] : tb[3], tb[0] : tb[2]] < 75)
    & (CHROMA[tb[1] : tb[3], tb[0] : tb[2]] < 45)
    & ~((XX[tb[1] : tb[3], tb[0] : tb[2]]) < nut[1] + 1)
)
tm = binary_fill_holes(largest(morph(tm, cv2.MORPH_CLOSE, 3), 200))
tm = morph(tm, cv2.MORPH_OPEN, 2)
cs, _ = cv2.findContours(tm.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
truss_poly = cv2.approxPolyDP(max(cs, key=len), 4.0, True)[:, 0, :].astype(float)
truss_poly[:, 0] = np.maximum(truss_poly[:, 0], nut[1])
print('plaque de tige de réglage', truss_poly.tolist())

# Corps : contour lissé, bouton de sangle effacé (pont tangent).
bc = CFG['body']
Qb = lib.outline(body, bc['smooth'])
for z in CFG['strap_zones'].values():
    Qb = lib.bridge(Qb, z)
Qb = lib.resample(lib.gsmooth(Qb, 3, 1.0, True), 1.0, True)[0]
bodyS = lib.poly_mask(Qb, (H, W)) > 0.5

# Tête : silhouette sans clés ni tiges (sous le bord droit mesuré), prolongée sous le sillet.
kx0 = KC[0, 0] - KRX - 8
kx1 = KC[-1, 0] + KRX + 8
headS = (sil & (XX > nut[1] - 0.5)) | (strip & (XX > nut[0] - 6) & (XX <= nut[1] + 2))
headS &= ~((XX >= kx0) & (XX <= kx1) & (YY > edge_y(XX)))
headS = largest(morph(headS, cv2.MORPH_OPEN, 2), 1000)
Ph = max(lib.contours(headS, 0.8), key=lambda c: abs(lib.area(c)))
Qh = lib.resample(lib.gsmooth(lib.resample(Ph, 0.5, True)[0], 2.5, 0.5, True), 1.0, True)[0]
headS2 = lib.poly_mask(Qh, (H, W)) > 0.5

# Accastillage posé sur le vernis (exclu des mesures de couleur).
hwq = np.zeros((H, W), np.uint8)
bx0, by0, bx1, by1 = CFG['bridge']['plate']
cv2.rectangle(hwq, (int(bx0) - 6, int(by0) - 4), (int(bx1) + 4, int(by1) + 4), 1, -1)
for p in pk:
    x0, y0, x1, y1 = p['box']
    cv2.rectangle(
        hwq, (int(x0) - 4, int(p['ear_y'][0]) - 4), (int(x1) + 4, int(p['ear_y'][1]) + 4), 1, -1
    )
for x, y in CFG['knobs']['at']:
    cv2.circle(hwq, (int(x), int(y)), int(CFG['knobs']['r'] + 6), 1, -1)
swc = CFG['switch']
cv2.line(hwq, tuple(int(v) for v in swc['base']), tuple(int(v) for v in swc['cap']), 1, 14)
hwq = hwq.astype(bool) | smask
hhw = np.zeros((H, W), np.uint8)
for x, y in posts:
    cv2.circle(hhw, (int(x), int(y)), 19, 1, -1)
cv2.fillPoly(hhw, [np.round(truss_poly).astype(np.int32)], 1)
hhw = morph(hhw.astype(bool), cv2.MORPH_DILATE, 3) | smask | emask

# Masques serrés de l'accastillage (pour la figure du bois, qui doit venir jusqu'au bord des pièces).
hw_tight = np.zeros((H, W), np.uint8)
cv2.rectangle(hw_tight, (int(bx0) - 4, int(by0) - 1), (int(bx1) + 1, int(by1) + 1), 1, -1)
for p in pk:
    x0, y0, x1, y1 = p['box']
    cv2.rectangle(hw_tight, (int(x0) - 1, int(y0) - 1), (int(x1) + 1, int(y1) + 1), 1, -1)
    cv2.rectangle(
        hw_tight,
        (int(p['ear_x'][0]) - 1, int(p['ear_y'][0]) - 1),
        (int(p['ear_x'][1]) + 1, int(p['ear_y'][1]) + 1),
        1,
        -1,
    )
for x, y in CFG['knobs']['at']:
    cv2.circle(hw_tight, (int(x), int(y)), int(CFG['knobs']['r'] + 2), 1, -1)
cv2.line(hw_tight, tuple(int(v) for v in swc['base']), tuple(int(v) for v in swc['tip']), 1, 9)
cv2.circle(hw_tight, tuple(int(v) for v in swc['cap']), 7, 1, -1)
hw_tight = hw_tight.astype(bool)
smask_wide = morph(smask, cv2.MORPH_DILATE, 4)
hhw_tight = np.zeros((H, W), np.uint8)
for x, y in posts:
    cv2.circle(hhw_tight, (int(x), int(y)), int(CFG['head_hw']['bushing_r']) + 2, 1, -1)
cv2.fillPoly(hhw_tight, [np.round(truss_poly).astype(np.int32)], 1)
hhw_tight = hhw_tight.astype(bool)

# Chant naturel (érable clair, non teinté) visible au bord : tête et bas du corps.
Db = distance_transform_edt(bodyS)
Dh = distance_transform_edt(headS2 | (strip & (XX < nut[1] + 2) & (XX > nut[0] - 200)))
tan = (SATc < 0.66) & (Lc > 125) & (CHROMA > 40)
side = tan & (((Db > 0) & (Db < 9) & bodyS) | ((Dh > 0) & (Dh < 12) & headS2)) & ~hwq & ~hhw
side = morph(morph(side, cv2.MORPH_CLOSE, 2), cv2.MORPH_OPEN, 1)
side = (
    np.zeros_like(side) | np.any([b for b, st in lib.blobs(side, 40)], axis=0)
    if lib.blobs(side, 40)
    else side
)
print('chant naturel', int(side.sum()), 'px')
if DEBUG:
    ov = clean.copy()
    for m_, c_ in (
        (bodyS, (255, 0, 0)),
        (headS2, (255, 0, 255)),
        (hwq, (0, 0, 255)),
        (hhw, (0, 200, 255)),
        (side, (0, 255, 0)),
    ):
        ov[m_] = ov[m_] * 0.6 + np.array(c_) * 0.4
    dbg('masks', ov)
    dbg('clean', clean)

# ---------------------------------------------------------------- 4. dessin
w = lambda v: round(v * S, 2)
out = []
A = out.append


# Palette du vernis « en beauté » (consigne de Clément du 14 déc. : s'inspirer de la photo, mais le
# rendu prime) : cerise profond au bord, orange franc, cœur or lumineux. Position = rang de la zone
# (0 = bord, 1 = cœur), mêmes proportions que sur la photo.
BURST = [
    (0, '#b0100b'),
    (0.07, '#d2170b'),
    (0.2, '#ea2c0c'),
    (0.34, '#f5580f'),
    (0.48, '#fb8814'),
    (0.63, '#ffaa22'),
    (0.8, '#ffc436'),
    (1, '#ffd750'),
]


def burst(t):
    rgb = np.array([[int(c[i : i + 2], 16) for i in (1, 3, 5)] for _, c in BURST], float)
    ts = [p for p, _ in BURST]
    return np.stack([np.interp(t, ts, rgb[:, k]) for k in range(3)], -1)


def varnish(
    region,
    Qc,
    Dm,
    keep_out,
    blur,
    levels,
    rim_R,
    rim_s,
    rim_levels,
    q=0.6,
    F=None,
    shift=0.0,
    mute=None,
):
    """Vernis « sunburst » : couleur fonction de F (distance au bord adoucie, ou fond flouté), selon
    la palette BURST rangée comme les zones de la photo ; reflets du bord = écart photo − modèle
    photo, déroulé le long du contour, appliqué sur le modèle embelli."""
    if F is None:
        F = gaussian_filter(Dm, blur)
    fit = region & ~morph(keep_out, cv2.MORPH_DILATE, 6) & (Dm > 2)
    qc, med = lib.tone_curve(F, clean, fit, q=q)
    med = gaussian_filter(med, (1.2, 0))
    photo_model = np.stack([np.interp(F, qc, med[:, k]) for k in range(3)], -1)
    rr = lib.rim_residual(clean, photo_model, Qc, Dm, region & ~keep_out, R=rim_R, sig_s=rim_s)
    med = burst(
        np.clip(np.linspace(0, 1, len(qc)) + shift, 0, 1)
    )  # couleurs de la palette, rang des zones de la photo
    model = np.stack([np.interp(F, qc, med[:, k]) for k in range(3)], -1)
    cd = np.r_[0, np.cumsum(np.linalg.norm(np.diff(med, axis=0), axis=1))]
    tl = np.interp(np.linspace(0, cd[-1], levels + 1)[1:-1], cd, qc)
    col = lambda v: lib.hexcol(np.array([np.interp(v, qc, med[:, k]) for k in range(3)]))
    Fx = lib.extend(F, region)
    sun = [
        (
            lib.field_fit(Fx, t, 2.0, 0.35, S, 1),
            col((t + (tl[i + 1] if i + 1 < len(tl) else qc[-1])) / 2),
        )
        for i, t in enumerate(tl)
    ]
    if (
        mute is not None
    ):  # bord intérieur (sous la touche) : pas de reflet, ce n'est pas un vrai bord
        rr *= np.clip((distance_transform_edt(~mute) - 6) / 24, 0, 1)[..., None]
    rr = np.where(
        (lib.luminance(rr) < 0)[..., None], rr * 0.5, rr
    )  # bord : reflets gardés, ombres adoucies
    rim = lib.overlay_levels(
        model,
        np.clip(model + rr, 0, 255),
        lib.extend(lib.luminance(rr), region),
        region,
        rim_levels,
        0.35,
        1.2,
        0.35,
        S,
        1,
        10,
    )
    return col(qc[0]), sun, rim, col, Fx, qc, cd, model


keep_b = hwq | strip & (XX > fb_start - 3) | side
b_base, b_sun, b_rim, b_col, b_F, b_qc, b_cd, b_model = varnish(
    bodyS,
    Qb,
    Db,
    keep_b,
    bc['blur'],
    bc['levels'],
    bc['rim'],
    bc['rim_smooth'],
    [5, 11, 18, 26, 36, 48, 62],
    mute=strip & (XX > fb_start - 3),
)
keep_h = morph(hhw_tight | emask, cv2.MORPH_DILATE, 2) | side | (XX < nut[1] + 4)
# Tête : le fond suit la tache claire réelle de la photo (luminance très floutée, hors pièces), et
# non la seule distance au bord : le centre ambré est décalé vers le sillet.
okh = (
    headS2 & ~morph(hhw_tight | emask, cv2.MORPH_DILATE, 3) & ~side & (Dh > 3) & (XX > nut[1] + 4)
)  # cordes déjà effacées
F_h = gaussian_filter(lib.luminance(clean) * okh, 6) / np.maximum(
    gaussian_filter(okh.astype(float), 6), 1e-3
)  # moyenne normalisée
F_h = lib.extend(F_h, gaussian_filter(okh.astype(float), 6) > 0.05) * headS2
h_base, h_sun, h_rim, h_col, h_F, h_qc, h_cd, h_model = varnish(
    headS2, Qh, Dh, keep_h, 12, 22, 14, 10, [6, 14, 24, 36, -6, -14], q=0.65
)
print(
    'tête modèle',
    [
        (
            np.round(h_model[y, x]).tolist(),
            np.round(clean[y, x]).tolist(),
            round(float(F_h[y, x]), 1),
        )
        for x, y in ((1760, 575), (1820, 580), (1700, 540))
    ],
    'qc',
    np.round(h_qc[[0, 30, 59]], 1),
)
print('vernis corps', len(b_sun), 'paliers,', len(b_rim), 'reflets ; tête', len(h_sun), len(h_rim))


def quilt(seed, region, F, lo, n, scale_):
    """Figure « quilt » de l'érable sous le vernis : petites bulles allongées irrégulières, plus
    claires ou plus sombres que le fond, très peu opaques, floutées par le filtre du vernis."""
    rnd = random.Random(seed)
    ys, xs_ = np.nonzero(region & (F > lo))
    layers = {}
    for _ in range(n):
        j = rnd.randrange(len(xs_))
        x, y = xs_[j] * S, ys[j] * S
        Lh = rnd.uniform(5, 16) * scale_
        th = rnd.uniform(1.6, 4.2) * scale_
        ang = math.radians(90 + rnd.uniform(-22, 22))
        ca, sa = math.cos(ang), math.sin(ang)
        bend = rnd.uniform(-0.25, 0.25) * th
        pts_up, pts_lo = [], []
        for t in np.linspace(-1, 1, 7):
            hw = th / 2 * (1 - t * t) ** 0.7
            off = bend * (1 - t * t)
            u = t * Lh / 2
            pts_up.append((x + u * ca - (off - hw) * sa, y + u * sa + (off - hw) * ca))
            pts_lo.append((x + u * ca - (off + hw) * sa, y + u * sa + (off + hw) * ca))
        P = np.array(pts_up + pts_lo[::-1][1:-1])
        d = 'M' + lib._pt(P[0], 1) + ''.join(lib.catmull(P, True, 1)) + 'Z'
        key = rnd.choice(
            [('#fff3b0', '.16'), ('#ffe27a', '.2'), ('#c85a00', '.12'), ('#a83a00', '.1')]
        )
        layers.setdefault(key, []).append(d)
    return ''.join(
        f'<path d="{"".join(ds)}" fill="{c}" fill-opacity="{o}"/>' for (c, o), ds in layers.items()
    )


def figure(region, model, Dm, keep_out, levels, s1=1.6, s2=10.0, gain=1.0, unseen=None):
    """Figure « quilt » de l'érable, relevée sur la photo : écart photo − vernis, passe-bande (bulles
    de 5 à 30 px ; ni le bruit de compression, ni le dégradé), nul sur l'accastillage et au bord,
    puis tracé en courbes lissées : calques translucents clairs et sombres emboîtés."""
    ok = (
        region
        & ~morph(keep_out, cv2.MORPH_DILATE, 2)
        & (Dm > 3)
        & ~(unseen if unseen is not None else False)
    )
    res = np.stack([lib.extend(clean[..., k] - model[..., k], ok) for k in range(3)], -1)
    # Les cordes effacées laissent des traînées horizontales : un léger flou vertical les fond, sans
    # toucher aux bulles du quilt, allongées verticalement.
    res = np.where(smask_wide[..., None], gaussian_filter(res, (3.0, 0, 0)), res)
    bp = np.stack(
        [gaussian_filter(res[..., k], s1) - gaussian_filter(res[..., k], s2) for k in range(3)], -1
    )
    fade = np.clip((Dm - 4) / 10, 0, 1) * np.clip(
        distance_transform_edt(~morph(keep_out, cv2.MORPH_DILATE, 1)) / 4, 0, 1
    )
    # Figure surtout visible dans l'or et l'orange : sur le rouge du bord, des bulles claires
    # translucides tourneraient au saumon et terniraient le vernis.
    zone = np.clip((lib.luminance(model) - 105) / 70, 0, 1) ** 1.5
    bp *= (fade * gain * zone)[..., None]
    v = lib.luminance(bp)
    bp = np.where(
        (v < 0)[..., None], bp * 0.25, bp * 1.15
    )  # creux adoucis : le quilt se lit par ses bulles claires
    return lib.overlay_levels(
        model, np.clip(model + bp, 0, 255), v, region, levels, 0.5, 1.4, 0.45, S, 1, 14
    )


b_fig = figure(
    bodyS,
    b_model,
    Db,
    hw_tight | strip & (XX > fb_start - 3),
    [4, 9, 15, 22, 30, -3, -7],
    gain=1.5,
    unseen=smask,
)
h_fig = figure(
    headS2,
    h_model,
    Dh,
    hhw_tight | (XX < nut[1] + 4),
    [4, 9, 15, 24, -3, -7],
    s2=10.0,
    gain=1.2,
    unseen=smask | emask,
)
b_quilt = ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in b_fig)
h_quilt = ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in h_fig)
print('figure', len(b_quilt) // 1024, 'Ko corps,', len(h_quilt) // 1024, 'Ko tête')

# Contours principaux (contrat avec le moteur : ia-body, ia-head, ia-fb).
d_body = lib.fit_closed(Qb, 0.35, 2, S)
d_head = lib.fit_closed(Qh, 0.3, 2, S)


def side_band(Q, region, sig=14.0, wmax=9.0, wmin=1.4):
    """Chant naturel le long du contour fermé Q (1 px entre points) : largeur mesurée sur la photo
    (pixels clairs non teintés le long de la normale intérieure), lissée le long du bord, puis
    dessinée en croissants continus qui s'amincissent à leurs bouts (aucun pointillé)."""
    from scipy.ndimage import gaussian_filter1d, map_coordinates

    T = np.roll(Q, -1, 0) - np.roll(Q, 1, 0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    N = np.c_[-T[:, 1], T[:, 0]]
    if (
        map_coordinates(
            region.astype(float), [(Q + N * 4)[:, 1], (Q + N * 4)[:, 0]], order=0
        ).mean()
        < 0.5
    ):
        N = -N
    ds = np.arange(0.5, wmax, 0.5)
    X = Q[:, 0][:, None] + N[:, 0][:, None] * ds
    Y = Q[:, 1][:, None] + N[:, 1][:, None] * ds
    t = map_coordinates(side.astype(float), [Y, X], order=1) > 0.5
    wd = t.sum(1) * 0.5
    wd = gaussian_filter1d(wd, sig, mode='wrap')
    on = wd > wmin
    if not on.any():
        return ''
    n = len(Q)
    s0 = int(np.argmin(on))
    idx = np.roll(np.arange(n), -s0)
    d = ''
    runs, cur = [], []
    for i in idx:
        if on[i]:
            cur.append(i)
        elif cur:
            runs.append(cur)
            cur = []
    if cur:
        runs.append(cur)
    for r in runs:
        if len(r) < 12:
            continue
        r = np.array(r)
        wv = np.clip(wd[r] - wmin, 0, None) + 0.0
        wv = wv * np.sin(np.linspace(0, np.pi, len(r))) ** 0.5  # bouts effilés
        outer = Q[r] - N[r] * 0.6
        inner = Q[r] + N[r] * (wv[:, None] + 0.3)
        P = np.vstack([outer, inner[::-1]])
        d += lib.fit_closed(P, 0.25, 1, S)
    return d


d_side_b = side_band(Qb, bodyS)
d_side_h = side_band(Qh, headS2)


def fb_outline():
    """Touche : bords droits mesurés, deux bouts droits aux coins arrondis."""
    rc, bulge = 2.2, 5.0  # bout côté corps arrondi en arc (flèche de 5 px photo), pas de rampe
    a, b = fb_start + bulge, nut[0]
    ym = (top(a) + bot(a)) / 2
    return (
        f'M{w(a)} {w(top(a))}L{w(b - rc)} {w(top(b - rc))}Q{w(b)} {w(top(b))} {w(b)} {w(top(b) + rc)}'
        f'L{w(b)} {w(bot(b) - rc)}Q{w(b)} {w(bot(b))} {w(b - rc)} {w(bot(b - rc))}'
        f'L{w(a)} {w(bot(a))}C{w(a - bulge * 1.33)} {w(bot(a) - 2)} {w(a - bulge * 1.33)} {w(top(a) + 2)} {w(a)} {w(top(a))}Z'
    )


d_fb = fb_outline()
# Touche : érable torréfié en dégradé lisse le long du manche, mesuré au milieu des cases (hors
# frettes, repères et cordes effacées) : aucune tache ni ombre recopiée ; veinage discret.
fretboard = strip & (XX >= fb_start) & (XX <= nut[0])
fb_cover = np.zeros((H, W), bool)
for f_ in frets:
    fb_cover[:, int(f_) - 4 : int(f_) + 5] = True
for x, y, r, k in inlays:
    fb_cover[int(y - r - 3) : int(y + r + 4), int(x - r - 3) : int(x + r + 4)] = True
fb_cover |= smask
fb_ramp = lib.color_ramp(
    clean,
    fretboard & ~morph(fb_cover, cv2.MORPH_DILATE, 3) & ~morph(~strip, cv2.MORPH_DILATE, 3),
    fretboard,
    axis=(1, 0),
    deg=2,
)
MAPLE = [
    ('#c07a22', ('.06', '.09'), 10, 2.5, 6, 120, 260),
    ('#ffe2a8', ('.1', '.16'), 8, 2, 5, 100, 220),
    ('#9a5a14', ('.1', '.15', '.2'), 70, 0.2, 0.6, 40, 180),
    ('#a86a20', ('.08', '.12'), 50, 0.12, 0.4, 25, 120),
]
fb_grain = lib.grain_lenses(
    41, w(fb_start), w(nut[0]), lambda X: top(X / S) * S, lambda X: bot(X / S) * S, MAPLE
)


# Érable torréfié lumineux : teintes de la photo éclaircies et réchauffées (la photo, compressée et
# sous-exposée, donnait un bois terne) ; reflet du vernis satiné en long, au tiers haut de la touche.
def _warm(c):
    v = np.array([int(c[i : i + 2], 16) for i in (1, 3, 5)], float)
    return lib.hexcol(v * 0.5 + np.array([255, 208, 118]) * 0.5)


fb_ramp = (fb_ramp[0], fb_ramp[1], [(o, _warm(c)) for o, c in fb_ramp[2]])
fbmean = fb_ramp[2][len(fb_ramp[2]) // 2][1]
MAPLE = [
    ('#c46a12', ('.10', '.14'), 90, 0.12, 0.35, 50, 200),
    ('#d9821c', ('.1', '.14'), 40, 0.3, 0.9, 60, 220),
    ('#fff1c8', ('.16', '.22'), 50, 0.2, 0.7, 50, 200),
    ('#ffe3a0', ('.14',), 14, 1.5, 3.5, 120, 260),
]
fb_grain = lib.grain_lenses(
    41, w(fb_start), w(nut[0]), lambda X: top(X / S) * S, lambda X: bot(X / S) * S, MAPLE
)
print('touche', fbmean)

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
    f"<!-- {CFG['label']} dessinée d'après {CFG['photo']} par tools/anatomy/guitar7.py. Sans marque. Identifiants utiles : ia-body, ia-head, ia-fb (contours), ia-strings, ia-frets, ia-inlays, ia-nut. -->"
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
    '<filter id="if-fig" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.5"/></filter>'
)
A(
    '<filter id="if-rim" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation=".9"/></filter>'
)
A(
    '<linearGradient id="ig-fret" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6d6458"/><stop offset=".5" stop-color="#eeebe5"/><stop offset="1" stop-color="#8a8378"/></linearGradient>'
)
A(
    '<radialGradient id="ig-dot" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#3a3632"/><stop offset=".6" stop-color="#151311"/><stop offset="1" stop-color="#080707"/></radialGradient>'
)
A(
    f'<linearGradient id="ig-fbsheen" gradientUnits="userSpaceOnUse" x1="0" y1="{w(top(nut[0]))}" x2="0" y2="{w(bot(nut[0]))}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".2" stop-color="#fff" stop-opacity=".28"/><stop offset=".34" stop-color="#fff" stop-opacity=".07"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#7a3a00" stop-opacity=".06"/></linearGradient>'
)
A(
    '<linearGradient id="ig-side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1c98e"/><stop offset="1" stop-color="#d9a05a"/></linearGradient>'
)
A(parts.DEFS + parts7.DEFS + lib.ramp_svg('ig-fbwood', fb_ramp, S))
A('</defs>')
# Corps : vernis, reflets, figure de l'érable ; chant naturel ; bouton de sangle.
A(
    f'<g id="ia-body-art"><use href="#ia-body" fill="{b_base}"/><g clip-path="url(#ic-body)"><g filter="url(#if-body)">'
    + ''.join(f'<path d="{d}" fill="{c}"/>' for d, c in b_sun)
    + '</g><g filter="url(#if-fig)">'
    + b_quilt
    + '</g><g filter="url(#if-rim)">'
    + ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in b_rim)
    + '</g></g>'
)
sb = CFG['strap_button']
A(
    parts.strap_button(sb['base'], sb['angle'], sb['length'], sb['head'], sb['neck'])
    .replace('url(#ig-strap)', 'url(#ig-blk-v)')
    .replace('stroke-opacity=".8"', 'stroke-opacity=".45"')
    + '</g>'
)
# Accastillage du corps : chevalet, micros, boutons, sélecteur.
A('<g id="ia-hardware">')
A(parts7.hardtail(CFG['bridge'], [(a * xb_ + b, e) for (a, b), e in zip(string_lines, ends)]))
pole_r = 2.6
for p in pk:
    cxp, cyp = p['c']
    box = [cxp - PW / 2, cyp - PH / 2, cxp + PW / 2, cyp + PH / 2]
    ears = [
        (cxp - EW / 2, cxp + EW / 2, box[1] - EH - 1, box[1] + 3),
        (cxp - EW / 2, cxp + EW / 2, box[3] - 3, box[3] + EH + 1),
    ]
    py = [a * cxp + b for a, b in string_lines]
    A(parts7.humbucker(box, ears, [cxp - PW / 4 + 0.8, cxp + PW / 4 - 0.8], py, pole_r))
A(''.join(parts7.dome_knob(x, y, CFG['knobs']['r']) for x, y in CFG['knobs']['at']))
A(parts7.toggle(CFG['switch']) + '</g>')
# Tête : clés et tiges (sous la tête), bois, plaque de tige de réglage, bagues.
A('<g id="ia-head-art">')
for kx, ky in KC:
    A(parts7.tuner_key(kx, ky, KRX, KRY, KANG, (kx - 2.5, edge_y(kx - 2.5) - 3)))
A(
    f'<use href="#ia-head" fill="{h_base}"/><g clip-path="url(#ic-head)"><g filter="url(#if-body)">'
    + ''.join(f'<path d="{d}" fill="{c}"/>' for d, c in h_sun)
    + '</g><g filter="url(#if-fig)">'
    + h_quilt
    + '</g><g filter="url(#if-rim)">'
    + ''.join(f'<path d="{d}" fill="{c}" fill-opacity="{a}"/>' for d, c, a in h_rim)
    + f'</g><path d="{d_side_h}" fill="url(#ig-side)" fill-opacity=".9"/></g>'
)
tp = ' '.join(f'{w(x)} {w(y)}' for x, y in truss_poly)
A(
    f'<polygon points="{tp}" fill="#3a0f02" fill-opacity=".4" transform="translate(.25 .4)"/><polygon points="{tp}" fill="url(#ig-blk)" stroke="#000" stroke-width=".3" stroke-linejoin="round"/>'
    f'<polygon points="{tp}" fill="none" stroke="#6a6a6f" stroke-opacity=".6" stroke-width=".3" stroke-linejoin="round" transform="translate({w(truss_poly[:, 0].mean())} {w(truss_poly[:, 1].mean())}) scale(.9) translate({-w(truss_poly[:, 0].mean())} {-w(truss_poly[:, 1].mean())})"/>'
)
tsx = truss_poly[:, 0].max() - 9
tsy = (
    float(np.interp(tsx, *zip(*sorted((x, y) for x, y in truss_poly))))
    if False
    else truss_poly[np.argmax(truss_poly[:, 0]), 1] - 1
)
A(parts7.hex_screw(tsx, tsy, 3.2))
A(''.join(parts7.bushing(x, y, CFG['head_hw']['bushing_r']) for x, y in posts) + '</g>')
# Touche
A(
    f'<g id="ia-neck"><use href="#ia-fb" fill="url(#ig-fbwood)"/><g clip-path="url(#ic-fb)">{fb_grain}<use href="#ia-fb" fill="url(#ig-fbsheen)"/>'
)
A('<g id="ia-frets">')
for f_ in frets:
    x = w(f_)
    y0, y1 = w(top(f_)) - 0.4, w(bot(f_)) + 0.4
    A(
        f'<rect x="{x - 1:.2f}" y="{y0:.2f}" width="2" height="{y1 - y0:.2f}" fill="#857d71"/><rect x="{x - 0.25:.2f}" y="{y0:.2f}" width=".5" height="{y1 - y0:.2f}" fill="#fff" fill-opacity=".45"/>'
    )  # teinte unie : même couleur quelle que soit la position sur la grille de pixels
A('</g></g>')
A(
    '<g id="ia-inlays">'
    + ''.join(
        f'<circle cx="{w(x)}" cy="{w(y)}" r="{w(r)}" fill="url(#ig-dot)"/>' for x, y, r, k in inlays
    )
    + '</g>'
)
A(
    f'<rect id="ia-nut" x="{w(nut[0])}" y="{w(top(nut[0])) - 0.4:.2f}" width="{w(nut[1] - nut[0])}" height="{w(bot(nut[0]) - top(nut[0])) + 0.8:.2f}" rx=".6" fill="url(#ig-nut7)" stroke="#111" stroke-width=".3"/>'
)
A('</g>')
# Cordes : du pontet au sillet, puis jusqu'à l'axe de leur mécanique (tête inversée : la corde du
# haut, la plus grave, va à la mécanique la plus éloignée).
A('<g id="ia-strings">')
n = sc['count']
for i, (a, b) in enumerate(string_lines):
    x0, xn = ends[i], nut[1]
    px, py = posts[n - 1 - i]
    sw_ = CFG['string_widths'][i] * S
    py_s = py - CFG['head_hw']['bushing_r'] * 0.42  # la corde s'enroule sur le haut de l'axe
    d = f'M{w(x0)} {w(a * x0 + b)}L{w(xn)} {w(a * xn + b)}L{w(px)} {w(py_s)}'
    A(
        f'<g data-string="{n - i}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="{d}" stroke="#2a1606" stroke-opacity=".3" stroke-width="{sw_ * 1.5:.2f}" transform="translate(0 {sw_ * 0.6:.2f})"/><path d="{d}" stroke="#7d848b" stroke-width="{sw_:.2f}"/><path d="{d}" stroke="#eef0f2" stroke-width="{sw_ * 0.35:.2f}" transform="translate(0 {-sw_ * 0.17:.2f})"/></g>'
    )
A('</g>')
A(''.join(parts7.post_cap(x, y, CFG['head_hw']['bushing_r']) for x, y in posts))
A('</svg>')
svg = '\n'.join(out)
svg = lib.optimize_svg(svg, nd_keep=(d_body, d_head, d_fb))
dest = ROOT / f'instruments/{CFG["id"]}-anatomy.svg'
dest.write_text(svg)
print(dest.relative_to(ROOT), len(svg) // 1024, 'Ko')

geo = {
    'bounds': vb,
    'nut': [w(nut[0]), w(nut[1])],
    'frets': [[w(f_), w(f_)] for f_ in frets],
    'neck': {'top': [round(at, 6), w(bt)], 'bottom': [round(ab, 6), w(bb)]},
    'stringLines': [[round(a, 6), w(b)] for a, b in string_lines],
    'bridge': w(float(np.mean(ends))),
    'inlays': [[w(x), w(y), w(r), k] for x, y, r, k in inlays],
}
(Path(__file__).parent / f'{CFG["id"]}.geometry.json').write_text(json.dumps(geo, indent=1))
