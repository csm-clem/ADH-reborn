import { mkdir, writeFile } from 'node:fs/promises';
import { makeProfile, neckGeometry } from '../../core.js';
import { neckBase } from '../../neck-view.js';
const out = new URL('../../docs/v0.17/', import.meta.url);
await mkdir(out, { recursive: true });
export const palettes = [
  {
    id: 'honey',
    name: 'Érable miel',
    use: 'Bois lumineux, repères bleu ardoise : un choix quotidien chaleureux.',
    wood: '#F6D59C',
    string: '#5B482E',
    fret: '#80694A',
    nut: '#3D3023',
    inlay: '#95764B',
    neutral: '#3A4C68',
    correct: '#1B674E',
    wrong: '#A93439',
    tag: '#FFF9EB',
    ink: '#3D3023',
  },
  {
    id: 'amber',
    name: 'Ambre clair',
    use: 'Un bois plus présent, équilibré par des états profonds et désaturés.',
    wood: '#E6B875',
    string: '#594128',
    fret: '#765231',
    nut: '#39291E',
    inlay: '#8E6137',
    neutral: '#374A68',
    correct: '#205E45',
    wrong: '#942D3D',
    tag: '#FFF6E6',
    ink: '#39291E',
  },
  {
    id: 'mahogany',
    name: 'Acajou doux',
    use: 'Une identité électrique chaleureuse, avec des traits bruns et des états foncés.',
    wood: '#D79A75',
    string: '#51382E',
    fret: '#68462F',
    nut: '#35261F',
    inlay: '#78523C',
    neutral: '#303E5B',
    correct: '#174B3E',
    wrong: '#79232C',
    tag: '#FFF5ED',
    ink: '#35261F',
  },
  {
    id: 'sage',
    name: 'Sauge minérale',
    use: 'Un fond calme ; la structure se lit en gris vert et les notes se détachent.',
    wood: '#DCE5D7',
    string: '#4F635E',
    fret: '#65786D',
    nut: '#2D413C',
    inlay: '#7F9385',
    neutral: '#344765',
    correct: '#21634E',
    wrong: '#A13B4D',
    tag: '#F8FCF5',
    ink: '#2D413C',
  },
  {
    id: 'sand',
    name: 'Sable inclusif',
    use: 'Bleu / orange et symboles : les états ne dépendent pas du rouge / vert.',
    wood: '#EADFBF',
    string: '#48576A',
    fret: '#637587',
    nut: '#283648',
    inlay: '#849087',
    neutral: '#303C4B',
    correct: '#005A9C',
    wrong: '#9F4200',
    tag: '#FFFCF1',
    ink: '#233145',
  },
  {
    id: 'contrast',
    name: 'Contraste renforcé',
    use: 'Traits graphite, contours nets et symboles ; priorité au repérage.',
    wood: '#FFF3C4',
    string: '#17212D',
    fret: '#46515E',
    nut: '#111827',
    inlay: '#647080',
    neutral: '#1B2735',
    correct: '#004E8A',
    wrong: '#852600',
    tag: '#FFFFFF',
    ink: '#111827',
  },
];
const p = makeProfile('guitar6'),
  g = neckGeometry(6, 4, 648, { gameplay: true });
const swatches = v =>
  [
    ['Manche', v.wood],
    ['Cordes', v.string],
    ['Frettes', v.fret],
    ['Sillet', v.nut],
    ['Neutre', v.neutral],
    ['Juste', v.correct],
    ['Faux', v.wrong],
  ]
    .map(
      ([name, color]) =>
        `<span class="swatch"><i style="background:${color}"></i><span>${name}<b>${color}</b></span></span>`,
    )
    .join('');
function neck(v, id, { states = false, compact = false } = {}) {
  const points = states
    ? [
        { string: 4, fret: 1, color: v.neutral },
        { string: 2, fret: 2, color: v.correct, symbol: '✓' },
        { string: 0, fret: 3, color: v.wrong, symbol: '×' },
      ]
    : [{ string: 2, fret: 2, color: v.neutral }];
  return `<svg class="proposal-neck" viewBox="0 0 ${g.width} ${g.height}" style="--wood:${v.wood};--string:${v.string};--fret:${v.fret};--nut:${v.nut};--inlay:${v.inlay};--ink:${v.ink}" aria-label="Manche ${v.name}">${neckBase(p, { g, id })}${points.map(pt => `<circle cx="${g.centers[pt.fret]}" cy="${g.ys[pt.string]}" r="4.5" fill="${pt.color}" stroke="${v.tag}" stroke-width=".6"/>${pt.symbol ? `<text class="state-symbol" x="${g.centers[pt.fret]}" y="${g.ys[pt.string]}" dominant-baseline="central" text-anchor="middle" font-size="5" font-weight="700" fill="white">${pt.symbol}</text>` : ''}`).join('')}</svg>`;
}
const base = `*{box-sizing:border-box}body{margin:0;padding:48px;background:#F3F5F8;color:#253149;font-family:Arial,sans-serif}h1{font-size:36px;letter-spacing:-1px;margin:0 0 14px}h2{font-size:25px;letter-spacing:-.5px;margin:0 0 10px}p{line-height:1.5;margin:0}.intro{max-width:1000px;font-size:18px;color:#536079;margin-bottom:30px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:28px}.card{background:white;border:1px solid #DCE2EB;border-radius:22px;padding:28px;overflow:hidden}.description{font-size:16px;line-height:1.5;min-height:48px;color:#536079}.proposal-neck{width:100%;display:block;margin:22px 0}.neck-board{fill:var(--wood)}.neck-string{stroke:var(--string)}.neck-fret{stroke:var(--fret)}.neck-nut{stroke:var(--nut)}.neck-inlay{fill:var(--inlay);opacity:.6}.neck-axis{font:750 5px Arial;fill:var(--ink)}.swatches{display:grid;grid-template-columns:repeat(4,1fr);gap:14px 8px;margin:20px 0 8px}.swatch{display:flex;align-items:center;gap:7px;font-size:12px;color:#536079}.swatch i{display:block;flex:none;width:22px;height:22px;border-radius:6px;border:1px solid #0002}.swatch b{display:block;font-size:11px;margin-top:3px;letter-spacing:.3px}.legend{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0 0}.legend span{border-radius:8px;padding:6px 10px;font-size:13px;font-weight:650}.foot{margin:30px 0 0;color:#536079;font-size:15px;line-height:1.6}.tag{font-size:12px;letter-spacing:1px;text-transform:uppercase;font-weight:700;color:#6A7485;margin-bottom:10px}.contrast{font-size:12px;color:#536079;margin-top:14px}button{font-family:inherit}`;
const luminance = c => {
  const rgb = c
    .slice(1)
    .match(/../g)
    .map(x => parseInt(x, 16) / 255)
    .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
};
const ratio = (a, b) => {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const audits = palettes.map(v => ({
  id: v.id,
  ...Object.fromEntries(
    ['string', 'fret', 'nut', 'neutral', 'correct', 'wrong'].map(k => [
      k,
      Number(ratio(v[k], v.wood).toFixed(2)),
    ]),
  ),
  symbols: Math.min(ratio('#FFFFFF', v.correct), ratio('#FFFFFF', v.wrong)),
}));
const html = (title, css, body) =>
  `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${title}</title><style>${base}${css}</style><body>${body}</body></html>`;
await writeFile(
  new URL('manches.html', out),
  html(
    'Six manches harmonisés',
    '',
    `<h1>Six manches, six palettes complètes</h1><p class="intro">Le bois, les cordes, les frettes, le sillet et les trois états sont accordés ensemble.<br>Les symboles ✓ / × restent disponibles pour distinguer les états sans dépendre de la couleur.</p><div class="grid">${palettes.map((v, i) => `<section class="card"><p class="tag">Manche 0${i + 1}</p><h2>${v.name}</h2><p class="description">${v.use}</p>${neck(v, 'palette' + i, { states: true })}<div class="legend"><span style="background:${v.tag};color:${v.neutral}">● À nommer</span><span style="background:${v.tag};color:${v.correct}">✓ Réponse juste</span><span style="background:${v.tag};color:${v.wrong}">× Réponse fausse</span></div><div class="swatches">${swatches(v)}</div><p class="contrast">Contraste minimal pastille / manche : ${Math.min(audits[i].neutral, audits[i].correct, audits[i].wrong).toFixed(1)}:1</p></section>`).join('')}</div><p class="foot">Propositions pour de futurs préréglages personnalisables. Aucune modification du manche actuel.<br>Les noms de notes garderont une étiquette arrondie neutre, lisible sur le fond choisi. Les indications de réussite/erreur ne reposent pas uniquement sur la teinte.</p>`,
  ),
);
export const themes = [
  {
    id: 'atelier',
    name: 'Atelier',
    eyebrow: 'Le quotidien · lumière du jour',
    why: 'Une interface claire et familière, liée à la charte Le Compositeur. Le bois reste chaleureux ; un seul accent guide les actions.',
    specific: 'Usage : séances quotidiennes sur téléphone ou ordinateur.',
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    soft: '#F4F6FA',
    ink: '#34445F',
    muted: '#5B687F',
    line: '#D3DAE4',
    accent: '#B64024',
    onAccent: '#FFFFFF',
    neck: palettes[0],
  },
  {
    id: 'night',
    name: 'Studio nuit',
    eyebrow: 'Pratiquer le soir',
    why: 'Des surfaces ardoise limitent la grande plage blanche dans une pièce sombre. Le texte reste clair sans blanc éclatant.',
    specific: 'Usage : travail du soir, studio faiblement éclairé.',
    bg: '#171D27',
    surface: '#212A37',
    soft: '#293447',
    ink: '#EDF1F6',
    muted: '#BEC8D8',
    line: '#536076',
    accent: '#F6B38C',
    onAccent: '#34221B',
    neck: {
      ...palettes[1],
      wood: '#4B3B2B',
      string: '#DAC6A8',
      fret: '#A48C6E',
      nut: '#F1E1C9',
      inlay: '#BDA589',
      ink: '#E9D9BF',
      neutral: '#A9C8F8',
      correct: '#85DFC0',
      wrong: '#FFB4B9',
      tag: '#212A37',
    },
  },
  {
    id: 'stage',
    name: 'Scène',
    eyebrow: 'Repérer vite · à distance',
    why: 'Noir profond, contours affirmés et accent citron. Les repères essentiels dominent ; les détails décoratifs s’effacent.',
    specific: 'Usage : écran posé sur un pupitre, répétition ou faible lumière.',
    bg: '#080B0A',
    surface: '#111714',
    soft: '#1B241E',
    ink: '#F5F9EF',
    muted: '#C5CFBF',
    line: '#64745C',
    accent: '#D8F57B',
    onAccent: '#18220A',
    neck: {
      ...palettes[3],
      wood: '#283324',
      string: '#DAE5D2',
      fret: '#A0B28E',
      nut: '#E7F1DD',
      ink: '#E9F4DC',
      neutral: '#E0F495',
      correct: '#76DCDD',
      wrong: '#FFC184',
      tag: '#111714',
    },
  },
  {
    id: 'paper',
    name: 'Papier',
    eyebrow: 'Monochrome · concentration',
    why: 'Aucun code couleur obligatoire : contours, symboles et niveaux de gris structurent le jeu. Pas de dégradé ni d’ombre décorative.',
    specific:
      'Usage : préférence monochrome, distraction minimale ; piste pour écran à encre électronique à tester.',
    bg: '#FAFAFA',
    surface: '#FFFFFF',
    soft: '#EFEFEF',
    ink: '#222222',
    muted: '#555555',
    line: '#888888',
    accent: '#2B2B2B',
    onAccent: '#FFFFFF',
    neck: {
      ...palettes[5],
      wood: '#ECECEC',
      string: '#3C3C3C',
      fret: '#707070',
      nut: '#222222',
      inlay: '#777777',
      ink: '#272727',
      neutral: '#383838',
      correct: '#1E1E1E',
      wrong: '#535353',
      tag: '#FFFFFF',
    },
  },
  {
    id: 'inclusive',
    name: 'Repères inclusifs',
    eyebrow: 'Distinguer les états sans rouge / vert',
    why: 'Le bleu, l’orange et les symboles remplacent le duo rouge / vert. Les libellés et contours assurent une lecture complémentaire.',
    specific: 'Usage : certaines déficiences de perception des couleurs ou préférence personnelle.',
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    soft: '#F2F6FB',
    ink: '#20354B',
    muted: '#50657B',
    line: '#6A8095',
    accent: '#005A9C',
    onAccent: '#FFFFFF',
    neck: palettes[4],
  },
  {
    id: 'readable',
    name: 'Lecture renforcée',
    eyebrow: 'Lire et toucher plus facilement',
    why: 'Texte plus grand, traits plus présents, contraste élevé et réduction des ornements. Les cibles et la hiérarchie prennent la priorité.',
    specific: 'Usage : besoin de grands caractères ou difficulté à distinguer les petits éléments.',
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    soft: '#F0F2F5',
    ink: '#111827',
    muted: '#344256',
    line: '#475569',
    accent: '#003E8A',
    onAccent: '#FFFFFF',
    neck: palettes[5],
  },
];
const wheel = t =>
  `<div class="mini-wheel">${['C', 'D', 'E', 'F', 'G', 'A', 'B']
    .map((n, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 7;
      return `<span style="left:${50 + 36 * Math.cos(a)}%;top:${50 + 36 * Math.sin(a)}%">${n}</span>`;
    })
    .join('')}<i></i></div>`;
const themeCSS = `.theme-card .description{min-height:72px}.preview{margin-top:22px;border:1px solid var(--ui-line);border-radius:18px;overflow:hidden;color:var(--ui-ink);background:var(--ui-bg);padding:18px;min-height:570px;display:flex;flex-direction:column}.mini-header{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:13px}.mini-header strong{font-size:16px}.mini-pill{border:1px solid var(--ui-line);border-radius:999px;padding:8px 14px;background:var(--ui-surface);color:var(--ui-ink)}.mini-progress{height:4px;border-radius:4px;background:var(--ui-soft);margin:14px 0 18px}.mini-progress i{display:block;width:33%;height:100%;background:var(--ui-accent);border-radius:4px}.preview h3{margin:0 0 5px;font-size:25px;letter-spacing:-.5px;text-align:center}.mini-copy{color:var(--ui-muted);font-size:14px;text-align:center}.mini-neck-panel{border:1px solid var(--ui-line);border-radius:12px;background:var(--ui-surface);padding:6px}.mini-neck-panel svg{margin:10px 0 6px}.mini-wheel{position:relative;margin:8px auto 0;width:250px;height:245px}.mini-wheel>span{position:absolute;transform:translate(-50%,-50%);width:46px;height:46px;display:grid;place-items:center;border:1px solid var(--ui-line);border-radius:50%;font-size:19px;font-weight:700;background:var(--ui-surface);z-index:1}.mini-wheel i{position:absolute;inset:14%;border:1px solid var(--ui-line);border-radius:50%}.mini-bottom{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;font-size:12px;color:var(--ui-muted)}.mini-bottom .mini-pill{color:var(--ui-on);background:var(--ui-accent);border-color:var(--ui-accent);font-size:13px;font-weight:700}.theme-states{display:flex;justify-content:center;gap:14px;flex-wrap:wrap;font-size:12px;font-weight:700;padding:10px 0;margin-bottom:10px}.theme-foot{font-size:14px;color:#536079;margin-top:16px;line-height:1.5}.scene .preview{border-width:2px}.scene .mini-header strong{font-size:18px}.scene .mini-neck-panel{border-width:2px}.scene .mini-wheel{width:280px;height:260px}.scene .mini-wheel>span{width:56px;height:56px;font-size:22px}.paper .preview,.paper .mini-neck-panel{border-radius:4px}.paper .mini-wheel>span{border-width:2px}.readable .preview h3{font-size:29px}.readable .mini-copy{font-size:16px}.readable .mini-wheel>span{font-size:22px;border-width:2px;width:52px;height:52px}.readable .mini-header strong{font-size:18px}.readable .mini-neck-panel{border-width:2px}.readable .mini-bottom{font-size:14px}`;
await writeFile(
  new URL('themes.html', out),
  html(
    'Six thèmes utiles',
    themeCSS,
    `<h1>Six thèmes, six intentions</h1><p class="intro">Le même exercice pour comparer les choix d’interface. Un thème agit sur les surfaces, la hiérarchie et la lisibilité ; le manche restera personnalisable séparément.</p><div class="grid">${themes.map((t, i) => `<section class="card theme-card ${t.id === 'stage' ? 'scene' : t.id}"><p class="tag">Thème 0${i + 1} · ${t.eyebrow}</p><h2>${t.name}</h2><p class="description">${t.why}</p><div class="preview" style="--ui-bg:${t.bg};--ui-surface:${t.surface};--ui-soft:${t.soft};--ui-ink:${t.ink};--ui-muted:${t.muted};--ui-line:${t.line};--ui-accent:${t.accent};--ui-on:${t.onAccent}"><div class="mini-header"><strong>La note E</strong><span>8 / 24</span><span class="mini-pill">Ⅱ Pause</span></div><div class="mini-progress"><i></i></div><div class="mini-neck-panel">${neck(t.neck, 'theme' + i)}</div><h3>Quelle est cette note ?</h3><p class="mini-copy">Corde 4 · case 2</p>${wheel(t)}<div class="theme-states"><span style="color:${t.neck.neutral}">● À nommer</span><span style="color:${t.neck.correct}">✓ Juste</span><span style="color:${t.neck.wrong}">× Faux</span></div><div class="mini-bottom"><span>Daily Fretboard Trainer</span><span class="mini-pill">Parcours</span></div></div><p class="theme-foot">${t.specific}</p></section>`).join('')}</div><p class="foot">Prototypes de direction artistique : ils ne sont pas installés comme nouveaux thèmes dans les Paramètres.<br>Aucun thème ne répond à tous les besoins visuels. Les contrastes doivent être contrôlés et les usages testés sur appareils réels.</p>`,
  ),
);
await writeFile(
  new URL('palettes.json', out),
  JSON.stringify({ palettes, themes, contrastAudit: audits }, null, 2),
);
console.log(JSON.stringify(audits));
