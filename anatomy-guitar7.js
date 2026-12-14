/**
 * Guitare électrique 7 cordes : données de la visite animée (moteur : anatomy-engine.js).
 * Mesures relevées sur la photo par tools/anatomy/guitar7.py, en unités du dessin
 * instruments/guitar7-anatomy.svg. Index 0 des droites de corde = corde 7, en haut sur la photo.
 * Repères de touche décalés : 3 à 9 vers le haut, 15 à 21 vers le bas, 12 à deux points.
 */
export default {
  id: 'guitar7',
  name: 'guitare électrique',
  short: 'guitare',
  art: './instruments/guitar7-anatomy.svg',
  strings: 7,
  bounds: [5, 137, 1142, 509],
  nut: [920.36, 924.84],
  // Frettes 1 à 24, du sillet vers le corps.
  frets: [
    878.2, 838.89, 801.39, 766.02, 732.62, 700.89, 671.14, 642.86, 616.18, 590.9, 567.04, 544.5,
    523.25, 503.08, 484.25, 466.09, 449.26, 433.28, 418.18, 403.84, 390.35, 377.59, 365.66, 354.14,
  ],
  neck: { top: [0.020416, 280.18], bottom: [-0.020266, 370.3] },
  stringLines: [
    [0.019673, 285.18],
    [0.01314, 298.53],
    [0.006608, 311.89],
    [0.000075, 325.24],
    [-0.006457, 338.59],
    [-0.01299, 351.95],
    [-0.019522, 365.3],
  ],
  bridge: 161.36,
  // [x, y, rayon, case]
  inlays: [
    [396.98, 351.49, 3.36, 21],
    [425.53, 351.09, 3.36, 19],
    [457.63, 350.58, 3.36, 17],
    [493.5, 349.87, 3.36, 15],
    [555.76, 349.05, 3.36, 12],
    [555.91, 301.68, 3.36, 12],
    [629.66, 302.76, 3.36, 9],
    [686.29, 303.64, 3.36, 7],
    [749.52, 304.73, 3.36, 5],
    [820.22, 305.53, 3.36, 3],
  ],
  parts: { body: 'ia-body', head: 'ia-head', neck: 'ia-fb' },
  // Sillet en graphite, sombre (celui de la guitare 6 est clair).
  captions: {
    nut: {
      title: 'Le sillet',
      text: 'La pièce sombre au début du manche. Les cases partent de lui.',
    },
  },
};
