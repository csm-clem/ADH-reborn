import { writeFile, mkdir } from 'node:fs/promises';
import { makeProfile, pitchLabel } from '../core.js';
import { pilotPlan, practiceActivities, questionsFor } from '../pilot.js';
import { introductionFor } from '../learning-help.js';
const profile = makeProfile('guitar6'),
  plan = pilotPlan(profile);
await mkdir('docs/v0.18', { recursive: true });
let text =
  '# Parcours de référence — guitare six cordes standard, cases 0 à 4\n\nRègle : accordage → famille isolée → mélange enrichi. Notes naturelles d’abord ; familles altérées ensuite. Chaque étape a une activité Nommer et une activité Retrouver. Toutes restent accessibles. Les règles sont partagées dans `curriculum-rules.js`.\n\n';
text += '## Les 50 activités\n\n| N° | Sujet | Pratique | Questions |\n|---|---|---|---|\n';
practiceActivities(plan).forEach(
  (m, i) => (text += `| ${i + 1} | ${m.title} | ${m.subtitle} | ${questionsFor(m).length} |\n`),
);
text += '\n## Micro-leçons et positions présentées\n\n';
for (const m of plan.modules.filter(m => !m.skipDiscovery)) {
  const help = introductionFor(m, 'discovery', null);
  text +=
    `### ${help.title}\n\n${help.text}\n\n` +
    m.focus
      .map(
        p =>
          `- **${pitchLabel(p.midi)}** : corde ${6 - p.string}, ${p.fret ? 'case ' + p.fret : 'à vide'}.`,
      )
      .join('\n') +
    '\n\n';
}
text +=
  '## Règles de présentation\n\nLes exemples explicatifs montrent les positions nommées. La découverte interactive ne montre que les positions déjà trouvées, en vert avec leur nom. Son bouton de pratique devient actif lorsque toutes les positions de la famille ont été touchées. Les questions ne donnent pas leur réponse : un point neutre pour nommer, aucun point cible préaffiché pour retrouver. Les mélanges reprennent toutes les positions déjà introduites ; au moins 20 % des questions portent sur la famille qui vient d’être ajoutée.\n\nDans un accordage exotique, les familles naturelles présentes à vide viennent d’abord, dans l’ordre de l’accordage du grave vers l’aigu. Les autres naturelles suivent l’ordre F, C, G, D, A, E, B en sautant celles déjà introduites. Après les naturelles, les familles altérées présentes à vide passent avant les autres, puis l’ordre restant est F♯, C♯, G♯, D♯, A♯. Les familles absentes de la zone sont ignorées. Les hauteurs et l’accordage réel ne sont jamais modifiés.\n\nLes futures zones 4–8, 7–11 et 12–16 utilisent le même générateur, testé pour ne proposer aucune position hors de leur zone. Elles ne sont pas encore proposées dans l’interface. Le rappel de l’accordage est inclus dans la zone 0–4 ; les autres zones commencent directement par les familles.\n';
await writeFile('docs/v0.18/PARCOURS.md', text);
