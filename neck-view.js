/** One visual source for interactive necks, lessons, landing and correction diagrams. */
import {
  neckGeometry,
  scrollingNeckGeometry,
  NECK_STYLE,
  pitchLabel,
  neckHitBox,
  neckHitSpan,
  fretDistance,
  noteName,
} from './core.js';
export function neckBase(
  profile,
  {
    g = neckGeometry(profile.tuning.length, 4),
    id = 'neck',
    axes = true,
    activeString = null,
  } = {},
) {
  const u = g.visualScale || 1,
    boardTop = 2 * u,
    boardBottom = g.height - 10 * u;
  const radius = Math.min(g.endRadius || NECK_STYLE.endCap, g.width - g.frets[g.lastFret]),
    endClip = g.terminal
      ? `<clipPath id="${id}-end"><path d="M0 ${boardTop}H${g.width - radius}Q${g.width} ${boardTop} ${g.width} ${boardTop + radius}V${boardBottom - radius}Q${g.width} ${boardBottom} ${g.width - radius} ${boardBottom}H0Z"/></clipPath>`
      : '';
  const strings = g.visibleStrings || profile.tuning.map((_, s) => s),
    frets = g.visibleFrets || g.centers.map((_, f) => f),
    bars = frets.filter(f => f > 0).map(f => [f, g.frets[f]]);
  if (g.startFret) bars.unshift([g.startFret - 1, g.frets[g.startFret - 1]]);
  else bars.unshift([0, g.nut]);
  const leftFade = g.startFret
    ? `<linearGradient id="${id}-left-fade" gradientUnits="userSpaceOnUse" x1="${g.boardStart ?? g.nut}" x2="${g.nut}"><stop stop-color="black"/><stop offset="100%" stop-color="white"/></linearGradient><mask id="${id}-left-mask"><rect width="${g.width}" height="${g.height}" fill="url(#${id}-left-fade)"/></mask>`
    : '';
  return `<defs>${leftFade}<linearGradient id="${id}-finish" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="var(--neck-highlight,.16)"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#241809" stop-opacity="var(--neck-shadow,.12)"/></linearGradient><pattern id="${id}-grain" width="96" height="28" patternUnits="userSpaceOnUse"><g fill="none" stroke="var(--neck-nut)" stroke-width=".2"><path d="M-8 5C16 2 37 8 62 5S95 2 105 5M-8 15C22 11 38 18 64 15S92 12 105 14M-8 25C19 27 44 21 69 24S98 26 105 23"/><path d="M-3 7Q21 4 47 7T99 7M-3 17Q21 15 47 18T99 17" stroke-width=".16"/></g></pattern><linearGradient id="${id}-fade"><stop offset="${(g.fadeStart / g.width) * 100}%" stop-color="white"/><stop offset="100%" stop-color="black"/></linearGradient><mask id="${id}-mask"><rect width="${g.width}" height="${g.height}" fill="url(#${id}-fade)"/></mask>${endClip}</defs><g ${g.startFret ? `mask="url(#${id}-left-mask)"` : ''}><g class="neck-drawing" ${g.terminal ? `clip-path="url(#${id}-end)"` : `mask="url(#${id}-mask)"`}><rect class="neck-board" x="${g.boardStart ?? g.nut}" y="${boardTop}" width="${g.width - (g.boardStart ?? g.nut)}" height="${boardBottom - boardTop}"/><rect class="neck-finish" x="${g.boardStart ?? g.nut}" y="${boardTop}" width="${g.width - (g.boardStart ?? g.nut)}" height="${boardBottom - boardTop}" fill="url(#${id}-finish)"/><rect class="neck-grain" x="${g.boardStart ?? g.nut}" y="${boardTop}" width="${g.width - (g.boardStart ?? g.nut)}" height="${boardBottom - boardTop}" fill="url(#${id}-grain)"/>${g.inlays.map(p => `<circle class="fret-inlay neck-inlay" data-inlay-fret="${p.fret}" cx="${p.x}" cy="${p.y}" r="${NECK_STYLE.inlayRadius * u}" aria-hidden="true"/>`).join('')}${bars.map(([f, x]) => `<path class="neck-fret ${f === 0 && !g.startFret ? 'neck-nut' : ''}" d="M${x} ${boardTop}v${boardBottom - boardTop}" stroke-width="${(f === 0 && !g.startFret ? NECK_STYLE.nutWidth : NECK_STYLE.fretWidth) * u}"/>`).join('')}${strings.map(s => `<path class="neck-string${s === activeString ? ' is-requested-string' : ''}" d="M${g.boardStart ?? g.nut} ${g.ys[s]}H${g.width}" stroke-width="${(0.5 + (profile.tuning.length - 1 - s) * 0.18) * u}"/>`).join('')}</g></g>${axes ? strings.map(s => `<text class="neck-axis pilot-axis-string ${s === activeString ? 'is-requested-string' : ''}" x="3" y="${g.ys[s]}" dominant-baseline="middle">${profile.tuning.length - s}</text>`).join('') + frets.map(f => `<text class="neck-axis pilot-axis-fret" x="${g.centers[f]}" y="${g.height - 2 * u}" text-anchor="middle">${f}</text>`).join('') : ''}`;
}
export function miniatureNeck(
  profile,
  {
    id = 'mini',
    points = [],
    interactive = false,
    label = 'Manche',
    lastFret = 4,
    startFret = 0,
    strings = null,
    activeString = null,
    showNames = false,
    notation = 'international',
    lesson = false,
    scrollable = false,
    scrollFrame = true,
    height = 240,
    minFretWidth = 40,
    realistic = false,
    availableWidth = 0,
    scale = 0,
    floorWidth = 0,
    openWidth = 18,
    names = [],
    overlay = null,
  } = {},
) {
  const compact = lesson && scrollFrame && lastFret - startFret >= 8,
    fit = compact && lastFret <= 12;
  if (compact) {
    realistic = true;
    height = fit
      ? 240
      : Math.ceil(
          (44 * neckGeometry(profile.tuning.length, 4, 648, { gameplay: true }).height) /
            Math.min(
              ...profile.tuning.map(
                (_, i) =>
                  neckHitBox(neckGeometry(profile.tuning.length, 4, 648, { gameplay: true }), i)
                    .height,
              ),
            ),
        );
    minFretWidth = 44;
  }
  scrollable = compact ? !fit : scrollable || (lesson && lastFret - startFret >= 8);
  if (lesson && scrollable && !compact) {
    realistic = true;
    minFretWidth = 44;
  }
  const physicalScale = scale
    ? scale
    : compact
      ? fit
        ? Math.max(180, (availableWidth || 640) - 38) /
          (fretDistance(lastFret, 1) +
            (fretDistance(lastFret + 1, 1) - fretDistance(lastFret, 1)) * 0.5)
        : 44 / (fretDistance(lastFret, 1) - fretDistance(lastFret - 1, 1))
      : lesson && scrollable
        ? 44 / (fretDistance(lastFret, 1) - fretDistance(lastFret - 1, 1))
        : 1200;
  const g =
    scrollable || fit
      ? scrollingNeckGeometry(profile.tuning.length, lastFret, {
          startFret,
          height,
          minFretWidth,
          realistic,
          physicalScale,
          floorWidth,
          openWidth,
        })
      : neckGeometry(profile.tuning.length, lastFret, 648, {
          lesson,
          startFret,
          stringIndices: strings,
        });
  const config = fit
    ? encodeURIComponent(
        JSON.stringify({
          id,
          points,
          interactive,
          label,
          lastFret,
          startFret,
          strings,
          activeString,
          showNames,
          notation,
          lesson,
          scrollFrame,
        }),
      )
    : '';
  const pointRadius =
    scrollable || fit
      ? Math.max(NOTE_DOT.minPx, NOTE_DOT.units * (g.visualScale || 1))
      : NOTE_DOT.units;
  const validPoints = points.filter(
    p => g.visibleFrets.includes(p.fret) && g.visibleStrings.includes(p.string),
  );
  const markup = `<svg data-neck-fit="${fit}" data-neck-config="${config}" data-neck-physical="${physicalScale}" data-neck-model="${scrollable || fit}" data-neck-realistic="${realistic}" data-neck-height="${height}" data-neck-min-width="${minFretWidth}" data-neck-floor="${floorWidth}" data-neck-open="${openWidth}" data-neck-scroll="${scrollable}" data-neck-start="${startFret}" data-neck-available="${availableWidth}" data-neck-end="${lastFret}" data-neck-strings="${g.visibleStrings.join(',')}" data-lesson-layout="${lesson}" style="${fit ? `width:100%;height:${g.height}px` : scrollable ? `width:${g.width}px;height:${g.height}px` : ''}" class="shared-neck ${interactive ? 'lesson-neck' : ''}" viewBox="0 0 ${g.width} ${g.height}" role="${interactive ? 'group' : 'img'}" aria-label="${label}">${neckBase(profile, { g, id, activeString })}${names
    .filter(p => g.visibleFrets.includes(p.fret) && g.visibleStrings.includes(p.string))
    .map(p => {
      const [a, b] = p.fret === 0 ? [g.openStart ?? 0, g.nut] : g.bounds(p.fret),
        text = noteName(p.midi, notation),
        w = text.length * 7.2 + 10;
      return `<g class="neck-cell-name" transform="translate(${(a + b) / 2} ${g.ys[p.string]})"><rect x="${-w / 2}" y="-9" width="${w}" height="18" rx="9"/><text text-anchor="middle" dominant-baseline="central">${text}</text></g>`;
    })
    .join(
      '',
    )}${validPoints.map(p => `<circle class="neck-point${p.className ? ' ' + p.className : ''}" ${p.key ? `data-view-key="${p.key}"` : ''} cx="${g.centers[p.fret]}" cy="${g.ys[p.string]}" r="${pointRadius}" fill="${p.color || 'var(--note-correct)'}"/>${showNames ? noteTagSVG(p, g, notation) : ''}`).join('')}${overlay ? overlay(g, pointRadius) : ''}${
    interactive
      ? g.visibleStrings
          .flatMap(string =>
            g.visibleFrets.map(fret => {
              const [left, right] = neckHitSpan(g, fret),
                box = neckHitBox(g, string);
              return `<g role="button" tabindex="0" data-lesson-string="${string}" data-lesson-fret="${fret}" aria-label="Corde ${profile.tuning.length - string}, ${fret ? 'case ' + fret : 'à vide'}"><rect x="${left}" y="${box.y}" width="${right - left}" height="${box.height}" fill="transparent"/></g>`;
            }),
          )
          .join('')
      : ''
  }</svg>`;
  return scrollable && lesson && scrollFrame
    ? `<div class="lesson-neck-frame"><div class="lesson-neck-scroll" role="region" aria-label="Manche défilable horizontalement">${markup}</div></div>`
    : markup;
}
/**
 * Pastille de note et encart de son nom : mesures uniques, pour les jeux comme pour les animations
 * (anatomy-engine.js). Ne pas les recopier ailleurs : les importer.
 * Pastille : 3,8 unités d'un manche dont les cordes sont espacées de 12,84 (soit 0,296 × l'écart
 * entre deux cordes), jamais moins de 8 px à l'écran. Sans texte et sans liseré.
 */
export const NOTE_DOT = { units: 3.8, minPx: 8, ratio: 0.296 };
/**
 * Rayon à l'écran (px) d'une pastille posée sur un manche dont les cordes sont espacées de gapPx.
 * C'est la pastille des jeux dès 16 px d'écart ; sur un manche plus serré (dessin réaliste d'une
 * animation), elle ne dépasse jamais l'écart entre deux cordes.
 */
export const noteDotRadius = gapPx =>
  Math.max(NOTE_DOT.ratio * gapPx, Math.min(NOTE_DOT.minPx, 0.5 * gapPx));
/**
 * Encart du nom, à côté de la pastille (px d'écran) : corps de 14 px, réduit si les cordes sont
 * serrées (0,72 × l'écart, 11 px au moins) ; largeur selon le nombre de caractères ; à `gap` px du
 * bord de la pastille. Fond --surface à 96 %, texte 650 en --neck-ink (refinement.css).
 */
export function noteTagBox(chars, gapPx) {
  const font = Math.max(11, Math.min(14, gapPx * 0.72));
  return { font, w: (chars * 0.6 + 0.6) * font, h: font * 1.2, gap: 6, rx: font * 0.3 };
}
export function noteTagSVG(p, g, notation = 'international', color = 'var(--neck-ink)') {
  const text = pitchLabel(p.midi, notation),
    left = g.centers[p.fret] - 12,
    x = left - 7 < 1 ? g.centers[p.fret] + 12 : left;
  return `<g class="note-tag" data-view-key="label-${p.string}-${p.fret}" data-length="${text.length}" data-string="${p.string}" data-fret="${p.fret}" transform="translate(${x} ${g.ys[p.string]})"><rect x="-7" y="-3" width="14" height="6" rx="2" fill="var(--surface)" fill-opacity=".96"/><text text-anchor="middle" dominant-baseline="central" font-size="4" font-weight="650" fill="${color}">${text}</text></g>`;
}
export function layoutNoteTags(svg, g) {
  if (!svg) return;
  const rect = svg.getBoundingClientRect(),
    scale = Math.min(rect.width / g.width, rect.height / g.height);
  if (!scale) return;
  svg.querySelectorAll('.note-tag').forEach(tag => {
    const chars = Number(tag.dataset.length),
      fret = Number(tag.dataset.fret),
      row = g.visibleStrings?.length === 1 ? 28 : Math.abs(g.ys[0] - g.ys[1]),
      m = noteTagBox(chars, row * scale),
      f = m.font / scale,
      w = m.w / scale,
      offset = Math.max(NOTE_DOT.units, NOTE_DOT.minPx / scale) + m.gap / scale + w / 2,
      left = g.centers[fret] - offset,
      x =
        left - w / 2 < (svg.dataset.lessonLayout === 'true' ? 10 : 1 / scale)
          ? g.centers[fret] + offset
          : left;
    tag.setAttribute('transform', `translate(${x} ${g.ys[Number(tag.dataset.string)]})`);
    tag.querySelector('text').style.fontSize = `${f}px`;
    const box = tag.querySelector('rect');
    box.setAttribute('width', w);
    box.setAttribute('x', -w / 2);
    box.setAttribute('height', f * 1.2);
    box.setAttribute('y', -f * 0.6);
  });
}
export function layoutMiniature(svg, profile) {
  if (svg.dataset.neckFit === 'true') {
    const w = svg.parentElement.clientWidth;
    if (w > 0 && Math.abs(w - Number(svg.dataset.neckAvailable)) > 2) {
      const box = document.createElement('div');
      box.innerHTML = miniatureNeck(profile, {
        ...JSON.parse(decodeURIComponent(svg.dataset.neckConfig)),
        availableWidth: w,
      });
      const next = box.querySelector('svg');
      const focused = svg.contains(document.activeElement)
          ? document.activeElement.closest('[data-lesson-string]')
          : null,
        key = focused ? [focused.dataset.lessonString, focused.dataset.lessonFret] : null;
      for (const a of next.attributes) svg.setAttribute(a.name, a.value);
      svg.innerHTML = next.innerHTML;
      if (key)
        svg
          .querySelector(`[data-lesson-string="${key[0]}"][data-lesson-fret="${key[1]}"]`)
          ?.focus({ preventScroll: true });
      return layoutMiniature(svg, profile);
    }
  }
  const strings = svg.dataset.neckStrings?.split(',').map(Number),
    g =
      svg.dataset.neckModel === 'true' || svg.dataset.neckScroll === 'true'
        ? scrollingNeckGeometry(profile.tuning.length, Number(svg.dataset.neckEnd), {
            startFret: Number(svg.dataset.neckStart) || 0,
            realistic: svg.dataset.neckRealistic === 'true',
            physicalScale: Number(svg.dataset.neckPhysical) || 1200,
            height: Number(svg.dataset.neckHeight) || 240,
            minFretWidth: Number(svg.dataset.neckMinWidth) || 40,
            floorWidth: Number(svg.dataset.neckFloor) || 0,
            openWidth: Number(svg.dataset.neckOpen) || 18,
            availableWidth:
              svg.dataset.lessonLayout === 'true' ? Number(svg.dataset.neckAvailable) || 0 : 0,
          })
        : neckGeometry(profile.tuning.length, Number(svg.dataset.neckEnd) || 4, 648, {
            lesson: svg.dataset.lessonLayout === 'true',
            startFret: Number(svg.dataset.neckStart) || 0,
            stringIndices: strings,
          });
  svg.querySelectorAll('.neck-axis').forEach(t => {
    const b = svg.getBoundingClientRect(),
      scale = Math.min(b.width / g.width, b.height / g.height);
    if (scale)
      t.style.fontSize = `${Math.min(14 / scale, g.visibleStrings.length === 1 ? 15 : 10)}px`;
  });
  layoutNoteTags(svg, g);
}

/** One tab stop per instrument; arrows follow physical string and fret numbers. */
export function bindNeckKeyboard(root) {
  const selector = '[data-pilot-string],[data-lesson-string],[data-course-string]';
  const coordinates = e => [
    Number(e.dataset.pilotString ?? e.dataset.lessonString ?? e.dataset.courseString),
    Number(e.dataset.pilotFret ?? e.dataset.lessonFret ?? e.dataset.courseFret),
  ];
  const normalize = () =>
    root.querySelectorAll('svg').forEach(svg => {
      const cells = [...svg.querySelectorAll(selector)].filter(
        e => e.getAttribute('aria-disabled') !== 'true',
      );
      const current = cells.includes(document.activeElement)
        ? document.activeElement
        : cells.find(e => e.dataset.keyboardCurrent === 'true') || cells[0];
      for (const cell of cells) {
        const value = cell === current ? '0' : '-1';
        if (cell.getAttribute('tabindex') !== value) cell.setAttribute('tabindex', value);
      }
    });
  root.addEventListener('focusin', e => {
    if (!e.target.matches(selector)) return;
    const svg = e.target.closest('svg');
    svg.querySelectorAll(selector).forEach(cell => {
      cell.dataset.keyboardCurrent = String(cell === e.target);
      cell.setAttribute('tabindex', cell === e.target ? '0' : '-1');
    });
  });
  root.addEventListener('keydown', e => {
    if (
      !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key) ||
      !e.target.matches(selector)
    )
      return;
    const cells = [...e.target.closest('svg').querySelectorAll(selector)].filter(
        c => c.getAttribute('aria-disabled') !== 'true',
      ),
      [s, f] = coordinates(e.target);
    let target;
    if (e.key === 'Home' || e.key === 'End') {
      const row = cells
        .filter(c => coordinates(c)[0] === s)
        .sort((a, b) => coordinates(a)[1] - coordinates(b)[1]);
      target = e.key === 'Home' ? row[0] : row.at(-1);
    } else {
      const ds = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0,
        df = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      target = cells.find(c => {
        const [a, b] = coordinates(c);
        return a === s + ds && b === f + df;
      });
    }
    e.preventDefault();
    target?.focus({ preventScroll: true });
    if (target?.closest('.is-scroll-neck,.course-neck-scroll,.lesson-neck-scroll,.explorer-neck'))
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  new MutationObserver(normalize).observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['tabindex', 'aria-disabled'],
  });
  normalize();
}

/** Full-length neck: native touch scrolling, mouse grab, and taps only after release. */
export function bindScrollableNeck(
  root,
  {
    canTap = () => true,
    onTap,
    viewportSelector = '#pilot-neck',
    viewportGuard = '.is-scroll-neck',
    hitSelector = '[data-pilot-string]',
    coordinates = hit => [Number(hit.dataset.pilotString), Number(hit.dataset.pilotFret)],
  } = {},
) {
  let gesture = null;
  const finish = e => {
    const g = gesture;
    if (!g || g.id !== e.pointerId) return;
    gesture = null;
    g.viewport.classList.remove('is-grabbing');
    if (g.viewport.hasPointerCapture(e.pointerId)) g.viewport.releasePointerCapture(e.pointerId);
    if (e.type === 'pointerup' && !g.dragged && canTap() && g.hit?.isConnected)
      onTap(...coordinates(g.hit));
  };
  root.addEventListener('pointerdown', e => {
    const viewport = e.target.closest(viewportSelector);
    if (e.button !== 0 || e.isPrimary === false || !viewport?.closest(viewportGuard)) return;
    gesture = {
      id: e.pointerId,
      viewport,
      hit: e.target.closest(hitSelector),
      x: e.clientX,
      y: e.clientY,
      left: viewport.scrollLeft,
      dragged: false,
      mouse: e.pointerType === 'mouse',
    };
  });
  root.addEventListener(
    'pointermove',
    e => {
      const g = gesture;
      if (!g || g.id !== e.pointerId) return;
      const dx = e.clientX - g.x,
        dy = e.clientY - g.y;
      if (Math.hypot(dx, dy) > 7) g.dragged = true;
      if (g.mouse && g.dragged && Math.abs(dx) > Math.abs(dy)) {
        e.preventDefault();
        g.viewport.setPointerCapture(e.pointerId);
        g.viewport.classList.add('is-grabbing');
        g.viewport.scrollLeft = g.left - dx;
      }
    },
    { passive: false },
  );
  root.addEventListener(
    'scroll',
    e => {
      if (e.target.matches?.(viewportSelector)) {
        e.target.dataset.scrollEnd =
          e.target.scrollLeft + e.target.clientWidth >= e.target.scrollWidth - 2 ? 'true' : 'false';
        e.target.dataset.scrollStart = e.target.scrollLeft <= 2 ? 'true' : 'false';
      }
    },
    true,
  );
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  window.addEventListener('blur', () => {
    if (gesture) {
      gesture.viewport.classList.remove('is-grabbing');
      gesture = null;
    }
  });
}
