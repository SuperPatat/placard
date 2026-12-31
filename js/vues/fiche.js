import { ajouterJours } from '../dates.js';
import { estPresente, nettoyerNom, remettre, retirer } from '../regles.js';
import { enLettres, h, image, pluriel } from '../dom.js';
import { champPhoto, retour } from './ajout.js';
import { cadrerPhotos, messageIllisible } from './cadrage.js';

const PREMIERES = 10;

export function afficher(racine, app, id) {
  const tasse = app.etat.tasses.find((t) => t.id === id);
  if (!tasse) { location.replace('#placard'); return; }
  const sorties = app.etat.sorties.filter((s) => s.tasseId === id).sort((a, b) => (a.jour < b.jour ? 1 : -1));

  const courante = () => app.etat.tasses.find((t) => t.id === id);
  async function faire(operations, texte, annulation) {
    if (!await app.agir(operations)) return;
    app.rafraichir();
    app.message(texte, annulation && (async () => { if (await app.agir(annulation)) app.rafraichir(); }));
  }
  /** `changement` rend les seuls champs à changer. L'écran n'est refait que si `refaire` le demande. */
  async function changer(changement, texte, refaire = app.rafraichir) {
    let avant;
    const fait = await app.modifier(id, (t) => {
      const champs = changement(t);
      avant = Object.fromEntries(Object.keys(champs).map((c) => [c, t[c]]));
      return { ...t, ...champs };
    });
    if (!fait) return;
    refaire();
    app.message(texte, async () => { if (await app.modifier(id, (t) => ({ ...t, ...avant }))) app.rafraichir(); });
  }

  function renommer(e) {
    const nom = nettoyerNom(e.target.value);
    e.target.value = nom;
    // Sans refaire l'écran : le bouton que le doigt est en train de toucher doit rester en place.
    if (nom !== courante().nom) changer(() => ({ nom }), 'Nom enregistré.', () => {});
  }
  const portrait = h('div', { class: 'portrait' }, image(tasse));
  async function changerPhoto(fichiers) {
    const { photos: [photo], illisibles } = await cadrerPhotos(fichiers);
    if (illisibles.length) app.message(messageIllisible(illisibles));
    if (photo) changer(() => ({ photo }), 'Photo changée.', () => portrait.replaceChildren(image(courante())));
  }
  const deplacer = (action, texte) => changer((t) => ({ presences: action(t, app.jour()).presences }), texte);
  function ajouter(e) {
    e.preventDefault();
    const jour = e.target.elements.jour.value;
    if (!jour || jour > app.jour()) { app.message('Choisis une date, aujourd’hui au plus tard.'); return; }
    const sortie = { id: crypto.randomUUID(), tasseId: id, jour };
    faire([{ table: 'sorties', mettre: sortie }], 'Thé ajouté.', [{ table: 'sorties', oter: sortie.id }]);
  }
  const supprimer = (s) => faire([{ table: 'sorties', oter: s.id }], 'Thé supprimé.', [{ table: 'sorties', mettre: s }]);
  const ligne = (s) => h('li', {}, h('span', {}, enLettres(s.jour)),
    h('button', { type: 'button', 'aria-label': `Supprimer le thé du ${enLettres(s.jour)}`, onclick: () => supprimer(s) }, 'Supprimer'));

  const liste = h('ul', { class: 'dates' }, sorties.slice(0, PREMIERES).map(ligne));
  const suite = sorties.length > PREMIERES && h('button', { type: 'button', onclick: (e) => { liste.append(...sorties.slice(PREMIERES).map(ligne)); e.target.remove(); } }, 'Voir les plus anciens');

  racine.append(h('section', { class: 'page fiche' }, retour(),
    portrait,
    champPhoto('Changer la photo', {}, changerPhoto),
    h('label', { class: 'champ' }, 'Nom', h('input', { type: 'text', maxlength: 40, autocomplete: 'off', value: tasse.nom, onchange: renommer, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } })),
    h('h2', {}, sorties.length ? pluriel(sorties.length, 'thé') : 'Pas encore de thé'),
    liste, suite,
    h('form', { class: 'oublie', onsubmit: ajouter, novalidate: true },
      h('h3', {}, 'Un thé oublié ?'),
      h('div', {},
        h('input', { type: 'date', name: 'jour', max: app.jour(), value: ajouterJours(app.jour(), -1), 'aria-label': 'Date du thé' }),
        h('button', { type: 'submit' }, 'Ajouter ce thé'))),
    estPresente(tasse)
      ? h('button', { type: 'button', class: 'large', onclick: () => deplacer(retirer, 'Tasse retirée du placard.') }, 'Retirer du placard')
      : h('div', { class: 'partie' }, h('p', {}, 'Cette tasse a quitté le placard. Son historique est gardé.'),
        h('button', { type: 'button', class: 'plein large', onclick: () => deplacer(remettre, 'La tasse est de retour.') }, 'Remettre dans le placard'))));
}
