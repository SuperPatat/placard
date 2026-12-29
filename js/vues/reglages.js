import { exporter, FichierInvalide, importer, nomFichier, TAILLE_MAX } from '../sauvegarde.js';
import { presentes } from '../regles.js';
import { enLettres, h, pluriel } from '../dom.js';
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

  async function produire(options, nom) {
    try {
      return await livrer(await exporter(app.etat, options), nom);
    } catch (e) {
      console.warn(e);
      app.message('La sauvegarde n’a pas pu être créée. Ferme d’autres applis et réessaie.');
      return false;
    }
  }
  async function sauvegarder() {
    const jour = app.jour();
    if (!await produire({ jour }, nomFichier(jour))) return;
    if (await app.agir((e) => [{ table: 'meta', mettre: { ...e.meta, derniereSauvegarde: jour } }])) app.message('Placard sauvegardé.');
  }
  async function offrir() {
    const jour = app.jour();
    if (await produire({ jour, sansHistorique: true, motAccueil: mot.trim() }, `placard-a-offrir-${jour}.txt`)) app.message('Fichier prêt.');
  }
  async function remplacer(nouvel) {
    enAttente = null;
    const ancien = await app.remplacer(nouvel);
    if (!ancien) return;
    navigator.storage?.persist?.();
    app.aller('#placard');
    if (ancien.tasses.length) app.message('Placard remplacé.', async () => { if (await app.remplacer(ancien)) app.rafraichir(); });
  }
  async function lire(e) {
    const [fichier] = e.target.files;
    e.target.value = '';
    if (!fichier) return;
    if (fichier.size > TAILLE_MAX) { app.message('Ce fichier est trop gros pour être une sauvegarde du placard.'); return; }
    let nouvel;
    try { nouvel = await importer(await fichier.text(), app.jour()); } catch (erreur) {
      app.message(erreur instanceof FichierInvalide ? erreur.message : 'Ce fichier est illisible.');
      return;
    }
    if (!app.etat.tasses.length) { remplacer(nouvel); return; }
    enAttente = nouvel;
    app.rafraichir();
  }

  function confirmation() {
    const ici = nombre > 1 ? `tes ${nombre} tasses` : nombre ? 'ta tasse' : 'ton historique';
    const thes = app.etat.sorties.length, autres = enAttente.sorties.length;
    const perte = thes > 1 ? `Les ${thes} thés notés ici seront effacés. ` : thes ? 'Le thé noté ici sera effacé. ' : '';
    const date = enLettres(enAttente.exporteLe, { day: 'numeric', month: 'long', year: 'numeric' });
    return [h('p', {}, h('strong', {}, `Remplacer ${ici} par celles du fichier (${pluriel(presentes(enAttente).length, 'tasse')}) ?`)),
      h('p', {}, `${perte}Le fichier date du ${date} ${autres ? `et contient ${pluriel(autres, 'thé')}` : thes ? 'et n’en contient aucun' : 'et ne contient aucun thé'}.`),
      h('div', { class: 'boutons' },
        h('button', { type: 'button', class: 'plein', onclick: sauvegarder }, 'Sauvegarder avant'),
        h('button', { type: 'button', onclick: () => remplacer(enAttente) }, 'Remplacer'),
        h('button', { type: 'button', onclick: () => { enAttente = null; app.rafraichir(); } }, 'Ne rien changer'))];
  }

  racine.append(h('section', { class: 'page reglages' }, retour(), h('h1', {}, 'Sauvegarde'),
    h('div', { class: 'bloc' }, h('h2', {}, 'Mettre à l’abri'),
      h('p', {}, 'Tes tasses ne sont gardées que sur ce téléphone. Envoie de temps en temps une copie ailleurs, sur Drive par exemple.'),
      h('button', { type: 'button', class: 'plein large', onclick: sauvegarder, disabled: !app.etat.tasses.length }, 'Sauvegarder mon placard')),
    h('div', { class: 'bloc' }, h('h2', {}, 'Charger un placard'),
      enAttente
        ? confirmation()
        : [h('p', {}, 'Depuis un fichier créé par cette appli.'),
          h('label', { class: 'bouton fichier large' }, 'Choisir un fichier', h('input', { type: 'file', accept: '.txt,.json,text/plain,application/json', onchange: lire }))]),
    h('details', { class: 'bloc' }, h('summary', {}, 'Préparer un placard à offrir'),
      h('p', {}, `Le fichier contient ${pluriel(nombre, 'tasse')} avec photo et nom, sans aucun historique.`),
      h('label', { class: 'champ' }, 'Mot d’accueil', h('textarea', { rows: 4, maxlength: 600, oninput: (e) => { mot = e.target.value; } }, mot)),
      h('button', { type: 'button', class: 'large', disabled: !nombre, onclick: offrir }, 'Créer le fichier à offrir'))));
}
