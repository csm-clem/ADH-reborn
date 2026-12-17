"""Outils communs de vectorisation des instruments (docs/ANIMATIONS.md, section Vectorisation).

Tout est calculé depuis la photo de l'app (instruments/<id>.webp) et le fichier de réglages de
l'instrument : aucun fichier intermédiaire hors du dépôt. Coordonnées « photo » = pixels de la
photo redressée ; coordonnées « monde » = photo × SCALE (unités du SVG livré).
"""

import math, re
import numpy as np
import cv2
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter
from skimage import measure

# ---------------------------------------------------------------- photo


def load_photo(path):
    """Photo RGBA en flottants (0–255), alpha en 0–1. Fond blanc ou transparent."""
    im = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)
    rgb, alpha = im[..., :3], im[..., 3] / 255
    if alpha.min() > 0.99:  # fond blanc : l'alpha vient de l'écart au blanc
        d = 255 - rgb.min(2)
        alpha = np.clip((d - 6) / 18, 0, 1)
    return rgb, alpha


def rotate(rgb, alpha, deg, center):
    """Redresse la photo (rotation de deg degrés autour de center), interpolation bicubique."""
    if abs(deg) < 1e-3:
        return rgb, alpha
    M = cv2.getRotationMatrix2D(center, deg, 1.0)
    h, w = alpha.shape
    f = lambda a, bv: cv2.warpAffine(
        a, M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=bv
    )
    premult = rgb * alpha[..., None]
    a2 = np.clip(f(alpha, 0), 0, 1)
    p2 = f(premult, (0, 0, 0))
    rgb2 = np.where(a2[..., None] > 1e-3, p2 / np.maximum(a2[..., None], 1e-3), 255)
    return np.clip(rgb2, 0, 255), a2


def luminance(rgb):
    return rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def flatten(rgb, alpha):
    return rgb * alpha[..., None] + 255 * (1 - alpha[..., None])


# ---------------------------------------------------------------- mesures


def edge_lines(alpha, x0, x1, y0, y1, step=4):
    """Bords haut et bas du manche (alpha au sous-pixel) : droites y = a x + b."""
    xs = np.arange(x0, x1, step)
    tops, bots = [], []
    for x in xs:
        col = alpha[y0:y1, x]
        idx = np.where(col > 0.5)[0]
        t, b = idx.min(), idx.max()
        tops.append(y0 + t - 0.5 + (0.5 - col[t - 1]) if t > 0 else y0 + t)
        bots.append(y0 + b + 0.5 - (0.5 - col[b + 1]) if b + 1 < len(col) else y0 + b)
    return np.polyfit(xs, tops, 1), np.polyfit(xs, bots, 1)


def highpass(L, sigma=2.5):
    return L - cv2.GaussianBlur(L, (0, 0), sigma)


def dark_peaks(profile, xs, prominence, distance):
    from scipy.signal import find_peaks

    pk, _ = find_peaks(-profile, prominence=prominence, distance=distance)
    out = []
    for i in pk:
        w = np.arange(max(0, i - 4), min(len(xs), i + 5))
        d = np.clip(profile.max() - profile[w], 0, None)
        out.append(float((xs[w] * d).sum() / d.sum()))
    return out


def fit_string(H, xa, xb, ya0, yb0, bright_xs, dark_xs, span=(2, 4)):
    """Droite d'une corde : maximise le relief clair (sur la touche) et sombre (sur la plaque)."""

    def score(ya, yb):
        f = lambda x: ya + (yb - ya) * (x - xa) / (xb - xa)
        s = 0.0
        if len(bright_xs):
            s += np.median(map_coordinates(H, [f(bright_xs), bright_xs], order=1))
        if len(dark_xs):
            s += np.median(-map_coordinates(H, [f(dark_xs), dark_xs], order=1))
        return s

    best = max(
        (score(ya, yb), ya, yb)
        for ya in np.arange(ya0 - span[0], ya0 + span[0], 0.1)
        for yb in np.arange(yb0 - span[1], yb0 + span[1], 0.2)
    )
    _, ya, yb = best
    a = (yb - ya) / (xb - xa)
    return [a, ya - a * xa]


def blobs(mask, min_area=20):
    n, lab, st, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    return [(lab == i, st[i]) for i in range(1, n) if st[i][4] >= min_area]


# ---------------------------------------------------------------- contours


def contours(mask, sigma=0.8, level=0.5, min_len=12):
    """Contours sous-pixel (marching squares) d'un masque adouci : liste de tableaux (x, y)."""
    m = gaussian_filter(mask.astype(np.float32), sigma) if sigma else mask.astype(np.float32)
    m = np.pad(m, 1)
    out = []
    for c in measure.find_contours(m, level):
        if len(c) >= min_len:
            P = c[:, ::-1] - 1  # (x, y)
            if np.hypot(*(P[0] - P[-1])) < 1e-6:
                P = P[:-1]
            out.append(P)
    return out


def area(P):
    return 0.5 * (np.dot(P[:, 0], np.roll(P[:, 1], 1)) - np.dot(P[:, 1], np.roll(P[:, 0], 1)))


def resample(P, h, closed=True):
    Q = np.vstack([P, P[:1]]) if closed else P
    seg = np.hypot(*np.diff(Q, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    L = s[-1]
    n = max(4, int(round(L / h)))
    u = np.linspace(0, L, n, endpoint=not closed)
    return np.c_[np.interp(u, s, Q[:, 0]), np.interp(u, s, Q[:, 1])], (
        L / n if closed else L / (n - 1)
    )


def gsmooth(P, sig, h, closed=True):
    if sig <= 0:
        return P
    r = int(np.ceil(3 * sig / h))
    if closed:
        if len(P) < 2 * r + 1:
            r = (len(P) - 1) // 2
        k = np.exp(-0.5 * (np.arange(-r, r + 1) * h / sig) ** 2)
        k /= k.sum()
        E = np.vstack([P[-r:], P, P[:r]]) if r else P
    else:
        r = min(r, len(P) - 1)
        k = np.exp(-0.5 * (np.arange(-r, r + 1) * h / sig) ** 2)
        k /= k.sum()
        E = np.vstack([2 * P[0] - P[r:0:-1], P, 2 * P[-1] - P[-2 : -r - 2 : -1]]) if r else P
    return np.c_[np.convolve(E[:, 0], k, 'valid'), np.convolve(E[:, 1], k, 'valid')]


def corners(P, h, scale, thr_deg):
    k = max(2, int(scale / h))
    n = len(P)
    if n < 4 * k:
        return []
    a = P[(np.arange(n) - k) % n]
    c = P[(np.arange(n) + k) % n]
    v1, v2 = P - a, c - P
    ang = np.degrees(
        np.abs(np.arctan2(v1[:, 0] * v2[:, 1] - v1[:, 1] * v2[:, 0], (v1 * v2).sum(1)))
    )
    idx = [
        i
        for i in range(n)
        if ang[i] > thr_deg and ang[i] == max(ang[(np.arange(i - k, i + k + 1)) % n])
    ]
    out = []
    for i in idx:
        if not out or i - out[-1] > k:
            out.append(i)
    if len(out) > 1 and (out[0] + n - out[-1]) <= k:
        out.pop()
    return out


def _f(v, nd):
    s = f'{v:.{nd}f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def _pt(p, nd):
    return f'{_f(p[0], nd)} {_f(p[1], nd)}'


def catmull(P, closed, nd=2):
    n = len(P)
    d = []
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        if closed:
            p0, p1, p2, p3 = P[(i - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]
        else:
            p0 = P[i - 1] if i > 0 else 2 * P[0] - P[1]
            p3 = P[i + 2] if i + 2 < n else 2 * P[-1] - P[-2]
            p1, p2 = P[i], P[i + 1]
        d.append(
            'C'
            + _pt(p1 + (p2 - p0) / 6, nd)
            + ' '
            + _pt(p2 - (p3 - p1) / 6, nd)
            + ' '
            + _pt(p2, nd)
        )
    return d


def smooth_path(P, sig, knot, corner_deg=0, scale=1.0, nd=2, h=None):
    """Contour fermé (coordonnées photo) → chemin SVG lissé (coordonnées monde = photo × scale).

    Lissage gaussien (sig), nœuds espacés de knot, en pixels photo ; vrais angles gardés
    au-delà de corner_deg (0 = aucun angle)."""
    h = h or min(0.25, knot / 4)
    P, hh = resample(P, h, True)
    cs = corners(P, hh, max(2 * sig, 1.0), corner_deg) if corner_deg else []
    S = lambda Q: Q * scale
    if not cs:
        Q = gsmooth(P, sig, hh, True)
        step = max(1, int(round(knot / hh)))
        K = S(Q[::step])
        return 'M' + _pt(K[0], nd) + ''.join(catmull(K, True, nd)) + 'Z'
    d = ['M' + _pt(S(P[cs[0]]), nd)]
    for j in range(len(cs)):
        a, b = cs[j], cs[(j + 1) % len(cs)]
        seg = P[a : b + 1] if b > a else np.vstack([P[a:], P[: b + 1]])
        Q = gsmooth(seg, sig, hh, False)
        Q[0], Q[-1] = seg[0], seg[-1]
        m = max(1, int(round((len(Q) - 1) * hh / knot)))
        idx = np.round(np.linspace(0, len(Q) - 1, m + 1)).astype(int)
        d += catmull(S(Q[idx]), False, nd)
    d.append('Z')
    return ''.join(d)


def mask_path(
    mask, sig=1.5, knot=3.0, corner_deg=0, scale=0.5, nd=2, min_area=8, pre=0.8, holes=True
):
    """Masque → chemin SVG (règle evenodd : les trous restent des trous)."""
    out = []
    for P in contours(mask, pre):
        if abs(area(P)) < min_area:
            continue
        if not holes and area(P) < 0:
            pass
        out.append(smooth_path(P, sig, knot, corner_deg, scale, nd))
    return ''.join(out)


# ---------------------------------------------------------------- matières


def hexcol(c):
    c = np.clip(np.round(c), 0, 255).astype(int)
    return '#%02x%02x%02x' % tuple(c)


def fill_smooth(img, hole, sigma=12, valid=None):
    """Remplit hole par la moyenne floue des pixels voisins (convolution normalisée) : pas de
    traînées, contrairement à l'inpainting, sur les grandes zones (logos, pièces retirées)."""
    valid = ((~hole) if valid is None else (valid & ~hole)).astype(np.float32)
    out = img.copy()
    left = hole.copy()
    for k in range(7):
        s = sigma * 2**k
        num = cv2.GaussianBlur(img * valid[..., None], (0, 0), s)
        den = cv2.GaussianBlur(valid, (0, 0), s)[..., None]
        fill = num / np.maximum(den, 1e-4)
        todo = left & (den[..., 0] > 0.02)
        out[todo] = fill[todo]
        left &= ~todo
        if not left.any():
            break
    if left.any():
        out[left] = img[valid > 0].mean(0)
    return out


def extend(value, region):
    """Prolonge value hors de region (valeur du point de region le plus proche)."""
    from scipy.ndimage import distance_transform_edt

    _, (iy, ix) = distance_transform_edt(~region, return_indices=True)
    return value[iy, ix]


def posterize(
    rgb,
    region,
    value,
    levels,
    sig=1.5,
    knot=3.0,
    scale=0.5,
    smooth=1.5,
    min_area=6,
    nd=1,
    bleed=0,
    base=True,
):
    """Paliers emboîtés d'une matière : base = région entière, puis une couche par seuil de value
    (clairs : value ≥ t ; sombres : value ≤ t), chacune remplie de la couleur moyenne de la photo
    dans sa tranche. Emboîtés, les paliers ne laissent aucune fente entre eux.

    levels : liste de seuils ; ceux au-dessus de la médiane font des couches claires, les autres
    des couches sombres. Renvoie [(d, couleur)] dans l'ordre de peinture."""
    inside = region > 0.5
    if bleed:
        value = extend(value, inside)
        grow = cv2.dilate(
            inside.astype(np.uint8),
            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * bleed + 1,) * 2),
        ).astype(bool)
    else:
        grow = inside
    v = gaussian_filter(value, smooth) if smooth else value
    vals = v[inside]
    if vals.size == 0:
        return []
    med = float(np.median(vals))
    layers = (
        [(mask_path(region, sig, knot, 0, scale, nd, min_area), hexcol(rgb[inside].mean(0)))]
        if base
        else []
    )
    lights = sorted(t for t in levels if t >= med)
    darks = sorted((t for t in levels if t < med), reverse=True)
    for seq, light in ((darks, False), (lights, True)):
        for i, t in enumerate(seq):
            m = grow & ((v >= t) if light else (v <= t))
            nxt = seq[i + 1] if i + 1 < len(seq) else None
            band = (
                inside & m & ~((v >= nxt) if light else (v <= nxt))
                if nxt is not None
                else inside & m
            )
            if band.sum() < 3:
                continue
            d = mask_path(m, sig, knot, 0, scale, nd, min_area)
            if d:
                layers.append((d, hexcol(rgb[band].mean(0))))
    return layers


# ---------------------------------------------------------------- SVG


def optimize_d(d, nd=1):
    """Chemin absolu M/L/C/Z → relatif, arrondi à nd décimales (poids)."""
    if re.search(r'[^MLCZ\d\s.,e-]', d):
        return d
    toks = re.findall(r'[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    out, i, cx, cy, sx, sy, cmd = [], 0, 0.0, 0.0, 0.0, 0.0, None
    r = lambda v: round(v, nd)
    while i < len(toks):
        t = toks[i]
        if t in 'MLCZ':
            cmd = t
            i += 1
        if cmd == 'Z':
            out.append('z')
            cx, cy = sx, sy
            continue
        n = {'M': 2, 'L': 2, 'C': 6}[cmd]
        vals = [float(v) for v in toks[i : i + n]]
        i += n
        pts = [(r(vals[k]), r(vals[k + 1])) for k in range(0, n, 2)]
        rel = []
        for x, y in pts:
            rel += [x - cx, y - cy]
        s = ''
        for v in rel:
            t2 = _f(v, nd)
            if t2.startswith('0.'):
                t2 = t2[1:]
            elif t2.startswith('-0.'):
                t2 = '-' + t2[2:]
            if (
                s
                and not t2.startswith('-')
                and not (t2.startswith('.') and '.' in re.split(r'[ -]', s)[-1])
            ):
                s += ' '
            s += t2
        out.append(cmd.lower() + s)
        cx, cy = pts[-1]
        if cmd == 'M':
            sx, sy = cx, cy
            cmd = 'L'
    return ''.join(out)


def optimize_svg(svg, nd_keep=(), nd=1):
    keep = set(nd_keep)

    def f(m):
        return ' d="' + optimize_d(m.group(1), 2 if m.group(1) in keep else nd) + '"'

    return re.sub(r' d="([^"]+)"', f, svg)


def lens(cy, xa, xb, th, n=9, skew=0.0, nd=2):
    """Fine lentille ondulée (veinage) : ligne médiane cy(x), épaisseur maximale th."""
    xs = np.linspace(xa, xb, n)
    t = np.linspace(0, 1, n)
    h = th / 2 * np.sin(np.pi * np.clip(t + skew * np.sin(np.pi * t), 0, 1)) ** 0.9
    c = np.array([cy(x) for x in xs])
    up = np.c_[xs, c - h]
    lo = np.c_[xs, c + h][::-1]
    return (
        'M'
        + _pt(up[0], nd)
        + ''.join(catmull(up, False, nd))
        + 'L'
        + _pt(lo[0], nd)
        + ''.join(catmull(lo, False, nd))
        + 'Z'
    )


def grain_lenses(seed, x0, x1, top, bottom, specs, slope=(0.0, 0.0)):
    """Veinage vectoriel irrégulier entre deux bords (coordonnées monde) : jamais de lignes
    régulières. specs : [(couleur, (opacités…), nombre, épaisseur min, max, longueur min, max)]."""
    import random

    rnd = random.Random(seed)
    layers = {}
    for col, ops, cnt, tmin, tmax, lmin, lmax in specs:
        for _ in range(cnt):
            L = rnd.uniform(lmin, lmax)
            xa = rnd.uniform(x0 - L * 0.5, x1 - L * 0.3)
            f = rnd.uniform(-0.05, 1.05)
            amp = rnd.uniform(0.05, 0.5)
            per = rnd.uniform(40, 160)
            ph = rnd.uniform(0, 6.3)
            drift = rnd.uniform(-0.6, 0.6) + rnd.uniform(*slope) * L
            cy = lambda X, f=f, amp=amp, per=per, ph=ph, drift=drift, xa=xa, L=L: (
                top(X)
                + (bottom(X) - top(X)) * f
                + amp * math.sin(X / per * 6.283 + ph)
                + drift * (X - xa) / L
            )
            layers.setdefault((col, rnd.choice(ops)), []).append(
                lens(
                    cy,
                    xa,
                    xa + L,
                    rnd.uniform(tmin, tmax),
                    n=max(6, int(L / 14)),
                    skew=rnd.uniform(-0.25, 0.25),
                )
            )
    return ''.join(
        f'<path d="{"".join(ds)}" fill="{c}" fill-opacity="{o}"/>' for (c, o), ds in layers.items()
    )


def iso_grain(
    seed,
    box,
    groups,
    spacing=(5.0, 11.0),
    warp=((26.0, 90.0), (7.0, 26.0)),
    seg=(40.0, 220.0),
    gap=(4.0, 30.0),
    axis=0,
    nd=1,
):
    """Veinage par lignes de niveau d'un champ doucement déformé (coordonnées monde) : les fibres
    coulent dans le sens de axis (0 = x), ondulent et se referment en « cathédrales » là où le champ
    forme une bosse. Lignes coupées en brins de longueur seg, séparés de gap.
    groups : [(couleur, opacité, épaisseur, poids)] ; un brin tire son groupe au hasard selon le poids.
    Renvoie un chemin par groupe (traits, fill none)."""
    import random

    rnd = random.Random(seed)
    rs = np.random.default_rng(seed)
    x0, y0, x1, y1 = box
    X, Y = np.meshgrid(np.arange(x0, x1 + 1, 1.0), np.arange(y0, y1 + 1, 1.0))
    g = (Y if axis == 0 else X).astype(np.float64)
    for amp, sig in warp:
        n = gaussian_filter(rs.standard_normal(X.shape), sig, mode='wrap')
        g += amp * n / (n.std() + 1e-9)
    levels, v = [], float(g.min())
    while v < g.max():
        v += rnd.uniform(*spacing)
        levels.append(v)
    wsum = sum(gr[3] for gr in groups)
    out = {i: [] for i in range(len(groups))}
    for lv in levels:
        for c in measure.find_contours(g, lv):
            P = c[:, ::-1] + (x0, y0)
            if len(P) < 12:
                continue
            P, _ = resample(P, 1.0, False)
            k = rnd.randint(0, int(gap[1]))
            while k < len(P) - 10:
                L = int(rnd.uniform(*seg))
                Q = P[k : k + L]
                k += L + int(rnd.uniform(*gap))
                if len(Q) < 10:
                    continue
                Q = Q[::6] if len(Q) > 12 else Q[[0, -1]]
                r, acc, gi = rnd.uniform(0, wsum), 0.0, 0
                for gi, gr in enumerate(groups):
                    acc += gr[3]
                    if r <= acc:
                        break
                out[gi].append('M' + _pt(Q[0], nd) + ''.join(catmull(Q, False, nd)))
    return ''.join(
        f'<path d="{"".join(ds)}" fill="none" stroke="{groups[i][0]}" stroke-opacity="{groups[i][1]}" stroke-width="{groups[i][2]}" stroke-linecap="round"/>'
        for i, ds in out.items()
        if ds
    )


# ---------------------------------------------------------------- champs lisses (vernis)


def field_path(F, t, sig=2.0, knot=6.0, scale=0.5, nd=1, min_area=20):
    """Contour sous-pixel de {F ≥ t} (F déjà lisse) → chemin SVG lissé."""
    Fp = np.pad(F.astype(np.float32), 1, constant_values=float(np.min(F)) - 1)
    out = []
    for c in measure.find_contours(Fp, t):
        P = c[:, ::-1] - 1
        if len(P) < 8 or abs(area(P)) < min_area:
            continue
        if np.hypot(*(P[0] - P[-1])) < 1e-6:
            P = P[:-1]
        out.append(smooth_path(P, sig, knot, 0, scale, nd))
    return ''.join(out)


def outline(mask, sig, h=1.0, pre=0.8):
    """Plus grand contour du masque, lissé (sig en pixels photo) et rééchantillonné tous les h."""
    P = max(contours(mask, pre), key=lambda c: abs(area(c)))
    P, hh = resample(P, 0.25, True)
    Q = gsmooth(P, sig, hh, True)
    return resample(Q, h, True)[0]


def poly_mask(Q, shape, ss=4):
    """Masque (sur-échantillonné ×ss puis moyenné) d'un polygone fermé en coordonnées photo."""
    H, W = shape
    m = np.zeros((H * ss, W * ss), np.uint8)
    cv2.fillPoly(m, [np.round(Q * ss * 16).astype(np.int32)], 255, cv2.LINE_AA, shift=4)
    return cv2.resize(m.astype(np.float32) / 255, (W, H), interpolation=cv2.INTER_AREA)


def tone_curve(F, img, fit, bins=60, q=0.5):
    """Couleur de img (quantile q, médiane par défaut) en fonction de F (quantiles de F sur fit) :
    (centres, couleurs)."""
    qs = np.quantile(F[fit], np.linspace(0, 1, bins + 1))
    idx = np.clip(np.searchsorted(qs, F[fit]) - 1, 0, bins - 1)
    px = img[fit]
    med = np.array([np.quantile(px[idx == i], q, axis=0) for i in range(bins)])
    return (qs[:-1] + qs[1:]) / 2, med


def rim_residual(img, model, Q, D, ok, R=30.0, sig_s=10.0, dd=0.5, fade=8.0):
    """Écart photo − modèle près du bord, « déroulé » en bandes parallèles au contour Q (fermé,
    1 px entre points) et lissé le long du bord (sig_s) : reflets du vernis sans le bruit de la
    photo. Renvoie une image RGB nulle au-delà de R."""
    from scipy.ndimage import map_coordinates
    from scipy.spatial import cKDTree

    H, W = D.shape
    ds = np.arange(0, R + dd, dd)
    T = np.roll(Q, -1, 0) - np.roll(Q, 1, 0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    N = np.c_[-T[:, 1], T[:, 0]]
    pr = Q + N * 3
    if np.mean(map_coordinates(D, [pr[:, 1], pr[:, 0]], order=1)) < 2:
        N = -N
    X = Q[:, 0][:, None] + N[:, 0][:, None] * ds[None]
    Y = Q[:, 1][:, None] + N[:, 1][:, None] * ds[None]
    okS = map_coordinates(ok.astype(np.float32), [Y, X], order=1) > 0.99
    w = okS.astype(np.float32)

    def blur(a, s):
        r = int(3 * s)
        k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
        k /= k.sum()
        r = min(r, len(a) - 1)
        E = np.concatenate([a[-r:], a, a[:r]]) if r else a
        return np.apply_along_axis(
            lambda c: np.convolve(
                c,
                k[len(k) // 2 - r : len(k) // 2 + r + 1]
                / k[len(k) // 2 - r : len(k) // 2 + r + 1].sum(),
                'valid',
            ),
            0,
            E,
        )

    out = np.zeros((H, W, 3), np.float32)
    from scipy.ndimage import gaussian_filter as gf

    tree = cKDTree(Q)
    ys, xs = np.nonzero((D > 0) & (D < R + 2))
    dist, ii = tree.query(np.c_[xs, ys])
    den0 = blur(w, sig_s)
    for c in range(3):
        res = (
            map_coordinates(img[..., c], [Y, X], order=1)
            - map_coordinates(model[..., c], [Y, X], order=1)
        ) * w
        num, den = blur(res, sig_s), den0.copy()
        for k in range(1, 5):
            bad = den < 0.3
            if not bad.any():
                break
            num = np.where(bad, blur(res, sig_s * 3**k), num)
            den = np.where(bad, blur(w, sig_s * 3**k), den)
        rs = gf(num / np.maximum(den, 1e-3), (0, 0.8 / dd)) * np.clip((R - ds) / fade, 0, 1)[None]
        out[ys, xs, c] = map_coordinates(
            rs, [ii.astype(np.float32), np.clip(dist / dd, 0, len(ds) - 1)], order=1
        )
    return out


def overlay_levels(
    base, target, value, region, levels, alpha=0.5, sig=1.5, knot=0.35, scale=0.5, nd=1, min_area=10
):
    """Calques translucides emboîtés {value ≥ t} (t > 0, clairs) ou {value ≤ t} (t < 0, sombres),
    dont la couleur est calculée pour que la superposition sur base rejoigne target dans chaque
    tranche. Renvoie [(d, couleur, opacité)] dans l'ordre de peinture."""
    comp = base.copy()
    out = []
    for side in (-1, 1):
        seq = sorted((t for t in levels if t * side > 0), key=lambda t: abs(t))
        for i, t in enumerate(seq):
            m = region & ((value >= t) if side > 0 else (value <= t))
            nxt = seq[i + 1] if i + 1 < len(seq) else None
            band = m & ~(
                ((value >= nxt) if side > 0 else (value <= nxt))
                if nxt is not None
                else np.zeros_like(m)
            )
            if band.sum() < 20:
                continue
            C, Tg = comp[band].mean(0), target[band].mean(0)
            a = alpha
            for _ in range(20):
                O = (Tg - (1 - a) * C) / a
                if O.min() >= -1 and O.max() <= 256 or a >= 0.98:
                    break
                a = min(0.98, a + 0.05)
            O = np.clip(O, 0, 255)
            d = field_fit(value * side, abs(t), sig, knot, scale, nd, min_area)
            if d:
                out.append((d, hexcol(O), round(a, 2)))
                comp[m] = a * O + (1 - a) * comp[m]
    return out


# ---------------------------------------------------------------- chemins compacts


def _dp(P, tol):
    """Douglas–Peucker (polyligne ouverte) : indices gardés."""
    keep = np.zeros(len(P), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(P) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        A, B = P[a], P[b]
        v = B - A
        L = np.hypot(*v)
        seg = P[a + 1 : b]
        if L < 1e-9:
            d = np.hypot(*(seg - A).T)
        else:
            d = np.abs(v[0] * (seg[:, 1] - A[1]) - v[1] * (seg[:, 0] - A[0])) / L
        i = int(np.argmax(d))
        if d[i] > tol:
            keep[a + 1 + i] = True
            stack += [(a, a + 1 + i), (a + 1 + i, b)]
    return np.nonzero(keep)[0]


def _bez(p0, p1, p2, p3, alpha=0.5):
    """Segment p1→p2 d'une Catmull-Rom centripète, en contrôles de Bézier."""
    d1, d2, d3 = (max(np.hypot(*(b - a)), 1e-6) ** alpha for a, b in ((p0, p1), (p1, p2), (p2, p3)))
    m1 = ((p1 - p0) / d1 - (p2 - p0) / (d1 + d2) + (p2 - p1) / d2) * d2
    m2 = ((p2 - p1) / d2 - (p3 - p1) / (d2 + d3) + (p3 - p2) / d3) * d2
    return p1 + m1 / 3, p2 - m2 / 3


def _bez_pts(p1, c1, c2, p2, n=12):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 3 * p1 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t**2 * c2 + t**3 * p2


def fit_closed(Q, tol=0.3, nd=2, scale=1.0, max_gap=60.0):
    """Polyligne fermée dense et lisse → chemin SVG compact : nœuds choisis par Douglas–Peucker
    (tolérance tol, unités de Q), Catmull-Rom centripète ; nœud ajouté là où la courbe s'écarte
    de plus de tol de la polyligne. Coordonnées × scale."""
    n = len(Q)
    if n < 8:
        K = Q * scale
        return 'M' + _pt(K[0], nd) + ''.join('L' + _pt(p, nd) for p in K[1:]) + 'Z'
    # point de départ : le plus loin du centre (évite de couper au milieu d'une ligne droite)
    s = int(np.argmax(np.hypot(*(Q - Q.mean(0)).T)))
    Q = np.roll(Q, -s, 0)
    E = np.vstack([Q, Q[:1]])
    idx = list(_dp(E, tol))
    idx[-1] = 0
    idx = sorted(set(idx))
    # écart max entre nœuds
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(E, axis=0).T))]
    out = []
    for a, b in zip(idx, idx[1:] + [n]):
        out.append(a)
        if seg[b] - seg[a] > max_gap:
            k = int((seg[b] - seg[a]) // max_gap)
            out += [
                int(np.searchsorted(seg, seg[a] + (seg[b] - seg[a]) * j / (k + 1)))
                for j in range(1, k + 1)
            ]
    idx = sorted(set(i % n for i in out))
    for _ in range(6):
        K = Q[idx]
        m = len(idx)
        add = []
        for j in range(m):
            p0, p1, p2, p3 = K[(j - 1) % m], K[j], K[(j + 1) % m], K[(j + 2) % m]
            c1, c2 = _bez(p0, p1, p2, p3)
            a, b = idx[j], idx[(j + 1) % m] if j + 1 < m else n
            if b - a < 2:
                continue
            ref = E[a : b + 1]
            curve = _bez_pts(p1, c1, c2, p2, max(8, (b - a)))
            dmin = np.min(
                np.hypot(*(ref[:, None, :] - curve[None]).transpose(2, 0, 1)), axis=1
            ).max()
            if dmin > tol:
                add.append((a + b) // 2 % n)
        if not add:
            break
        idx = sorted(set(idx + add))
    K = Q[idx] * scale
    m = len(K)
    d = ['M' + _pt(K[0], nd)]
    for j in range(m):
        p0, p1, p2, p3 = K[(j - 1) % m], K[j], K[(j + 1) % m], K[(j + 2) % m]
        c1, c2 = _bez(p0, p1, p2, p3)
        d.append('C' + _pt(c1, nd) + ' ' + _pt(c2, nd) + ' ' + _pt(p2, nd))
    return ''.join(d) + 'Z'


def smooth_fit(P, sig, tol=0.3, nd=2, scale=1.0):
    """Contour fermé brut (photo) → lissage gaussien sig → chemin compact (fit_closed)."""
    P, h = resample(P, 0.5, True)
    Q = gsmooth(P, sig, h, True) if sig else P
    return fit_closed(Q, tol, nd, scale)


def color_ramp(img, ok, region, axis=None, deg=2, nstops=7, bin_px=12.0, min_px=30):
    """Dégradé linéaire lisse d'une matière (bois de touche, de tête…), calé sur la photo : la
    couleur ne dépend que de la position t le long d'un axe, donné ou, à défaut, la direction où la
    luminance varie le plus (plan ajusté). Mesure : médianes par tranches de bin_px pixels le long
    de t, insensibles aux résidus (cordes, frettes, ombres d'accastillage), lissées par un polynôme
    de degré deg. Aucune tache sombre ne peut en sortir.
    ok : pixels de la matière à mesurer ; region : étendue à couvrir.
    Renvoie (p0, p1, stops) : extrémités du dégradé (pixels photo) et [(offset 0–1, couleur)]."""
    ys, xs = np.nonzero(ok)
    col = img[ys, xs].astype(np.float64)
    if axis is None:
        Lv = col @ [0.299, 0.587, 0.114]
        A = np.c_[np.ones(len(xs)), xs, ys]
        c, *_ = np.linalg.lstsq(A, Lv, rcond=None)
        n = np.array(c[1:]) if np.hypot(*c[1:]) > 1e-9 else np.array([1.0, 0.0])
    else:
        n = np.asarray(axis, float)
    n = n / np.hypot(*n)
    ry, rx = np.nonzero(region)
    tr = rx * n[0] + ry * n[1]
    t0, t1 = float(tr.min()), float(tr.max())
    t = xs * n[0] + ys * n[1]
    edges = np.arange(t0, t1 + bin_px, bin_px)
    idx = np.digitize(t, edges) - 1
    T, C, Wt = [], [], []
    for i in range(len(edges) - 1):
        m = idx == i
        if m.sum() >= min_px:
            T.append((t[m].mean() - t0) / (t1 - t0))
            C.append(np.median(col[m], 0))
            Wt.append(np.sqrt(m.sum()))
    T, C, Wt = np.array(T), np.array(C), np.array(Wt)
    deg = min(deg, len(T) - 1)
    pc = [np.polyfit(T, C[:, k], deg, w=Wt) for k in range(3)]
    offs = np.linspace(0, 1, nstops)
    stops = [
        (round(float(o), 3), hexcol(np.array([np.polyval(pc[k], o) for k in range(3)])))
        for o in offs
    ]
    cx, cy = rx.mean(), ry.mean()
    tc = cx * n[0] + cy * n[1]
    p0 = (cx + n[0] * (t0 - tc), cy + n[1] * (t0 - tc))
    p1 = (cx + n[0] * (t1 - tc), cy + n[1] * (t1 - tc))
    return p0, p1, stops


def ramp_svg(gid, ramp, scale=0.5, nd=2):
    """<linearGradient> en coordonnées du dessin pour un résultat de color_ramp."""
    (x0, y0), (x1, y1), stops = ramp
    f = lambda v: _f(v * scale, nd)
    return (
        f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}">'
        + ''.join(f'<stop offset="{o:g}" stop-color="{c}"/>' for o, c in stops)
        + '</linearGradient>'
    )


def field_fit(F, t, sig=2.0, tol=0.3, scale=0.5, nd=1, min_area=20):
    """Comme field_path, en chemin compact."""
    Fp = np.pad(F.astype(np.float32), 1, constant_values=float(np.min(F)) - 1)
    out = []
    for c in measure.find_contours(Fp, t):
        P = c[:, ::-1] - 1
        if len(P) < 8 or abs(area(P)) < min_area:
            continue
        if np.hypot(*(P[0] - P[-1])) < 1e-6:
            P = P[:-1]
        out.append(smooth_fit(P, sig, tol, nd, scale))
    return ''.join(out)


def bridge(Q, box, pad=4.0, tension=0.7):
    """Contour fermé Q (1 px entre points) : la portion dans box [x0, y0, x1, y1] (une saillie à
    effacer, bouton de sangle…) est remplacée par une courbe d'Hermite tangente au contour de
    part et d'autre."""
    x0, y0, x1, y1 = box
    inside = (
        (Q[:, 0] >= x0 - pad)
        & (Q[:, 0] <= x1 + pad)
        & (Q[:, 1] >= y0 - pad)
        & (Q[:, 1] <= y1 + pad)
    )
    if not inside.any():
        return Q
    n = len(Q)
    s = int(np.argmin(inside))  # un point hors de la boîte
    Q, inside = np.roll(Q, -s, 0), np.roll(inside, -s)
    idx = np.nonzero(inside)[0]
    a, b = idx[0] - 1, idx[-1] + 1
    A, B = Q[a], Q[b % n]
    k = 6
    tA = Q[a] - Q[a - k]
    tB = Q[(b + k) % n] - Q[b % n]
    L = np.hypot(*(B - A))
    tA, tB = tA / np.hypot(*tA) * L * tension, tB / np.hypot(*tB) * L * tension
    t = np.linspace(0, 1, max(3, int(L)))[:, None]
    h00, h10, h01, h11 = (
        2 * t**3 - 3 * t**2 + 1,
        t**3 - 2 * t**2 + t,
        -2 * t**3 + 3 * t**2,
        t**3 - t**2,
    )
    C = h00 * A + h10 * tA + h01 * B + h11 * tB
    return np.vstack([Q[: a + 1], C[1:-1], Q[b:]])
