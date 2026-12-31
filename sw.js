// À changer à chaque mise en ligne : c'est ce qui fait arriver la nouvelle version sur les téléphones.
const VERSION = '3';
const CACHE = `placard-${VERSION}`;
const FICHIERS = [
  './', 'manifest.webmanifest', 'css/style.css', 'fonts/gabarito.woff2',
  'icons/icone-192.png', 'icons/icone-512.png', 'icons/masquable-512.png',
  'js/app.js', 'js/cadrage.js', 'js/dates.js', 'js/dom.js', 'js/photos.js', 'js/regles.js', 'js/sauvegarde.js', 'js/stats.js', 'js/stockage.js',
  'js/vues/accueil.js', 'js/vues/ajout.js', 'js/vues/cadrage.js', 'js/vues/fiche.js', 'js/vues/reglages.js', 'js/vues/stats.js', 'js/vues/tri.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

// Les pages déjà ouvertes ont chargé tous leurs modules : supprimer l'ancien cache ne les gêne pas.
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Tous les sites d'un même compte GitHub Pages partagent leurs caches : ne toucher qu'aux nôtres.
    for (const nom of await caches.keys()) if (nom.startsWith('placard-') && nom !== CACHE) await caches.delete(nom);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cle = e.request.mode === 'navigate' ? './' : e.request;
    return await cache.match(cle, { ignoreSearch: true }) ?? fetch(e.request);
  })());
});
