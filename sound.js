import { INSTRUMENT_SOUNDS, renderInstrumentNote } from './instrument-sound.js';

/** Sons au choix dans les réglages, dans l'ordre d'affichage. */
export const VOICE_OPTIONS = Object.entries(INSTRUMENT_SOUNDS).map(([id, v]) => [id, v.label]);
/** Anciens sons (avant le 17 déc. 2026) et leur remplaçant. */
export const LEGACY_VOICES = {
  'guitar-acoustic': 'folk',
  'guitar-clean': 'strat',
  'guitar-driven': 'lespaul',
  'bass-electric': 'pbass',
};
export const isVoice = voice => voice in INSTRUMENT_SOUNDS;
export const isBassVoice = voice => !!INSTRUMENT_SOUNDS[voice]?.bass;

/** Son à jouer : celui choisi, sinon Stratocaster pour une guitare et Precision Bass pour une basse. */
export function instrumentVoice(instrumentId = 'guitar6', preference = 'auto') {
  const voice = LEGACY_VOICES[preference] || preference;
  if (isVoice(voice)) return voice;
  return instrumentId.startsWith('bass') ? 'pbass' : 'strat';
}

/** Échantillons d'une note, à la fréquence d'échantillonnage du contexte audio. */
export function renderNote(voice, midi, sampleRate = 44100, seconds = 1.8) {
  return renderInstrumentNote(instrumentVoice('guitar6', voice), midi, sampleRate, seconds);
}

/** Bande retenue pour égaliser le volume perçu. Le timbre est déjà calculé par le modèle :
 * à la lecture, le filtre ne coupe qu'au-dessus de 16 kHz (`PLAYBACK_CUTOFF`). */
export function voiceCutoff(hz, voice) {
  return isBassVoice(LEGACY_VOICES[voice] || voice)
    ? Math.min(6500, hz * 60)
    : Math.min(12000, hz * 56);
}
export const PLAYBACK_CUTOFF = 16000;

/** Match audible attack/body power within the band given by voiceCutoff().
 * Bass is weighted above 120 Hz to retain audibility on small speakers. Not LUFS certification.
 */
export function audiblePower(samples, sampleRate, hz, voice) {
  const cutoff = Math.min(sampleRate * 0.45, voiceCutoff(hz, voice)),
    w = (2 * Math.PI * cutoff) / sampleRate,
    co = Math.cos(w),
    alpha = Math.sin(w),
    a0 = 1 + alpha;
  const b0 = (1 - co) / 2 / a0,
    b1 = (1 - co) / a0,
    b2 = b0,
    a1 = (-2 * co) / a0,
    a2 = (1 - alpha) / a0;
  const hp = Math.exp((-2 * Math.PI * 120) / sampleRate);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0,
    prev = 0,
    high = 0,
    sum = 0,
    count = 0;
  const end = Math.min(samples.length, Math.floor(sampleRate * 0.6)),
    start = Math.floor(sampleRate * 0.025);
  for (let i = 0; i < end; i++) {
    const x = samples[i],
      y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    high = hp * (high + y - prev);
    prev = y;
    const weighted = high + 0.25 * y;
    if (i >= start) {
      sum += weighted * weighted;
      count++;
    }
  }
  return Math.sqrt(sum / Math.max(1, count));
}
export function calibrateVoice(samples, sampleRate, hz, voice) {
  const rms = audiblePower(samples, sampleRate, hz, voice),
    factor = Math.min(12, 0.12 / (rms || 1));
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i] * factor,
      a = Math.abs(x);
    samples[i] = a <= 0.8 ? x : Math.sign(x) * (0.8 + 0.12 * (1 - Math.exp(-(a - 0.8) / 0.12)));
  }
  return samples;
}
