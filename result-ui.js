import { miniatureNeck } from './neck-view.js';
import { noteName, pitchLabel } from './core.js';
import { APP_NAME } from './release.js';
const esc = v =>
  String(v).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const seconds = ms =>
  ms === null
    ? '—'
    : `${(ms / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} s`;
export function chosenPosition(event, profile) {
  const v = event.firstAnswer;
  if (
    event.mode !== 'find' ||
    !v ||
    !Number.isInteger(v.string) ||
    !Number.isInteger(v.fret) ||
    v.string < 0 ||
    v.string >= profile.tuning.length ||
    v.fret < 0 ||
    v.fret > 24
  )
    return null;
  return { ...v, midi: profile.tuning[v.string] + v.fret };
}
export function chosenLabel(event, profile, notation) {
  const p = chosenPosition(event, profile);
  return p
    ? `${pitchLabel(p.midi, notation)} · corde ${profile.tuning.length - p.string}, ${p.fret ? 'case ' + p.fret : 'à vide'}`
    : event.mode === 'name' && Number.isInteger(event.firstAnswer)
      ? `${event.answerKind === 'pitch' ? pitchLabel(event.firstAnswer, notation) : noteName(event.firstAnswer, notation)} (nom choisi)`
      : 'Réponse indisponible';
}
export function mistakeGraphic(event, profile, notation) {
  const wrong = chosenPosition(event, profile),
    points = [
      { ...event.target, color: 'var(--note-correct)' },
      ...(wrong ? [{ ...wrong, color: 'var(--note-wrong)' }] : []),
    ];
  return miniatureNeck(profile, {
    id: 'error-' + event.target.string + '-' + event.target.fret + '-' + (event.index ?? 0),
    label: esc(
      `Bonne réponse : ${pitchLabel(event.target.midi, notation)}, corde ${profile.tuning.length - event.target.string}, case ${event.target.fret}${wrong ? '. Votre réponse : ' + chosenLabel(event, profile, notation) : ''}`,
    ),
    points,
    notation,
    lastFret: event.zone?.end || Math.max(4, event.target.fret, wrong?.fret || 0),
    startFret: event.zone?.start || 0,
    strings: event.strings,
  }).replace('shared-neck', 'shared-neck mistake-neck');
}
export async function shareResult({ title, subtitle, profileLabel, metrics, stars }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Partage indisponible sur ce navigateur.');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 1080, 1080);
  c.fillStyle = '#44516b';
  c.textAlign = 'center';
  c.font = 'bold 38px sans-serif';
  c.fillText(APP_NAME, 540, 100);
  c.font = 'bold 48px sans-serif';
  c.fillText(title, 540, 220, 950);
  c.font = '30px sans-serif';
  c.fillText(subtitle, 540, 270, 950);
  c.font = 'bold 180px sans-serif';
  c.fillText(`${metrics.correct}/${metrics.total}`, 540, 505);
  c.fillStyle = '#ad933b';
  c.font = '45px sans-serif';
  c.fillText('★'.repeat(stars) + '☆'.repeat(5 - stars), 540, 585);
  c.fillStyle = '#44516b';
  c.font = '35px sans-serif';
  c.fillText(`${Math.round(metrics.accuracy * 100)} % de bonnes réponses`, 540, 700);
  c.fillText(`Temps moyen : ${seconds(metrics.meanMs)}`, 540, 765);
  c.font = '28px sans-serif';
  c.fillText(profileLabel, 540, 925, 950);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Image de partage indisponible.');
  const file = new File([blob], 'daily-fretboard-trainer-resultat.png', { type: 'image/png' });
  // Desktop sharing support is inconsistent; always offer the PNG download there.
  const touch = globalThis.matchMedia?.('(pointer: coarse)').matches;
  if (touch && navigator.share) {
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: APP_NAME });
        return 'shared';
      }
    } catch (error) {
      if (error.name === 'AbortError') throw error;
    }
  }
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}
