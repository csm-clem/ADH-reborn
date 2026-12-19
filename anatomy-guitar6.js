/**
 * Guitare électrique 6 cordes : données de la visite animée (moteur : anatomy-engine.js).
 * Mesures relevées sur la photo par tools/anatomy/guitar6.py, en unités du dessin
 * instruments/guitar6-anatomy.svg. Index 0 des droites de corde = corde 6, en haut sur la photo.
 */
export default {
  id: 'guitar6',
  name: 'guitare électrique',
  short: 'guitare',
  art: './instruments/guitar6-anatomy.svg',
  strings: 6,
  bounds: [-4, -4, 1134, 370],
  nut: [914.75, 918.25],
  // Frettes 1 à 22, du sillet vers le corps.
  frets: [
    871.17, 831.18, 794.22, 759.19, 726.19, 694.78, 665.32, 637.8, 611.76, 587.24, 563.8, 541.74,
    521.2, 501.7, 483.19, 465.72, 449.25, 433.67, 419.14, 405.21, 392.27, 380.13,
  ],
  neck: { top: [0.014666, 144.15], bottom: [-0.014829, 218.35] },
  stringLines: [
    [0.012784, 149.1],
    [0.007638, 161.96],
    [0.002492, 174.82],
    [-0.002655, 187.68],
    [-0.007801, 200.54],
    [-0.012947, 213.39],
  ],
  bridge: 159.0,
  // [x, y, rayon, case]
  inlays: [
    [399.24, 181.34, 3.5, 21],
    [426.84, 181.28, 3.5, 19],
    [457.82, 181.23, 3.5, 17],
    [492.85, 181.26, 3.5, 15],
    [553.16, 193.52, 3.5, 12],
    [553.26, 169.01, 3.5, 12],
    [625.13, 181.46, 3.5, 9],
    [680.52, 181.6, 3.5, 7],
    [742.81, 181.49, 3.5, 5],
    [813.24, 181.56, 3.5, 3],
  ],
  parts: { body: 'ia-body', head: 'ia-head', neck: 'ia-fb' },
  // Boîte de la tête (mécaniques comprises), mesurée sur le dessin : [x0, y0, x1, y1].
  headBox: [904.7, 141, 1130, 246.1],
};
