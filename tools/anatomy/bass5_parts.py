"""Pièces propres à la basse 5 cordes, dessinées en formes nettes (docs/ANIMATIONS.md,
Vectorisation). Coordonnées photo en entrée, SVG en coordonnées monde (photo × S) en sortie.
Les pièces de même nature ont la même taille ; les dégradés communs viennent de parts.DEFS."""

import math
import numpy as np
import parts
from parts import f, EDGE

S = 0.5


def w(v):
    return f(v * S)


DEFS = (
    # Pontets : teintes validées le 14 déc. 2026 (parts.py a depuis éclairci ig-saddle pour la guitare 6).
    '<linearGradient id="ib-saddle" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f7f8"/><stop offset=".5" stop-color="#d6dade"/><stop offset="1" stop-color="#a3aab1"/></linearGradient>'
    '<linearGradient id="ib-soapsheen" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".3" stop-color="#fff" stop-opacity=".03"/><stop offset=".55" stop-color="#fff" stop-opacity=".09"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient>'
    '<linearGradient id="ib-refl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#101214" stop-opacity=".35"/><stop offset=".45" stop-color="#101214" stop-opacity=".95"/><stop offset="1" stop-color="#202326" stop-opacity=".55"/></linearGradient>'
    '<linearGradient id="ib-plate" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f5f6"/><stop offset=".35" stop-color="#cfd3d7"/><stop offset=".6" stop-color="#e9ebed"/><stop offset="1" stop-color="#a7adb3"/></linearGradient>'
    '<linearGradient id="ib-lip" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d949a"/><stop offset=".5" stop-color="#e8eaec"/><stop offset="1" stop-color="#9da3a9"/></linearGradient>'
    '<linearGradient id="ib-soap" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1c1c1d"/><stop offset=".5" stop-color="#2a2a2b"/><stop offset="1" stop-color="#1a1a1b"/></linearGradient>'
    '<radialGradient id="ib-dome" cx=".42" cy=".42" r=".62"><stop offset="0" stop-color="#f4f5f6"/><stop offset=".45" stop-color="#d4d8dc"/><stop offset=".75" stop-color="#9aa1a8"/><stop offset=".9" stop-color="#d9dde1"/><stop offset="1" stop-color="#6f767d"/></radialGradient>'
    '<radialGradient id="ib-blackscrew" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="#6b6c6e"/><stop offset=".5" stop-color="#2b2b2c"/><stop offset="1" stop-color="#0c0c0d"/></radialGradient>'
    '<linearGradient id="ib-keyin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#121314"/><stop offset=".45" stop-color="#3b3e42"/><stop offset=".62" stop-color="#d7dadd"/><stop offset=".8" stop-color="#5d6166"/><stop offset="1" stop-color="#16171a"/></linearGradient>'
    '<linearGradient id="ib-shaft" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d848b"/><stop offset=".35" stop-color="#f6f7f8"/><stop offset=".7" stop-color="#b8bec4"/><stop offset="1" stop-color="#6c7379"/></linearGradient>'
)


def screw_black(x, y, r):
    """Vis noire (micros, plaque de réglage de la tête) : tête bombée, empreinte cruciforme."""
    R = r * S
    k = R * 0.6
    a = (x * 7.3 + y * 3.1) % 90
    return (
        f'<g transform="translate({w(x)} {w(y)}) rotate({f(a, 0)})"><circle r="{f(R)}" fill="url(#ib-blackscrew)" stroke="#000" stroke-width=".2"/>'
        f'<path d="M{f(-k)} 0H{f(k)}M0 {f(-k)}V{f(k)}" stroke="#050505" stroke-width="{f(R * 0.24)}" stroke-linecap="round"/></g>'
    )


def bridge(c, string_y):
    """Chevalet à cordes traversantes : platine pliée (rebord à gauche), œillets des boules,
    ressorts et vis d'intonation, pontets identiques décalés (compensation), vis de fixation."""
    x0, y0, x1, y1 = c['plate']
    r = c['r'] * S
    X0, Y0, X1, Y1 = x0 * S, y0 * S, x1 * S, y1 * S
    g = f'<rect x="{f(X0 + 0.3)}" y="{f(Y0 + 0.5)}" width="{f(X1 - X0)}" height="{f(Y1 - Y0)}" rx="{f(r)}" fill="#020a2a" fill-opacity=".35"/>'
    g += f'<rect x="{f(X0)}" y="{f(Y0)}" width="{f(X1 - X0)}" height="{f(Y1 - Y0)}" rx="{f(r)}" fill="url(#ib-plate)" stroke="{EDGE}" stroke-width=".35"/>'
    g += f'<rect x="{f(X0 + 0.7)}" y="{f(Y0 + 0.7)}" width="{f(X1 - X0 - 1.4)}" height="{f(Y1 - Y0 - 1.4)}" rx="{f(max(r - 0.7, 0.2))}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width=".3"/>'
    # reflets francs du chrome : deux bandes obliques claires et une sombre, dans la platine
    cid = f'ib-plateclip{int(x0)}'
    g += f'<clipPath id="{cid}"><rect x="{f(X0)}" y="{f(Y0)}" width="{f(X1 - X0)}" height="{f(Y1 - Y0)}" rx="{f(r)}"/></clipPath><g clip-path="url(#{cid})">'
    Hh = Y1 - Y0
    for u, wd, colr, op in (
        (0.18, 0.1, '#ffffff', 0.75),
        (0.32, 0.04, '#ffffff', 0.9),
        (0.55, 0.16, '#6f777f', 0.35),
        (0.8, 0.06, '#ffffff', 0.6),
    ):
        xa = X0 + (X1 - X0) * u
        g += f'<path d="M{f(xa)} {f(Y0)}l{f((X1 - X0) * wd)} 0l{f(-Hh * 0.25)} {f(Hh)}l{f(-(X1 - X0) * wd)} 0Z" fill="{colr}" fill-opacity="{op}"/>'
    g += '</g>'
    lx = c['lip'] * S
    g += f'<rect x="{f(X0)}" y="{f(Y0)}" width="{f(lx - X0)}" height="{f(Y1 - Y0)}" rx="{f(r)}" fill="url(#ib-lip)" stroke="{EDGE}" stroke-width=".3"/>'
    ex, er = c['eyelet']
    sx0, sl, sh = c['saddle']
    st = c['stagger']
    n = len(string_y)
    for i, y in enumerate(string_y):
        # œillet de la boule de la corde, contre le rebord
        g += f'<g transform="translate({w(ex)} {w(y)})"><ellipse rx="{w(er * 0.7)}" ry="{w(er)}" fill="url(#ig-chrome-d)" stroke="{EDGE}" stroke-width=".3"/><ellipse rx="{w(er * 0.32)}" ry="{w(er * 0.55)}" fill="url(#ig-hole)"/></g>'
        sx = sx0 + st * i / (n - 1)
        # vis d'intonation et ressort, du rebord au pontet
        g += f'<path d="M{w(c["lip"])} {w(y - c["spring_dy"])}H{w(sx)}" stroke="#80878d" stroke-width="{f(2.6 * S)}"/>'
        coils = ''.join(
            f'M{w(xx)} {w(y - c["spring_dy"] - 3)}l{f(1.3 * S)} {f(6 * S)}'
            for xx in np.arange(c['lip'] + 4, sx - 1.5, 2.4)
        )
        g += f'<path d="{coils}" stroke="#4f565c" stroke-width="{f(0.9 * S)}" stroke-linecap="round"/>'
        # pontet : bloc, deux vis de hauteur, peigne côté manche
        top_, hh = y - sh / 2 - c['spring_dy'] / 2, sh
        g += f'<rect x="{w(sx)}" y="{w(top_ + 0.6)}" width="{w(sl)}" height="{w(hh)}" rx="{f(1.8 * S)}" fill="#2b3036" fill-opacity=".35" transform="translate(.25 .35)"/>'
        g += f'<rect x="{w(sx)}" y="{w(top_)}" width="{w(sl)}" height="{w(hh)}" rx="{f(1.8 * S)}" fill="url(#ib-saddle)" stroke="{EDGE}" stroke-width=".3"/>'
        g += f'<path d="M{w(sx + 1.5)} {w(top_ + 1.6)}H{w(sx + sl - 1.5)}" stroke="#fff" stroke-opacity=".9" stroke-width="{f(1.1 * S)}" stroke-linecap="round"/><path d="M{w(sx + 1.5)} {w(top_ + hh - 1.4)}H{w(sx + sl - 1.5)}" stroke="#596067" stroke-opacity=".7" stroke-width="{f(1 * S)}" stroke-linecap="round"/>'
        g += f'<circle cx="{w(sx + sl * 0.32)}" cy="{w(top_ + hh * 0.5)}" r="{w(3.6)}" fill="url(#ig-screw)" stroke="{EDGE}" stroke-width=".25"/><circle cx="{w(sx + sl * 0.32)}" cy="{w(top_ + hh * 0.5)}" r="{w(1.6)}" fill="url(#ig-hole)"/>'
        comb = ''.join(
            f'M{w(sx + sl * 0.62 + k * 2.6)} {w(top_ + 1.6)}V{w(top_ + hh - 1.6)}' for k in range(4)
        )
        g += f'<path d="{comb}" stroke="#41474d" stroke-width="{f(1.1 * S)}" stroke-linecap="round"/>'
        # vis de fixation de la platine, sous la corde
        mx, mdy, mr = c['mount']
        g += parts.screw(mx, y + mdy, mr)
    return g


def soapbar(cx, cy, width, length, ang, screw_dt, screw_r):
    """Micro « savonnette » noir mat : capot arrondi, liseré, deux vis noires sur l'axe."""
    W_, L_ = width * S, length * S
    rr = 3.2
    g = (
        f'<g transform="translate({w(cx)} {w(cy)}) rotate({f(ang, 2)})">'
        f'<rect x="{f(-W_ / 2 - 0.4)}" y="{f(-L_ / 2 - 0.4)}" width="{f(W_ + 0.8)}" height="{f(L_ + 0.8)}" rx="{f(rr + 0.4)}" fill="#050611" fill-opacity=".55"/>'
        f'<rect x="{f(-W_ / 2)}" y="{f(-L_ / 2)}" width="{f(W_)}" height="{f(L_)}" rx="{f(rr)}" fill="url(#ib-soap)" stroke="#0b0b0c" stroke-width=".35"/>'
        f'<rect x="{f(-W_ / 2 + 0.9)}" y="{f(-L_ / 2 + 0.9)}" width="{f(W_ - 1.8)}" height="{f(L_ - 1.8)}" rx="{f(rr - 0.9)}" fill="url(#ib-soapsheen)"/>'
        f'<path d="M{f(-W_ / 2 + 1)} {f(L_ / 2 - rr)}V{f(-L_ / 2 + rr)}Q{f(-W_ / 2 + 1)} {f(-L_ / 2 + 1)} {f(-W_ / 2 + rr)} {f(-L_ / 2 + 1)}H{f(W_ / 2 - rr)}" fill="none" stroke="#9a9ca1" stroke-opacity=".75" stroke-width=".45" stroke-linecap="round"/>'
        f'<path d="M{f(W_ / 2 - 1)} {f(-L_ / 2 + rr)}V{f(L_ / 2 - rr)}Q{f(W_ / 2 - 1)} {f(L_ / 2 - 1)} {f(W_ / 2 - rr)} {f(L_ / 2 - 1)}H{f(-W_ / 2 + rr)}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width=".4" stroke-linecap="round"/></g>'
    )
    a = math.radians(ang)
    for s in (-screw_dt, screw_dt):
        g += screw_black(cx - s * math.sin(a), cy + s * math.cos(a), screw_r)
    return g


def dome_knob(x, y, r):
    """Bouton chromé en dôme : fine jupe moletée, dôme poli qui reflète le corps (reflet sombre
    à droite, lumière en haut à gauche), comme sur la photo."""
    R = r * S
    n = 48
    circ = 2 * math.pi * R * 0.96
    return (
        f'<g transform="translate({w(x)} {w(y)})"><circle r="{f(R + 0.5)}" cx=".5" cy=".4" fill="#02081f" fill-opacity=".35"/>'
        f'<circle r="{f(R)}" fill="#8e959c" stroke="{EDGE}" stroke-width=".25"/>'
        f'<circle r="{f(R * 0.96)}" fill="none" stroke="#e6e9ec" stroke-width="{f(R * 0.07)}" stroke-dasharray="{f(circ / n * 0.5, 3)} {f(circ / n * 0.5, 3)}"/>'
        f'<circle r="{f(R * 0.9)}" fill="url(#ib-dome)"/>'
        f'<path d="M{f(R * 0.08)} {f(-R * 0.3)}H{f(R * 0.4)}Q{f(R * 0.5)} {f(-R * 0.05)} {f(R * 0.4)} {f(R * 0.22)}H{f(R * 0.08)}Q{f(R * 0.16)} {f(-R * 0.04)} {f(R * 0.08)} {f(-R * 0.3)}Z" fill="url(#ib-refl)"/>'
        f'<path d="M{f(-R * 0.62)} {f(-R * 0.2)}C{f(-R * 0.5)} {f(-R * 0.62)} {f(-R * 0.05)} {f(-R * 0.74)} {f(R * 0.3)} {f(-R * 0.6)}C{f(-R * 0.1)} {f(-R * 0.52)} {f(-R * 0.42)} {f(-R * 0.42)} {f(-R * 0.62)} {f(-R * 0.2)}Z" fill="#fff" fill-opacity=".9"/></g>'
    )


def key_path(prof, nd=2):
    """Contour de la clé dans son repère (t le long de l'axe, de l'extrémité vers la tête ; p en
    travers) à partir du profil symétrique de demi-largeurs [(t, hw)]."""
    up = [(t, -h) for t, h in prof]
    lo = [(t, h) for t, h in prof[::-1]]
    from lib import fit_closed, gsmooth, resample

    P, hh = resample(np.array(up + lo, float), 0.5, True)
    return fit_closed(gsmooth(P, 1.2, hh, True), 0.15, nd, S)


def bass_key(tip, base, prof, inner, collar):
    """Clé de mécanique de basse (palette évasée) et sa tige jusqu'au bord de la tête.
    tip : milieu du bord extérieur de la palette ; base : point de la tige sous le bord."""
    (tx, ty), (bx, by) = tip, base
    L = math.hypot(bx - tx, by - ty)
    ang = math.degrees(math.atan2(by - ty, bx - tx))
    t_end = prof[-1][0]
    sw = prof[-1][1]
    g = f'<g transform="translate({w(tx)} {w(ty)}) rotate({f(ang, 2)})">'
    # tige (cylindre chromé) jusque sous la tête
    g += f'<rect x="{w(t_end - 2)}" y="{w(-sw * 0.8)}" width="{w(L - t_end + 2)}" height="{w(sw * 1.6)}" fill="url(#ib-shaft)" stroke="{EDGE}" stroke-width=".3" transform="rotate(0)"/>'
    for ct, cw in collar:
        g += f'<rect x="{w(ct - 2.2)}" y="{w(-cw)}" width="{w(4.4)}" height="{w(2 * cw)}" rx="{w(1.4)}" fill="url(#ig-chrome-d)" stroke="{EDGE}" stroke-width=".3"/>'
    d = key_path(prof)
    g += f'<path d="{d}" fill="#1b1d20" fill-opacity=".4" transform="translate(.3 .45)"/>'
    g += f'<path d="{d}" fill="url(#ig-chrome-d)" stroke="#5b6066" stroke-width=".35"/>'
    g += f'<path d="{key_path(inner)}" fill="url(#ib-keyin)"/>'
    g += '</g>'
    return g


def truss_cover(P, screws, screw_r):
    """Plaque de réglage du manche (noire, à peine plus claire que la tête) et ses trois vis."""
    from lib import fit_closed

    d = fit_closed(np.array(P, float), 0.2, 2, S)
    g = f'<path d="{d}" fill="#18191b" stroke="#3a3c40" stroke-width=".3"/>'
    return g + ''.join(screw_black(x, y, screw_r) for x, y in screws)
