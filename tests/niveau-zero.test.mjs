import test from 'node:test';
import assert from 'node:assert/strict';
import { PilotController } from '../pilot-ui.js';
import { makeProfile } from '../core.js';
import { initialState } from '../state.js';
import {
  BEGINNER_CHAPTERS,
  basicsOffered,
  betaHome,
  nextStudy,
  routeChapters,
} from '../beta-home.js';
const profile = makeProfile('guitar6');
function controller() {
  const c = new PilotController({ getState: () => ({ ...initialState(), profile }) });
  c.save = () => {};
  c.host.home = () => {};
  return c;
}
test('Niveau 0 replaces the Grand Débutant branch and sits before Niveau 1', () => {
  const c = controller(),
    root = betaHome(c);
  assert.doesNotMatch(root, /Grand Débutant : commencez ici/);
  assert.doesNotMatch(root, /data-pilot-action="beta-branch" data-id="beginner"/);
  c.data.navigation = { branch: 'guided', route: null, chapter: null };
  const branch = betaHome(c);
  assert.ok(branch.indexOf('Niveau 0 : Grand débutant') < branch.indexOf('Niveau 1 : Débutant'));
  assert.match(branch, /0 \/ 4 cours terminés/);
  c.data.navigation = { branch: 'guided', route: 'beginner', chapter: null };
  const level0 = betaHome(c);
  assert.match(level0, /<h1>Niveau 0 : Grand débutant<\/h1>/);
  // Une seule étape : la liste des cours s’affiche sans intertitre (retrait validé le 15 déc. 2026).
  assert.doesNotMatch(level0, /guided-stage/);
  assert.equal((level0.match(/data-pilot-action="beta-chapter"/g) || []).length, 4);
});
test('Niveau 0 is optional: recommended first, skippable, never counted in Niveau 1', () => {
  const c = controller();
  assert.equal(basicsOffered(c), true);
  assert.equal(nextStudy(c).chapter.id, 'gd-01');
  assert.match(betaHome(c), /data-pilot-action="skip-basics"/);
  c.action('skip-basics', { dataset: {} });
  assert.equal(c.data.basicsSkipped, true);
  assert.equal(basicsOffered(c), false);
  assert.ok(!BEGINNER_CHAPTERS.some(ch => ch.id === nextStudy(c).chapter.id));
  assert.equal(nextStudy(c).route, 'guided');
  assert.doesNotMatch(betaHome(c), /skip-basics/);
  assert.ok(!routeChapters(c, 'guided').some(ch => ch.optional));
  const level0 = routeChapters(c, 'beginner');
  assert.deepEqual(
    level0.slice(0, 4).map(ch => ch.id),
    BEGINNER_CHAPTERS.map(ch => ch.id),
  );
  assert.equal(level0[4].id, routeChapters(c, 'guided')[0].id);
});
test('Niveau 0 is no longer pushed once Niveau 1 has started, and old saves still open', () => {
  const c = controller(),
    first = c.catalog.guided[0].chapterIds.map(id => c.catalog.byChapter.get(id))[0];
  c.data.attempts = [
    { activity: first.activityIds[0], at: Date.now(), finished: false, events: [] },
  ];
  assert.equal(basicsOffered(c), false);
  const old = controller();
  old.data.navigation = { branch: 'beginner', route: 'beginner', chapter: null };
  assert.match(betaHome(old), /Niveau 0 : Grand débutant/);
  assert.equal(old.data.navigation.branch, 'guided');
});
