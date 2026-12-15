import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeProfile, scrollingNeckGeometry, fretDistance } from '../core.js';
import { miniatureNeck } from '../neck-view.js';
import { positionsOf, explorerScale } from '../explorer.js';

const guitar = makeProfile('guitar6');

test('Explorer : « Où est Do ? » trouve les 12 positions de 0 à 24, de la plus grave à la plus aiguë', () => {
  const found = positionsOf(guitar.tuning, 0);
  assert.equal(found.length, 12);
  assert.ok(found.every(p => p.midi % 12 === 0 && p.fret >= 0 && p.fret <= 24));
  assert.deepEqual(
    found.map(p => p.midi),
    [...found.map(p => p.midi)].sort((a, b) => a - b),
  );
  for (let pc = 0; pc < 12; pc++) assert.ok(positionsOf(guitar.tuning, pc).length >= 10);
});

test('Explorer : échelle réaliste, cases 0 à 5 sur téléphone et 0 à 10 au moins sur ordinateur', () => {
  const visible = width => {
    const s = explorerScale(width);
    let f = 0;
    while (38 + fretDistance(f + 1, s) <= width) f++;
    return f;
  };
  assert.equal(visible(354), 5);
  assert.ok(visible(1000) >= 10);
});

test('Explorer : aucune case plus étroite que 44 px jusqu’à la case 24', () => {
  const g = scrollingNeckGeometry(6, 24, {
    realistic: true,
    physicalScale: explorerScale(354),
    floorWidth: 44,
    height: 200,
  });
  for (let f = 1; f <= 24; f++) assert.ok(g.frets[f] - g.frets[f - 1] >= 44 - 1e-9, `case ${f}`);
});

test('Explorer : le mode Noms écrit chaque case dans une pilule', () => {
  const names = guitar.tuning.flatMap((open, string) =>
    Array.from({ length: 25 }, (_, fret) => ({ string, fret, midi: open + fret })),
  );
  const svg = miniatureNeck(guitar, {
    interactive: true,
    scrollable: true,
    realistic: true,
    scale: explorerScale(354),
    floorWidth: 44,
    openWidth: 46,
    lastFret: 24,
    names,
    notation: { system: 'latin', accidentals: 'sharp' },
  });
  assert.equal((svg.match(/class="neck-cell-name"/g) || []).length, 150);
  assert.equal(
    (svg.match(/<rect x="-[\d.]+" y="-9" width="[\d.]+" height="18" rx="9"\/>/g) || []).length,
    150,
  );
  assert.match(svg, />Do♯</);
});

test('Explorer : onglet voisin d’Arcade, restauré par le retour du navigateur, couleurs d’octave dans les 4 apparences', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.equal(
    (
      app.match(/\['arcade', 'Arcade', 'invader'\],\n\s+\['explorer', 'Explorer', 'compass'\]/g) ||
      []
    ).length,
    2,
  );
  assert.match(app, /'arcade', 'explorer'\]\.includes\(\s*s\.screen/);
  const tokens = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
  for (const theme of ['dark', 'accessible', 'paper'])
    assert.match(
      tokens,
      new RegExp(`:root\\[data-theme='${theme}'\\] \\{\\n  --explorer-octave-1`),
    );
  const pilot = readFileSync(new URL('../pilot-ui.js', import.meta.url), 'utf8');
  assert.doesNotMatch(pilot, /data-action="explorer"/);
});
