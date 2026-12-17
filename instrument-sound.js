/** Sons d'instruments réels, calculés note par note (aucun enregistrement).
 * Modèle repris du Spectrotone : partiels d'une corde pincée (point d'attaque, largeur du médiator ou du doigt,
 * inharmonicité, pertes propres à chaque type de corde), puis caisse ou micros et circuit (R + jωL, câble, potentiomètres).
 * Sources : Woodhouse et al. 2012 et 2019, Paté et al. 2014, Zollner, Fleischer 2000, Barbancho et al. 2012,
 * Tillman, Lemme ; positions de micros relevées par des luthiers (voir l'outil Spectrotone).
 */
const IN = 0.0254;
const midiHz = m => 440 * 2 ** ((m - 69) / 12);

/* Cordes filées mesurées (Woodhouse et al. 2012, table I) : T (N), EI (N·m²), B, ηF, ηB, ηA (1/s). */
const W = (T, EI, B, etaF, etaB, etaA, m) => ({
  T,
  EI: EI * 1e-6,
  B: B * 1e-6,
  etaF: etaF * 1e-5,
  etaB: etaB * 1e-2,
  etaA,
  ...(m ? { m: m * 1e-3, Ltab: 0.7 } : {}),
});
const S = (num, midi, type, gauge, extra = {}) => ({ num, midi, type, d: gauge * IN, ...extra });
const ELECTRIC_STRINGS = [
  S(1, 64, 'steel', 0.01),
  S(2, 59, 'steel', 0.013),
  S(3, 55, 'steel', 0.017),
  S(4, 50, 'wsteel', 0.026, { bMeas: 5.3e-5 }),
  S(5, 45, 'wsteel', 0.036, { bMeas: 9.04e-5 }),
  S(6, 40, 'wsteel', 0.046, { bMeas: 1.56e-4 }),
];
const BASS_STRINGS = [
  S(1, 43, 'wsteel', 0.045),
  S(2, 38, 'wsteel', 0.065),
  S(3, 33, 'wsteel', 0.08),
  S(4, 28, 'wsteel', 0.1),
];
const single = (x, L, R, C) => ({ x, type: 'single', L, R, C });
const double = (x, L, R, C) => ({ x, type: 'double', L, R, C });
const FENDER = { rvol: 250e3, rtone: 250e3, ctone: 47e-9 };

/** Les six sons proposés : un instrument, sa position de micro la plus jouée, son attaque habituelle. */
export const INSTRUMENT_SOUNDS = {
  classical: {
    label: 'Guitare classique',
    attack: 'finger',
    scale: 0.65,
    body: { hp: 100, ginf: 0.045, fc: 1500 },
    strings: [
      S(1, 64, 'nylon', 0.0285, { w: W(70.3, 130, 43, 40, 2.4, 1.5) }),
      S(2, 59, 'nylon', 0.0327, { w: W(53.4, 160, 70, 40, 2.0, 1.2) }),
      S(3, 55, 'nylon', 0.041, { w: W(58.3, 310, 124, 14, 2.0, 1.7) }),
      S(4, 50, 'wnylon', 0.03, { w: W(71.2, 51, 17, 5, 2.0, 1.2) }),
      S(5, 45, 'wnylon', 0.036, { w: W(73.9, 40, 13, 7, 2.5, 0.9) }),
      S(6, 40, 'wnylon', 0.044, { w: W(71.6, 57, 19, 2, 2.0, 1.2) }),
    ],
  },
  folk: {
    label: 'Guitare folk',
    attack: 'pick',
    scale: 25.4 * IN,
    body: { hp: 100 },
    strings: [
      S(1, 64, 'steel', 0.012, { w: W(121, 108, 21, 7, 0.7, 2.5, 0.57) }),
      S(2, 59, 'steel', 0.016, { w: W(135, 336, 58, 6, 1.1, 1.0, 1.13) }),
      S(3, 55, 'wsteel', 0.024, { w: W(182, 234, 30, 11, 1.8, 1.2, 2.42) }),
      S(4, 50, 'wsteel', 0.032, { w: W(185, 255, 32, 9, 1.1, 1.3, 4.37) }),
      S(5, 45, 'wsteel', 0.042, { w: W(169, 327, 45, 11, 0.4, 1.2, 7.13) }),
      S(6, 40, 'wsteel', 0.053, { w: W(147, 667, 106, 5, 0.3, 1.7, 11.02) }),
    ],
  },
  strat: {
    label: 'Stratocaster',
    attack: 'pick',
    scale: 25.5 * IN,
    strings: ELECTRIC_STRINGS,
    pickups: [single(6.375 * IN, 2.2, 6500, 110e-12)],
    circuit: FENDER,
  },
  lespaul: {
    label: 'Les Paul saturée',
    attack: 'pick',
    drive: true,
    scale: 24.75 * IN,
    strings: ELECTRIC_STRINGS,
    pickups: [double(0.045, 8.0, 14200, 80e-12)],
    circuit: { rvol: 500e3, rtone: 500e3, ctone: 22e-9 },
  },
  pbass: {
    label: 'Precision Bass',
    attack: 'finger',
    bass: true,
    scale: 34 * IN,
    strings: BASS_STRINGS,
    pickups: [single([0.122, 0.122, 0.15, 0.15], 6.0, 10500, 120e-12)],
    circuit: FENDER,
  },
  jbass: {
    label: 'Jazz Bass',
    attack: 'finger',
    bass: true,
    scale: 34 * IN,
    strings: BASS_STRINGS,
    pickups: [single(0.155, 3.2, 7250, 120e-12), single(0.06, 3.35, 7500, 120e-12)],
    circuit: { ...FENDER, volumes: 2 },
  },
};

const RHO = { steel: 7850, wsteel: 0.88 * 7850, nylon: 1070, wnylon: 3000 };
const E_STEEL = 2e11,
  ETA_AIR = 1.8e-5,
  RHO_AIR = 1.2,
  CABLE = 470e-12,
  R_AMP = 1e6,
  PLUCK = 0.185,
  APERTURE = 1.0 * IN,
  COIL_GAP = 0.0178;
const ATTACK = { pick: { w: 0.001, fc: 0 }, finger: { w: 0.02, fc: 2500 } };

function stringConsts(inst, s) {
  const L0 = inst.scale,
    f0 = midiHz(s.midi),
    area = (Math.PI * s.d * s.d) / 4,
    rhoL = RHO[s.type] * area;
  let T = rhoL * (2 * L0 * f0) ** 2,
    Bw = null;
  if (s.w) {
    T = s.w.m ? s.w.m * (2 * L0 * f0) ** 2 : s.w.T;
    Bw = s.w.m ? (s.w.B * (s.w.T * s.w.Ltab ** 2)) / (T * L0 * L0) : s.w.B;
  }
  return { L0, f0, area, rhoL, T, Bw };
}

/* Facteur de perte (1/Q) d'un partiel. */
function lossFactor(inst, s, c, f, n, Lv, f0v) {
  const air = (d, rhoL) =>
    (2 * Math.PI * ETA_AIR + 2 * Math.PI * d * Math.sqrt(Math.PI * ETA_AIR * RHO_AIR * f)) /
    (2 * Math.PI * rhoL * f);
  if (s.w) {
    const k2 = ((n * Math.PI) / Lv) ** 2,
      w = s.w;
    return (c.T * (w.etaF + w.etaA / (2 * Math.PI * f)) + w.EI * w.etaB * k2) / (c.T + w.EI * k2);
  }
  if (s.type === 'steel') {
    const I = (Math.PI * s.d ** 4) / 64;
    return (
      air(s.d, c.rhoL) +
      (4 * Math.PI ** 2 * c.rhoL * E_STEEL * I * 1e-3 * f * f) / (c.T * c.T) +
      1 / 5500
    );
  }
  if (inst.bass) return 0.001 + 0.1 / (Math.PI * f);
  return (0.133 + 3.6e-7 * f * f) / (Math.PI * f);
}

function inharmonicity(s, c, Lv) {
  if (s.bMeas) return s.bMeas * (0.6477 / c.L0) ** 4 * (c.L0 / Lv) ** 2;
  if (s.w) return c.Bw * (c.L0 / Lv) ** 2;
  if (s.type === 'steel') return (Math.PI ** 3 * E_STEEL * s.d ** 4) / (64 * c.T * Lv * Lv);
  return null;
}

const cadd = (a, b) => [a[0] + b[0], a[1] + b[1]];
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cinv = a => {
  const d = a[0] * a[0] + a[1] * a[1];
  return [a[0] / d, -a[1] / d];
};
/* Micros en parallèle et en phase, chacun derrière R + jωL ; charge : capacités, volume, tonalité au maximum, ampli. */
function pickupGain(inst, s, n, f, Lv) {
  const w = 2 * Math.PI * f;
  let num = [0, 0],
    den = [0, 0],
    ctot = CABLE;
  for (const pu of inst.pickups) {
    const x = Array.isArray(pu.x) ? pu.x[s.num - 1] : pu.x;
    let e = Math.sin((n * Math.PI * x) / Lv);
    if (pu.type === 'double') e *= Math.cos((n * Math.PI * COIL_GAP) / (2 * Lv));
    else {
      const ap = (n * Math.PI * APERTURE) / (2 * Lv);
      e *= Math.sin(ap) / ap;
    }
    const y = cinv([pu.R, w * pu.L]);
    num = cadd(num, [y[0] * e, y[1] * e]);
    den = cadd(den, y);
    ctot += pu.C;
  }
  const c = inst.circuit,
    yt = cinv([c.rtone, -1 / (w * c.ctone)]),
    yl = [(c.volumes || 1) / c.rvol + 1 / R_AMP + yt[0], w * ctot + yt[1]];
  const v = cmul(cmul(num, cinv(den)), cinv(cadd([1, 0], cmul(cinv(den), yl))));
  return Math.hypot(v[0], v[1]);
}

/* Partiels d'une note : fréquence, amplitude et décroissance (1/s). */
function partials(inst, s, fret) {
  const c = stringConsts(inst, s),
    Lv = c.L0 / 2 ** (fret / 12),
    f0 = c.f0 * 2 ** (fret / 12),
    beta = Math.min(0.85, (PLUCK * inst.scale) / Lv),
    B = inharmonicity(s, c, Lv),
    atk = ATTACK[inst.attack],
    out = [];
  for (let n = 1; n <= 120; n++) {
    const f = n * f0 * (B ? Math.sqrt(1 + B * n * n) : 1);
    if (f > 16000) break;
    const xw = (n * Math.PI * atk.w) / (2 * Lv);
    let a = (Math.abs(Math.sin(n * Math.PI * beta)) / n) * Math.abs(Math.sin(xw) / xw);
    if (atk.fc) a /= Math.sqrt(1 + (f / atk.fc) ** 4);
    if (inst.pickups) a *= pickupGain(inst, s, n, f, Lv);
    else a *= (f / inst.body.hp) ** 2 / Math.sqrt(1 + (f / inst.body.hp) ** 4);
    let sigma = Math.PI * f * lossFactor(inst, s, c, f, n, Lv, f0);
    if (inst.body?.ginf) sigma += (c.T * inst.body.ginf * f * f) / (f * f + inst.body.fc ** 2) / Lv;
    out.push({ f, a, sigma });
  }
  return out;
}

/** Corde jouée : la plus aiguë qui donne la note. Sous la corde la plus grave (7 ou 8 cordes, basse 5 ou 6),
 * une corde plus grosse à la même tension : diamètre en proportion inverse de la fréquence. */
export function stringFor(inst, midi) {
  for (const s of inst.strings)
    if (midi >= s.midi && midi - s.midi <= 24) return { s, fret: midi - s.midi };
  const low = inst.strings[inst.strings.length - 1];
  if (midi < low.midi) {
    const k = 2 ** ((low.midi - midi) / 12),
      w = low.w && { ...low.w, m: low.w.m && low.w.m * k * k };
    return { s: { ...low, midi, d: low.d * k, bMeas: undefined, w }, fret: 0 };
  }
  return { s: inst.strings[0], fret: midi - inst.strings[0].midi };
}

/** Rendu monophonique d'une note : un oscillateur récursif par partiel, plus une seconde polarisation
 * légèrement désaccordée, le bruit de l'attaque et, pour les guitares acoustiques, le coup sur la caisse.
 * Déterministe (bruit à graine fixe). */
export function renderInstrumentNote(id, midi, sampleRate = 44100, seconds = 1.8) {
  const inst = INSTRUMENT_SOUNDS[id];
  if (!inst) throw new Error('Unknown instrument sound');
  const sr = sampleRate,
    acoustic = !inst.pickups,
    finger = inst.attack === 'finger',
    { s, fret } = stringFor(inst, midi),
    parts = partials(inst, s, fret),
    N = Math.ceil(sr * seconds),
    out = new Float32Array(N);
  let seed = (midi * 7919 + 17) % 2147483647;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    amax = Math.max(...parts.map(p => p.a)),
    fmax = Math.min(sr * 0.45, inst.drive ? 6000 : 12000);
  for (const p of parts) {
    if (p.a < amax * 2e-3 || p.f > fmax) continue;
    const second = [
      acoustic ? 0.45 : 0.2,
      (acoustic ? 4e-4 : 2e-4) * (0.5 + rnd()),
      acoustic ? 1.7 : 1.3,
    ];
    for (const [g, det, dk] of [[1, 0, 1], second]) {
      const w = (2 * Math.PI * p.f * (1 + det)) / sr,
        sg = p.sigma * dk,
        d = Math.exp(-sg / sr),
        c = 2 * Math.cos(w),
        len = Math.min(N, Math.ceil((sr * 6.9) / Math.max(sg, 0.5)));
      let y1 = 0,
        y2 = -Math.sin(w),
        env = p.a * g;
      for (let i = 0; i < len; i++) {
        const y = c * y1 - y2;
        y2 = y1;
        y1 = y;
        out[i] += y * env;
        env *= d;
      }
    }
  }
  let pk = 0;
  for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(out[i]));
  // Attaque : claquement bref du médiator, frottement plus long et plus sourd du doigt.
  const tn = finger ? 0.012 : 0.004,
    lvl = pk * (acoustic ? (finger ? 0.05 : 0.08) : finger ? 0.015 : 0.03),
    k1 = 1 - Math.exp((-2 * Math.PI * (finger ? 700 : 6000)) / sr),
    k2 = 1 - Math.exp((-2 * Math.PI * 1500) / sr);
  let a1 = 0,
    a2 = 0;
  for (let i = 0, end = Math.min(N, Math.floor(sr * tn * 4)); i < end; i++) {
    const w = rnd() * 2 - 1;
    a1 += k1 * (w - a1);
    a2 += k2 * (w - a2);
    out[i] += (finger ? a1 : a1 - a2) * lvl * 2.5 * Math.exp(-i / (sr * tn));
  }
  // Coup sur la caisse : résonance d'air vers 100 Hz, table vers 200 Hz, puis un mode plus haut.
  if (acoustic)
    for (const [f, sg, amp] of [
      [100, 26, 0.08],
      [200, 38, 0.06],
      [390, 60, 0.03],
    ]) {
      const w = (2 * Math.PI * f) / sr;
      for (let i = 0, end = Math.min(N, Math.floor(sr * 0.25)); i < end; i++)
        out[i] += pk * amp * Math.sin(w * i) * Math.exp((-sg * i) / sr);
    }
  const fadeIn = Math.floor(sr * (finger ? 0.0025 : 0.0003));
  for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
  pk = 0;
  for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(out[i]));
  for (let i = 0; i < N; i++) out[i] *= 0.8 / (pk || 1);
  const res = inst.drive ? overdrive(out, sr) : out,
    fade = Math.min(Math.floor(sr * 0.05), N);
  for (let i = 0; i < fade; i++) res[N - 1 - i] *= i / fade;
  return res;
}

/* Deux étages d'ampli saturés et un baffle. */
function overdrive(clean, sr) {
  const out = new Float32Array(clean.length),
    hp = Math.exp((-2 * Math.PI * 85) / sr),
    presence = 1 - Math.exp((-2 * Math.PI * 1700) / sr),
    cab = 1 - Math.exp((-2 * Math.PI * Math.min(4100, sr * 0.36)) / sr);
  let high = 0,
    prev = 0,
    mid = 0,
    low = 0,
    low2 = 0,
    dc = 0;
  for (let i = 0; i < clean.length; i++) {
    high = hp * (high + clean[i] - prev);
    prev = clean[i];
    mid += presence * (high - mid);
    const pre = Math.tanh((high + 0.55 * (high - mid)) * 3.8 + 0.055) - Math.tanh(0.055),
      power = Math.tanh(pre * 1.9);
    dc += 0.0015 * (power - dc);
    low += cab * (power - dc - low);
    low2 += cab * (low - low2);
    out[i] = low2 * 0.72;
  }
  return out;
}
