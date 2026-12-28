import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { servir, lancer, ouvrir, lire, recharger, etagere } from './aides.js';
import { tasse, sortie, etat } from '../unit/aides.js';

let site, nav;
before(async () => { site = await servir(); nav = await lancer(); });
after(async () => { await nav.close(); site.fermer(); });
const img = (nom) => fileURLToPath(new URL(`./images/${nom}`, import.meta.url));
const compteur = (page, texte) => page.locator('.compteur').getByText(texte, { exact: true }).waitFor();

test('ajouter une tasse fait passer le compteur de 31 à 32', async () => {
  const page = await ouvrir(nav, site.url, { etat: etat({ tasses: [...Array(31)].map((_, i) => tasse(`T${i}`)), sorties: [...Array(31)].map((_, i) => sortie(`T${i}`, '2027-06-29')) }) });
  await compteur(page, '31 tasses');
  await page.getByRole('link', { name: 'Ajouter' }).click();
  await page.getByLabel('Choisir des photos').setInputFiles(img('grande.jpg'));
  await page.getByLabel('Nom de la tasse 1').fill('Toute neuve');
  await page.getByRole('button', { name: 'Ranger dans le placard' }).click();
  await compteur(page, '32 tasses');
  await recharger(page);
  await etagere(page, 'Pas encore sorties').getByText('Toute neuve').waitFor();
  const { photo } = (await lire(page)).tasses.find((t) => t.nom === 'Toute neuve');
  assert.equal(photo.type, 'image/jpeg');
  assert.ok(photo.taille < 300_000, `${photo.taille} octets`);
  assert.deepEqual(await etagere(page, 'Pas encore sorties').locator('img').evaluate((i) => [i.naturalWidth, i.naturalHeight]), [800, 800]);
  assert.deepEqual(page.erreurs, []);
});
test('une photo illisible n’arrête pas les autres et est nommée', async () => {
  const page = await ouvrir(nav, `${site.url}#ajout`);
  await page.getByLabel('Choisir des photos').setInputFiles([img('grande.jpg'), img('IMG_2.heic'), img('tournee.jpg')]);
  await page.getByText('IMG_2.heic').waitFor();
  await page.getByLabel('Nom de la tasse 2').waitFor();
  assert.equal(await page.getByLabel(/Nom de la tasse/).count(), 2);
  await page.getByRole('button', { name: 'Ranger dans le placard' }).click();
  await compteur(page, '2 tasses');
  assert.deepEqual((await lire(page)).tasses.map((t) => t.nom), ['Sans nom', 'Sans nom']);
});
test('une photo prise de côté est redressée', async () => {
  const page = await ouvrir(nav, `${site.url}#ajout`);
  await page.getByLabel('Choisir des photos').setInputFiles(img('tournee.jpg'));
  const image = page.locator('.brouillon img');
  await image.waitFor();
  const [haut, bas, taille] = await image.evaluate(async (i) => {
    await i.decode();
    const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(i, 0, 0);
    return [[...x.getImageData(100, 20, 1, 1).data], [...x.getImageData(100, 180, 1, 1).data], [c.width, c.height]];
  });
  assert.deepEqual(taille, [200, 200]);
  assert.ok(haut[0] > 180 && haut[2] < 80, `haut ${haut}`);
  assert.ok(bas[2] > 180 && bas[0] < 80, `bas ${bas}`);
});
test('une photo ajoutée par erreur peut être enlevée avant de ranger', async () => {
  const page = await ouvrir(nav, `${site.url}#ajout`);
  await page.getByLabel('Choisir des photos').setInputFiles([img('grande.jpg'), img('tournee.jpg')]);
  await page.getByLabel('Nom de la tasse 2').fill('Gardée');
  await page.getByRole('button', { name: 'Enlever la photo 1' }).click();
  assert.equal(await page.getByLabel('Nom de la tasse 1').inputValue(), 'Gardée');
});

const deux = () => etat({ tasses: [tasse('Bleue'), tasse('Rouge')], sorties: [sortie('Bleue', '2027-06-01')] });
const fiche = async (nom) => {
  const page = await ouvrir(nav, site.url, { etat: deux() });
  await page.locator('.placard').getByRole('link', { name: nom, exact: true }).click();
  await page.getByLabel('Nom', { exact: true }).waitFor();
  return page;
};
test('la fiche renomme, ajoute un thé oublié et en supprime un', async () => {
  const page = await fiche('Bleue');
  await page.getByLabel('Nom', { exact: true }).fill('Azur');
  await page.getByLabel('Nom', { exact: true }).press('Enter');
  await page.getByText('Nom enregistré').waitFor();
  await page.getByLabel('Date du thé').fill('2027-06-29');
  await page.getByRole('button', { name: 'Ajouter ce thé' }).click();
  await page.getByText('mardi 29 juin 2027').waitFor();
  await page.getByRole('button', { name: 'Supprimer le thé du mardi 1 juin 2027' }).click();
  await page.getByText('mardi 1 juin 2027').waitFor({ state: 'hidden' });
  await recharger(page);
  assert.equal(await page.getByLabel('Nom', { exact: true }).inputValue(), 'Azur');
  assert.deepEqual((await lire(page)).sorties.map((s) => s.jour), ['2027-06-29']);
});
test('la fiche refuse un thé dans le futur', async () => {
  const page = await fiche('Bleue');
  await page.getByLabel('Date du thé').fill('2027-07-02');
  await page.getByRole('button', { name: 'Ajouter ce thé' }).click();
  await page.getByText('Choisis une date, aujourd’hui au plus tard.').waitFor();
  assert.equal((await lire(page)).sorties.length, 1);
});
test('changer la photo depuis la fiche', async () => {
  const page = await fiche('Bleue');
  await page.getByLabel('Changer la photo').setInputFiles(img('grande.jpg'));
  await page.locator('.fiche .photo img').waitFor();
  assert.equal((await lire(page)).tasses.find((t) => t.id === 'Bleue').photo.type, 'image/jpeg');
});
test('retirer puis remettre une tasse suit le compteur et garde l’historique', async () => {
  const page = await fiche('Bleue');
  await page.getByRole('button', { name: 'Retirer du placard' }).click();
  await page.getByRole('button', { name: 'Remettre dans le placard' }).waitFor();
  await page.getByRole('link', { name: 'Retour au placard' }).click();
  await compteur(page, '1 tasse');
  await page.goto(`${site.url}#tasse/Bleue`);
  await page.getByRole('button', { name: 'Remettre dans le placard' }).click();
  await page.getByRole('link', { name: 'Retour au placard' }).click();
  await compteur(page, '2 tasses');
  assert.equal((await lire(page)).sorties.length, 1);
});
test('une fiche inconnue ramène au placard', async () => {
  const page = await ouvrir(nav, site.url, { etat: deux() });
  await page.goto(`${site.url}#tasse/inconnue`);
  await compteur(page, '2 tasses');
});
