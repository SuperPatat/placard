import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { servir, lancer, ouvrir, lire, recharger } from './aides.js';
import { tasse, sortie, refus, etat } from '../unit/aides.js';

let site, nav;
before(async () => { site = await servir(); nav = await lancer(); });
after(async () => { await nav.close(); site.fermer(); });

// Le 30 juin 2027 est un mercredi : la semaine va du 28 juin au 4 juillet.
const plein = () => etat({
  tasses: [...Array(31)].map((_, i) => tasse(`T${i}`)),
  sorties: ['T0', 'T0', 'T1', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6'].map((id, i) => sortie(id, i < 5 ? '2027-06-28' : '2027-06-30', i)).concat(sortie('T9', '2027-05-12')),
});
const titre = (page, nom) => page.getByRole('heading', { name: nom, exact: true }).waitFor();

test('la semaine et le mois donnent les bons totaux', async () => {
  const page = await ouvrir(nav, `${site.url}#stats`, { etat: plein() });
  await titre(page, '7 tasses sorties sur 31');
  await titre(page, '9 thés');
  assert.equal(await page.locator('.mini.sortie').count(), 7);
  assert.equal(await page.locator('.mini').count(), 31);
  assert.ok(await page.getByRole('button', { name: 'Période suivante' }).isDisabled());
  await page.getByRole('button', { name: 'Mois', exact: true }).click();
  await page.getByText('juin 2027').waitFor();
  await titre(page, '7 tasses sorties sur 31');
  await page.getByRole('button', { name: 'Période précédente' }).click();
  await page.getByText('mai 2027').waitFor();
  await titre(page, '1 tasse sortie sur 31');
  await titre(page, '1 thé');
  await page.getByRole('button', { name: 'Période précédente' }).click();
  await page.getByText('Aucun thé noté sur cette période.').waitFor();
  assert.deepEqual(page.erreurs, []);
});
test('ajouter une tasse change le total en cours, pas celui du mois passé', async () => {
  const e = plein();
  e.tasses.push(tasse('neuve', { presences: [{ debut: '2027-06-30', fin: null }] }));
  const page = await ouvrir(nav, `${site.url}#stats`, { etat: e });
  await titre(page, '7 tasses sorties sur 32');
  await page.getByRole('button', { name: 'Mois', exact: true }).click();
  await page.getByRole('button', { name: 'Période précédente' }).click();
  await titre(page, '1 tasse sortie sur 31');
});
test('sans tasse, les stats ne plantent pas', async () => {
  const page = await ouvrir(nav, `${site.url}#stats`);
  await page.getByText('Aucun thé noté sur cette période.').waitFor();
  assert.deepEqual(page.erreurs, []);
});

const aTrier = () => etat({
  tasses: [tasse('Londres'), tasse('Bleue')], sorties: [sortie('Londres', '2027-04-25'), sortie('Bleue', '2027-06-29')],
  refus: refus('Londres', '2027-05-10', '2027-05-20', '2027-06-10'),
});
test('se séparer d’une tasse la sort du placard, Annuler la ramène', async () => {
  const page = await ouvrir(nav, `${site.url}#tri`, { etat: aTrier() });
  await page.getByText('Une tasse que tu refuses à chaque fois.').waitFor();
  await page.getByText('Endormie depuis 66 jours').waitFor();
  await page.getByRole('button', { name: 'Je m’en sépare' }).click();
  await page.getByText('Rien à trier pour l’instant.').waitFor();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('button', { name: 'Je m’en sépare' }).click();
  await page.getByText('Rien à trier pour l’instant.').waitFor();
  await recharger(page);
  await page.locator('.retirees').getByRole('link', { name: 'Londres' }).waitFor();
  await page.goto(`${site.url}#placard`);
  await page.locator('.compteur').getByText('1 tasse', { exact: true }).waitFor();
});
test('garder une tasse la retire du tri pour deux mois', async () => {
  const page = await ouvrir(nav, `${site.url}#tri`, { etat: aTrier() });
  await page.getByRole('button', { name: 'Je la garde' }).click();
  await page.getByText('Rien à trier pour l’instant.').waitFor();
  await recharger(page);
  await page.getByText('Rien à trier pour l’instant.').waitFor();
  assert.equal((await lire(page)).tasses.find((t) => t.id === 'Londres').gardeeLe, '2027-06-30');
});
