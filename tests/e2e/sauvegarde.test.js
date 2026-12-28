import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { servir, lancer, ouvrir, lire, recharger, etagere } from './aides.js';
import { tasse, sortie, refus, etat } from '../unit/aides.js';

let site, nav;
before(async () => { site = await servir(); nav = await lancer(); });
after(async () => { await nav.close(); site.fermer(); });

const grande = fileURLToPath(new URL('./images/grande.jpg', import.meta.url));
const plein = () => etat({ tasses: ['Bleue', 'Rouge'].map((id) => tasse(id)), sorties: [sortie('Bleue', '2027-06-29')], refus: refus('Rouge', '2027-06-28') });
const telecharger = async (page, bouton) => {
  const [t] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: bouton }).click()]);
  return { nom: t.suggestedFilename(), chemin: await t.path() };
};
const fichier = (texte) => ({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from(texte) });

test('sauvegarder puis restaurer ailleurs rend le même placard', async () => {
  const page = await ouvrir(nav, site.url, { etat: plein() });
  await page.goto(`${site.url}#tasse/Bleue`);
  await page.getByLabel('Changer la photo').setInputFiles(grande);
  await page.locator('.fiche .photo img').waitFor();
  await page.goto(`${site.url}#placard`);
  await page.getByRole('link', { name: 'Sauvegarde', exact: true }).click();
  const { nom, chemin } = await telecharger(page, 'Sauvegarder mon placard');
  assert.equal(nom, 'placard-2027-06-30.txt');
  const ailleurs = await ouvrir(nav, site.url);
  await ailleurs.getByRole('link', { name: 'Charger un placard' }).click();
  await ailleurs.getByLabel('Choisir un fichier').setInputFiles(chemin);
  await ailleurs.locator('.compteur').getByText('2 tasses').waitFor();
  const [a, b] = [await lire(page), await lire(ailleurs)];
  assert.ok(a.tasses.find((t) => t.id === 'Bleue').photo.taille > 1000);
  assert.deepEqual([b.tasses, b.sorties, b.refus], [a.tasses, a.sorties, a.refus]);
  assert.deepEqual(ailleurs.erreurs, []);
});
test('restaurer sur un placard plein demande confirmation', async () => {
  const page = await ouvrir(nav, `${site.url}#reglages`, { etat: plein() });
  const { chemin } = await telecharger(page, 'Sauvegarder mon placard');
  const autre = await ouvrir(nav, `${site.url}#reglages`, { etat: etat({ tasses: ['a', 'b', 'c'].map((id) => tasse(id)) }) });
  await autre.getByLabel('Choisir un fichier').setInputFiles(chemin);
  await autre.getByText('Remplacer tes 3 tasses par les 2 du fichier ?').waitFor();
  await autre.getByRole('button', { name: 'Ne rien changer' }).click();
  assert.equal((await lire(autre)).tasses.length, 3);
  await autre.getByLabel('Choisir un fichier').setInputFiles(chemin);
  await autre.getByRole('button', { name: 'Remplacer', exact: true }).click();
  await autre.locator('.compteur').getByText('2 tasses').waitFor();
});
test('un fichier abîmé laisse le placard intact', async () => {
  const page = await ouvrir(nav, `${site.url}#reglages`, { etat: plein() });
  const { chemin } = await telecharger(page, 'Sauvegarder mon placard');
  await page.getByText('Placard sauvegardé.').waitFor(); // sinon ce message peut recouvrir le suivant
  const bon = await readFile(chemin, 'utf8');
  for (const mauvais of ['n’importe quoi', bon.slice(0, -40)]) {
    await page.getByLabel('Choisir un fichier').setInputFiles(fichier(mauvais));
    const refuse = page.getByText('Ce fichier n’est pas une sauvegarde du placard.');
    await refuse.waitFor();
    await page.clock.fastForward(8100);
    await refuse.waitFor({ state: 'hidden' });
  }
  await recharger(page);
  const e = await lire(page);
  assert.deepEqual([e.tasses.length, e.sorties.length, e.refus.length], [2, 1, 1]);
});
test('un placard offert arrive avec son mot, sans historique', async () => {
  const page = await ouvrir(nav, `${site.url}#reglages`, { etat: plein() });
  await page.getByText('Préparer un placard à offrir').click();
  await page.getByLabel('Mot d’accueil').fill('Bon thé !\nÀ bientôt');
  const { chemin } = await telecharger(page, 'Créer le fichier à offrir');
  assert.equal((await lire(page)).meta.derniereSauvegarde, null);
  const ailleurs = await ouvrir(nav, `${site.url}#reglages`);
  await ailleurs.getByLabel('Choisir un fichier').setInputFiles(chemin);
  await ailleurs.getByText('Bon thé !').waitFor();
  assert.ok(await ailleurs.locator('#menu').isHidden());
  await ailleurs.getByRole('button', { name: 'Ouvrir le placard' }).click();
  await etagere(ailleurs, 'Pas encore sorties').getByText('Bleue').waitFor();
  await recharger(ailleurs);
  await ailleurs.locator('.compteur').getByText('2 tasses').waitFor();
  assert.equal((await lire(ailleurs)).sorties.length, 0);
});
test('le rappel mensuel disparaît après une sauvegarde', async () => {
  const page = await ouvrir(nav, site.url, { etat: { ...plein(), meta: { ...plein().meta, premierJour: '2027-05-31' } } });
  await page.locator('.rappel').getByRole('link').click();
  await telecharger(page, 'Sauvegarder mon placard');
  await page.getByText('Placard sauvegardé.').waitFor();
  await page.goto(`${site.url}#placard`);
  await page.locator('.compteur').waitFor();
  assert.equal(await page.locator('.rappel').count(), 0);
});
test('sur téléphone, un partage annulé ne vaut pas sauvegarde', async () => {
  const page = await ouvrir(nav, `${site.url}#reglages`, { etat: plein(), isMobile: true });
  await page.evaluate(() => {
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => { window.partage = files[0].name; if (window.annule) throw new DOMException('non', 'AbortError'); };
    window.annule = true;
  });
  const bouton = page.getByRole('button', { name: 'Sauvegarder mon placard' });
  await bouton.click();
  await page.waitForFunction(() => window.partage === 'placard-2027-06-30.txt');
  await page.waitForTimeout(100);
  assert.equal((await lire(page)).meta.derniereSauvegarde, null);
  await page.evaluate(() => { window.annule = false; });
  await bouton.click();
  await page.getByText('Placard sauvegardé.').waitFor();
  assert.equal((await lire(page)).meta.derniereSauvegarde, '2027-06-30');
});
