/**
 * Basse électrique 6 cordes : données de la visite animée (moteur : anatomy-engine.js).
 * Mesures relevées sur la photo par tools/anatomy/bass6.py, en unités du dessin
 * instruments/bass6-anatomy.svg. Index 0 des droites de corde = corde 6 (si grave), en haut sur la photo.
 */
export default {
  id: 'bass6',
  name: 'basse électrique',
  short: 'basse',
  art: './instruments/bass6-anatomy.svg',
  strings: 6,
  bounds: [-4, -2, 1203, 353],
  nut: [1028.93, 1034.53],
  // Frettes 1 à 24, du sillet vers le corps.
  frets: [
    975.01, 924.36, 876.58, 831.09, 788.14, 747.54, 709.03, 672.73, 638.23, 605.74, 575.18, 546.25,
    518.88, 493.23, 468.89, 445.94, 424.49, 404.1, 385.09, 366.99, 350.27, 334.07, 319.09, 304.84,
  ],
  neck: { top: [0.026956, 127.7], bottom: [-0.026795, 241.19] },
  stringLines: [
    [0.024595, 134.15],
    [0.014789, 154.27],
    [0.004983, 174.39],
    [-0.004823, 194.51],
    [-0.014629, 214.63],
    [-0.024435, 234.74],
  ],
  bridge: 44,
  // [x, y, rayon, case]
  inlays: [
    [312.03, 150.36, 2.77, 24],
    [312.51, 218.95, 2.77, 24],
    [358.66, 185.52, 2.77, 21],
    [394.41, 185.74, 2.77, 19],
    [434.91, 185.73, 2.77, 17],
    [480.78, 186.02, 2.77, 15],
    [560.3, 156.14, 2.77, 12],
    [560.31, 214.74, 2.77, 12],
    [655.19, 186.47, 2.77, 9],
    [728.07, 186.42, 2.77, 7],
    [809.41, 186.12, 2.77, 5],
    [900.01, 186.6, 2.77, 3],
  ],
  parts: { body: 'ia-body', head: 'ia-head', neck: 'ia-fb' },
};
