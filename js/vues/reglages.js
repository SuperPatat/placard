import { exporter, FichierInvalide, importer, nomFichier } from '../sauvegarde.js';
import { presentes } from '../regles.js';
import { lireEtat, remplacerTout } from '../stockage.js';
import { h, pluriel } from '../dom.js';
import { retour } from './ajout.js';

let enAttente = null; // état lu dans un fichier, en attente de confirmation
let mot = '';

/** Rend vrai si le fichier est parti. Sur téléphone : menu de partage. Ailleurs : téléchargement. */
async function livrer(texte, nom) {
  const fichier = new File([texte], nom, { type: 'text/plain' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const adresse = URL.createObjectURL(fichier);
  h('a', { href: adresse, download: nom }).click();
  setTimeout(() => URL.revokeObjectURL(adresse), 60000);
  return true;
}

export function afficher(racine, app) {
  const nombre = presentes(app.etat).length;

  async function sauvegarder() {
    const jour = app.jour();
    if (!await livrer(await exporter(app.etat, { jour }), nomFichier(jour))) return;
    if (await app.agir([{ table: 'meta', mettre: { ...app.etat.meta, derniereSauvegarde: jour } }])) app.message('Placard sauvegardé.');
  }
  async function offrir() {
    const jour = app.jour();
    const texte = await exporter(app.etat, { jour, sansHistorique: true, motAccueil: mot.trim() });
    if (await livrer(texte, `placard-a-offrir-${jour}.txt`)) app.message('Fichier prêt.');
  }
  async function remplacer(nouvel) {
    enAttente = null;
    try {
      await remplacerTout(nouvel);
      app.etat = await lireEtat(app.jour());
    } catch (e) {
      console.warn(e);
      app.message('Ce placard n’a pas pu être chargé. Libère un peu de place sur ton téléphone.');
      return;
    }
    navigator.storage?.persist?.();
    app.aller('#placard');
  }
  async function lire(e) {
    const [fichier] = e.target.files;
    e.target.value = '';
    if (!fichier) return;
    let nouvel;
    try { nouvel = await importer(await fichier.text(), app.jour()); } catch (erreur) {
      app.message(erreur instanceof FichierInvalide ? erreur.message : 'Ce fichier est illisible.');
      return;
    }
    if (!app.etat.tasses.length) { remplacer(nouvel); return; }
    enAttente = nouvel;
    app.rafraichir();
  }

  racine.append(h('section', { class: 'page reglages' }, retour(), h('h1', {}, 'Sauvegarde'),
    h('div', { class: 'bloc' }, h('h2', {}, 'Mettre à l’abri'),
      h('p', {}, 'Tes tasses ne sont gardées que sur ce téléphone. Envoie de temps en temps une copie ailleurs, sur Drive par exemple.'),
      h('button', { type: 'button', class: 'plein large', onclick: sauvegarder, disabled: !app.etat.tasses.length }, 'Sauvegarder mon placard')),
    h('div', { class: 'bloc' }, h('h2', {}, 'Charger un placard'),
      enAttente
        ? [h('p', {}, `Remplacer ${nombre > 1 ? `tes ${nombre} tasses` : nombre ? 'ta tasse' : 'ton historique'} par ${presentes(enAttente).length > 1 ? 'les' : 'la'} ${presentes(enAttente).length} du fichier ?`),
          h('div', { class: 'boutons' },
            h('button', { type: 'button', class: 'plein', onclick: () => remplacer(enAttente) }, 'Remplacer'),
            h('button', { type: 'button', onclick: () => { enAttente = null; app.rafraichir(); } }, 'Ne rien changer'))]
        : [h('p', {}, 'Depuis un fichier créé par cette appli.'),
          h('label', { class: 'bouton fichier large' }, 'Choisir un fichier', h('input', { type: 'file', accept: '.txt,.json,text/plain,application/json', onchange: lire }))]),
    h('details', { class: 'bloc' }, h('summary', {}, 'Préparer un placard à offrir'),
      h('p', {}, `Le fichier contient ${pluriel(nombre, 'tasse')} avec photo et nom, sans aucun historique.`),
      h('label', { class: 'champ' }, 'Mot d’accueil', h('textarea', { rows: 4, maxlength: 600, oninput: (e) => { mot = e.target.value; } }, mot)),
      h('button', { type: 'button', class: 'large', disabled: !nombre, onclick: offrir }, 'Créer le fichier à offrir'))));
}
