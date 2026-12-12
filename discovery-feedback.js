/** Sound-direction guidance without revealing the answer's location. */
export function searchFeedback(target, chosen, attempt = 0) {
  const delta = target.midi - chosen.midi,
    distance = Math.abs(delta),
    direction = delta > 0 ? 'aigu' : 'grave';
  if (!delta)
    return [
      'Même son ! Cherchez sur la corde demandée.',
      'Le son est juste. Essayez la corde indiquée.',
      'Vous avez le bon son, sur une autre corde.',
    ][attempt % 3];
  const phrases =
    distance === 1
      ? [
          `Encore un tout petit peu plus ${direction} !`,
          `Tout près ! Un soupçon plus ${direction}.`,
          `Presque ! Juste un peu plus ${direction}.`,
          `À un petit pas : plus ${direction} !`,
        ]
      : distance <= 3
        ? [
            `Un peu plus ${direction} !`,
            `Vous approchez : un peu plus ${direction}.`,
            `Presque trouvé, cherchez plus ${direction}.`,
            `Bonne piste ! Encore un peu plus ${direction}.`,
          ]
        : distance <= 7
          ? [
              `Plus ${direction} !`,
              `Essayez un son plus ${direction}.`,
              `Continuez vers les sons plus ${direction}s.`,
              `Par ici : cherchez plus ${direction} !`,
            ]
          : [
              `Beaucoup plus ${direction} !`,
              `Changez de registre : plus ${direction}.`,
              `Visez un son bien plus ${direction}.`,
              `Un grand saut vers les sons ${direction}s !`,
            ];
  return phrases[attempt % phrases.length];
}
