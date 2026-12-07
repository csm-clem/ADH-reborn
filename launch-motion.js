const variants = [
  {
    id: 'coulisse',
    title: 'A · La coulisse',
    description:
      'Le menu glisse à gauche. L’écran orange entre par la droite, puis poursuit sa course pour découvrir le jeu.',
    steps: ['Menu → orange', 'À vous de jouer !', 'Orange → jeu'],
  },
  {
    id: 'ascenseur',
    title: 'B · La montée',
    description:
      'L’écran orange monte depuis le bas. Il repart vers le haut pendant que le manche prend sa place.',
    steps: ['Montée de l’écran', 'À vous de jouer !', 'Le jeu prend place'],
  },
  {
    id: 'profondeur',
    title: 'C · La profondeur',
    description:
      'Le menu recule doucement. La planche orange s’avance, puis s’efface en profondeur pour révéler le jeu.',
    steps: ['Le menu recule', 'À vous de jouer !', 'Ouverture vers le jeu'],
  },
];
const root = document.querySelector('#launch-boards'),
  reduce = document.querySelector('#launch-reduce'),
  system = matchMedia('(prefers-reduced-motion: reduce)'),
  clamp = x => Math.max(0, Math.min(1, x)),
  ease = x => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  };
reduce.checked = system.matches;
const neck = `<svg viewBox="0 0 600 120" aria-hidden="true"><rect x="20" y="10" width="560" height="100" rx="8" fill="#f2d49b"/>${[0, 1, 2, 3, 4, 5].map(i => `<path d="M20 ${18 + i * 17}H580" stroke="#736249" stroke-width="1.5"/>`).join('')}${[20, 95, 166, 233, 296, 356, 412, 465, 515, 562].map(x => `<path d="M${x} 10V110" stroke="#8c7754" stroke-width="2"/>`).join('')}<circle cx="275" cy="86" r="8" fill="#b63e19"/></svg>`;
root.innerHTML = variants
  .map(
    v =>
      `<article class="launch-board" data-direction="${v.id}"><header><h2>${v.title}</h2><p>${v.description}</p></header><div class="launch-preview" tabindex="-1" role="group" aria-label="Aperçu de ${v.title}"><div class="mock-page page-before" aria-hidden="true"><small>PAGE PRÉCÉDENTE</small><h3>Arcade</h3><p>Un manche, trois vies.</p><div class="mock-mode">Zones · Notes naturelles<span>Jouer →</span></div><div class="mock-mode">Cordes · Notes naturelles<span>Jouer →</span></div></div><div class="mock-page page-after" aria-hidden="true"><div class="mock-hud"><span>Zones · Notes naturelles</span><span>♥ ♥ ♥</span></div><div class="mock-timer"></div>${neck}<p>Quelle est cette note ?</p><div class="mock-answers">Do　 Ré　 Mi　 Fa　 Sol　 La　 Si</div><small>PAGE SUIVANTE · JEU</small></div><div class="mock-page page-transition" aria-hidden="true"><p class="launch-preview-text">À vous de jouer !</p></div><button class="fs-exit icon-button" data-launch-exit aria-label="Quitter le plein écran">×</button></div><div class="board-controls"><button class="button secondary" data-launch-replay>Rejouer ${v.title[0]}</button><button class="text-button" data-launch-fullscreen>Agrandir</button><span class="board-phase">Page précédente</span><input type="range" min="0" max="1000" value="0" aria-label="Déroulé de ${v.title}"></div><ol>${v.steps.map((s, i) => `<li><small>${[0, 550, 1750][i]} ms</small><span>${s}</span></li>`).join('')}</ol></article>`,
  )
  .join('');
const states = [];
let zoom = 'out';
for (const board of root.children) {
  const before = board.querySelector('.page-before'),
    after = board.querySelector('.page-after'),
    panel = board.querySelector('.page-transition'),
    text = board.querySelector('.launch-preview-text'),
    slider = board.querySelector('input'),
    status = board.querySelector('.board-phase');
  let frame = 0,
    progress = 0;
  function render(p) {
    progress = p;
    const entry = ease(p / 0.22),
      exit = ease((p - 0.7) / 0.3),
      minimal = reduce.checked;
    before.style.transform = after.style.transform = panel.style.transform = 'none';
    before.style.opacity = String(1 - entry);
    after.style.opacity = String(exit);
    panel.style.opacity = String(entry * (1 - exit));
    if (!minimal) {
      panel.style.opacity = '1';
      if (board.dataset.direction === 'coulisse') {
        before.style.opacity = '1';
        after.style.opacity = '1';
        before.style.transform = `translateX(${-entry * 22}%)`;
        panel.style.transform = `translateX(${(1 - entry) * 100 - exit * 100}%)`;
        after.style.transform = `translateX(${(1 - exit) * 100}%)`;
      } else if (board.dataset.direction === 'ascenseur') {
        before.style.transform = `translateY(${-entry * 15}%)`;
        panel.style.transform = `translateY(${(1 - entry) * 100 - exit * 100}%)`;
        after.style.transform = `translateY(${(1 - exit) * 100}%)`;
        after.style.opacity = '1';
      } else {
        before.style.transform = `scale(${1 - entry * 0.08})`;
        panel.style.transform = `translateY(${(1 - entry) * 8 - exit * 5}%) scale(${0.86 + entry * 0.14 + exit * 0.1})`;
        panel.style.opacity = String(entry * (1 - exit));
        after.style.transform = `scale(${0.95 + exit * 0.05})`;
      }
    }
    const t = clamp((p - 0.22) / 0.4);
    text.style.transform = minimal
      ? 'none'
      : zoom === 'out'
        ? `scale(${1.25 - 0.4 * t})`
        : `scale(${0.94 + 0.06 * ease(t) + 0.025 * Math.sin(Math.PI * t)})`;
    text.style.opacity = String(p < 0.22 ? entry : p > 0.7 ? 1 - exit : 1);
    slider.value = Math.round(p * 1000);
    const phase =
      p === 0
        ? 'Page précédente'
        : p < 0.22
          ? 'Entrée de l’écran'
          : p < 0.7
            ? 'À vous de jouer !'
            : p < 1
              ? 'Sortie vers le jeu'
              : 'Page suivante · jeu';
    if (status.textContent !== phase) status.textContent = phase;
    slider.setAttribute('aria-valuetext', phase);
    board.dataset.progress = String(p);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function play() {
    stop();
    const start = performance.now(),
      duration = reduce.checked ? 700 : 2500;
    function tick(now) {
      const p = clamp((now - start) / duration);
      render(p);
      if (p < 1) frame = requestAnimationFrame(tick);
    }
    render(0);
    frame = requestAnimationFrame(tick);
  }
  slider.oninput = () => {
    stop();
    render(Number(slider.value) / 1000);
  };
  board.querySelector('[data-launch-replay]').onclick = play;
  states.push({
    play,
    stop,
    render,
    get progress() {
      return progress;
    },
  });
  render(0);
  board.querySelector('[data-launch-fullscreen]').onclick = async () => {
    try {
      await board.querySelector('.launch-preview').requestFullscreen();
      play();
    } catch {
      document.querySelector('#launch-notice').textContent =
        'Le plein écran n’est pas disponible ici. La lecture dans la planche reste accessible.';
    }
  };
  board.querySelector('[data-launch-exit]').onclick = () => document.exitFullscreen();
}
document.querySelector('#launch-replay-all').onclick = () => states.forEach(s => s.play());
document.querySelectorAll('[name=text-zoom]').forEach(
  r =>
    (r.onchange = () => {
      zoom = r.value;
      states.forEach(s => s.play());
    }),
);
reduce.onchange = () =>
  states.forEach(s => {
    s.stop();
    s.render(s.progress);
  });
system.onchange = e => {
  reduce.checked = e.matches;
  reduce.onchange();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) states.forEach(s => s.stop());
});
