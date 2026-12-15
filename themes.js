/** Four coordinated palettes; system follows Atelier/Studio without changing results. */
export const THEMES = Object.freeze(
  [
    {
      id: 'light',
      name: 'Atelier',
      hint: 'Clair, pour la lumière du jour',
      title: 'Atelier · Érable miel',
      description: 'Clair et chaleureux. Pour la lumière du jour.',
      swatches: ['#F6D59C', '#3D3023', '#168552', '#D34242'],
    },
    {
      id: 'dark',
      name: 'Studio nuit',
      hint: 'Sombre, pour une pièce peu éclairée',
      title: 'Studio nuit',
      description: 'Sombre. Pour une pièce peu éclairée.',
      swatches: ['#41362C', '#C2C9D1', '#85DFC0', '#FFB4B9'],
    },
    {
      id: 'accessible',
      name: 'Inclusif-contrasté',
      hint: 'Pour une vision des couleurs réduite',
      title: 'Inclusif-contrasté',
      description:
        'Contraste élevé, bleu/orange et symboles. Pour une vision des couleurs réduite.',
      swatches: ['#F5EBCB', '#111827', '#005A9C', '#9F4200'],
    },
    {
      id: 'paper',
      name: 'Papier',
      hint: 'Niveaux de gris, moins de distractions',
      title: 'Papier',
      description: 'Niveaux de gris et symboles. Moins de distractions.',
      swatches: ['#ECECEC', '#222222', '#1E1E1E', '#535353'],
    },
  ].map(Object.freeze),
);
const SYSTEM_THEME = {
  id: 'system',
  name: 'Selon l’appareil',
  hint: 'Atelier le jour, Studio nuit le soir',
};
/** Short name shown as the value of the Appearance row in Settings. */
export function themeName(id) {
  return [...THEMES, SYSTEM_THEME].find(t => t.id === id)?.name || THEMES[0].name;
}
/** Radio list of the Appearance window (Settings), rows of the shared settings list. */
export function themeChoices(current) {
  return `<div class="slist theme-list" role="radiogroup" aria-label="Apparence">${[
    ...THEMES,
    SYSTEM_THEME,
  ]
    .map(
      t =>
        `<label class="srow theme-row"><input type="radio" name="theme" value="${t.id}" ${current === t.id ? 'checked' : ''}><span class="srow-label">${t.name}<small>${t.hint}</small></span><span class="theme-swatches" aria-hidden="true">${(t.swatches || []).map(c => `<i style="background:${c}"></i>`).join('')}</span></label>`,
    )
    .join('')}</div>`;
}
