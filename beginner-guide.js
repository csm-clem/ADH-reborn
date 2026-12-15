export function installGuide() {
  const d = document.createElement('dialog');
  d.className = 'guide-dialog install-guide';
  d.innerHTML =
    '<h1>Installer sur iPhone</h1><ol class="install-steps"><li><b>1</b><span>Ouvrez ce site dans <strong>Safari</strong>.</span></li><li><b>2</b><span>Touchez <strong>Partager ↑</strong> dans le menu de Safari.</span></li><li><b>3</b><span>Choisissez <strong>Sur l’écran d’accueil</strong>, puis <strong>Ajouter</strong>.</span></li></ol><button class="button primary">Compris</button>';
  d.querySelector('button').onclick = () => {
    d.close();
    d.remove();
  };
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}
