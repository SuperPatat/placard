import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { servir, lancer, ouvrir, lire, recharger, etagere } from './aides.js';
import { tasse, sortie, etat } from '../unit/aides.js';

let site, nav;
before(async () => { site = await servir(); nav = await lancer(); });
after(async () => { await nav.close(); site.fermer(); });

const trois = () => etat({ tasses: ['Bleue', 'Rouge', 'Verte'].map((id) => tasse(id)), sorties: [sortie('Bleue', '2027-05-01'), sortie('Rouge', '2027-06-20'), sortie('Verte', '2027-06-29')] });
const placard = (page) => page.locator('.placard');
const noter = (page, nom) => placard(page).getByRole('button', { name: `Noter ${nom}`, exact: true });

test('toucher une tasse la note pour de bon', async () => {
  const page = await ouvrir(nav, site.url, { etat: trois() });
  await etagere(page, 'Endormies depuis un mois').getByText('Bleue').waitFor();
  await noter(page, 'Bleue').click();
  await page.getByText('Bleue, noté !').waitFor();
  await recharger(page);
  await etagere(page, 'Sorties cette semaine').getByText('Bleue').waitFor();
  assert.equal(await etagere(page, 'Endormies depuis un mois').count(), 0);
  assert.deepEqual(page.erreurs, []);
});
test('Annuler efface le thé', async () => {
  const page = await ouvrir(nav, site.url, { etat: trois() });
  await page.getByRole('button', { name: 'Je la prends' }).click();
  await page.getByText('Bleue, noté !').waitFor();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await etagere(page, 'Endormies depuis un mois').getByText('Bleue').waitFor();
  assert.equal((await lire(page)).sorties.length, 3);
});
test('le message d’annulation disparaît après 8 secondes', async () => {
  const page = await ouvrir(nav, site.url, { etat: trois() });
  await noter(page, 'Rouge').click();
  await page.getByText('Rouge, noté !').waitFor();
  await page.clock.fastForward(8100);
  await page.getByText('Rouge, noté !').waitFor({ state: 'hidden' });
});
test('un double appui ne compte qu’un thé, deux thés espacés en comptent deux', async () => {
  const page = await ouvrir(nav, site.url, { etat: trois() });
  await noter(page, 'Rouge').dblclick();
  await page.getByText('Rouge, noté !').waitFor();
  await page.waitForTimeout(200);
  assert.equal((await lire(page)).sorties.length, 4);
  await page.clock.fastForward(3000);
  await noter(page, 'Rouge').click();
  await page.waitForFunction(async () => (await (await import('./js/stockage.js')).lireEtat('2000-01-01')).sorties.length === 5);
});
test('« Une autre » refuse la tasse pour la journée', async () => {
  const page = await ouvrir(nav, site.url, { etat: trois() });
  const heros = page.locator('.proposition');
  for (const nom of ['Bleue', 'Rouge', 'Verte']) {
    await heros.getByText(nom, { exact: true }).waitFor();
    await heros.getByRole('button', { name: 'Une autre' }).click();
  }
  await heros.getByText('Tu as fait le tour pour aujourd’hui.').waitFor();
  await recharger(page);
  await heros.getByText('Tu as fait le tour pour aujourd’hui.').waitFor();
  assert.equal((await lire(page)).refus.length, 3);
});
test('la tasse du jour reste la même après rechargement', async () => {
  const page = await ouvrir(nav, site.url, { etat: etat({ tasses: [...Array(20)].map((_, i) => tasse(`T${i}`)) }) });
  const nom = () => page.locator('.proposition .nom').textContent();
  const avant = await nom();
  for (let i = 0; i < 4; i++) { await recharger(page); assert.equal(await nom(), avant); }
});
test('au réveil le lendemain, l’accueil est à jour', async () => {
  const page = await ouvrir(nav, site.url, { heure: '2027-06-30T23:50:00', etat: trois() });
  await page.locator('.proposition').getByRole('button', { name: 'Une autre' }).click();
  await page.locator('.proposition').getByText('Rouge', { exact: true }).waitFor();
  await page.clock.setSystemTime(new Date('2027-07-01T00:10:00+02:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.locator('.proposition').getByText('Bleue', { exact: true }).waitFor();
  await noter(page, 'Verte').click();
  await page.getByText('Verte, noté !').waitFor();
  assert.equal((await lire(page)).sorties.filter((s) => s.jour === '2027-07-01').length, 1);
});
test('un nom piégé ou très long reste du texte et ne déborde pas', async () => {
  const piege = '<img src=x onerror=alert(1)>', long = 'W'.repeat(40);
  const page = await ouvrir(nav, site.url, { etat: etat({ tasses: [tasse('a', { nom: piege }), tasse('b', { nom: long })] }) });
  await placard(page).getByText(piege).waitFor();
  assert.equal(await page.locator('img[src="x"]').count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
test('le placard vide invite à ajouter une tasse', async () => {
  const page = await ouvrir(nav, site.url);
  await page.getByText('Ton placard est vide').waitFor();
  await page.getByRole('link', { name: 'Ajouter une tasse' }).waitFor();
  assert.deepEqual(page.erreurs, []);
});
test('le compteur s’accorde', async () => {
  const page = await ouvrir(nav, site.url, { etat: etat({ tasses: [tasse('a')] }) });
  await placard(page).locator('.compteur').getByText('1 tasse', { exact: true }).waitFor();
});
test('si l’écriture échoue, rien n’est noté et c’est dit', async () => {
  const page = await ouvrir(nav, site.url, { etat: trois() });
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('plein', 'QuotaExceededError'); }; });
  await noter(page, 'Bleue').click();
  await page.getByText('n’a pas pu être enregistré').waitFor();
  await etagere(page, 'Endormies depuis un mois').getByText('Bleue').waitFor();
});
