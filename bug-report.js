import { icon } from './ui-icons.js';
/** In-app form. The recipient is never part of the browser bundle or request. */
const esc = v =>
  String(v ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export function bugReportPanel() {
  return `<section class="panel bug-report-entry"><h2>Un problème ?</h2><p>Décrivez ce qui vous empêche de jouer.</p><button class="button secondary" data-action="report-bug">Signaler un bug</button></section>`;
}
export function bugConfiguration({ release, profile, theme, viewport, standalone }) {
  return {
    release: String(release),
    instrument: profile.label,
    tuning: profile.tuning.join(' · '),
    theme: String(theme),
    viewport: viewport.join(' × '),
    standalone: standalone ? 'oui' : 'non',
  };
}
export class BugReportController {
  constructor({ getConfiguration, fetch: request = (...args) => fetch(...args) }) {
    this.getConfiguration = getConfiguration;
    this.request = request;
    this.description = '';
    this.replyTo = '';
    this.token = null;
    this.sending = false;
    this.sent = false;
    this.error = '';
    this.epoch = 0;
  }
  render() {
    return `<dialog class="sheet bug-sheet" aria-labelledby="bug-title"><div class="sheet-head"><h2 id="bug-title">Signaler un bug</h2><button type="button" class="icon-button" data-bug-action="close" aria-label="Fermer" title="Fermer">${icon('close')}</button></div><form id="bug-form" class="sheet-body bug-report">${
      this.sent
        ? '<p class="notice is-success" role="status"><strong><span aria-hidden="true">✓ </span>Merci pour votre signalement.</strong><br>Votre message a bien été envoyé à l’équipe.</p><div class="button-row"><button type="button" class="button primary" data-bug-action="close">Fermer</button></div>'
        : `<p class="bug-lead">Que s’est-il passé ? Précisez l’exercice et les étapes pour reproduire le problème.</p><label for="bug-description">Votre message</label><textarea id="bug-description" name="description" rows="5" minlength="10" maxlength="2500" required ${this.sending ? 'readonly' : ''}>${esc(this.description)}</textarea><label for="bug-reply">Votre e-mail <small>· facultatif, pour recevoir une réponse</small></label><input id="bug-reply" name="replyTo" type="email" maxlength="254" autocomplete="email" value="${esc(this.replyTo)}" ${this.sending ? 'readonly' : ''}><div class="bug-honeypot" aria-hidden="true"><label>Site web<input name="website" tabindex="-1" autocomplete="off"></label></div><details class="bug-context"><summary>Configuration jointe au message</summary><dl>${Object.entries(
            this.configuration || {},
          )
            .map(
              ([key, value]) =>
                `<dt>${esc({ release: 'Version', instrument: 'Instrument', tuning: 'Accordage', theme: 'Thème', viewport: 'Écran', standalone: 'PWA installée' }[key])}</dt><dd>${esc(value)}</dd>`,
            )
            .join(
              '',
            )}</dl></details><p class="bug-privacy">Votre message et cette configuration seront envoyés à l’équipe. Aucun historique de jeu n’est joint. Une connexion est nécessaire.</p><p class="bug-error" role="alert">${esc(this.error)}</p><div class="button-row"><button class="button primary" type="submit" ${this.sending ? 'disabled' : ''}>${this.sending ? 'Envoi en cours…' : 'Envoyer'}</button><button type="button" class="button quiet-button" data-bug-action="close">Annuler</button></div>`
    }</form></dialog>`;
  }
  paint() {
    const old = this.dialog,
      focus = old?.querySelector(':focus')?.id;
    old?.remove();
    const template = document.createElement('template');
    template.innerHTML = this.render();
    this.dialog = template.content.firstElementChild;
    document.body.append(this.dialog);
    this.dialog.addEventListener('click', e => {
      if (e.target.closest('[data-bug-action="close"]')) this.close();
    });
    this.dialog.addEventListener('cancel', e => {
      e.preventDefault();
      this.close();
    });
    this.dialog.addEventListener('input', e => {
      if (e.target.name === 'description') this.description = e.target.value;
      if (e.target.name === 'replyTo') this.replyTo = e.target.value;
    });
    this.dialog.addEventListener('submit', e => {
      e.preventDefault();
      this.submit(new FormData(e.target));
    });
    this.dialog.showModal();
    if (focus) this.dialog.querySelector('#' + focus)?.focus();
  }
  open() {
    this.returnFocus = document.activeElement;
    this.configuration = this.getConfiguration();
    this.sent = false;
    this.error = '';
    this.token = null;
    this.epoch++;
    this.paint();
  }
  close() {
    if (this.sending) {
      this.error = 'L’envoi est en cours. Patientez un instant.';
      this.paint();
      return;
    }
    this.epoch++;
    this.dialog?.remove();
    this.dialog = null;
    this.returnFocus?.focus({ preventScroll: true });
  }
  async submit(form) {
    if (this.sending) return;
    this.description = String(form.get('description') || '');
    this.replyTo = String(form.get('replyTo') || '');
    this.sending = true;
    this.error = '';
    this.paint();
    const epoch = this.epoch;
    const abort = new AbortController(),
      timeout = setTimeout(() => abort.abort(), 15000);
    try {
      const options = { credentials: 'same-origin', cache: 'no-store', signal: abort.signal },
        url = new URL('./api/bug-report.php', document.baseURI);
      const auth = await this.request(url, options);
      const handshake = await auth.json().catch(() => ({}));
      if (!auth.ok || !handshake.token)
        throw new Error(
          handshake.error ||
            'Le formulaire nécessite le serveur PHP de l’application. Votre texte est conservé.',
        );
      this.token = handshake.token;
      const response = await this.request(url, {
        ...options,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-DFT-Token': this.token },
        body: JSON.stringify({
          description: this.description,
          replyTo: this.replyTo,
          website: String(form.get('website') || ''),
          configuration: this.configuration,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok !== true)
        throw new Error(result.error || 'L’envoi n’a pas abouti. Votre texte est conservé.');
      this.sent = true;
      this.description = '';
      this.replyTo = '';
    } catch (error) {
      this.error =
        error.name === 'AbortError'
          ? 'Le serveur met trop de temps à répondre. Votre texte est conservé.'
          : // fetch hors ligne lève une TypeError au message du navigateur, en anglais (« Failed to fetch »).
            error instanceof TypeError || !error.message
            ? 'Connexion indisponible. Votre texte est conservé.'
            : error.message;
    } finally {
      clearTimeout(timeout);
      if (epoch === this.epoch) {
        this.sending = false;
        this.paint();
      }
    }
  }
}
