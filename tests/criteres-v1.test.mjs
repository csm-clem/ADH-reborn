// Critères de sortie V1-11 et V1-12 (csm-clem/dft-roadmap#11, #12), mesurés sur les 6 instruments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTRUMENTS, makeProfile } from '../core.js';
import { betaCatalog, betaEvidence } from '../beta-catalog.js';
import { activityResult, questionsFor } from '../pilot.js';
import { preserveLearningProofs } from '../learning-evidence.js';

const catalogs = INSTRUMENTS.map(i => [i.id, betaCatalog(makeProfile(i.id))]);

// Tirage reproductible : un échec se rejoue à l'identique.
const seeded = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

// La réponse attendue : un nom (avec ou sans octave) pour « Nommer », une position pour « Retrouver ».
const answer = q =>
  q.mode === 'name'
    ? q.answerKind === 'pitch'
      ? 'p' + q.target.midi
      : 'c' + (q.target.midi % 12)
    : q.target.string + ':' + q.target.fret;

test('V1-11 : chaque séance demande au moins deux réponses différentes, jamais plus de trois fois la même de suite', () => {
  const failures = [];
  for (const [instrument, c] of catalogs)
    for (const a of c.activities)
      for (const seed of [1, 2, 3]) {
        const answers = questionsFor(a, { random: seeded(seed) }).map(answer);
        let run = 1,
          longest = 1;
        for (let i = 1; i < answers.length; i++) {
          run = answers[i] === answers[i - 1] ? run + 1 : 1;
          longest = Math.max(longest, run);
        }
        if (new Set(answers).size < 2 || longest > 3)
          failures.push(`${instrument} ${a.id} (graine ${seed})`);
      }
  assert.deepEqual(failures, []);
});

test('V1-12 : chaque chapitre de chaque instrument se termine, dans l’ordre, en trois séances au plus par activité', () => {
  const session = (a, attempts, n) => {
    const events = questionsFor(a, {
      random: seeded(n + 1),
      events: attempts.filter(t => t.activity === a.id).flatMap(t => t.events),
    }).map((q, k) => ({
      mode: q.mode,
      answerKind: q.answerKind,
      target: q.target,
      correct: true,
      aids: [],
      retry: false,
      ms: 2000,
      at: k,
    }));
    return {
      id: 'sim-' + n,
      activity: a.id,
      at: n,
      finished: true,
      passed: activityResult(events, events.length).passed,
      events,
    };
  };
  for (const [instrument, c] of catalogs) {
    const activities = new Map(c.activities.map(a => [a.id, a])),
      data = { attempts: [], discoveredModules: ['opens'], courses: {} },
      stuck = [];
    for (const ch of c.chapters) {
      if (ch.kind === 'course') {
        data.courses[ch.courseId] = { completed: true };
        continue;
      }
      const discovery = c.discoveries.find(d => d.id === ch.discoveryId);
      if (discovery) data.discoveredModules.push(discovery.baseId);
      for (let tries = 0; ; tries++) {
        const evidence = betaEvidence(c, data),
          record = evidence.chapters.get(ch.id);
        if (record.complete) break;
        if (tries === ch.activityIds.length * 3) {
          stuck.push(ch.id);
          break;
        }
        const pending = ch.activityIds.find(id => !evidence.passed(id)),
          mode =
            record.missing.length &&
            evidence.coverage.name.has(record.missing[0].string + ':' + record.missing[0].fret)
              ? 'find'
              : 'name',
          id = pending || ch.activityIds.find(id => activities.get(id).mode === mode);
        data.attempts.push(session(activities.get(id), data.attempts, data.attempts.length));
        // Statistiques et historique récent n'entrent pas dans la validation : on les vide pour
        // garder ce test rapide.
        Object.assign(preserveLearningProofs(c, data), { stats: {}, recent: {} });
      }
    }
    assert.deepEqual(stuck, [], instrument);
  }
});
