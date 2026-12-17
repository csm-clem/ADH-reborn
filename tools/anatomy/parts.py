"""Pièces d'accastillage dessinées en formes géométriques nettes (docs/ANIMATIONS.md, Vectorisation).

La photo sert à mesurer (position, taille, angle), jamais à colorier une pièce : une pièce
relevée par paliers sur une photo compressée sort floue et baveuse. Chaque fonction prend des
coordonnées photo et renvoie du SVG en coordonnées monde (photo × S). Pièces de même nature =
même taille (vis, plots, boutons, mécaniques).
"""

import math
import numpy as np

S = 0.5  # échelle photo → monde, fixée par le script de l'instrument (parts.S = …)


def f(v, nd=2):
    s = f'{v:.{nd}f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def w(v):
    return f(v * S)


def pts(P, nd=2):
    return ' '.join(f'{f(x * S, nd)} {f(y * S, nd)}' for x, y in P)


# Dégradés communs (ids ig-*). Métal : clair en haut à gauche, lumière de la photo.
DEFS = (
    '<radialGradient id="ig-screw" cx=".36" cy=".32" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#d3d7db"/><stop offset="1" stop-color="#7d848b"/></radialGradient>'
    '<radialGradient id="ig-pole" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#cfc9bf"/><stop offset=".45" stop-color="#857b6e"/><stop offset="1" stop-color="#3b332b"/></radialGradient>'
    '<linearGradient id="ig-cover" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2e7cb"/><stop offset="1" stop-color="#e8d9b5"/></linearGradient>'
    '<radialGradient id="ig-knob" cx=".42" cy=".38" r=".66"><stop offset="0" stop-color="#f7efdc"/><stop offset=".8" stop-color="#ecdcb6"/><stop offset="1" stop-color="#d2bd90"/></radialGradient>'
    '<radialGradient id="ig-knobtop" cx=".38" cy=".34" r=".8"><stop offset="0" stop-color="#fdf8ee"/><stop offset=".7" stop-color="#f1e5c8"/><stop offset="1" stop-color="#e3d2aa"/></radialGradient>'
    '<linearGradient id="ig-chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbfc"/><stop offset=".3" stop-color="#d9dde1"/><stop offset=".55" stop-color="#f3f4f6"/><stop offset=".8" stop-color="#b9bfc5"/><stop offset="1" stop-color="#9aa1a8"/></linearGradient>'
    '<linearGradient id="ig-chrome-d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdfdfd"/><stop offset=".4" stop-color="#d2d6da"/><stop offset=".65" stop-color="#eef0f2"/><stop offset="1" stop-color="#8f969d"/></linearGradient>'
    '<linearGradient id="ig-key-side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6a6e72"/><stop offset=".3" stop-color="#b9bcbf"/><stop offset=".55" stop-color="#8c9094"/><stop offset="1" stop-color="#4c5054"/></linearGradient>'
    '<linearGradient id="ig-cup" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d5359"/><stop offset=".16" stop-color="#e3e6e9"/><stop offset=".32" stop-color="#8a9197"/><stop offset=".48" stop-color="#f7f8f9"/><stop offset=".66" stop-color="#9da4aa"/><stop offset=".82" stop-color="#e8ebed"/><stop offset="1" stop-color="#454b51"/></linearGradient>'
    '<linearGradient id="ig-cup-deep" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#1b1d1f" stop-opacity=".55"/><stop offset=".25" stop-color="#1b1d1f" stop-opacity=".15"/><stop offset=".6" stop-color="#1b1d1f" stop-opacity="0"/><stop offset="1" stop-color="#1b1d1f" stop-opacity=".2"/></linearGradient>'
    '<linearGradient id="ig-barrel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d747a"/><stop offset=".3" stop-color="#f4f5f6"/><stop offset=".55" stop-color="#b6bcc1"/><stop offset=".8" stop-color="#e6e9eb"/><stop offset="1" stop-color="#5a6066"/></linearGradient>'
    '<linearGradient id="ig-cover-hi" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
    '<linearGradient id="ig-saddle" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#e4e7ea"/><stop offset=".6" stop-color="#b3b9bf"/><stop offset=".8" stop-color="#d9dde1"/><stop offset="1" stop-color="#8d949b"/></linearGradient>'
    '<radialGradient id="ig-bush" cx=".4" cy=".36" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#d5d9dd"/><stop offset="1" stop-color="#8e959c"/></radialGradient>'
    '<radialGradient id="ig-key" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#f4f3f1"/><stop offset=".6" stop-color="#d3d1cc"/><stop offset="1" stop-color="#9e9b95"/></radialGradient>'
    '<radialGradient id="ig-hole" cx=".55" cy=".6" r=".6"><stop offset="0" stop-color="#3a3836"/><stop offset="1" stop-color="#0d0c0b"/></radialGradient>'
    '<linearGradient id="ig-strap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8c8f93"/><stop offset=".35" stop-color="#e4e6e8"/><stop offset=".6" stop-color="#5d6166"/><stop offset="1" stop-color="#2b2d30"/></linearGradient>'
    '<linearGradient id="ig-tip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf6ea"/><stop offset=".6" stop-color="#eee1c2"/><stop offset="1" stop-color="#d8c49a"/></linearGradient>'
)

EDGE = '#5f656b'  # liseré des pièces chromées


def screw(x, y, r, a=None):
    """Vis cruciforme chromée."""
    a = (x * 7.3 + y * 3.1) % 90 if a is None else a
    R = r * S
    c = f'translate({w(x)} {w(y)}) rotate({f(a, 0)})'
    k = R * 0.62
    return (
        f'<g transform="{c}"><circle r="{f(R + 0.25)}" fill="#3d3a36" fill-opacity=".55"/><circle r="{f(R)}" fill="url(#ig-screw)"/>'
        f'<path d="M{f(-k)} 0H{f(k)}M0 {f(-k)}V{f(k)}" stroke="#545a60" stroke-width="{f(R * 0.26)}" stroke-linecap="round"/>'
        f'<path d="M{f(-k)} {f(R * 0.12)}H{f(k)}M{f(R * 0.12)} {f(-k)}V{f(k)}" stroke="#ffffff" stroke-opacity=".55" stroke-width="{f(R * 0.1)}" stroke-linecap="round"/></g>'
    )


def pole(x, y, r):
    """Plot d'aimant de micro : rond sombre, reflet horizontal."""
    R = r * S
    return (
        f'<g transform="translate({w(x)} {w(y)})"><circle r="{f(R)}" fill="url(#ig-pole)" stroke="#2a241e" stroke-width="{f(R * 0.14)}"/>'
        f'<ellipse cy="{f(-R * 0.08)}" rx="{f(R * 0.72)}" ry="{f(R * 0.17)}" fill="#f3efe7" fill-opacity=".75"/>'
        f'<circle cx="{f(-R * 0.34)}" cy="{f(-R * 0.36)}" r="{f(R * 0.2)}" fill="#fff" fill-opacity=".55"/></g>'
    )


def pickup(cx, cy, width, length, ang, poles, pole_r):
    """Capot de micro simple bobinage (capsule à dessus plat : teinte presque unie, chanfrein fin) et ses plots. ang : angle du grand axe (degrés,
    0 = vertical)."""
    W_, L_ = width * S, length * S
    g = f'<g transform="translate({w(cx)} {w(cy)}) rotate({f(ang, 2)})"><rect x="{f(-W_ / 2)}" y="{f(-L_ / 2)}" width="{f(W_)}" height="{f(L_)}" rx="{f(W_ / 2)}" fill="url(#ig-cover)" stroke="#b4a073" stroke-width=".35"/>'
    g += f'<rect x="{f(-W_ / 2 + 0.6)}" y="{f(-L_ / 2 + 0.6)}" width="{f(W_ - 1.2)}" height="{f(L_ - 1.2)}" rx="{f(W_ / 2 - 0.6)}" fill="none" stroke="#fffaf0" stroke-opacity=".6" stroke-width=".4"/>'
    g += '</g>'
    return g + ''.join(pole(x, y, pole_r) for x, y in poles)


def knob(x, y, r):
    """Bouton de potentiomètre : jupe moletée nette, dessus clair, graduations."""
    R = r * S
    n = 48
    circ = 2 * math.pi * R * 0.93
    g = f'<g transform="translate({w(x)} {w(y)})"><circle r="{f(R + 0.35)}" fill="#8f7d58" fill-opacity=".35"/><circle r="{f(R)}" fill="url(#ig-knob)" stroke="#b9a678" stroke-width=".3"/>'
    g += f'<circle r="{f(R * 0.93)}" fill="none" stroke="#d2c093" stroke-width="{f(R * 0.1)}" stroke-dasharray="{f(circ / n * 0.45, 3)} {f(circ / n * 0.55, 3)}"/>'
    g += f'<circle r="{f(R * 0.8)}" fill="url(#ig-knobtop)" stroke="#d6c59d" stroke-width=".25"/>'
    ticks = []
    for i in range(11):
        a = math.radians(-60 - 300 / 10 * i - 90)
        r0, r1 = R * 0.64, R * (0.72 if i % 5 == 0 else 0.69)
        ticks.append(
            f'M{f(r0 * math.cos(a))} {f(r0 * math.sin(a))}L{f(r1 * math.cos(a))} {f(r1 * math.sin(a))}'
        )
    g += f'<path d="{"".join(ticks)}" stroke="#8a7550" stroke-opacity=".6" stroke-width="{f(R * 0.04)}" stroke-linecap="round"/>'
    g += f'<circle r="{f(R * 0.3)}" fill="#f8f1df" fill-opacity=".7"/></g>'
    return g


def switch(slot, tip):
    """Sélecteur : fente sombre et tête crème."""
    (ax, ay), (bx, by) = slot
    tx, ty, trx, try_ = tip
    ang = math.degrees(math.atan2(by - ay, bx - ax))
    return (
        f'<path d="M{w(ax)} {w(ay)}L{w(bx)} {w(by)}" stroke="#1d1b19" stroke-width="1.6" stroke-linecap="round"/>'
        f'<g transform="translate({w(tx)} {w(ty)}) rotate({f(ang, 1)})"><ellipse rx="{f(trx * S + 0.3)}" ry="{f(try_ * S + 0.3)}" fill="#7d6c4c" fill-opacity=".4"/>'
        f'<ellipse rx="{f(trx * S)}" ry="{f(try_ * S)}" fill="url(#ig-knob)" stroke="#b9a678" stroke-width=".3"/>'
        f'<ellipse cx="{f(-trx * S * 0.2)}" cy="{f(-try_ * S * 0.25)}" rx="{f(trx * S * 0.45)}" ry="{f(try_ * S * 0.3)}" fill="#fffaf0" fill-opacity=".7"/></g>'
    )


def rrect(x0, y0, x1, y1, rl, rr):
    """Rectangle aux coins gauches de rayon rl et droits de rayon rr (photo) → chemin monde."""
    a, b, c, d = x0 * S, y0 * S, x1 * S, y1 * S
    rl, rr = rl * S, rr * S
    return (
        f'M{f(a + rl)} {f(b)}H{f(c - rr)}A{f(rr)} {f(rr)} 0 0 1 {f(c)} {f(b + rr)}V{f(d - rr)}A{f(rr)} {f(rr)} 0 0 1 {f(c - rr)} {f(d)}'
        f'H{f(a + rl)}A{f(rl)} {f(rl)} 0 0 1 {f(a)} {f(d - rl)}V{f(b + rl)}A{f(rl)} {f(rl)} 0 0 1 {f(a + rl)} {f(b)}Z'
    )


def plate_path(main, ext, rl, rr, rb=3.0, fi=2.0, inset=0.0):
    """Platine du chevalet : rectangle principal (coins droits arrondis) prolongé vers le bas côté
    gauche (ext) ; inset la rétrécit (liseré)."""
    x0, y0, x1, y1 = (v * S for v in main)
    _, _, ex1, ey1 = (v * S for v in ext)
    i = inset * S
    x0, y0, x1, y1, ex1, ey1 = x0 + i, y0 + i, x1 - i, y1 - i, ex1 - i, ey1 - i
    rl, rr, rb, fi = (max(v * S - i, 0.2) for v in (rl, rr, rb, fi))
    return (
        f'M{f(x0 + rl)} {f(y0)}H{f(x1 - rr)}A{f(rr)} {f(rr)} 0 0 1 {f(x1)} {f(y0 + rr)}V{f(y1 - rr)}A{f(rr)} {f(rr)} 0 0 1 {f(x1 - rr)} {f(y1)}'
        f'H{f(ex1 + fi)}A{f(fi)} {f(fi)} 0 0 0 {f(ex1)} {f(y1 + fi)}V{f(ey1 - rb)}A{f(rb)} {f(rb)} 0 0 1 {f(ex1 - rb)} {f(ey1)}'
        f'H{f(x0 + rb)}A{f(rb)} {f(rb)} 0 0 1 {f(x0)} {f(ey1 - rb)}V{f(y0 + rl)}A{f(rl)} {f(rl)} 0 0 1 {f(x0 + rl)} {f(y0)}Z'
    )


def trem_bridge(c, string_y):
    """Chevalet vibrato : platine, découpe de la plaque, pontets, vis de réglage, pivots."""
    x0, y0, x1, y1 = c['plate']
    g = f'<path d="{rrect(x0 + c["cut"][0], y0 - c["cut"][1], x1 + c["cut"][1], y1 + c["cut"][1], 2, c["r_right"] + c["cut"][1])}" fill="#4a1208"/>'
    g += f'<path d="{plate_path(c["plate"], c["plate_ext"], c["r_left"], c["r_right"])}" fill="#2a0c06" fill-opacity=".35" transform="translate(.35 .45)"/>'
    g += f'<path d="{plate_path(c["plate"], c["plate_ext"], c["r_left"], c["r_right"])}" fill="url(#ig-chrome-d)" stroke="{EDGE}" stroke-width=".35"/>'
    g += f'<path d="{plate_path(c["plate"], c["plate_ext"], c["r_left"], c["r_right"], inset=1.2)}" fill="none" stroke="#ffffff" stroke-opacity=".7" stroke-width=".35"/>'
    # chrome poli : reflets en biais (bandes claires et une sombre), coupés au contour de la platine
    X0, Y0, X1, Y1 = (v * S for v in (x0, y0, x1, c['plate_ext'][3]))
    Wp, Hp = X1 - X0, Y1 - Y0
    band = lambda u, wd: (
        f'M{f(X0 + Wp * u)} {f(Y0 - 1)}l{f(wd)} 0l{f(-Hp * 0.55)} {f(Hp + 2)}l{f(-wd)} 0Z'
    )
    g += (
        f'<clipPath id="ic-bridge"><path d="{plate_path(c["plate"], c["plate_ext"], c["r_left"], c["r_right"])}"/></clipPath><g clip-path="url(#ic-bridge)">'
        f'<path d="{band(0.35, Wp * 0.22)}" fill="#fff" fill-opacity=".55"/><path d="{band(0.62, Wp * 0.08)}" fill="#fff" fill-opacity=".7"/>'
        f'<path d="{band(0.8, Wp * 0.16)}" fill="#5d646b" fill-opacity=".22"/><path d="{band(1.05, Wp * 0.1)}" fill="#fff" fill-opacity=".45"/></g>'
    )
    sx0, sx1 = c['saddle_x']
    ix0, ix1 = c['intonation_x']
    half = c['saddle_h'] / 2
    for y in string_y:
        # vis d'intonation et ressort, de l'arrière de la platine au pontet
        g += f'<path d="M{w(ix0)} {w(y)}H{w(sx0)}" stroke="#7b8288" stroke-width="{f(2.2 * S)}"/>'
        coils = ''.join(
            f'M{w(xx)} {w(y - 2.4)}l{f(1.2 * S)} {f(4.8 * S)}'
            for xx in np.arange(ix0 + 5, sx0 - 1, 2.2)
        )
        g += f'<path d="{coils}" stroke="#4f565c" stroke-width="{f(0.8 * S)}" stroke-linecap="round"/>'
        g += f'<rect x="{w(ix0 - 1)}" y="{w(y - 3.2)}" width="{f(4 * S)}" height="{f(6.4 * S)}" rx="{f(1 * S)}" fill="url(#ig-saddle)" stroke="{EDGE}" stroke-width=".25"/>'
        # pontet en acier plié
        g += f'<rect x="{w(sx0)}" y="{w(y - half)}" width="{w(sx1 - sx0)}" height="{w(2 * half)}" rx="{f(1.6 * S)}" fill="url(#ig-saddle)" stroke="{EDGE}" stroke-width=".3"/>'
        g += f'<path d="M{w(sx1 - 5)} {w(y - half + 1)}V{w(y + half - 1)}" stroke="#8d949a" stroke-width="{f(0.9 * S)}"/>'
        # arête supérieure du pontet qui accroche la lumière, ombre en bas
        g += f'<path d="M{w(sx0 + 1.5)} {w(y - half + 1.1)}H{w(sx1 - 1.5)}" stroke="#fff" stroke-opacity=".95" stroke-width="{f(0.9 * S)}" stroke-linecap="round"/>'
        g += f'<path d="M{w(sx0 + 1.5)} {w(y + half - 1)}H{w(sx1 - 1.5)}" stroke="#6b7279" stroke-opacity=".5" stroke-width="{f(0.8 * S)}" stroke-linecap="round"/>'
        for dy in (-c['height_dy'], c['height_dy']):
            g += f'<circle cx="{w(c["height_x"])}" cy="{w(y + dy)}" r="{f(2.3 * S)}" fill="url(#ig-hole)"/>'
        g += f'<circle cx="{w(c["hole_x"])}" cy="{w(y)}" r="{f(2.6 * S)}" fill="url(#ig-hole)"/>'
    for px, py in c['pivots']:
        R = c['pivot_r'] * S
        g += (
            f'<g transform="translate({w(px)} {w(py)})"><circle r="{f(R + 0.3)}" fill="#3b3a38" fill-opacity=".5"/><circle r="{f(R)}" fill="url(#ig-screw)" stroke="{EDGE}" stroke-width=".3"/>'
            f'<path d="M{f(R * 0.45)} 0l{f(-R * 0.225)} {f(R * 0.39)}h{f(-R * 0.45)}l{f(-R * 0.225)} {f(-R * 0.39)}l{f(R * 0.225)} {f(-R * 0.39)}h{f(R * 0.45)}z" fill="#555b61"/></g>'
        )
    sx, sy = c['arm_socket']
    g += f'<circle cx="{w(sx)}" cy="{w(sy)}" r="{f(5.2 * S)}" fill="url(#ig-hole)" stroke="{EDGE}" stroke-width=".3"/>'
    return g


def arm(path, width, tip, tip_width):
    """Levier de vibrato (tige chromée) et son embout crème."""
    d = 'M' + ' L'.join(f'{w(x)} {w(y)}' for x, y in path)
    W_ = width * S
    (ax, ay), (bx, by) = tip
    L_ = math.hypot(bx - ax, by - ay) * S
    ang = math.degrees(math.atan2(by - ay, bx - ax))
    T = tip_width * S
    tipd = f'M0 {f(-T * 0.32)}C{f(L_ * 0.35)} {f(-T * 0.45)} {f(L_ * 0.8)} {f(-T * 0.55)} {f(L_ - T / 2)} {f(-T / 2)}A{f(T / 2)} {f(T / 2)} 0 0 1 {f(L_ - T / 2)} {f(T / 2)}C{f(L_ * 0.8)} {f(T * 0.55)} {f(L_ * 0.35)} {f(T * 0.45)} 0 {f(T * 0.32)}Z'
    return (
        f'<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="{d}" stroke="#4d5359" stroke-opacity=".55" stroke-width="{f(W_ + 0.9)}" transform="translate(.35 .45)"/>'
        f'<path d="{d}" stroke="#8c939a" stroke-width="{f(W_ + 0.3)}"/><path d="{d}" stroke="url(#ig-chrome)" stroke-width="{f(W_)}"/>'
        f'<path d="{d}" stroke="#ffffff" stroke-opacity=".85" stroke-width="{f(W_ * 0.3)}" transform="translate(-.15 -.3)"/></g>'
        f'<g transform="translate({w(ax)} {w(ay)}) rotate({f(ang, 2)})"><path d="{tipd}" fill="#6e5f45" fill-opacity=".35" transform="translate(.3 .4)"/><path d="{tipd}" fill="url(#ig-tip)" stroke="#b9a678" stroke-width=".3"/></g>'
    )


def jack_plate(c):
    """Plaque de jack en ballon de rugby (profil mesuré), cuvette et embase."""
    cx, cy = c['center']
    ang = c['angle']
    prof = c['profile']  # demi-largeurs le long de l'axe, de -L à +L
    L = c['half_length']
    t = np.linspace(-L, L, len(prof))
    up = [(tt, -hw) for tt, hw in zip(t, prof)]
    lo = [(tt, hw) for tt, hw in zip(t[::-1], prof[::-1])]
    from lib import fit_closed, gsmooth, resample

    P, h = resample(np.array(up + lo), 0.5, True)
    d = fit_closed(gsmooth(P, c.get('tip_round', 4.0), h, True), 0.2, 2, S)
    g = f'<g transform="translate({w(cx)} {w(cy)}) rotate({f(ang, 2)})">'
    g += f'<path d="{d}" fill="#2a0c06" fill-opacity=".35" transform="translate(.4 .5)"/>'
    g += f'<path d="{d}" fill="url(#ig-chrome-d)" stroke="{EDGE}" stroke-width=".35"/>'
    ct, cl, cw = c['cup']  # centre (le long de l'axe), demi-longueur, demi-largeur
    jt, jr = c['jack']
    # Cuvette vue de biais : « sabot » large et carré côté prise (fond profond, +t), effilé et
    # arrondi de l'autre côté ; parois chromées à reflets en long, paroi du fond dans l'ombre.
    tt = np.linspace(ct - cl, ct + cl, 60)
    u = (tt - (ct - cl)) / (2 * cl)
    hw = cw * (0.5 + 0.5 * np.clip(u * 1.6, 0, 1) ** 0.7)
    Pc = np.r_[np.c_[tt, -hw], np.c_[tt[::-1], hw[::-1]]]
    Pc, hc = resample(Pc, 0.5, True)
    Pc = gsmooth(Pc, 5.0, hc, True)
    dc = fit_closed(Pc, 0.2, 2, S)
    Pi = np.c_[ct + (Pc[:, 0] - ct) * 0.94 - 0.6, Pc[:, 1] * 0.9]
    di = fit_closed(Pi, 0.2, 2, S)
    g += f'<path d="{dc}" fill="#2d3135" stroke="{EDGE}" stroke-width=".3"/>'
    g += f'<path d="{di}" fill="url(#ig-cup)"/>'
    g += f'<path d="{di}" fill="url(#ig-cup-deep)"/>'
    g += f'<path d="{dc}" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width=".35" transform="translate(-.25 -.3)"/>'
    # Prise femelle vue de biais : écrou hexagonal aplati, fût cylindrique qui s'avance vers le
    # bas de la cuvette, ouverture elliptique sombre ; ombre portée sur la cuvette.
    k = 0.62  # raccourci de la perspective le long de l'axe
    R = jr * 1.55
    hexa = (
        ''.join(
            ('M' if q == 0 else 'L')
            + f'{w(jt + R * k * math.cos(math.radians(60 * q)))} {w(R * math.sin(math.radians(60 * q)))}'
            for q in range(6)
        )
        + 'Z'
    )
    bt = jt - R * 0.75  # bout du fût
    br = R * 0.62
    g += f'<ellipse cx="{w(bt - R * 0.55)}" cy="{w(br * 0.35)}" rx="{w(br * k * 1.3)}" ry="{w(br * 1.05)}" fill="#1a1c1e" fill-opacity=".45"/>'
    for q_ in (3, 2, 1):  # tranche de l'écrou, vers le fond de la cuvette
        g += (
            f'<path d="{hexa}" transform="translate({w(R * 0.09 * q_)} 0)" fill="#7b8288"'
            + (f' stroke="{EDGE}" stroke-width=".25"' if q_ == 3 else '')
            + '/>'
        )
    g += f'<path d="{hexa}" fill="url(#ig-chrome-d)" stroke="{EDGE}" stroke-width=".3"/>'
    g += (
        f'<path d="M{w(jt)} {w(-br)}L{w(bt)} {w(-br)}A{w(br * k)} {w(br)} 0 0 0 {w(bt)} {w(br)}L{w(jt)} {w(br)}Z" '
        f'fill="url(#ig-barrel)" stroke="{EDGE}" stroke-width=".25"/>'
    )
    g += f'<ellipse cx="{w(bt)}" rx="{w(br * k)}" ry="{w(br)}" fill="#d9dde1" stroke="#6c7379" stroke-width=".3"/>'
    g += f'<ellipse cx="{w(bt - br * k * 0.08)}" rx="{w(br * k * 0.58)}" ry="{w(br * 0.6)}" fill="#141516"/>'
    g += f'<path d="M{w(bt + br * k * 0.2)} {w(-br * 0.78)}A{w(br * k * 0.8)} {w(br * 0.8)} 0 0 0 {w(bt - br * k * 0.62)} {w(-br * 0.4)}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width=".35" stroke-linecap="round"/>'
    g += '</g>'
    a = math.radians(ang)
    for st in c['screws']:
        g += screw(cx + st * math.cos(a), cy + st * math.sin(a), c['screw_r'])
    return g


def jack_polygon(c, n=80):
    """Contour de la plaque de jack en coordonnées photo (masques)."""
    cx, cy = c['center']
    a = math.radians(c['angle'])
    L = c['half_length']
    prof = np.asarray(c['profile'])
    t = np.linspace(-L, L, len(prof))
    P = np.r_[np.c_[t, -prof], np.c_[t[::-1], prof[::-1]]]
    R = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
    return P @ R.T + [cx, cy]


def strap_button(base, angle, length, head, neck):
    """Bouton de sangle vu de profil : tige évasée et tête bombée."""
    bx, by = base
    L, Hh, Nn = length * S, head * S / 2, neck * S / 2
    hd = min(L * 0.3, 3.2)
    d = (
        f'M0 {f(-Nn)}L{f(L - hd)} {f(-Hh * 0.55)}L{f(L - hd)} {f(-Hh)}Q{f(L)} {f(-Hh)} {f(L)} 0Q{f(L)} {f(Hh)} {f(L - hd)} {f(Hh)}'
        f'L{f(L - hd)} {f(Hh * 0.55)}L0 {f(Nn)}Z'
    )
    return (
        f'<g transform="translate({w(bx)} {w(by)}) rotate({f(angle, 1)})"><path d="{d}" fill="url(#ig-strap)" stroke="#2c2f33" stroke-width=".35"/>'
        f'<path d="M{f(L * 0.15)} {f(-Nn * 0.35)}L{f(L - hd)} {f(-Hh * 0.3)}" stroke="#ffffff" stroke-opacity=".8" stroke-width="{f(Nn * 0.35)}" stroke-linecap="round"/></g>'
    )


def bushing(x, y, r):
    """Bague de mécanique sur la tête (vue de dessus) et axe."""
    R = r * S
    return (
        f'<g transform="translate({w(x)} {w(y)})"><circle r="{f(R + 0.3)}" cx="-.25" cy=".35" fill="#3a2a18" fill-opacity=".55"/>'
        f'<circle r="{f(R)}" fill="url(#ig-bush)" stroke="{EDGE}" stroke-width=".3"/>'
        f'<circle r="{f(R * 0.62)}" fill="none" stroke="#8b9298" stroke-width=".35"/><circle r="{f(R * 0.62 - 0.35)}" fill="none" stroke="#ffffff" stroke-opacity=".8" stroke-width=".3"/>'
        f'<circle r="{f(R * 0.36)}" fill="#e3e6e9" stroke="#7b8288" stroke-width=".3"/><circle r="{f(R * 0.17)}" fill="url(#ig-hole)"/></g>'
    )


def tuner_key(cx, cy, rx, ry, ang, shaft):
    """Clé de mécanique (au-dessus de la tête) et sa tige jusqu'au bord de la tête."""
    (sx, sy) = shaft
    sw = 4.4 * S
    return (
        f'<path d="M{w(cx)} {w(cy)}L{w(sx)} {w(sy)}" stroke="#4a4f54" stroke-width="{f(sw + 0.5)}" stroke-linecap="round"/>'
        f'<path d="M{w(cx)} {w(cy)}L{w(sx)} {w(sy)}" stroke="url(#ig-chrome)" stroke-width="{f(sw)}"/>'
        + key_body(cx, cy, rx, ry, ang)
    )


def key_body(cx, cy, rx, ry, ang):
    """Tête de clé en volume : tranche épaisse (ellipses empilées vers le bas, plus sombres), face
    supérieure bombée, chanfrein clair et reflet."""
    RX, RY = rx * S, ry * S
    th = RY * 0.36  # épaisseur visible de la tranche
    tr = lambda dy: f'translate({w(cx)} {f(cy * S + dy - th / 2)}) rotate({f(ang, 1)})'
    g = f'<ellipse rx="{f(RX + 0.4)}" ry="{f(RY + 0.4)}" transform="{tr(th + 0.9)}" fill="#2a2c2e" fill-opacity=".35"/>'
    n = 6
    for k in range(n, 0, -1):
        g += (
            f'<ellipse rx="{f(RX)}" ry="{f(RY)}" transform="{tr(th * k / n)}" fill="url(#ig-key-side)"'
            + (f' stroke="#55595d" stroke-width=".3"' if k == n else '')
            + '/>'
        )
    g += (
        f'<g transform="{tr(0)}"><ellipse rx="{f(RX)}" ry="{f(RY)}" fill="url(#ig-key)" stroke="#7d8186" stroke-width=".3"/>'
        f'<ellipse rx="{f(RX * 0.86)}" ry="{f(RY * 0.82)}" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="{f(RY * 0.08)}"/>'
        f'<ellipse cx="{f(-RX * 0.18)}" cy="{f(-RY * 0.3)}" rx="{f(RX * 0.5)}" ry="{f(RY * 0.26)}" fill="#ffffff" fill-opacity=".6"/></g>'
    )
    return g


def string_tree(x, y, wd, ht):
    """Guide-cordes (papillon) : plaquette chromée et vis."""
    return (
        f'<g transform="translate({w(x)} {w(y)})"><rect x="{f(-wd * S / 2 - 0.2)}" y="{f(-ht * S / 2 + 0.1)}" width="{f(wd * S + 0.4)}" height="{f(ht * S + 0.2)}" rx="{f(1.6 * S)}" fill="#3a2a18" fill-opacity=".45"/>'
        f'<rect x="{f(-wd * S / 2)}" y="{f(-ht * S / 2)}" width="{f(wd * S)}" height="{f(ht * S)}" rx="{f(1.6 * S)}" fill="url(#ig-chrome-d)" stroke="{EDGE}" stroke-width=".3"/>'
        f'<path d="M{f(-wd * S / 2 + 0.5)} {f(-ht * S * 0.28)}H{f(wd * S / 2 - 0.5)}M{f(-wd * S / 2 + 0.5)} {f(ht * S * 0.28)}H{f(wd * S / 2 - 0.5)}" stroke="#8b9298" stroke-width=".35"/></g>'
        + screw(x, y, 3.4)
    )
