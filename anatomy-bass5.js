/**
 * Basse électrique 5 cordes : données de la visite animée (moteur : anatomy-engine.js).
 * Mesures relevées sur la photo par tools/anatomy/bass5.py, en unités du dessin
 * instruments/bass5-anatomy.svg. Index 0 des droites de corde = corde 5 (Si grave), en haut sur la photo.
 */
export default {
  id: 'bass5',
  name: 'basse électrique',
  short: 'basse',
  art: './instruments/bass5-anatomy.svg',
  strings: 5,
  bounds: [46, 35, 1254, 395],
  nut: [1057.75, 1065.25],
  // Frettes 1 à 22, du sillet vers le corps.
  frets: [
    1005.23, 954.49, 906.78, 861.77, 819.7, 780.03, 742.8, 707.65, 674.58, 643.26, 613.98, 586.32,
    560.59, 535.78, 512.59, 490.54, 470.17, 450.53, 432.31, 414.98, 398.78, 383.34,
  ],
  neck: { top: [0.017626, 174.47], bottom: [-0.017678, 259.64] },
  stringLines: [
    [0.016833, 180.01],
    [0.008404, 198.53],
    [-0.000026, 217.06],
    [-0.008455, 235.58],
    [-0.016885, 254.1],
  ],
  bridge: 85.5,
  // [x, y, rayon, case]
  inlays: [
    [406.82, 216.03, 3.25, 21],
    [441.35, 216.02, 3.25, 19],
    [480.24, 215.96, 3.25, 17],
    [524.02, 215.95, 3.25, 15],
    [600.08, 195.32, 3.25, 12],
    [600.14, 236.29, 3.25, 12],
    [691.06, 215.91, 3.25, 9],
    [761.5, 216.37, 3.25, 7],
    [840.84, 216.27, 3.25, 5],
    [930.52, 216.21, 3.25, 3],
  ],
  parts: { body: 'ia-body', head: 'ia-head', neck: 'ia-fb' },
  // Sur cette basse, le sillet est noir (texte par défaut : « la pièce claire »).
  captions: {
    nut: {
      title: 'Le sillet',
      text: 'La petite pièce noire au début du manche. Les cases partent de lui.',
    },
  },
};
