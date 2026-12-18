// Aucun mot orphelin (charte, 18 déc. 2026) : la règle de typography.js, sur un DOM minimal.
// Le rendu réel (lignes mesurées à 320, 390 et 844 px) est vérifié par tools/qa/orphans.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { punctuate, tieLast, tieTree } from '../typography.js';

class Node {
  get nextSibling() {
    const s = this.parent?.children;
    return s ? (s[s.indexOf(this) + 1] ?? null) : null;
  }
  get previousSibling() {
    const s = this.parent?.children;
    return s ? (s[s.indexOf(this) - 1] ?? null) : null;
  }
}
class Text extends Node {
  nodeType = 3;
  constructor(v) {
    super();
    this.nodeValue = v;
  }
  get textContent() {
    return this.nodeValue;
  }
}
class El extends Node {
  nodeType = 1;
  namespaceURI = 'http://www.w3.org/1999/xhtml';
  isContentEditable = false;
  constructor(tag, kids) {
    super();
    this.tagName = tag;
    this.children = kids.map(k => (typeof k === 'string' ? new Text(k) : k));
    for (const k of this.children) k.parent = this;
  }
  hasAttribute() {
    return false;
  }
  get firstChild() {
    return this.children[0] ?? null;
  }
  get lastChild() {
    return this.children.at(-1) ?? null;
  }
  get textContent() {
    return this.children.map(c => c.textContent).join('');
  }
}
const h = (tag, ...kids) => new El(tag, kids);
const show = s => s.replaceAll('\u00a0', '~').replaceAll('\u202f', '^');
const tied = el => (tieTree(el), show(el.textContent));

test('ponctuation double : insécable avant « : », fine insécable avant ; ! ? »', () => {
  assert.equal(
    show(punctuate('On l’a vu : une corde ; bravo ! Prêt ? « oui »')),
    'On l’a vu~: une corde^; bravo^! Prêt^? «~oui^»',
  );
  assert.equal(punctuate('http://a.b 10:30'), 'http://a.b 10:30');
});

test('le dernier mot est lié au précédent', () => {
  assert.equal(tied(h('p', 'Touchez la corde la plus grave.')), 'Touchez la corde la plus~grave.');
});

test('par-dessus une balise : cas de la capture de Clément', () => {
  const p = h(
    'p',
    'On l’a vu : une corde jouée sans appuyer fait sonner une ',
    h('strong', 'note à vide'),
    '.',
  );
  assert.equal(tied(p), 'On l’a vu~: une corde jouée sans appuyer fait sonner une~note à~vide.');
});

test('un mot seul dans une balise se lie au mot précédent', () => {
  assert.equal(tied(h('p', 'Jouez la ', h('b', 'corde'), ' !')), 'Jouez la~corde^!');
});

test('la ponctuation finale ne compte pas comme un mot', () => {
  assert.equal(
    tied(h('p', 'Bravo, vous avez trouvé la note !')),
    'Bravo, vous avez trouvé la~note^!',
  );
});

test('signes isolés : accordage « E · A · D », bémol, pourcentage', () => {
  assert.equal(tied(h('small', 'E · A · D · G · B · E')), 'E · A · D · G · B~·~E');
  assert.equal(tied(h('p', 'Deux cordes, sans ♯ ni ♭.')), 'Deux cordes, sans ♯ ni~♭.');
  assert.equal(tied(h('span', 'Simuler un parcours à 100 %')), 'Simuler un parcours à~100^%');
});

test('deux mots restent sécables (pas de débordement), idempotent', () => {
  assert.equal(tied(h('BUTTON', 'Studio nuit')), 'Studio nuit');
  const p = h('p', 'Trois mots ici');
  tieTree(p);
  assert.equal(tieLast(p), false);
  assert.equal(show(p.textContent), 'Trois mots~ici');
});

test('pas de liaison par-dessus un bloc, un saut de ligne ou une commande', () => {
  assert.equal(
    tied(h('div', 'Une phrase assez longue ', h('BUTTON', 'OK'))),
    'Une phrase assez~longue OK',
  );
  assert.equal(tied(h('p', 'Ligne un ici', h('BR'), 'Fin')), 'Ligne un~iciFin');
});

test('une espace seule entre deux balises reste sécable', () => {
  assert.equal(
    tied(h('p', h('b', 'Corde grave'), ' ', h('i', 'la case trois'))),
    'Corde grave la case~trois',
  );
});

test('svg, code et zones de saisie sont laissés tels quels', () => {
  const svg = h('text', 'Corde un deux trois');
  svg.namespaceURI = 'http://www.w3.org/2000/svg';
  assert.equal(tied(h('div', svg)), 'Corde un deux trois');
  assert.equal(tied(h('CODE', 'a b c : d')), 'a b c : d');
});

test('la règle est branchée sur toute l’appli et au rendu', () => {
  assert.match(
    readFileSync(new URL('../app.js', import.meta.url), 'utf8'),
    /installTypography\(document\.body\)/,
  );
  assert.match(
    readFileSync(new URL('../dom-view.js', import.meta.url), 'utf8'),
    /untied\(a\.nodeValue\)/,
  );
});
