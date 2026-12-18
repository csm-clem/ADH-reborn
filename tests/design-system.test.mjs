import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { positionProgress } from '../progress.js';
import { makeProfile } from '../core.js';
import { pilotPlan, practiceActivities, questionsFor } from '../pilot.js';
import { PilotController } from '../pilot-ui.js';
test('Page styles cannot repaint shared actions, even inside media queries', async () => {
  const root = new URL('../', import.meta.url),
    files = (await readdir(root)).filter(
      f => f.endsWith('.css') && !['tokens.css', 'components.css', 'ui.css'].includes(f),
    );
  const shared =
    /\.(?:button|icon-button|text-button|quiet-button|primary|secondary|result-details-button|result-share|profile-audio|sound-toggle)(?![\w-])/;
  const forbidden =
    /^(?:background(?:-color|-image)?|border(?:-radius|-color|-width|-style)?|color|box-shadow|font(?:-family|-weight|-size)?|line-height|opacity|cursor|transform|transition|outline(?:-offset)?)$/;
  for (const file of files) {
    const css = (await readFile(new URL(file, root), 'utf8')).replace(/\/\*[^]*?\*\//g, '');
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!shared.test(selectors) || /\s(?:svg|small|strong|span)(?:[\s.:>]|$)/.test(selectors))
        continue;
      for (const d of body.split(';')) {
        const p = d.split(':')[0].trim();
        assert.ok(!forbidden.test(p), `${file}: ${selectors.trim()} overrides ${p}`);
      }
    }
  }
  const entry = await readFile(new URL('ui.css', root), 'utf8');
  assert.match(entry, /@layer tokens, base, components, pages/);
});
test('Progress distinguishes unexplored notes and the average at the exact position', () => {
  const event = (correct, mode = 'name', retry = false) => ({
    target: { string: 0, fret: 0 },
    mode,
    correct,
    retry,
    ms: 800,
    aids: [],
  });
  assert.equal(positionProgress([], 0, 0).status, 'new');
  assert.equal(positionProgress([event(true), event(false)], 0, 0).status, 'review');
  assert.equal(positionProgress([event(false), event(true)], 0, 0).status, 'review');
  assert.equal(positionProgress([event(false), event(true, 'name', true)], 0, 0).status, 'review');
  assert.equal(positionProgress([event(true)], 5, 0).status, 'new');
});
test('Fast motif input accepts the next note before the 500ms feedback expires', () => {
  const profile = makeProfile('guitar6'),
    sounds = [],
    c = new PilotController({
      getState: () => ({ profile, notation: 'international', sound: true }),
      playNote: n => sounds.push(n),
      stopAudio: () => {},
      showPilot: () => {},
    }),
    m = practiceActivities(pilotPlan(profile)).find(m => m.id === 'opens-find');
  c.session = {
    id: 'rapid',
    activity: m.id,
    stage: 'motif',
    queue: questionsFor(m),
    index: 20,
    events: [],
    motifIndex: 0,
    motifErrors: 0,
  };
  c.data.seenInstructions = ['motif', 'melody-opens'];
  c.scheduleAdvance = () => {};
  const [a, b] = c.motif();
  c.neckTap(a.string, a.fret);
  assert.equal(c.session.motifIndex, 1);
  c.neckTap(b.string, b.fret);
  assert.equal(c.session.motifIndex, 2);
  assert.equal(c.effects.at(-1).correct, true);
  assert.deepEqual(sounds, [a.midi, b.midi]);
});
test('Button states follow the validated nomenclature (press ≠ hover, mouse-only hover)', async () => {
  const root = new URL('../', import.meta.url),
    css = (await readFile(new URL('components.css', root), 'utf8')).replace(/\/\*[^]*?\*\//g, '');
  // Outside a (hover: hover) and (pointer: fine) block, no shared action paints a hover.
  const outside = css.replace(
    /@media \(hover: hover\) and \(pointer: fine\) \{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g,
    '',
  );
  assert.doesNotMatch(outside, /\.(?:button|icon-button)[^{,]*:hover[^{]*\{/);
  assert.doesNotMatch(css, /@media \(hover: hover\) \{/);
  // A press sinks the button in; it is never a mere opacity change.
  assert.match(
    css,
    /\.icon-button:active:not\(:disabled\)[^{]*\{[^}]*transform: scale\(var\(--press-scale-round\)\)/,
  );
  assert.match(
    css,
    /\.button:active:not\(:disabled\)[^{]*\{[^}]*transform: scale\(var\(--press-scale-pill\)\)/,
  );
  assert.doesNotMatch(css, /\.(?:button|icon-button):active[^{]*\{[^}]*opacity/);
  const tokens = await readFile(new URL('tokens.css', root), 'utf8');
  assert.match(tokens, /--press-scale-round: 0\.92;/);
  assert.match(tokens, /--press-scale-pill: 0\.97;/);
  // ON is aria-pressed only, and ON disabled is the same grey as OFF disabled.
  for (const f of ['app.js', 'onboarding.js', 'components.css'])
    assert.doesNotMatch(await readFile(new URL(f, root), 'utf8'), /is-muted/);
  assert.match(css, /\.icon-button\[aria-pressed='true'\]:disabled/);
  // One ON look and one press per family: no local variants (e.g. a filled accent toggle).
  assert.doesNotMatch(css, /\.icon-button\.accent\[aria-pressed/);
  assert.doesNotMatch(css, /\.[\w-]+ \.button:active/);
  // Round icon buttons keep the charte's 1 px rest line (Clément, 18 Dec 2026) and turn ON orange
  // like the switch; no rule may hide that line again.
  assert.match(css, /\.icon-button \{[^}]*border-color: var\(--icon-line\)/);
  assert.match(css, /\.icon-button\[aria-pressed='true'\] \{[^}]*background: var\(--icon-on\)/);
  assert.doesNotMatch(css, /icon-button[^{]*\{[^}]*border-color: transparent/);
  // Pilules (charte, 18 déc. 2026) : secondaire ardoise, fond inchangé au survol et à l'appui.
  assert.match(css, /\.button\.secondary \{[^}]*background: var\(--pill-secondary\)/);
  assert.doesNotMatch(css, /\.button[^{]*:hover[^{]*\{[^}]*filter: brightness/);
  assert.doesNotMatch(css, /\.button[^{]*:active[^{]*\{[^}]*filter: brightness/);
  for (const t of [
    '--pill-secondary',
    '--pill-ring-primary',
    '--pill-ring-secondary',
    '--pill-tsh',
  ])
    assert.match(tokens, new RegExp(t + ':'));
  for (const t of ['--icon-fill', '--icon-line', '--icon-on', '--icon-on-ink'])
    assert.match(tokens, new RegExp(`${t}: `));
  // The reference board exists in the internal gallery.
  assert.match(
    await readFile(new URL('component-gallery.js', root), 'utf8'),
    /specimen === 'states'/,
  );
});
test('Switches: one shared component for durable settings, state in aria-checked', async () => {
  const root = new URL('../', import.meta.url),
    css = (await readFile(new URL('components.css', root), 'utf8')).replace(/\/\*[^]*?\*\//g, ''),
    app = await readFile(new URL('app.js', root), 'utf8');
  const { switchControl } = await import('../ui-actions.js');
  const html = switchControl({ id: 'x', action: 'mute-global', checked: true });
  assert.match(html, /role="switch"/);
  assert.match(html, /aria-checked="true"/);
  assert.doesNotMatch(html, /aria-pressed/);
  // Same grammar as the buttons: pill press, 1 px border, one grey when disabled; brand colours
  // (charte, 16 Dec 2026): ON = --switch-on, OFF = white ring with a slate thumb, hover 2 + 1 px.
  assert.match(
    css,
    /\.switch:active:not\(:disabled\)[^{]*\{[^}]*transform: scale\(var\(--press-scale-pill\)\)/,
  );
  assert.match(css, /\.switch \{[^}]*border: 1px solid var\(--switch-off-line\)/);
  assert.match(css, /\.switch\[aria-checked='true'\] \{[^}]*background: var\(--switch-on\)/);
  assert.match(css, /0 0 0 2px var\(--switch-gap\),\s*0 0 0 3px var\(--switch-state\)/);
  const tokens = await readFile(new URL('tokens.css', root), 'utf8');
  for (const theme of ['dark', 'accessible', 'paper'])
    assert.match(
      tokens,
      new RegExp(`:root\\[data-theme='${theme}'\\] \\{[^}]*--switch-off-thumb:`),
      theme,
    );
  assert.match(css, /\.switch\[aria-checked='true'\]:disabled/);
  const outside = css.replace(
    /@media \(hover: hover\) and \(pointer: fine\) \{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g,
    '',
  );
  assert.doesNotMatch(outside, /\.switch[^{,]*:hover/);
  // Only components.css paints a switch.
  for (const f of (await readdir(root)).filter(f => f.endsWith('.css') && f !== 'components.css'))
    assert.doesNotMatch(
      (await readFile(new URL(f, root), 'utf8')).replace(/\/\*[^]*?\*\//g, ''),
      /\.switch(?:-thumb)?(?![\w-])/,
      f,
    );
  // Settings: the global sound is a switch (ON = sound on) and its hint no longer repeats the state.
  assert.match(
    app,
    /switchRow\(\{\s*id: 'setting-sound',\s*action: 'mute-global',\s*checked: state\.sound,/,
  );
  assert.doesNotMatch(app, /'Activé' : 'Coupé'/);
  assert.doesNotMatch(app, /Son \$\{muted \? 'coupé' : 'activé'\}/);
  assert.match(
    await readFile(new URL('component-gallery.js', root), 'utf8'),
    /class="switch" role="switch"/,
  );
});

test('Typography: Jost only, text sizes in rem so one base sets the screen (charte, 15 Dec 2026)', async () => {
  const root = new URL('../', import.meta.url),
    files = (await readdir(root)).filter(f => f.endsWith('.css')),
    tokens = await readFile(new URL('tokens.css', root), 'utf8');
  assert.match(tokens, /--font-body: Jost,/);
  assert.match(
    tokens,
    /@media \(max-width: 700px\), \(max-height: 500px\) \{\s*:root \{\s*font-size: 17px;/,
  );
  // Collection cards keep their fixed layout, wheel labels are sized to their circles (sizes
  // computed in answer-wheel.js) and animation captions keep their validated 16/14 px.
  const exempt = ['tokens.css', 'achievements.css', 'achievement-skins.css', 'answer-wheel.css'];
  for (const file of files) {
    const css = (await readFile(new URL(file, root), 'utf8')).replace(/\/\*[^]*?\*\//g, '');
    assert.doesNotMatch(css, /Open Sans/, file);
    if (exempt.includes(file)) continue;
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      if (!selectors.includes('anatomy'))
        assert.doesNotMatch(body, /font-size:\s*[\d.]+px/, `${file}: ${selectors.trim()}`);
  }
});
test('Segmented choice: one radio group, one tab stop, state in aria-checked', async () => {
  const { segmentedControl } = await import('../ui-actions.js');
  const html = segmentedControl({
    action: 'set-accidentals',
    label: 'Notes altérées',
    value: 'flat',
    options: [
      ['sharp', '♯', 'Dièses'],
      ['flat', '♭', 'Bémols'],
    ],
  });
  assert.match(html, /role="radiogroup" aria-label="Notes altérées"/);
  assert.equal(html.match(/tabindex="0"/g).length, 1);
  assert.match(
    html,
    /aria-checked="true" tabindex="0" data-action="set-accidentals" data-value="flat"/,
  );
  assert.match(html, /aria-label="Dièses"/);
  // Contrôle segmenté : une pastille qui glisse, largeur du gras réservée, signes agrandis.
  assert.equal(html.match(/class="seg-thumb"/g).length, 1);
  assert.match(html, /class="seg-sym"[^>]*data-label="♭"/);
  const css = await readFile(new URL('../components.css', import.meta.url), 'utf8');
  assert.match(css, /\.seg \[role='radio'\]\[aria-checked='true'\]/);
  assert.match(css, /content: attr\(data-label\)/);
  const tokens = await readFile(new URL('../tokens.css', import.meta.url), 'utf8');
  for (const theme of [
    '',
    "[data-theme='dark']",
    "[data-theme='accessible']",
    "[data-theme='paper']",
  ])
    assert.match(
      tokens,
      new RegExp(`:root${theme.replace(/[[\]]/g, '\\$&')} \\{[^}]*--seg-`),
      theme || 'light',
    );
});

test('Every stylesheet enters the cascade through a declared layer of ui.css', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
    ui = readFileSync(new URL('../ui.css', import.meta.url), 'utf8'),
    linked = [...html.matchAll(/<link rel="stylesheet" href="\.\/([^"]+)"/g)].map(m => m[1]),
    layers = ui
      .match(/@layer ([^;]+);/)[1]
      .split(',')
      .map(s => s.trim());
  assert.deepEqual(linked, ['ui.css']);
  for (const [, file, layer] of ui.matchAll(/@import url\('\.\/([^']+)'\)(?: layer\(([^)]+)\))?/g))
    assert.ok(layers.includes(layer), `${file} : couche absente ou non déclarée`);
  assert.equal(layers.at(-1), 'overlays');
});
