/** Crée un élément. Le texte passe toujours par des nœuds texte, jamais par du HTML. */
export function h(balise, attributs = {}, ...enfants) {
  const el = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (valeur === false || valeur === null || valeur === undefined) continue;
    if (nom === 'style') el.style.cssText = valeur; // setAttribute serait bloqué par la politique de sécurité
    else if (nom.startsWith('on')) el.addEventListener(nom.slice(2), valeur);
    else el.setAttribute(nom, valeur === true ? '' : valeur);
  }
  el.append(...enfants.flat().filter((e) => e !== null && e !== undefined && e !== false));
  return el;
}

const SVG = {
  tasse: ['0 0 64 64', 'M12 18H44V46Q44 54 36 54H20Q12 54 12 46ZM46 25H49Q57 25 57 33V34Q57 42 49 42H46V37H48Q52 37 52 33.5Q52 30 48 30H46Z', true],
  plus: ['0 0 16 16', 'M8 2V14M2 8H14'],
  reglages: ['0 0 24 24', 'M4 7H11M17 7H20M4 17H7M13 17H20M14 4.5V9.5M10 14.5V19.5'],
  retour: ['0 0 24 24', 'M15 5L8 12L15 19'],
  suivant: ['0 0 24 24', 'M9 5L16 12L9 19'],
};
export function icone(nom) {
  const [cadre, trace, plein] = SVG[nom];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', cadre);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icone ${plein ? 'pleine' : ''}`);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', trace);
  svg.append(path);
  return svg;
}

const adresses = new WeakMap();
export function adressePhoto(blob) {
  if (!adresses.has(blob)) adresses.set(blob, URL.createObjectURL(blob));
  return adresses.get(blob);
}

/** La photo carrée d'une tasse, ou une silhouette. Décorative : le nom est toujours écrit à côté. */
export const image = (tasse) => h('span', { class: 'photo' },
  tasse.photo ? h('img', { src: adressePhoto(tasse.photo), alt: '', draggable: 'false' }) : icone('tasse'));

export const enLettres = (jour, options = { dateStyle: 'full' }) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options }).format(new Date(`${jour}T00:00:00Z`));

export const pluriel = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;
