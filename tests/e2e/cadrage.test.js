import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { servir, lancer, ouvrir, taper, doubleAppui, attendre, lire } from './aides.js';
import { tasse, etat } from '../unit/aides.js';

let site, nav;
before(async () => { site = await servir(); nav = await lancer(); });
after(async () => { await nav.close(); site.fermer(); });
const img = (nom) => fileURLToPath(new URL(`./images/${nom}`, import.meta.url));
const ouvrirCadrage = async (fichiers) => {
  const page = await ouvrir(nav, `${site.url}#ajout`);
  await page.getByLabel('Choisir des photos').setInputFiles(fichiers);
  await page.locator('dialog canvas').waitFor();
  await page.waitForTimeout(100);
  return page;
};
const valider = (page) => taper(page.getByRole('button', { name: 'Valider le cadrage' }));
const teinte = ([r, , b]) => (r > 180 && b < 90 ? 'rouge' : b > 180 && r < 90 ? 'bleu' : 'clair');
/** Couleurs en haut, au milieu et en bas de l'image obtenue. */
const bandes = async (page) => (await page.locator('.brouillon img').first().evaluate(async (i) => {
  await i.decode();
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(i, 0, 0);
  return [0.03, 0.5, 0.97].map((k) => [...x.getImageData(c.width / 2, Math.floor(c.height * k), 1, 1).data]);
})).map(teinte);
const glisser = async (page, dx, dy) => {
  const b = await page.locator('dialog canvas').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
};

test('sans rien toucher, la photo est cadrée au centre', async () => {
  const page = await ouvrirCadrage(img('haute.jpg'));
  await valider(page);
  assert.deepEqual(await bandes(page), ['clair', 'clair', 'clair']);
  assert.deepEqual(page.erreurs, []);
});
test('glisser vers le haut garde le pied de la tasse', async () => {
  const page = await ouvrirCadrage(img('haute.jpg'));
  await glisser(page, 0, -400);
  await valider(page);
  assert.deepEqual(await bandes(page), ['clair', 'clair', 'rouge']);
});
test('dézoomer fait tenir une tasse très haute en entier', async () => {
  const page = await ouvrirCadrage(img('haute.jpg'));
  await page.getByLabel('Zoom', { exact: true }).fill('0');
  await valider(page);
  assert.deepEqual(await bandes(page), ['bleu', 'clair', 'rouge']);
});
test('pincer avec deux doigts change le zoom', async () => {
  const page = await ouvrirCadrage(img('haute.jpg'));
  const b = await page.locator('dialog canvas').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const doigts = (type, e) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x - e, y, id: 0 }, { x: x + e, y, id: 1 }] });
  await doigts('touchStart', 140);
  for (const e of [110, 80, 50, 30]) await doigts('touchMove', e);
  await doigts('touchEnd');
  assert.equal(await page.getByLabel('Zoom', { exact: true }).inputValue(), '0');
  await valider(page);
  assert.deepEqual(await bandes(page), ['bleu', 'clair', 'rouge']);
});
test('au clavier, les flèches déplacent la photo', async () => {
  const page = await ouvrirCadrage(img('haute.jpg'));
  await page.locator('dialog canvas').focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowDown');
  await valider(page);
  assert.deepEqual(await bandes(page), ['clair', 'clair', 'rouge']);
});
test('une photo peut être écartée sans perdre les suivantes', async () => {
  const page = await ouvrirCadrage([img('haute.jpg'), img('grande.jpg')]);
  await page.getByText('Photo 1 sur 2').waitFor();
  await taper(page.getByRole('button', { name: 'Ne pas garder' }));
  await page.getByText('Photo 2 sur 2').waitFor();
  await valider(page);
  await page.getByLabel('Nom de la tasse 1').waitFor();
  assert.equal(await page.getByLabel(/Nom de la tasse/).count(), 1);
});
test('un double appui ne valide pas la photo suivante', async () => {
  const page = await ouvrirCadrage([img('haute.jpg'), img('tournee.jpg')]);
  await doubleAppui(page.getByRole('button', { name: 'Valider le cadrage' }));
  await page.getByText('Photo 2 sur 2').waitFor();
  assert.ok(await page.locator('dialog').isVisible());
});
test('depuis la fiche, renoncer garde l’ancienne photo', async () => {
  const page = await ouvrir(nav, site.url, { etat: etat({ tasses: [tasse('a')] }) });
  await page.goto(`${site.url}#tasse/a`);
  await page.getByLabel('Changer la photo').setInputFiles(img('haute.jpg'));
  await page.locator('dialog canvas').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal((await lire(page)).tasses[0].photo, null);
  await page.getByLabel('Changer la photo').setInputFiles(img('haute.jpg'));
  await valider(page);
  await attendre(async () => (await lire(page)).tasses[0].photo !== null, 'photo changée');
});
test('l’écran tient sans défiler sur un petit téléphone', async () => {
  const page = await ouvrirCadrage(img('haute.jpg'));
  await page.setViewportSize({ width: 320, height: 560 });
  await page.waitForTimeout(150);
  const b = await page.getByRole('button', { name: 'Valider le cadrage' }).boundingBox();
  assert.ok(b.y + b.height <= 560, `bas du bouton à ${b.y + b.height}`);
  const c = await page.locator('dialog canvas').boundingBox();
  assert.ok(Math.abs(c.width - c.height) < 1 && c.width > 180, JSON.stringify(c));
});
