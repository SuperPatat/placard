import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { servir, lancer, ouvrir, lire, taper, doubleAppui, attendre } from './aides.js';
import { tasse, sortie, refus, etat } from '../unit/aides.js';

let site, nav;
before(async () => { site = await servir(); nav = await lancer(); });
after(async () => { await nav.close(); site.fermer(); });
const grande = fileURLToPath(new URL('./images/grande.jpg', import.meta.url));
const noms = ['A', 'B', 'C', 'D', 'E', 'F'];
const jours = ['2027-05-01', '2027-05-02', '2027-05-03', '2027-05-04', '2027-05-05', '2027-05-06'];
const six = () => etat({ tasses: noms.map((id) => tasse(id)), sorties: noms.map((id, i) => sortie(id, jours[i])) });
async function ouvrirFiche(options) {
  const page = await ouvrir(nav, site.url, options);
  await page.goto(`${site.url}#tasse/A`); // après remplissage : une fiche inconnue ramène au placard
  await page.locator('.fiche').waitFor();
  return page;
}
const bouton = (page, name) => page.getByRole('button', { name, exact: true });

test('double appui sur « Je la prends » : un seul thé', async () => {
  const page = await ouvrir(nav, site.url, { etat: six() });
  await doubleAppui(bouton(page, 'Je la prends'));
  assert.equal((await lire(page)).sorties.length, 7);
});
test('double appui sur une photo du placard : un seul thé', async () => {
  const page = await ouvrir(nav, site.url, { etat: six() });
  await doubleAppui(bouton(page, 'Noter B'));
  assert.equal((await lire(page)).sorties.length, 7);
});
test('double appui sur « Une autre » : un seul refus', async () => {
  const page = await ouvrir(nav, site.url, { etat: six() });
  await doubleAppui(bouton(page, 'Une autre'));
  assert.equal((await lire(page)).refus.length, 1);
});
test('double appui sur « Je m’en sépare » : une seule tasse partie', async () => {
  const e = etat({ tasses: ['A', 'B', 'C'].map((id) => tasse(id)), refus: ['A', 'B', 'C'].flatMap((id) => refus(id, ...jours.slice(0, 3))) });
  const page = await ouvrir(nav, `${site.url}#tri`, { etat: e });
  await doubleAppui(bouton(page, 'Je m’en sépare').first());
  assert.equal((await lire(page)).tasses.filter((t) => t.presences[0].fin).length, 1);
});
test('double appui sur « Supprimer » et « Ajouter ce thé » : un seul effet', async () => {
  const page = await ouvrirFiche({ etat: etat({ tasses: [tasse('A')], sorties: jours.map((j) => sortie('A', j)) }) });
  await doubleAppui(page.getByRole('button', { name: /^Supprimer/ }).first());
  assert.equal((await lire(page)).sorties.length, 5);
  await doubleAppui(bouton(page, 'Ajouter ce thé'));
  assert.equal((await lire(page)).sorties.length, 6);
});
test('feuilleter vite les périodes reste possible', async () => {
  const page = await ouvrir(nav, `${site.url}#stats`, { etat: six() });
  await taper(bouton(page, 'Mois'));
  for (let i = 0; i < 3; i++) await bouton(page, 'Période précédente').click();
  await page.getByText('mars 2027').waitFor();
});

const exporter = (page, options) => page.evaluate(async (o) => {
  const { exporter: ex } = await import('./js/sauvegarde.js');
  const { lireEtat } = await import('./js/stockage.js');
  return ex(await lireEtat('2027-01-01'), o);
}, options);
test('remplacer le placard dit ce qui sera perdu et peut être annulé', async () => {
  const page = await ouvrirFiche({ etat: six() });
  await page.getByLabel('Changer la photo').setInputFiles(grande);
  await page.getByText('Photo changée.').waitFor();
  const avant = await lire(page);
  const cadeau = await exporter(page, { jour: '2027-02-14', sansHistorique: true });
  await page.goto(`${site.url}#reglages`);
  await page.getByLabel('Choisir un fichier').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from(cadeau) });
  await page.getByText('Les 6 thés notés ici seront effacés. Le fichier date du 14 février 2027 et n’en contient aucun.').waitFor();
  await bouton(page, 'Sauvegarder avant').waitFor();
  await taper(bouton(page, 'Remplacer'));
  await page.getByText('Placard remplacé.').waitFor();
  assert.equal((await lire(page)).sorties.length, 0);
  await taper(bouton(page, 'Annuler'));
  await attendre(async () => (await lire(page)).sorties.length === 6, 'historique revenu');
  const apres = await lire(page);
  assert.deepEqual([apres.tasses, apres.sorties, apres.refus], [avant.tasses, avant.sorties, avant.refus]);
  await page.goto(`${site.url}#tasse/A`);
  assert.equal(await page.locator('.portrait img').evaluate(async (i) => { await i.decode(); return i.naturalWidth; }), 800);
});

const nom = async (page) => (await lire(page)).tasses.find((t) => t.id === 'A');
test('un nom saisi survit à « Retirer du placard »', async () => {
  const page = await ouvrirFiche({ etat: six() });
  await page.getByLabel('Nom', { exact: true }).fill('Azur');
  await taper(bouton(page, 'Retirer du placard'));
  await bouton(page, 'Remettre dans le placard').waitFor();
  const t = await nom(page);
  assert.deepEqual([t.nom, t.presences[0].fin], ['Azur', '2027-06-30']);
});
test('nom et photo changés en même temps sont gardés tous les deux', async () => {
  const page = await ouvrirFiche({ etat: six() });
  await page.getByLabel('Nom', { exact: true }).fill('Azur');
  await page.getByLabel('Changer la photo').setInputFiles(grande);
  await page.getByLabel('Nom', { exact: true }).fill('Azur clair');
  await page.locator('.portrait img').waitFor();
  assert.equal(await page.getByLabel('Nom', { exact: true }).inputValue(), 'Azur clair');
  await page.getByLabel('Nom', { exact: true }).press('Enter');
  await page.getByText('Nom enregistré').waitFor();
  const t = await nom(page);
  assert.equal(t.nom, 'Azur clair');
  assert.equal(t.photo.type, 'image/jpeg');
  await taper(bouton(page, 'Annuler'));
  await attendre(async () => (await nom(page)).nom !== 'Azur clair', 'nom annulé');
  assert.equal((await nom(page)).photo.type, 'image/jpeg');
});

test('deux fenêtres ouvertes restent d’accord', async () => {
  const un = await ouvrir(nav, site.url, { etat: six() });
  const deux = await un.context().newPage();
  await deux.goto(site.url);
  await bouton(deux, 'Noter B').click();
  await un.locator('section.etagere', { hasText: 'Sorties cette semaine' }).getByText('B', { exact: true }).waitFor();
});
test('si le navigateur ferme la base, l’appli la rouvre', async () => {
  const page = await ouvrir(nav, site.url, { etat: six() });
  await page.evaluate(() => {
    const origine = IDBDatabase.prototype.transaction;
    let fait = false;
    IDBDatabase.prototype.transaction = function (...a) { if (!fait) { fait = true; this.close(); } return origine.apply(this, a); };
  });
  await taper(bouton(page, 'Noter B'));
  await page.getByText('B, noté !').waitFor();
  assert.equal((await lire(page)).sorties.length, 7);
});
test('une sauvegarde ratée le dit', async () => {
  const page = await ouvrir(nav, `${site.url}#reglages`, { etat: six() });
  await page.evaluate(() => { window.File = class { constructor() { throw new Error('mémoire'); } }; });
  await taper(bouton(page, 'Sauvegarder mon placard'));
  await page.getByText('La sauvegarde n’a pas pu être créée.').waitFor();
  assert.equal((await lire(page)).meta.derniereSauvegarde, null);
});
