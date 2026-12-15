import { makeProfile, pitchLabel } from './core.js';
import { emptyGuidance, guidanceState } from './guidance.js';
import { DATA_EPOCH, STATE_KEY, PILOT_KEY, CHANNEL } from './release.js';
export function initialState() {
  return {
    version: 1,
    epoch: DATA_EPOCH,
    profile: null,
    notation: globalThis.navigator?.language?.toLowerCase().startsWith('fr')
      ? 'latin'
      : 'international',
    accidentals: 'sharp',
    sound: true,
    voice: 'auto',
    theme: 'light',
    positionButtons: false,
    beginnerGuide: false,
    tips: true,
    guidance: emptyGuidance(),
    collection: { category: 'all', filter: 'all', layout: 'list', sort: 'path' },
  };
}
export function preferences(value) {
  const state = initialState();
  if (!value || typeof value !== 'object') return state;
  if (['international', 'latin'].includes(value.notation)) state.notation = value.notation;
  if (['light', 'dark', 'system', 'accessible', 'paper'].includes(value.theme))
    state.theme = value.theme;
  if (['sharp', 'flat', 'mixed'].includes(value.accidentals)) state.accidentals = value.accidentals;
  if (typeof value.beginnerGuide === 'boolean') state.beginnerGuide = value.beginnerGuide;
  if (typeof value.tips === 'boolean') state.tips = value.tips;
  // Absent from older saves: no aid is due to an existing player (the tour is only offered after
  // a first setup, see app.js).
  state.guidance = guidanceState(value.guidance);
  if (typeof value.positionButtons === 'boolean') state.positionButtons = value.positionButtons;
  if (typeof value.sound === 'boolean') state.sound = value.sound;
  if (
    ['auto', 'guitar-acoustic', 'guitar-clean', 'guitar-driven', 'bass-electric'].includes(
      value.voice,
    )
  )
    state.voice = value.voice;
  if (value.collection && typeof value.collection === 'object') {
    for (const [key, allowed] of Object.entries({
      category: ['all', 'landmarks', 'fluency', 'music'],
      filter: ['all', 'earned', 'missing', 'started'],
      layout: ['album', 'list'],
      sort: ['path', 'recent', 'rarity'],
    }))
      if (allowed.includes(value.collection[key])) state.collection[key] = value.collection[key];
  }
  if (value.profile) {
    try {
      state.profile = makeProfile(
        value.profile.instrumentId,
        value.profile.tuning
          .map(n => {
            if (!Number.isInteger(n) || n < 12 || n > 119) throw new Error();
            return pitchLabel(n);
          })
          .join(' '),
      );
    } catch {}
  }
  return state;
}
export function validateState(value) {
  if (
    !value ||
    value.version !== 1 ||
    !(value.epoch === DATA_EPOCH || /^0\.\d+\.\d+$/.test(value.epoch || '')) ||
    !['international', 'latin'].includes(value.notation) ||
    !['light', 'dark', 'system', 'accessible', 'paper'].includes(value.theme) ||
    typeof value.sound !== 'boolean'
  )
    throw new Error('Cette sauvegarde ne correspond pas à la version de test actuelle.');
  if (
    value.voice !== undefined &&
    !['auto', 'guitar-acoustic', 'guitar-clean', 'guitar-driven', 'bass-electric'].includes(
      value.voice,
    )
  )
    throw new Error('Son invalide dans la sauvegarde.');
  if (value.accidentals !== undefined && !['sharp', 'flat', 'mixed'].includes(value.accidentals))
    throw new Error('Choix dièses/bémols invalide.');
  const valid = preferences(value);
  if (value.profile && !valid.profile) throw new Error('Instrument invalide dans la sauvegarde.');
  return valid;
}
export function loadState(storage) {
  let raw =
      storage.getItem(STATE_KEY) ||
      (CHANNEL === 'live' ? storage.getItem('adh-reborn:state:v1') : null),
    state;
  try {
    state = preferences(JSON.parse(raw));
  } catch {
    state = initialState();
  }
  storage.setItem(STATE_KEY, JSON.stringify(state));
  return state;
}
