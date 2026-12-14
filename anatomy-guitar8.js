/**
 * Guitare électrique 8 cordes, sans tête : données de la visite animée (moteur : anatomy-engine.js).
 * Mesures relevées sur la photo par tools/anatomy/guitar8.py, en unités du dessin
 * instruments/guitar8-anatomy.svg. Index 0 des droites de corde = corde 8, en haut sur la photo.
 * Frettes en éventail : [x au bord haut de la touche, x au bord bas]. Le sillet est une frette
 * zéro, oblique elle aussi (nutLine) ; les pontets sont décalés d'une corde à l'autre (bridge).
 */
export default {
  id: 'guitar8',
  name: 'guitare électrique',
  short: 'guitare',
  art: './instruments/guitar8-anatomy.svg',
  strings: 8,
  bounds: [11, 24, 1342, 541],
  // Frette zéro : [côté cases, côté bloc] au milieu de la touche ; nutLine = son axe [haut, bas].
  nut: [1258.21, 1260.91],
  nutLine: [1270.55, 1248.57],
  // Frettes 1 à 24, du sillet vers le corps.
  frets: [
    [1209.96, 1190.02],
    [1150.98, 1135.66],
    [1095.38, 1084.27],
    [1043.53, 1035.63],
    [994.17, 989.95],
    [947.93, 946.14],
    [904.07, 904.79],
    [863.02, 865.95],
    [823.34, 829.11],
    [786.3, 794.52],
    [751.27, 761.73],
    [718.09, 730.58],
    [686.91, 701.41],
    [657.5, 673.76],
    [629.51, 647.69],
    [603.23, 623.0],
    [578.59, 599.48],
    [554.88, 577.47],
    [532.95, 556.84],
    [511.59, 537.07],
    [491.98, 518.49],
    [473.24, 500.85],
    [455.4, 484.6],
    [439.27, 468.46],
  ],
  neck: { top: [0.019345, 210.7], bottom: [-0.01939, 346.78] },
  stringLines: [
    [0.017775, 218.29],
    [0.01269, 235.56],
    [0.007605, 252.83],
    [0.00252, 270.1],
    [-0.002565, 287.37],
    [-0.00765, 304.64],
    [-0.012735, 321.91],
    [-0.01782, 339.18],
  ],
  // Pontet de chaque corde, dans l'ordre de stringLines (corde 8 d'abord).
  bridge: [147.92, 154.49, 161.07, 167.65, 174.23, 180.8, 187.38, 193.96],
  // [x, y, rayon, case]
  inlays: [
    [469.82, 309.82, 2.02, 24],
    [473.5, 324.75, 2.02, 24],
    [524.82, 323.82, 2.02, 21],
    [564.31, 323.1, 2.02, 19],
    [608.89, 322.25, 2.02, 17],
    [658.61, 321.25, 2.02, 15],
    [736.25, 238.0, 2.02, 12],
    [737.68, 251.68, 2.02, 12],
    [843.5, 239.57, 2.02, 9],
    [925.84, 240.48, 2.02, 7],
    [1018.67, 242.38, 2.02, 5],
    [1121.57, 243.61, 2.02, 3],
  ],
  inlayCells: [3, 5, 7, 9],
  // Instrument sans tête : pas d'étape « tête » (décision du 13 déc.).
  parts: { body: 'ia-body', neck: 'ia-fb' },
  // Scénario de la guitare 6 (DEFAULT_TOUR), sans la tête.
  tour: [
    { show: 'intro' },
    { show: 'turn' },
    { show: 'parts', parts: ['body', 'neck'] },
    { show: 'closer', frame: 'zoom3' },
    {
      show: 'elements',
      items: [
        ['string', 'lowest'],
        ['cell', 2],
        ['fret', 2],
        ['nut', 0],
      ],
    },
    { show: 'frame', frame: 'start' },
    { show: 'stringNumbers' },
    { show: 'cellNumbers', count: 5 },
    { show: 'open' },
    { show: 'inlays', frame: 'inlays' },
    { show: 'twelve', frame: 'twelve' },
    { show: 'end' },
  ],
  captions: {
    turn: {
      text: 'Tournons-la comme sur les schémas de l’application : le bout du manche à gauche.',
    },
    nut: {
      title: 'Le sillet',
      text: 'Ici, une frette « zéro » au début du manche. Les cases partent d’elle.',
    },
  },
};
