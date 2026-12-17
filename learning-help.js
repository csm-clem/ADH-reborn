import { DEMO_RULES } from './demo-rules.js';
import { miniatureNeck } from './neck-view.js';
import { noteName, pitchLabel } from './core.js';
import { esc } from './html.js';
/** First pitch question: says what the octave digit means, with two notes of the exercise. */
function octaveExample(module, notation) {
  const midis = [...new Set((module.pool || []).map(p => p.midi))].sort((a, b) => a - b);
  if (midis.length < 2)
    return 'Le chiffre indique l’octave : plus il est grand, plus la note est aiguë.';
  const pair = midis
    .flatMap(a => midis.filter(b => b > a && (b - a) % 12 === 0).map(b => [a, b]))
    .at(0) || [midis[0], midis.at(-1)];
  return `Le chiffre indique l’octave : ${pitchLabel(pair[0], notation)} est plus grave que ${pitchLabel(pair[1], notation)}.`;
}
export function introductionFor(
  module,
  stage,
  question,
  seen = [],
  activity = '',
  melody = null,
  notation = 'international',
  stringCount = 6,
) {
  let key,
    title,
    text,
    brief,
    briefDetail,
    advanced = false,
    kind = 'neck';
  if (stage === 'discovery') {
    if (module.kind === 'opens') {
      key = 'explore';
      title = 'Vos cordes à vide';
      text = 'Touchez chaque corde à vide, juste avant le sillet. Son nom s’affiche et elle sonne.';
      brief = 'Vos cordes à vide vous attendent, juste avant le sillet.';
      briefDetail = 'Touchez-en une : elle dit son nom et sonne.';
    } else {
      key =
        'family-' +
        (module.scopeId && module.scopeId !== 'z1' ? module.scopeId + '-' : '') +
        module.pitchClass;
      const n = noteName(module.pitchClass, notation),
        registers = [...new Set(module.focus.map(p => pitchLabel(p.midi, notation)))].join(', ');
      title = 'Tous les ' + n;
      const count = module.focus.length,
        accidental = n.includes('♯')
          ? `${n} (${n.replace('♯', ' dièse')}) : une case au-dessus de ${noteName(module.pitchClass - 1, notation)}. `
          : n.includes('♭')
            ? `${n} (${n.replace('♭', ' bémol')}) : une case en dessous de ${noteName(module.pitchClass + 1, notation)}. `
            : '';
      text = `${accidental}Touchez les ${count} positions de ${n} : chacune sonne. Le chiffre indique l’octave.`;
      brief = `Les ${n} se cachent à ${count} endroits. Trouvez-les tous !`;
      // Le chiffre d'octave est dit au 2e temps, sur la première note trouvée.
      briefDetail = accidental.trim() || undefined;
      const heights = new Set(module.focus.map(p => p.midi));
      if (module.focus.length === 1) {
        const p = module.focus[0];
        text = `${registers} : corde ${stringCount - p.string}, ${p.fret ? 'case ' + p.fret : 'à vide'}. Touchez cette position.`;
        brief = `Un seul ${n} ici : ${registers}. À vous de le trouver !`;
        briefDetail = `${accidental}Indice : corde ${stringCount - p.string}.`;
      } else if (module.strings?.length === 1) {
        text = `Sur cette corde : ${registers}. Même nom, une octave plus haut.`;
        brief = `Sur cette corde, ${n} apparaît ${heights.size} fois : ${registers}.`;
        briefDetail = 'Même nom, une octave plus haut.';
      } else if (heights.size === 1) {
        text = `${registers} se joue à ${module.focus.length} positions : le même son à plusieurs endroits.`;
        brief = `${registers} se cache à ${module.focus.length} endroits… avec le même son !`;
        briefDetail = 'Trouvez-les tous.';
      }
      if (
        module.pitchClass === 11 &&
        module.scopeId === 'z1' &&
        module.focus.some(p => p.midi === 59 && p.fret === 4) &&
        module.focus.some(p => p.midi === 59 && p.fret === 0)
      )
        key += '-unison-v2';
      // « Même son, deux positions » : expliqué en encarts pendant la recherche (17 déc.).
      kind = 'family';
    }
  } else if (stage === 'practice') {
    key =
      question?.mode +
      (question?.answerKind === 'pitch' ? '-pitch' : '') +
      (question?.evaluation ? '-evaluation' : '');
    if (question?.mode === 'name') {
      title =
        question?.answerKind === 'pitch' ? 'Quelle note, avec son chiffre ?' : 'Quelle note ?';
      text =
        question?.answerKind === 'pitch'
          ? `Regardez la pastille. Touchez son nom avec son chiffre. ${octaveExample(module, notation)}`
          : 'Regardez la pastille. Touchez son nom dans la roue.';
      kind = 'name';
    } else {
      title = 'Trouvez cette note';
      text = 'Lisez la note et le numéro de corde. Touchez sa position.';
      kind = 'find';
    }
    if (module.kind === 'mix' && !seen.includes('mix-intro')) {
      key = 'mix-intro';
      title = 'Vos notes se mélangent';
      text = `Les ${noteName(module.pitchClass, notation)} rejoignent les notes déjà apprises. Retrouvez-les dans le désordre.`;
      brief = `Les ${noteName(module.pitchClass, notation)} s’invitent parmi les notes déjà apprises.`;
      kind = 'mix';
    }
  } else if (stage === 'motif') {
    // Une seule présentation pour toutes les mélodies : le titre est sous la suite.
    key = 'motif';
    title = melody ? 'Jouez la mélodie' : 'Une petite suite';
    kind = 'motif';
    text = melody
      ? 'Touchez les notes dans l’ordre, de gauche à droite. Une erreur, et la suite repart du début.'
      : 'Touchez les notes dans l’ordre. Une erreur, et la suite repart du début.';
  }
  return key && !seen.includes(key)
    ? { key, title, text, brief, briefDetail, advanced, kind }
    : null;
}
export function helpGraphic(help, module, profile, notation = 'international') {
  const all = DEMO_RULES.points(module, { question: module.demoQuestion, kind: help.kind }),
    points =
      help.kind === 'motif'
        ? (module.demoMelody?.sequence || all).slice(0, 3)
        : help.kind === 'mix'
          ? module.pool
              .filter(
                p =>
                  !module.assessedQuestion ||
                  (module.assessedQuestion.mode === 'name'
                    ? p.midi % 12 !== module.assessedQuestion.target.midi % 12
                    : p.string !== module.assessedQuestion.target.string ||
                      p.fret !== module.assessedQuestion.target.fret),
              )
              .slice(0, 3)
          : all,
    target = points[0] || module.pool[0];
  const neck = miniatureNeck(profile, {
    id: 'help-neck',
    points,
    showNames: true,
    notation,
    lesson: true,
    lastFret: module.zone?.end || 4,
    startFret: module.zone?.start || 0,
    activeString: module.strings?.length === 1 ? module.strings[0] : null,
    label: 'Exemple : ' + points.map(p => pitchLabel(p.midi, notation)).join(', '),
  });
  if (help.kind === 'motif') {
    const sequence = module.demoMelody?.sequence || points;
    return `<div class="help-sequence">${neck}<div class="help-sequence-notes" aria-label="Touchez les notes dans cet ordre">${sequence.map((p, i) => `<span><small>${i + 1}</small><strong>${esc(pitchLabel(p.midi, notation))}</strong></span>${i < sequence.length - 1 ? '<i aria-hidden="true">→</i>' : ''}`).join('')}</div></div>`;
  }
  if (help.kind !== 'name') return neck;
  const exact =
      module.demoQuestion?.answerKind === 'pitch' ||
      module.kind === 'family' ||
      (module.kind === 'opens' && module.demoQuestion?.answerKind !== 'class'),
    names = exact
      ? [...new Set(module.pool.map(p => p.midi))]
      : module.choices || [0, 2, 4, 5, 7, 9, 11];
  return `<div class="help-name-example">${neck}<span aria-hidden="true" class="help-arrow">→</span><div class="help-note-options">${names.map(n => `<span class="help-note ${n === (exact ? target.midi : target.midi % 12) ? 'example-correct' : ''}">${esc(exact ? pitchLabel(n, notation) : noteName(n, notation))}</span>`).join('')}</div></div>`;
}

/** First-use cue: indicates the interaction surface, never the assessed answer. */
export function interactionCue(help, module) {
  if (help.kind === 'name' || (help.kind === 'mix' && module.mode === 'name'))
    return '● Regardez la pastille → choisissez dans la roue';
  if (help.kind === 'find' || help.kind === 'mix') return 'Nom + corde → touchez le manche';
  if (help.kind === 'motif') return '1 → 2 → 3 · Touchez les notes dans l’ordre';
  return '☝ Touchez le manche pour explorer';
}
