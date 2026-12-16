import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeProfile,
  neckGeometry,
  scrollingNeckGeometry,
  neckHitSpan,
  OPEN_HIT_BLEED,
} from '../core.js';
import { miniatureNeck } from '../neck-view.js';

const geometries = {
  lesson: neckGeometry(6, 4, 648, { lesson: true }),
  gameplay: neckGeometry(6, 4, 648, { gameplay: true }),
  single: neckGeometry(6, 12, 648, { gameplay: true, stringIndices: [2], availableWidth: 360 }),
  scrolling: scrollingNeckGeometry(6, 24, {
    minFretWidth: 44,
    realistic: true,
    physicalScale: 900,
  }),
};

for (const [name, g] of Object.entries(geometries))
  test(`Open strings take the first quarter of fret 1 (${name})`, () => {
    const [a, b] = g.bounds(1),
      bleed = (b - a) * OPEN_HIT_BLEED,
      open = neckHitSpan(g, 0),
      first = neckHitSpan(g, 1);
    assert.equal(OPEN_HIT_BLEED, 0.25);
    assert.equal(open[0], 0);
    assert.ok(Math.abs(open[1] - (g.nut + bleed)) < 1e-9);
    assert.ok(Math.abs(first[0] - open[1]) < 1e-9, 'no gap and no overlap');
    assert.equal(first[1], b);
    assert.deepEqual(neckHitSpan(g, 2), g.bounds(2), 'fret 2 untouched');
  });

test('A neck starting after the nut keeps its fret 1 bounds', () => {
  const g = neckGeometry(6, 8, 648, { gameplay: true, startFret: 1 });
  assert.deepEqual(neckHitSpan(g, 1), g.bounds(1));
});

test('Interactive lesson necks draw the wider open-string target', () => {
  const g = geometries.lesson,
    svg = miniatureNeck(makeProfile('guitar6'), { interactive: true, lesson: true }),
    width = fret =>
      Number(
        svg.match(
          new RegExp(
            `data-lesson-string="0" data-lesson-fret="${fret}"[^>]*><rect x="[\\d.]+" y="[\\d.]+" width="([\\d.]+)"`,
          ),
        )[1],
      ),
    [a, b] = g.bounds(1);
  assert.ok(Math.abs(width(0) - (g.nut + (b - a) / 4)) < 1e-6);
  assert.ok(Math.abs(width(1) - ((b - a) * 3) / 4) < 1e-6);
});
