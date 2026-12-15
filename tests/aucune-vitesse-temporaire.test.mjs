// TEMPORAIRE (décision de Clément, 15 déc. 2026) : à retirer dès qu'il passe une fois.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeProfile } from '../core.js';
import { betaCatalog } from '../beta-catalog.js';
import { activityResult, questionsFor } from '../pilot.js';
import { learningProofs, activityContract } from '../learning-evidence.js';

test('V1-11 : aucune vitesse obligatoire, une séance juste mais lente valide l’activité', () => {
  const c = betaCatalog(makeProfile('guitar6'));
  for (const a of c.activities.slice(0, 40)) {
    const events = questionsFor(a).map((q, k) => ({
      mode: q.mode,
      answerKind: q.answerKind,
      target: q.target,
      correct: true,
      aids: [],
      retry: false,
      ms: 60000,
      at: k,
    }));
    const passed = activityResult(events, events.length).passed;
    assert.equal(passed, true, a.id);
    const proof = learningProofs(c, {
      attempts: [{ id: 'lent', activity: a.id, at: 1, finished: true, passed, events }],
    });
    assert.equal(proof.activities[a.id]?.contract, activityContract(a), a.id);
  }
});
