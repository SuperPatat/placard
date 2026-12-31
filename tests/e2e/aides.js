import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const RACINE = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

/** Sert l'appli sous /placard/, comme GitHub Pages. `remplacer` permet de simuler une nouvelle version. */
export async function servir(remplacer = {}) {
  const serveur = http.createServer(async (req, res) => {
    const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const fichier = chemin === '/placard/' ? 'index.html' : normalize(chemin.replace(/^\/placard\//, ''));
    try {
      if (!chemin.startsWith('/placard/') || fichier.startsWith('..')) throw new Error('hors du site');
      let corps = await readFile(join(RACINE, fichier));
      if (remplacer[fichier]) corps = remplacer[fichier](corps.toString());
      res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(corps);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => serveur.listen(0, ok));
  const origine = `http://localhost:${serveur.address().port}`;
  return { origine, url: `${origine}/placard/`, remplacer, fermer: () => { serveur.closeAllConnections(); serveur.close(); } };
}

export const lancer = () => chromium.launch();

export async function ouvrir(navigateur, url, { heure = '2027-06-30T10:00:00', etat, ...options } = {}) {
  const contexte = await navigateur.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Paris', locale: 'fr-FR', serviceWorkers: 'block', hasTouch: true, ...options });
  const page = await contexte.newPage();
  page.erreurs = [];
  page.on('pageerror', (e) => page.erreurs.push(e.message));
  await page.clock.install({ time: new Date(`${heure}+02:00`) });
  await page.goto(url);
  await page.locator('#vue > *').first().waitFor();
  if (etat) {
    await remplir(page, etat);
    await page.reload();
    await page.locator('#vue > *').first().waitFor();
  }
  return page;
}

export const remplir = (page, etat) => page.evaluate(async (e) => (await import('./js/stockage.js')).remplacerTout(e), etat);
export const lire = (page) => page.evaluate(async () => {
  const e = await (await import('./js/stockage.js')).lireEtat('2000-01-01');
  return { ...e, tasses: e.tasses.map((t) => ({ ...t, photo: t.photo && { type: t.photo.type, taille: t.photo.size } })) };
});
export const recharger = async (page) => { await page.reload(); await page.locator('#vue > *').first().waitFor(); };
/** Attend qu'une condition asynchrone devienne vraie (waitForFunction n'attend pas les promesses de façon fiable). */
export async function attendre(condition, quoi, delai = 10000) {
  const fin = Date.now() + delai;
  while (!await condition()) {
    if (Date.now() > fin) throw new Error(`Toujours pas : ${quoi}`);
    await new Promise((ok) => setTimeout(ok, 50));
  }
}
/** Choisit des photos puis valide le cadrage proposé pour chacune des `n` photos lisibles. */
export async function ajouterPhotos(page, champ, fichiers, n = [fichiers].flat().length) {
  await page.getByLabel(champ).setInputFiles(fichiers);
  const titre = page.locator('dialog p');
  for (let i = 1; i <= n; i++) {
    const avant = await titre.textContent();
    await taper(page.getByRole('button', { name: 'Valider le cadrage' }));
    if (i < n) await attendre(async () => (await titre.textContent().catch(() => avant)) !== avant, 'photo suivante');
  }
  await page.locator('dialog').waitFor({ state: 'detached' });
}
/** Un appui humain : assez loin du précédent pour ne pas passer pour un double appui. */
export async function taper(cible) {
  await cible.page().clock.fastForward(700);
  await cible.click();
}
/** Deux appuis du doigt au même endroit, à 150 ms d'écart. */
export async function doubleAppui(cible) {
  const page = cible.page();
  await page.clock.fastForward(8200); // le message précédent ne recouvre plus rien
  await cible.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const b = await cible.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(150);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(250);
}
export const etagere = (page, titre) => page.locator('section.etagere', { has: page.getByRole('heading', { name: titre }) });
