import { nouvelleTasse } from '../regles.js';
import { h, icone, image, pluriel } from '../dom.js';
import { cadrerPhotos, messageIllisible } from './cadrage.js';

// Hors de la vue : le brouillon survit à un rafraîchissement de l'écran.
let brouillon = [];

export function champPhoto(texte, attributs, recevoir) {
  return h('label', { class: 'bouton fichier' }, texte, h('input', {
    type: 'file', accept: 'image/*', ...attributs,
    onchange: (e) => { const fichiers = [...e.target.files]; e.target.value = ''; if (fichiers.length) recevoir(fichiers); },
  }));
}

export const retour = () => h('a', { class: 'retour', href: '#placard', 'aria-label': 'Retour au placard' }, icone('retour'), 'Placard');

export function afficher(racine, app) {
  async function recevoir(fichiers) {
    const { photos, illisibles } = await cadrerPhotos(fichiers);
    brouillon.push(...photos.map((photo) => ({ photo, nom: '' })));
    if (location.hash === '#ajout') app.rafraichir();
    if (illisibles.length) app.message(messageIllisible(illisibles));
  }
  async function ranger(e) {
    e.preventDefault();
    const tasses = brouillon.map((b) => nouvelleTasse(b, app.jour()));
    if (!await app.agir(tasses.map((t) => ({ table: 'tasses', mettre: t })), 'Ces tasses n’ont pas pu être rangées.')) return;
    brouillon = [];
    navigator.storage?.persist?.();
    app.aller('#placard');
    app.message(`${pluriel(tasses.length, 'tasse rangée', 'tasses rangées')}.`);
  }

  racine.append(h('section', { class: 'page' }, retour(), h('h1', {}, 'Ajouter des tasses'),
    h('div', { class: 'boutons' },
      champPhoto('Prendre une photo', { capture: 'environment' }, recevoir),
      champPhoto('Choisir des photos', { multiple: true }, recevoir)),
    brouillon.length > 0 && h('form', { onsubmit: ranger },
      h('ul', { class: 'brouillons' }, brouillon.map((b, i) => h('li', { class: 'brouillon' }, image(b),
        h('input', { type: 'text', maxlength: 40, placeholder: 'Son nom, si tu veux', autocomplete: 'off', enterkeyhint: 'next', 'aria-label': `Nom de la tasse ${i + 1}`, value: b.nom, oninput: (e) => { b.nom = e.target.value; } }),
        h('button', { type: 'button', 'aria-label': `Enlever la photo ${i + 1}`, onclick: () => { brouillon.splice(i, 1); app.rafraichir(); } }, 'Enlever')))),
      h('button', { type: 'submit', class: 'plein large' }, 'Ranger dans le placard'))));
}
