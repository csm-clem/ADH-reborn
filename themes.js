/** Four coordinated palettes; system follows Atelier/Studio without changing results. */
export const THEMES = Object.freeze(
  [
    {
      id: 'light',
      title: 'Atelier · Érable miel',
      description: 'Clair et chaleureux. Pour la lumière du jour.',
      swatches: ['#F6D59C', '#3D3023', '#168552', '#D34242'],
    },
    {
      id: 'dark',
      title: 'Studio nuit',
      description: 'Sombre. Pour une pièce peu éclairée.',
      swatches: ['#41362C', '#C2C9D1', '#85DFC0', '#FFB4B9'],
    },
    {
      id: 'accessible',
      title: 'Inclusif-contrasté',
      description:
        'Contraste élevé, bleu/orange et symboles. Pour une vision des couleurs réduite.',
      swatches: ['#F5EBCB', '#111827', '#005A9C', '#9F4200'],
    },
    {
      id: 'paper',
      title: 'Papier',
      description: 'Niveaux de gris et symboles. Moins de distractions.',
      swatches: ['#ECECEC', '#222222', '#1E1E1E', '#535353'],
    },
  ].map(Object.freeze),
);
export function themeChoices(current) {
  return `<fieldset class="theme-choices"><legend>Apparence</legend>${THEMES.map(t => `<label class="theme-choice"><input type="radio" name="theme" value="${t.id}" ${current === t.id ? 'checked' : ''}><span><strong>${t.title}</strong><small>${t.description}</small><span class="theme-swatches" aria-hidden="true">${t.swatches.map(c => `<i style="background:${c}"></i>`).join('')}</span></span></label>`).join('')}<label class="theme-choice system-theme"><input type="radio" name="theme" value="system" ${current === 'system' ? 'checked' : ''}><span><strong>Selon l’appareil</strong><small>Atelier le jour, Studio nuit lorsque l’appareil utilise son apparence sombre.</small></span></label></fieldset>`;
}
