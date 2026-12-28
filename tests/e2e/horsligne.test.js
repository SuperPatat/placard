import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { servir, lancer, ouvrir, lire, recharger, attendre, taper } from './aides.js';
import { tasse, etat } from '../unit/aides.js';

const RACINE = new URL('../../', import.meta.url);
let nav;
before(async () => { nav = await lancer(); });
after(async () => { await nav.close(); });
const actif = (page) => page.evaluate(async () => { await navigator.serviceWorker.ready; });

test('tous les fichiers du site sont dans la liste hors ligne', async () => {
  const sw = await readFile(new URL('sw.js', RACINE), 'utf8');
  for (const dossier of ['js', 'js/vues', 'css', 'fonts', 'icons']) {
    for (const f of await readdir(new URL(dossier, RACINE), { withFileTypes: true })) {
      if (f.isFile() && !f.name.endsWith('.txt')) assert.ok(sw.includes(`'${dossier}/${f.name}'`), `${dossier}/${f.name}`);
    }
  }
});
test('sans réseau, l’appli s’ouvre et note un thé, sans rien demander ailleurs', async (t) => {
  const site = await servir();
  t.after(site.fermer);
  const page = await ouvrir(nav, site.url, { etat: etat({ tasses: [tasse('Bleue')] }), serviceWorkers: 'allow' });
  const demandes = [];
  page.context().on('request', (r) => demandes.push(r.url()));
  await actif(page);
  await recharger(page);
  site.fermer();
  await recharger(page);
  await taper(page.getByRole('button', { name: 'Je la prends' }));
  await page.getByText('Bleue, noté !').waitFor();
  for (const vue of ['stats', 'tri', 'ajout', 'reglages', 'tasse/Bleue', 'placard']) {
    await page.goto(`${site.url}#${vue}`);
    await page.locator('#vue > *').first().waitFor();
  }
  assert.ok(await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px Gabarito'); }));
  assert.equal((await lire(page)).sorties.length, 1);
  assert.deepEqual(demandes.filter((u) => /^http/.test(u) && !u.startsWith(site.url)), []);
  assert.deepEqual(page.erreurs, []);
});
test('une nouvelle version arrive sans perdre les tasses', async (t) => {
  const site = await servir();
  t.after(site.fermer);
  const page = await ouvrir(nav, site.url, { etat: etat({ tasses: [tasse('Bleue')] }), serviceWorkers: 'allow' });
  await actif(page);
  await recharger(page);
  site.remplacer['sw.js'] = (s) => s.replace(/VERSION = '[^']+'/, "VERSION = 'essai'");
  site.remplacer['index.html'] = (s) => s.replace('<title>Placard</title>', '<title>Placard neuf</title>');
  await recharger(page);
  await attendre(async () => (await page.evaluate(() => caches.keys())).join() === 'placard-essai', 'nouvelle version');
  await recharger(page);
  assert.equal(await page.title(), 'Placard neuf');
  await page.locator('.compteur').getByText('1 tasse', { exact: true }).waitFor();
});
test('le manifeste permet l’installation', async () => {
  const m = JSON.parse(await readFile(new URL('manifest.webmanifest', RACINE), 'utf8'));
  assert.deepEqual([m.short_name, m.display, m.start_url, m.scope], ['Placard', 'standalone', './', './']);
  assert.deepEqual(m.icons.map((i) => [i.sizes, i.purpose]), [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]);
  for (const i of m.icons) {
    const png = await readFile(new URL(i.src, RACINE));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes);
  }
});
