"""Pièces de la guitare 7 cordes (accastillage noir), en formes géométriques nettes.

Complète tools/anatomy/parts.py (mêmes conventions : coordonnées photo en entrée, SVG en
coordonnées monde = photo × S en sortie ; pièces de même nature = même taille). La photo sert
seulement à mesurer position, taille et angle.
"""

import math
import numpy as np
import parts
from parts import f

S = 0.5  # fixé par le script de l'instrument


def w(v):
    return f(v * S)


# Dégradés (ids ig-*). Accastillage noir satiné, lumière venant du haut à gauche comme sur la photo.
DEFS = (
    '<linearGradient id="ig-blk" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#2c2c2f"/><stop offset=".5" stop-color="#151517"/><stop offset="1" stop-color="#0b0b0c"/></linearGradient>'
    '<linearGradient id="ig-blk-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a3e"/><stop offset=".35" stop-color="#18181a"/><stop offset="1" stop-color="#0a0a0b"/></linearGradient>'
    '<radialGradient id="ig-dome" cx=".42" cy=".36" r=".72"><stop offset="0" stop-color="#2e2e31"/><stop offset=".7" stop-color="#121214"/><stop offset="1" stop-color="#050506"/></radialGradient>'
    '<radialGradient id="ig-pole7" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#6b6b70"/><stop offset=".55" stop-color="#2a2a2d"/><stop offset="1" stop-color="#111113"/></radialGradient>'
    '<radialGradient id="ig-key7" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#3a3a3d"/><stop offset=".6" stop-color="#151517"/><stop offset="1" stop-color="#060607"/></radialGradient>'
    '<linearGradient id="ig-coil" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#101012"/><stop offset=".22" stop-color="#2e2e32"/><stop offset=".32" stop-color="#5a5a60"/><stop offset=".42" stop-color="#26262a"/><stop offset="1" stop-color="#0c0c0d"/></linearGradient>'
    '<linearGradient id="ig-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".35" stop-color="#fff" stop-opacity=".04"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset=".85" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/></linearGradient>'
    '<linearGradient id="ig-saddle7" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a6a70"/><stop offset=".25" stop-color="#2a2a2e"/><stop offset=".7" stop-color="#121214"/><stop offset="1" stop-color="#2c2c30"/></linearGradient>'
    '<linearGradient id="ig-lever" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55555b"/><stop offset=".35" stop-color="#d8d9dc"/><stop offset=".5" stop-color="#3a3a3f"/><stop offset="1" stop-color="#09090a"/></linearGradient>'
    '<linearGradient id="ig-nut7" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a4a4e"/><stop offset=".45" stop-color="#2a2a2d"/><stop offset="1" stop-color="#1a1a1c"/></linearGradient>'
)
EDGE = '#000000'


def hex_screw(x, y, r):
    """Vis noire à tête ronde (chevalet, micros) : reflet en croissant."""
    R = r * S
    return (
        f'<g transform="translate({w(x)} {w(y)})"><circle r="{f(R)}" fill="url(#ig-dome)" stroke="#000" stroke-width=".25"/>'
        f'<path d="M{f(-R * 0.55)} {f(-R * 0.2)}A{f(R * 0.6)} {f(R * 0.6)} 0 0 1 {f(R * 0.2)} {f(-R * 0.58)}" fill="none" stroke="#d9dadc" stroke-opacity=".8" stroke-width="{f(R * 0.22)}" stroke-linecap="round"/></g>'
    )


def hardtail(c, strings):
    """Chevalet fixe noir satiné : platine biseautée (arêtes claires en haut et à gauche, reflet
    diagonal), sept pontets aux arêtes brillantes, vis d'intonation, quatre vis.
    strings : [(y au pontet, x du bout de la corde)] de haut en bas (coordonnées photo)."""
    x0, y0, x1, y1 = c['plate']
    r = c['r'] * S
    X0, Y0, X1, Y1 = (v * S for v in (x0, y0, x1, y1))
    Wd, Hd = X1 - X0, Y1 - Y0
    g = f'<rect x="{f(X0 + 0.35)}" y="{f(Y0 + 0.5)}" width="{f(Wd)}" height="{f(Hd)}" rx="{f(r)}" fill="#3a1a02" fill-opacity=".4"/>'
    g += f'<rect x="{f(X0)}" y="{f(Y0)}" width="{f(Wd)}" height="{f(Hd)}" rx="{f(r)}" fill="url(#ig-blk)" stroke="{EDGE}" stroke-width=".35"/>'
    g += f'<rect x="{f(X0)}" y="{f(Y0)}" width="{f(Wd)}" height="{f(Hd)}" rx="{f(r)}" fill="url(#ig-sheen)"/>'
    # biseau : arête claire en haut et à gauche, sombre en bas et à droite
    g += (
        f'<path d="M{f(X0 + 0.5)} {f(Y1 - r)}V{f(Y0 + r)}Q{f(X0 + 0.5)} {f(Y0 + 0.5)} {f(X0 + r)} {f(Y0 + 0.5)}H{f(X1 - r)}" fill="none" '
        f'stroke="#c9cacd" stroke-opacity=".75" stroke-width=".35" stroke-linecap="round"/>'
    )
    g += (
        f'<path d="M{f(X1 - 0.5)} {f(Y0 + r)}V{f(Y1 - r)}Q{f(X1 - 0.5)} {f(Y1 - 0.5)} {f(X1 - r)} {f(Y1 - 0.5)}H{f(X0 + r)}" fill="none" '
        f'stroke="#000" stroke-opacity=".8" stroke-width=".35" stroke-linecap="round"/>'
    )
    sx0, sx1 = c['saddle_x']
    h = c['saddle_h'] / 2
    for y, xe in strings:
        g += f'<rect x="{w(x0 - 2.5)}" y="{w(y - 2.6)}" width="{f(7 * S)}" height="{f(5.2 * S)}" rx="{f(1.2 * S)}" fill="#1a1a1c" stroke="#000" stroke-width=".2"/>'
        g += f'<path d="M{w(x0 - 1)} {w(y - 1.3)}h{f(5 * S)}M{w(x0 - 1)} {w(y)}h{f(5 * S)}M{w(x0 - 1)} {w(y + 1.3)}h{f(5 * S)}" stroke="#9a9aa0" stroke-width="{f(0.6 * S)}"/>'
        # pontet : ombre, bloc arrondi, arête haute brillante, fente, rouleau
        xa, xb = sx0, xe + 3
        g += f'<rect x="{w(xa + 0.6)}" y="{w(y - h + 1.2)}" width="{w(xb - xa)}" height="{w(2 * h)}" rx="{w(h)}" fill="#000" fill-opacity=".45"/>'
        g += f'<rect x="{w(xa)}" y="{w(y - h)}" width="{w(xb - xa)}" height="{w(2 * h)}" rx="{w(h)}" fill="url(#ig-saddle7)" stroke="#000" stroke-width=".3"/>'
        g += f'<path d="M{w(xa + h * 0.7)} {w(y - h + 1.1)}H{w(xb - h * 0.7)}" stroke="#f1f1f3" stroke-opacity=".8" stroke-width="{f(1.1 * S)}" stroke-linecap="round"/>'
        g += f'<rect x="{w(xa + 3)}" y="{w(y - 1.6)}" width="{w(xe - 2 - xa - 3)}" height="{w(3.2)}" rx="{w(1.6)}" fill="#050506" stroke="#76767c" stroke-opacity=".7" stroke-width=".25"/>'
        g += f'<circle cx="{w(xe)}" cy="{w(y)}" r="{f(2.4 * S)}" fill="#0a0a0b" stroke="#9a9aa0" stroke-width=".3"/>'
        g += f'<path d="M{w(xe - 1.6)} {w(y - 1.2)}a{f(1.8 * S)} {f(1.8 * S)} 0 0 1 {f(2.4 * S)} {f(-0.4 * S)}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width=".3"/>'
    for x, y in c['screws']:
        g += hex_screw(x, y, c['screw_r'])
    return g


def humbucker(box, ears, pole_x, pole_y, pole_r, ear_hole_r=3.2):
    """Micro double bobinage noir brillant : cadre biseauté, deux bobines bombées (reflet vertical),
    2 × n plots, pattes de fixation. box = [x0, y0, x1, y1] du cadre ; ears = [(x0, x1, y0, y1)] ;
    pole_x = x des deux rangées ; pole_y = y des plots (sur les cordes)."""
    x0, y0, x1, y1 = box
    g = ''
    for ex0, ex1, ey0, ey1 in ears:
        top_ = ey0 < y0
        g += f'<rect x="{w(ex0 + 0.5)}" y="{w(ey0 + 0.8)}" width="{w(ex1 - ex0)}" height="{w(ey1 - ey0)}" rx="{f(2.5 * S)}" fill="#3a1a02" fill-opacity=".35"/>'
        g += f'<rect x="{w(ex0)}" y="{w(ey0)}" width="{w(ex1 - ex0)}" height="{w(ey1 - ey0)}" rx="{f(2.5 * S)}" fill="url(#ig-blk)" stroke="#000" stroke-width=".3"/>'
        hy = (ey0 + 7) if top_ else (ey1 - 7)
        if top_:
            g += f'<path d="M{w(ex0 + 2)} {w(ey0 + 0.9)}H{w(ex1 - 2)}" stroke="#d6d7da" stroke-opacity=".7" stroke-width=".3" stroke-linecap="round"/>'
        g += f'<circle cx="{w((ex0 + ex1) / 2)}" cy="{w(hy)}" r="{f(ear_hole_r * S)}" fill="#050506" stroke="#6a6a6f" stroke-width=".25"/>'
    W_, H_ = (x1 - x0) * S, (y1 - y0) * S
    X0, Y0 = x0 * S, y0 * S
    R = 7 * S
    g += f'<rect x="{f(X0 + 0.35)}" y="{f(Y0 + 0.5)}" width="{f(W_)}" height="{f(H_)}" rx="{f(R)}" fill="#3a1a02" fill-opacity=".4"/>'
    g += f'<rect x="{f(X0)}" y="{f(Y0)}" width="{f(W_)}" height="{f(H_)}" rx="{f(R)}" fill="#1c1c1e" stroke="#000" stroke-width=".35"/>'
    g += f'<rect x="{f(X0)}" y="{f(Y0)}" width="{f(W_)}" height="{f(H_)}" rx="{f(R)}" fill="url(#ig-sheen)"/>'
    g += (
        f'<path d="M{f(X0 + 0.45)} {f(Y0 + H_ - R)}V{f(Y0 + R)}Q{f(X0 + 0.45)} {f(Y0 + 0.45)} {f(X0 + R)} {f(Y0 + 0.45)}H{f(X0 + W_ - R)}" fill="none" '
        f'stroke="#d0d1d4" stroke-opacity=".75" stroke-width=".35" stroke-linecap="round"/>'
    )
    m = 3.2
    cw = (x1 - x0 - 2 * m) / 2
    for k in range(2):
        cx0 = x0 + m + k * cw
        rr_ = cw / 2 - 0.4
        g += f'<rect x="{w(cx0 + 0.4)}" y="{w(y0 + m)}" width="{w(cw - 0.8)}" height="{w(y1 - y0 - 2 * m)}" rx="{w(rr_)}" fill="url(#ig-coil)" stroke="#000" stroke-width=".25"/>'
        # reflet net du haut de la bobine bombée
        g += f'<path d="M{w(cx0 + cw * 0.28)} {w(y0 + m + 5)}A{w(rr_)} {w(rr_)} 0 0 1 {w(cx0 + cw * 0.72)} {w(y0 + m + 5)}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="{f(1 * S)}" stroke-linecap="round"/>'
    for px in pole_x:
        for py in pole_y:
            g += f'<circle cx="{w(px)}" cy="{w(py)}" r="{f(pole_r * S)}" fill="url(#ig-pole7)" stroke="#000" stroke-width=".15"/>'
            g += f'<circle cx="{w(px - pole_r * 0.3)}" cy="{w(py - pole_r * 0.3)}" r="{f(pole_r * 0.32 * S)}" fill="#e9e9ec" fill-opacity=".8"/>'
    return g


def dome_knob(x, y, r):
    """Bouton noir bombé, reflets en croissant (haut à gauche net, bas à droite doux)."""
    R = r * S
    return (
        f'<g transform="translate({w(x)} {w(y)})"><circle r="{f(R + 0.45)}" cx=".25" cy=".4" fill="#3a1a02" fill-opacity=".35"/>'
        f'<circle r="{f(R)}" fill="url(#ig-dome)" stroke="#000" stroke-width=".3"/>'
        f'<path d="M{f(-R * 0.62)} {f(-R * 0.38)}A{f(R * 0.75)} {f(R * 0.75)} 0 0 1 {f(R * 0.2)} {f(-R * 0.72)}" fill="none" stroke="#f2f2f4" stroke-opacity=".85" stroke-width="{f(R * 0.13)}" stroke-linecap="round"/>'
        f'<path d="M{f(R * 0.74)} {f(R * 0.1)}A{f(R * 0.76)} {f(R * 0.76)} 0 0 1 {f(R * 0.1)} {f(R * 0.74)}" fill="none" stroke="#b9babd" stroke-opacity=".5" stroke-width="{f(R * 0.1)}" stroke-linecap="round"/></g>'
    )


def toggle(c):
    """Sélecteur à levier (mini-switch) : rondelle et écrou à la base, levier conique chromé noir
    avec reflet le long du fût, embout arrondi ; vis du capot à côté."""
    (bx, by), (cx, cy), (tx, ty), (kx, ky) = c['base'], c['collar'], c['tip'], c['cap']
    ang = math.degrees(math.atan2(ty - by, tx - bx))
    L = math.hypot(tx - bx, ty - by) * S
    lc = math.hypot(cx - bx, cy - by) * S
    g = f'<g transform="translate({w(bx)} {w(by)}) rotate({f(ang, 1)})">'
    # ombre portée du levier sur le vernis
    g += f'<path d="M0 {f(-2.4 * S)}L{f(L)} {f(-1.1 * S)}L{f(L)} {f(1.1 * S)}L0 {f(2.4 * S)}Z" fill="#3a1a02" fill-opacity=".35" transform="rotate({f(-ang, 1)}) translate(.45 .65) rotate({f(ang, 1)})"/>'
    # fût effilé : plus large à la collerette, fin à l'embout
    g += (
        f'<path d="M{f(lc * 0.6)} {f(-3.6 * S)}L{f(lc * 1.5)} {f(-2.9 * S)}L{f(L - 1.1 * S)} {f(-1.15 * S)}A{f(1.15 * S)} {f(1.15 * S)} 0 0 1 {f(L - 1.1 * S)} {f(1.15 * S)}'
        f'L{f(lc * 1.5)} {f(2.9 * S)}L{f(lc * 0.6)} {f(3.6 * S)}Z" fill="url(#ig-lever)" stroke="#000" stroke-width=".25"/>'
    )
    g += f'<path d="M{f(lc * 1.4)} {f(-1.6 * S)}L{f(L - 1.4 * S)} {f(-0.55 * S)}" stroke="#fff" stroke-opacity=".8" stroke-width="{f(0.5 * S)}" stroke-linecap="round"/>'
    # collerette conique (bague filetée) avec ses stries
    g += f'<path d="M{f(-0.2 * S)} {f(-4.4 * S)}L{f(lc * 1.15)} {f(-5.6 * S)}Q{f(lc * 1.32)} 0 {f(lc * 1.15)} {f(5.6 * S)}L{f(-0.2 * S)} {f(4.4 * S)}Z" fill="url(#ig-blk-v)" stroke="#000" stroke-width=".25"/>'
    g += ''.join(
        f'<path d="M{f(lc * t)} {f(-(4.4 + 1.2 * t) * S)}V{f((4.4 + 1.2 * t) * S)}" stroke="#7a7a80" stroke-opacity=".6" stroke-width=".2"/>'
        for t in (0.35, 0.6, 0.85)
    )
    g += f'<path d="M{f(0.3 * S)} {f(-3.6 * S)}L{f(lc * 1.05)} {f(-4.6 * S)}" stroke="#e4e5e8" stroke-opacity=".7" stroke-width=".3"/>'
    g += '</g>'
    # écrou rond à la base, rondelle autour
    g += f'<circle cx="{w(bx)}" cy="{w(by)}" r="{f(5.6 * S)}" fill="#18181a" stroke="#000" stroke-width=".25"/>'
    g += f'<circle cx="{w(bx)}" cy="{w(by)}" r="{f(4.2 * S)}" fill="url(#ig-dome)" stroke="#5a5a60" stroke-width=".25"/>'
    g += f'<path d="M{w(bx - 3)} {w(by - 1)}A{f(3.2 * S)} {f(3.2 * S)} 0 0 1 {w(bx - 0.6)} {w(by - 3.2)}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="{f(0.8 * S)}" stroke-linecap="round"/>'
    R = c['cap_r']
    g += f'<circle cx="{w(kx + 0.4)}" cy="{w(ky + 0.6)}" r="{f(R * S)}" fill="#3a1a02" fill-opacity=".35"/>'
    g += f'<circle cx="{w(kx)}" cy="{w(ky)}" r="{f(R * S)}" fill="url(#ig-dome)" stroke="#000" stroke-width=".25"/>'
    g += f'<path d="M{w(kx - R * 0.6)} {w(ky - R * 0.1)}A{f(R * 0.62 * S)} {f(R * 0.62 * S)} 0 0 1 {w(kx + R * 0.1)} {w(ky - R * 0.6)}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="{f(R * 0.22 * S)}" stroke-linecap="round"/>'
    return g


def tuner_key(kx, ky, rx, ry, ang, shaft):
    """Clé de mécanique noire (sous la tête) et sa tige chromée avec rondelles."""
    sx, sy = shaft
    g = f'<path d="M{w(kx)} {w(ky)}L{w(sx)} {w(sy)}" stroke="#2a2a2d" stroke-width="{f(5.6 * S)}"/>'
    g += f'<path d="M{w(kx)} {w(ky)}L{w(sx)} {w(sy)}" stroke="url(#ig-chrome)" stroke-width="{f(4.6 * S)}"/>'
    # rondelles (bague de la vis sans fin) : deux traits clairs en travers de la tige
    L = math.hypot(sx - kx, sy - ky)
    ux, uy = (sx - kx) / L, (sy - ky) / L
    for t in (L * 0.55, L * 0.72):
        px, py = kx + ux * t, ky + uy * t
        g += f'<path d="M{w(px - uy * 3.6)} {w(py + ux * 3.6)}L{w(px + uy * 3.6)} {w(py - ux * 3.6)}" stroke="#eef0f2" stroke-width="{f(1.3 * S)}" stroke-linecap="round"/>'
    g += (
        f'<g transform="translate({w(kx)} {w(ky)}) rotate({f(ang, 1)})"><ellipse rx="{f(rx * S + 0.35)}" ry="{f(ry * S + 0.35)}" cx=".2" cy=".35" fill="#000" fill-opacity=".25"/>'
        f'<ellipse rx="{f(rx * S)}" ry="{f(ry * S)}" fill="url(#ig-key7)" stroke="#000" stroke-width=".3"/>'
        f'<path d="M{f(-rx * S * 0.62)} {f(-ry * S * 0.3)}A{f(rx * S * 0.7)} {f(ry * S * 0.7)} 0 0 1 {f(rx * S * 0.1)} {f(-ry * S * 0.7)}" fill="none" stroke="#e8e8ea" stroke-opacity=".7" stroke-width="{f(ry * S * 0.14)}" stroke-linecap="round"/></g>'
    )
    return g


def bushing(x, y, r):
    """Bague noire de mécanique (vue de dessus) et axe chromé fendu."""
    R = r * S
    return (
        f'<g transform="translate({w(x)} {w(y)})"><circle r="{f(R + 0.3)}" cx=".2" cy=".35" fill="#3a0f02" fill-opacity=".45"/>'
        f'<circle r="{f(R)}" fill="url(#ig-dome)" stroke="#000" stroke-width=".3"/>'
        f'<path d="M{f(-R * 0.7)} {f(-R * 0.3)}A{f(R * 0.76)} {f(R * 0.76)} 0 0 1 {f(-R * 0.1)} {f(-R * 0.75)}" fill="none" stroke="#cfd0d3" stroke-opacity=".55" stroke-width="{f(R * 0.1)}" stroke-linecap="round"/>'
        f'<circle r="{f(R * 0.42)}" fill="url(#ig-bush)" stroke="#5f656b" stroke-width=".25"/>'
        f'<path d="M{f(-R * 0.3)} 0H{f(R * 0.3)}" stroke="#3b3f43" stroke-width="{f(R * 0.1)}"/></g>'
    )


def post_cap(x, y, r):
    """Haut de l'axe par-dessus la corde enroulée."""
    R = r * S * 0.2
    return f'<circle cx="{w(x)}" cy="{w(y)}" r="{f(R)}" fill="#d5d9dd" stroke="#5f656b" stroke-width=".2"/>'
