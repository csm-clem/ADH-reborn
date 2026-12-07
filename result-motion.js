const variants = [
  {
    id: 'elan',
    name: 'A · Élan arcade',
    tag: 'Variante A',
    description:
      'Une arrivée souple, le score qui monte, puis les statistiques qui prennent leur place.',
    duration: 1200,
    frames: ['La carte entre', 'Le score monte', 'Les combos arrivent', 'Prêt à rejouer'],
  },
  {
    id: 'cascade',
    name: 'B · Score en cascade',
    tag: 'Rythme et énergie',
    description:
      'Le score marque le tempo. Chaque statistique apparaît successivement, comme une petite récompense.',
    duration: 1400,
    frames: [
      'Le score apparaît',
      'Les points défilent',
      'Les chiffres suivent',
      'Les actions arrivent',
    ],
  },
  {
    id: 'record',
    name: 'C · Record lumineux',
    tag: 'Direction retenue · à valider',
    description:
      'Un score qui prend son temps, un record en jaune pastel et une brève constellation dorée.',
    duration: 2600,
    frames: ['Le score démarre', 'Les points défilent', 'Le record scintille', 'Prêt à rejouer'],
  },
];
const root = document.querySelector('#boards'),
  reduce = document.querySelector('#reduce-motion'),
  system = matchMedia('(prefers-reduced-motion: reduce)');
reduce.checked = system.matches;
root.innerHTML = variants
  .map(
    v =>
      `<section class="motion-board" data-variant="${v.id}"><header><span class="board-tag">${v.tag}</span><h2>${v.name}</h2><p>${v.description}</p></header><div class="motion-stage"><article class="demo-result" aria-label="Exemple fictif de résultat"><span class="demo-flare" aria-hidden="true"></span><p class="eyebrow">Arcade · Zones naturelles</p><h3>Belle série !</h3><div class="demo-score"><strong>4 450</strong><span>points</span></div><dl class="demo-stats"><div><dt>Bonnes réponses</dt><dd>38</dd></div><div><dt>Combos</dt><dd>4</dd></div><div class="demo-record"><dt>Notes d’affilée (record)</dt><dd>38${v.id === 'record' ? `<span class="record-celebration" aria-hidden="true">${Array.from({ length: 8 }, (_, i) => `<i class="record-spark spark-${i}"></i>`).join('')}</span>` : ''}</dd></div></dl><div class="demo-actions" aria-hidden="true"><span class="demo-primary">Rejouer</span><span>Retour aux Arcades</span></div><small>Exemple fictif</small></article></div><div class="board-controls"><button type="button" class="button secondary" data-replay>Rejouer ${v.name.slice(0, 1)}</button><label>Déroulé <input type="range" min="0" max="1000" value="1000" aria-label="Avancement de ${v.name}"></label><output>100 %</output></div><ol class="storyboard">${v.frames.map((f, i) => `<li><svg viewBox="0 0 120 82" aria-hidden="true"><rect class="frame-card" x="${10 + i * 2}" y="${22 - i * 4}" width="${100 - i * 4}" height="${54 + i * 4}" rx="9" opacity="${0.35 + i * 0.2}"/><path class="frame-score" d="M39 33h42" opacity="${i ? 1 : 0.2}"/><path class="frame-stats" d="M28 49h64M28 58h64" opacity="${i > 1 ? 1 : 0.2}"/>${v.id === 'record' && i === 2 ? '<path class="frame-spark" d="M95 10v16M87 18h16"/>' : ''}</svg><span>${Math.round((v.duration * i) / 3)} ms</span><strong>${f}</strong></li>`).join('')}</ol></section>`,
  )
  .join('');
const clamp = x => Math.max(0, Math.min(1, x)),
  ease = x => 1 - (1 - clamp(x)) ** 3,
  states = [];
for (const [i, board] of [...root.children].entries()) {
  const v = variants[i],
    card = board.querySelector('.demo-result'),
    score = board.querySelector('.demo-score strong'),
    rows = [...board.querySelectorAll('.demo-stats>div')],
    actions = board.querySelector('.demo-actions'),
    flare = board.querySelector('.demo-flare'),
    slider = board.querySelector('input'),
    output = board.querySelector('output');
  let animation = 0;
  function render(p) {
    const minimal = reduce.checked,
      entry = ease(p / (minimal ? 0.18 : 0.3));
    card.style.opacity = entry;
    card.style.transform = minimal
      ? 'none'
      : v.id === 'elan'
        ? `translateY(${(1 - entry) * 30}px) scale(${0.94 + 0.06 * entry})`
        : v.id === 'cascade'
          ? `translateY(${(1 - entry) * 15}px)`
          : `scale(${0.98 + 0.02 * entry})`;
    const count =
      v.id === 'record' ? 1 - (1 - clamp((p - 0.07) / 0.73)) ** 1.6 : ease((p - 0.1) / 0.6);
    score.textContent = Math.round(4450 * count).toLocaleString('fr-FR');
    score.style.transform = minimal
      ? 'none'
      : `scale(${1 + (v.id === 'elan' ? 0.06 : 0) * Math.sin(Math.PI * count)})`;
    rows.forEach((row, j) => {
      const f = ease((p - (v.id === 'cascade' ? 0.32 : 0.22) - j * 0.09) / 0.18);
      row.style.opacity = f;
      row.style.transform = minimal
        ? 'none'
        : `translate${v.id === 'cascade' ? 'X' : 'Y'}(${(1 - f) * (v.id === 'cascade' ? 18 : 10)}px)`;
    });
    const a = ease((p - (v.id === 'record' ? 0.88 : 0.65)) / (v.id === 'record' ? 0.12 : 0.25));
    actions.style.opacity = a;
    actions.style.transform = minimal ? 'none' : `translateY(${(1 - a) * 8}px)`;
    const glow = v.id === 'record' && !minimal ? Math.sin(Math.PI * clamp((p - 0.25) / 0.65)) : 0;
    flare.style.opacity = glow * 0.55;
    flare.style.transform = `translateX(${-100 + p * 220}%) rotate(-18deg)`;
    if (v.id === 'record') {
      const record = board.querySelector('.demo-record'),
        t = clamp((p - 0.52) / 0.28),
        pulse = !minimal ? Math.sin(Math.PI * t) : 0;
      record.style.boxShadow = `0 ${4 + pulse * 3}px ${14 + pulse * 12}px rgb(193 158 65 / ${0.16 + pulse * 0.13})`;
      if (!minimal)
        record.style.transform = `translateY(${(1 - ease((p - 0.4) / 0.18)) * 8}px) scale(${1 + pulse * 0.025})`;
      board.querySelectorAll('.record-spark').forEach((spark, j) => {
        const a = (j * Math.PI) / 4,
          travel = 10 + ease(t) * 18;
        spark.style.opacity = minimal ? 0 : Math.sin(Math.PI * t) * 0.85;
        spark.style.transform = `translate(${Math.cos(a) * travel}px,${Math.sin(a) * travel * 0.65}px) scale(${0.4 + Math.sin(Math.PI * t) * 0.6}) rotate(45deg)`;
      });
    }
    slider.value = Math.round(p * 1000);
    output.textContent = Math.round(p * 100) + ' %';
  }
  function stop() {
    cancelAnimationFrame(animation);
    animation = 0;
  }
  function play() {
    stop();
    const begin = performance.now(),
      duration = reduce.checked ? 300 : v.duration;
    function tick(now) {
      const p = clamp((now - begin) / duration);
      render(p);
      if (p < 1) animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }
  slider.addEventListener('input', () => {
    stop();
    render(Number(slider.value) / 1000);
  });
  board.querySelector('[data-replay]').addEventListener('click', play);
  states.push({ play, stop, render });
  render(1);
}
document
  .querySelector('#replay-all')
  .addEventListener('click', () => states.forEach(s => s.play()));
reduce.addEventListener('change', () =>
  states.forEach(s => {
    s.stop();
    s.render(1);
  }),
);
system.addEventListener('change', e => {
  reduce.checked = e.matches;
  states.forEach(s => {
    s.stop();
    s.render(1);
  });
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden)
    states.forEach(s => {
      s.stop();
      s.render(1);
    });
});
