/**
 * Aucun mot orphelin (charte Le Compositeur, règle de Clément du 18 déc. 2026).
 *
 * Appliqué une seule fois pour toute l'appli, sur le DOM rendu, au lieu de chaque chaîne :
 * - ponctuation double : insécable avant « : » et après « « », fine insécable avant « ; ! ? » % » ;
 * - dans tout élément d'au moins trois mots, le dernier mot est lié au précédent par une espace
 *   insécable, même si les deux mots sont dans des balises différentes (« une <b>note</b>. »).
 * Un texte de deux mots n'est pas lié : il peut passer sur deux lignes plutôt que déborder.
 * Idempotent : un texte déjà lié n'est pas modifié, donc le MutationObserver ne boucle pas.
 * Contrôlé à chaque PR par tests/typography.test.mjs et tools/qa/orphans.py.
 */
const NBSP = '\u00a0',
  NNBSP = '\u202f';
// Après ces balises, ou avant, une ligne recommence : on ne lie pas par-dessus. <small> sert
// ici de sous-titre en bloc (« Simuler un parcours à 100 % » + <small>…</small>).
const STOP = new Set(
  'ADDRESS ARTICLE ASIDE BLOCKQUOTE BR BUTTON DD DETAILS DIALOG DIV DL DT FIELDSET FIGCAPTION FIGURE FOOTER FORM H1 H2 H3 H4 H5 H6 HEADER HR INPUT LABEL LI MAIN NAV OL OPTION P SECTION SELECT SMALL SUMMARY TABLE TD TEXTAREA TH TR UL'.split(
    ' ',
  ),
);
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'TEMPLATE', 'svg', 'SVG']);
const SPACE = /[ \t\n\r]/,
  TIED = /[\u00a0\u202f]/,
  WORD = /[\p{L}\p{N}♯♭♮]/u;

/** Ponctuation double d'un texte brut. */
export const punctuate = value =>
  String(value ?? '')
    .replace(/[ \t\n\r\u00a0]+:/g, NBSP + ':')
    .replace(/[ \t\n\r\u00a0]+([;!?»%])/g, NNBSP + '$1')
    .replace(/«[ \t\n\r]+/g, '«' + NBSP);

const skipped = el =>
  SKIP.has(el.tagName) ||
  el.namespaceURI === 'http://www.w3.org/2000/svg' ||
  el.isContentEditable ||
  el.hasAttribute?.('data-no-tie');

const words = text => (String(text).match(/[^\s\u00a0\u202f]+/g) || []).filter(w => WORD.test(w));

/**
 * Lie le dernier mot de chaque suite de texte de l'élément (enfants directs seulement : chaque
 * élément enfant est traité pour lui-même par tieTree). Un bloc, un saut de ligne ou une commande
 * coupe la suite. Rend true si le texte a changé.
 */
export function tieLast(el) {
  // Dans la page, le style dit ce qui est un bloc ; hors page (tests, gabarit), les balises.
  const styled = el.isConnected && typeof getComputedStyle === 'function',
    display = e => (styled ? getComputedStyle(e).display : '');
  // Flex ou grille : chaque enfant est une boîte à part, on ne lie qu'à l'intérieur d'un texte.
  const items = /flex|grid/.test(display(el));
  const runs = [[]];
  for (let n = el.firstChild; n; n = n.nextSibling)
    if (n.nodeType === 3) {
      if (items) runs.push([n], []);
      else runs.at(-1).push(n);
    } else if (n.nodeType === 1) {
      if (items || STOP.has(n.tagName) || (styled && !display(n).startsWith('inline')))
        runs.push([]);
      else runs.at(-1).push(n);
    }
  let changed = false;
  for (const run of runs)
    if (words(run.map(n => n.textContent || '').join('')).length >= 3)
      changed = tieRun(run) || changed;
  return changed;
}

function tieRun(run) {
  // Découpe à rebours en mots séparés par des espaces ; un mot peut traverser des balises.
  const tokens = []; // du dernier au premier : { word, gap } où gap = espace qui le précède
  let token = null;
  for (let k = run.length - 1; k >= 0; k--) {
    const n = run[k];
    if (n.nodeType === 1) {
      const text = n.textContent || '';
      if (text.trim() || n.tagName === 'IMG' || n.tagName === 'svg') {
        token ||= { word: false, gap: null };
        if (WORD.test(text)) token.word = true;
      }
      continue;
    }
    const v = n.nodeValue;
    for (let i = v.length - 1; i >= 0; i--) {
      const c = v[i];
      if (!SPACE.test(c) && !TIED.test(c)) {
        token ||= { word: false, gap: null };
        if (WORD.test(c)) token.word = true;
        continue;
      }
      let j = i;
      while (j > 0 && (SPACE.test(v[j - 1]) || TIED.test(v[j - 1]))) j--;
      if (token) {
        token.gap = { n, j, i };
        tokens.push(token);
        token = null;
      }
      i = j;
    }
  }
  if (token) tokens.push(token);
  // Le premier mot n'a pas d'espace à lier avant lui (au plus une espace de début).
  if (tokens.length) tokens.at(-1).gap = null;
  let changed = false;
  const tie = t => {
    const g = t?.gap;
    // Une espace seule entre deux balises reste sécable : liée, elle deviendrait une boîte visible.
    if (!g || !g.n.nodeValue.trim()) return;
    const v = g.n.nodeValue,
      run = v.slice(g.j, g.i + 1);
    if (TIED.test(run)) return; // déjà lié
    g.n.nodeValue = v.slice(0, g.j) + NBSP + v.slice(g.i + 1);
    changed = true;
  };
  // Signes seuls à la fin (« ! », « % », « · ») : liés au mot qui les précède.
  let k = 0;
  while (k < tokens.length && !tokens[k].word) tie(tokens[k++]);
  // Le dernier mot, puis les signes seuls qui le précèdent (« B · E » : « · » n'est pas un mot).
  if (k < tokens.length) tie(tokens[k++]);
  while (k < tokens.length && !tokens[k].word) tie(tokens[k++]);
  return changed;
}

/** Applique la règle à un élément, un fragment ou un nœud texte et à tout ce qu'il contient. */
export function tieTree(root) {
  if (!root) return;
  if (root.nodeType === 3) {
    const next = punctuate(root.nodeValue);
    if (next !== root.nodeValue) root.nodeValue = next;
    return;
  }
  if (root.nodeType === 1 && skipped(root)) return;
  for (let n = root.firstChild; n; n = n.nextSibling) tieTree(n);
  if (root.nodeType === 1) tieLast(root);
}

/** Lie tout le document puis chaque ajout ou changement de texte. */
const EXCLUDED = 'svg,script,style,textarea,code,pre,template,[data-no-tie],[contenteditable]';
export function installTypography(root = document.body) {
  tieTree(root);
  const observer = new MutationObserver(records => {
    const trees = new Set(),
      parents = new Set();
    for (const r of records) {
      const added = r.type === 'characterData' ? [r.target] : [...r.addedNodes];
      for (const n of added) if (n.isConnected) trees.add(n);
      const parent = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (parent?.isConnected) parents.add(parent);
    }
    for (const n of trees) {
      const el = n.nodeType === 1 ? n : n.parentElement;
      if (el && !el.closest(EXCLUDED)) tieTree(n);
    }
    // Un ajout change le dernier mot de son parent, et parfois celui du grand-parent.
    for (const el of parents)
      for (let e = el, depth = 0; e && depth < 3; e = e.parentElement, depth++)
        if (!e.closest(EXCLUDED)) tieLast(e);
  });
  observer.observe(root, { childList: true, characterData: true, subtree: true });
  return observer;
}
