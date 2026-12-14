/**
 * Basse électrique 4 cordes : données de la visite animée (moteur : anatomy-engine.js).
 * Mesures relevées sur la photo, en unités du dessin instruments/bass4-anatomy.svg
 * (viewBox -4 -8 1208 364). Index 0 des droites de corde = corde 4, en haut sur la photo.
 */
export default {
  id: 'bass4',
  name: 'basse électrique',
  short: 'basse',
  art: './instruments/bass4-anatomy.svg',
  strings: 4,
  bounds: [-4, -8, 1204, 356],
  nut: [961.25, 963.75],
  // Frettes 1 à 20, du sillet vers le corps.
  frets: [
    909.99, 862.93, 818.95, 776.92, 737.61, 700.34, 665.58, 633.18, 602.22, 572.97, 545.63, 519.45,
    494.94, 471.96, 450.54, 429.94, 410.64, 392.88, 375.14, 358.76,
  ],
  neck: { top: [0.014619, 140.79], bottom: [-0.018394, 215.417] },
  stringLines: [
    [0.011819, 149.288],
    [0.003501, 169.371],
    [-0.005469, 189.182],
    [-0.015715, 209.545],
  ],
  bridge: 73.5,
  // [x, y, rayon, case]
  inlays: [
    [383.15, 177.7, 2.67, 19],
    [418.45, 178.4, 2.93, 17],
    [460.25, 178.25, 2.73, 15],
    [530.55, 192.75, 2.85, 12],
    [531.3, 162.5, 2.98, 12],
    [617.4, 178.0, 3.08, 9],
    [683.7, 177.95, 3.04, 7],
    [757.25, 177.75, 3.07, 5],
    [839.95, 177.8, 3.05, 3],
  ],
  parts: { body: 'bo-body', head: 'bo-head', neck: 'bo-fb' },
};
