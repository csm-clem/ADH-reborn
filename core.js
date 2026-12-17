/** Musical and learning rules. No browser dependencies; scientific pitch notation. */
export const VERSION = 1;
export const standardGuitar = p =>
  p.instrumentId === 'guitar6' && p.tuning.join(',') === '40,45,50,55,59,64';
export const standardTreble = p => p.tuning.at(-3) === 55 && p.tuning.at(-2) === 59;
export const ascendingTuning = p => p.tuning.every((m, i) => !i || m > p.tuning[i - 1]);
export const FIVE_STAR_MEAN_MS = 1000;
export const PITCHES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const LATIN = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
export const INSTRUMENTS = [
  { id: 'guitar6', name: 'Guitare', strings: 6, tuning: 'E2 A2 D3 G3 B3 E4' },
  { id: 'guitar7', name: 'Guitare', strings: 7, tuning: 'B1 E2 A2 D3 G3 B3 E4' },
  { id: 'guitar8', name: 'Guitare', strings: 8, tuning: 'F♯1 B1 E2 A2 D3 G3 B3 E4' },
  { id: 'bass4', name: 'Basse', strings: 4, tuning: 'E1 A1 D2 G2' },
  { id: 'bass5', name: 'Basse', strings: 5, tuning: 'B0 E1 A1 D2 G2' },
  { id: 'bass6', name: 'Basse', strings: 6, tuning: 'B0 E1 A1 D2 G2 C3' },
];
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const LATIN_FLATS = ['Do', 'Ré♭', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
export function notationFor(state) {
  return { system: state.notation || 'international', accidentals: state.accidentals || 'sharp' };
}
export function noteName(midi, notation = 'international', accidentals = 'sharp') {
  const choice = typeof notation === 'object' ? notation.accidentals : accidentals;
  const system = typeof notation === 'object' ? notation.system : notation,
    flat = (typeof notation === 'object' ? notation.accidentals : accidentals) === 'flat';
  if (choice === 'mixed')
    return (
      system === 'latin'
        ? ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'Si♭', 'Si']
        : ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B']
    )[((midi % 12) + 12) % 12];
  return (system === 'latin' ? (flat ? LATIN_FLATS : LATIN) : flat ? FLATS : PITCHES)[
    ((midi % 12) + 12) % 12
  ];
}
/**
 * Octave number shown to the player. International (C·D·E) notation uses scientific pitch
 * (A4 = 440 Hz, low guitar string E2). French solfège (Do·Ré·Mi) counts one octave lower
 * (La3 = 440 Hz, low guitar string Mi1). Same sound, same fret: only the digit differs.
 * Below zero, a typographic minus is used (Si−1 for B0). Parsing stays international.
 */
export function octaveNumber(midi, notation = 'international') {
  const system = typeof notation === 'object' ? notation?.system : notation;
  const octave = Math.floor(midi / 12) - 1 - (system === 'latin' ? 1 : 0);
  return octave < 0 ? `−${-octave}` : String(octave);
}
export function pitchLabel(midi, notation = 'international') {
  return `${noteName(midi, notation)}${octaveNumber(midi, notation)}`;
}
export function frequency(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}
export function fretDistance(fret, scale = 648) {
  return scale * (1 - 2 ** (-fret / 12));
}
export const NECK_STYLE = {
  openWidth: 6,
  margin: 16,
  fadeFraction: 0.5,
  endCap: 12,
  inlayRadius: 2.8,
  nutWidth: 3.1,
  fretWidth: 1.1,
};
export function neckGeometry(
  strings,
  lastFret = 4,
  scale = 648,
  {
    gameplay = false,
    lesson = false,
    startFret = 0,
    stringIndices = null,
    availableWidth = 0,
    availableHeight = 0,
    minTarget = 44,
  } = {},
) {
  const visibleStrings = stringIndices || Array.from({ length: strings }, (_, i) => i),
    visibleFrets = Array.from({ length: lastFret - startFret + 1 }, (_, i) => i + startFret);
  const openWidth = NECK_STYLE.openWidth,
    margin = lesson ? 15 : NECK_STYLE.margin,
    lead = startFret
      ? (fretDistance(startFret - 1, scale) - fretDistance(startFret - 2, scale)) * 0.5
      : 0;
  let neckWidth =
      visibleStrings.length === 1
        ? 72
        : (52 + (visibleStrings.length - 6) * 7) * (gameplay ? 1.65 : 1),
    height = neckWidth + 14;
  const nut = margin + (startFret === 0 ? openWidth : lead);
  const offset = startFret ? fretDistance(startFret - 1, scale) : 0;
  let frets = Array.from({ length: lastFret + 2 }, (_, i) => nut + fretDistance(i, scale) - offset),
    actualOpenWidth = openWidth;
  if (startFret) frets[startFret - 1] = nut;
  // Continuous long strings soften proportions only when necessary for non-overlapping targets.
  if (availableWidth > 0 && visibleStrings.length === 1) {
    const room = Math.max(1, availableWidth - margin - 8 - lead),
      hasOpen = visibleFrets[0] === 0,
      fretted = visibleFrets.filter(f => f > 0),
      remaining = Math.max(1, room - (hasOpen ? openWidth : 0));
    const base = fretted.map(f => frets[f] - frets[f - 1]),
      floor = remaining >= base.length * minTarget ? minTarget : 0;
    let fitted = base.map(v => (v / base.reduce((a, b) => a + b, 0)) * remaining);
    if (floor) {
      const fixed = new Set();
      for (let pass = 0; pass < base.length; pass++) {
        fitted.forEach((v, i) => {
          if (v < floor) fixed.add(i);
        });
        const rest = remaining - fixed.size * floor,
          total = base.reduce((sum, v, i) => sum + (fixed.has(i) ? 0 : v), 0);
        fitted = base.map((v, i) => (fixed.has(i) ? floor : total ? (v / total) * rest : floor));
      }
    }
    const widths = hasOpen ? [openWidth, ...fitted] : fitted;
    let x = margin + lead;
    frets = Array.from({ length: lastFret + 2 }, () => 0);
    for (const [i, f] of visibleFrets.entries()) {
      if (f === 0) {
        actualOpenWidth = widths[i];
        frets[0] = x + widths[i];
      } else {
        frets[f - 1] = x;
        frets[f] = x + widths[i];
      }
      x += widths[i];
    }
    frets[lastFret + 1] = x + 8;
  }
  const actualNut =
    startFret === 0 ? (availableWidth && visibleStrings.length === 1 ? frets[0] : nut) : nut;
  const bounds = f =>
    f === 0 ? [actualNut - actualOpenWidth, actualNut] : [frets[f - 1], frets[f]];
  const centers = Array.from({ length: lastFret + 1 }, (_, f) => {
      const [a, b] = bounds(f);
      return a + ((b - a) * 2) / 3;
    }),
    labelXs = Array.from({ length: lastFret + 1 }, (_, f) => {
      const [a, b] = bounds(f);
      return a + (b - a) / 3;
    });
  // v0.23 proportions: viewport size may scale the whole instrument, never its string spacing.
  const ys = Array.from({ length: strings }, (_, s) =>
      visibleStrings.length === 1
        ? neckWidth / 2
        : 6 +
          ((visibleStrings.length - 1 - visibleStrings.indexOf(s)) * (neckWidth - 6)) /
            (visibleStrings.length - 1),
    ),
    visibleYs = visibleStrings.map(s => ys[s]),
    inlays = [];
  for (let f = Math.max(1, startFret); f < frets.length; f++) {
    const pc = f % 12;
    if (![0, 3, 5, 7, 9].includes(pc)) continue;
    const x = (frets[f - 1] + frets[f]) / 2;
    for (const t of pc === 0 ? [0.25, 0.75] : [0.5])
      inlays.push({
        fret: f,
        x,
        y:
          visibleStrings.length === 1
            ? 8
            : Math.min(...visibleYs) + (Math.max(...visibleYs) - Math.min(...visibleYs)) * t,
      });
  }
  const terminal = lastFret === 24,
    width =
      frets[lastFret] +
      (terminal
        ? (frets[lastFret] - frets[lastFret - 1]) * 0.5
        : (frets[lastFret + 1] - frets[lastFret]) * NECK_STYLE.fadeFraction);
  return {
    width,
    height,
    terminal,
    boardStart: startFret ? margin : actualNut,
    endRadius: terminal ? (frets[lastFret] - frets[lastFret - 1]) * 0.45 : 0,
    nut: actualNut,
    openStart: startFret ? margin : actualNut - actualOpenWidth,
    openWidth: actualOpenWidth,
    frets,
    centers,
    labelXs,
    ys,
    inlays: inlays.filter(p => p.x < width),
    fadeStart: terminal ? width : frets[lastFret],
    visibleFrets,
    visibleStrings,
    startFret,
    lastFret,
    bounds,
  };
}
export function parseTuning(raw, count) {
  const bases = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const tokens = raw.trim().split(/\s+/);
  if (tokens.length !== count)
    throw new Error(`Indiquez ${count} notes, du grave vers l’aigu, avec leurs octaves (ex. E2).`);
  return tokens.map(token => {
    const match = /^([A-Ga-g])([#♯b♭]?)([0-8])$/.exec(token);
    if (!match) throw new Error(`« ${token} » n’est pas une note valide. Exemple : F♯2 ou Bb1.`);
    const delta = match[2] === '#' || match[2] === '♯' ? 1 : match[2] ? -1 : 0;
    const midi = (Number(match[3]) + 1) * 12 + bases[match[1].toUpperCase()] + delta;
    if (midi < 12 || midi > 119) throw new Error('Cet accordage sort de la plage disponible.');
    return midi;
  });
}
export function makeProfile(instrumentId, raw) {
  const instrument = INSTRUMENTS.find(i => i.id === instrumentId);
  if (!instrument) throw new Error('Instrument inconnu.');
  const tuning = parseTuning(raw || instrument.tuning, instrument.strings);
  return {
    instrumentId,
    tuning,
    label: `${instrument.name} ${instrument.strings} cordes`,
    key: `${instrumentId}:${tuning.join(',')}`,
  };
}
export function positions(profile, strings, frets = [0, 1, 2, 3, 4]) {
  return strings.flatMap(string =>
    frets.map(fret => ({ string, fret, midi: profile.tuning[string] + fret })),
  );
}
export function score(answers) {
  answers = answers.filter(a => !a.retry);
  if (!answers.length) return { stars: 0, accuracy: 0, meanMs: null, correct: 0 };
  const correctAnswers = answers.filter(a => a.correct),
    correct = correctAnswers.length,
    accuracy = correct / answers.length;
  const admissible = a =>
    !a.aids?.length && a.timingInterpretable !== false && Number.isFinite(a.ms) && a.ms >= 0;
  const times = correctAnswers.filter(admissible).map(a => a.ms),
    meanMs = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
  const errors = answers.length - correct,
    allTimed = answers.every(admissible);
  let stars = errors > 10 ? 0 : errors >= 6 ? 1 : errors >= 3 ? 2 : 3;
  if (errors <= 1 && allTimed && meanMs !== null && meanMs <= 2500) stars = 4;
  if (errors === 0 && allTimed && meanMs !== null && meanMs <= 1000) stars = 5;
  return { stars, accuracy, meanMs, correct };
}

export function fitNeck(g, width, height) {
  const scale = Math.max(0.01, Math.min((width - 2) / g.width, (height - 2) / g.height));
  return { scale, width: g.width * scale, height: g.height * scale };
}

/** Screen-space fret geometry shared by continuous full-length exercises and courses. */
export function scrollingNeckGeometry(
  strings,
  lastFret = 24,
  {
    startFret = 0,
    height = 220,
    minFretWidth = 40,
    availableWidth = 0,
    realistic = false,
    physicalScale = 1200,
    floorWidth = 0,
    openWidth = 18,
  } = {},
) {
  const g = neckGeometry(strings, lastFret, 648, { gameplay: true, startFret }),
    scale = Math.max(1, height) / g.height;
  const margin = realistic ? 20 : 26;
  const sizingScale = realistic
    ? physicalScale
    : minFretWidth / (fretDistance(lastFret, 1) - fretDistance(lastFret - 1, 1));
  const widths = g.visibleFrets.map(f =>
    f === 0
      ? openWidth
      : Math.max(floorWidth, fretDistance(f, sizingScale) - fretDistance(f - 1, sizingScale)),
  );
  const lead = startFret
    ? (fretDistance(startFret - 1, sizingScale) - fretDistance(startFret - 2, sizingScale)) * 0.5
    : 0;
  let x = margin + lead;
  const frets = [...g.frets];
  for (const [i, f] of g.visibleFrets.entries()) {
    if (f === 0) frets[0] = x + widths[i];
    else {
      frets[f - 1] = x;
      frets[f] = x + widths[i];
    }
    x += widths[i];
  }
  const lastWidth = widths.at(-1);
  frets[lastFret + 1] = x + lastWidth;
  const nut = startFret ? margin + lead : frets[0],
    bounds = f => (f === 0 ? [margin, nut] : [frets[f - 1], frets[f]]),
    centers = [...g.centers],
    labelXs = [...g.labelXs];
  for (const f of g.visibleFrets) {
    const [a, b] = bounds(f);
    centers[f] = a + ((b - a) * 2) / 3;
    labelXs[f] = a + (b - a) / 3;
  }
  return {
    ...g,
    realistic,
    visualScale: scale,
    height,
    frets,
    nut,
    boardStart: startFret ? margin : nut,
    endRadius: g.terminal ? lastWidth * 0.45 : 0,
    openStart: margin,
    openWidth: openWidth,
    bounds,
    centers,
    labelXs,
    ys: g.ys.map(y => y * scale),
    width: x + (g.terminal ? (frets[lastFret] - frets[lastFret - 1]) * 0.5 : lastWidth * 0.5),
    fadeStart: g.terminal ? x + lastWidth * 0.5 : x,
    inlays: g.inlays
      .filter(p => p.fret <= lastFret)
      .map(p => ({ ...p, x: (frets[p.fret - 1] + frets[p.fret]) / 2, y: p.y * scale })),
  };
}

/** Share of fret 1 given to the open-string target, so a finger aimed at the nut still lands on it. */
export const OPEN_HIT_BLEED = 0.25;

/** Horizontal hit span of a fret: the open target spills over the first quarter of fret 1. */
export function neckHitSpan(g, fret) {
  const [left, right] = fret === 0 ? [0, g.nut] : g.bounds(fret),
    frets = g.visibleFrets || [];
  if (fret > 1 || !frets.includes(0) || !frets.includes(1)) return [left, right];
  const [a, b] = g.bounds(1),
    bleed = (b - a) * OPEN_HIT_BLEED;
  return fret === 0 ? [left, right + bleed] : [left + bleed, right];
}

/** Hit regions use the same scale and outer margins as the drawing. */
export function neckHitBox(g, string) {
  const rows = g.visibleStrings || g.ys.map((_, s) => s),
    u = g.visualScale || 1,
    y = g.ys[string],
    half = rows.length === 1 ? 16 * u : Math.abs(g.ys[rows[0]] - g.ys[rows[1]]) / 2;
  const top = Math.max(0, y - half),
    bottom = Math.min(g.height - 10 * u, y + half);
  return { y: top, height: Math.max(0.5, bottom - top) };
}
