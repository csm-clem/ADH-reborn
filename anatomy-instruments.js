import { prepareInstrument } from './anatomy-engine.js';
import bass4 from './anatomy-bass4.js';
import bass6 from './anatomy-bass6.js';
import guitar6 from './anatomy-guitar6.js';
import bass5 from './anatomy-bass5.js';
import guitar7 from './anatomy-guitar7.js';
import guitar8 from './anatomy-guitar8.js';
/**
 * Instruments qui ont une visite animée (docs/ANIMATIONS.md). Ajouter un instrument : ses
 * données dans anatomy-<id>.js, une ligne ici ; le moteur (anatomy-engine.js) ne change pas.
 */
const DATA = { bass4, guitar6, bass5, bass6, guitar7, guitar8 };
const ready = new Map();
export const hasAnatomy = id => Object.hasOwn(DATA, id);
/** Données préparées (géométrie, cadrages, légendes) ; préparées au premier appel. */
export function anatomyInstrument(id = 'bass4') {
  if (!hasAnatomy(id)) id = 'bass4';
  if (!ready.has(id)) ready.set(id, prepareInstrument(DATA[id]));
  return ready.get(id);
}
