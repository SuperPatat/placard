# Placard

Une petite appli web pour faire tourner ses tasses à thé : noter celle qu'on prend, en réveiller une endormie, voir ses stats, faire le tri.

Tout reste dans le navigateur (IndexedDB). Aucun compte, aucun serveur, aucune requête vers un autre site.

## Essayer en local

    python3 -m http.server 8000

puis ouvrir `http://localhost:8000`.

## Tester

    npm install
    npx playwright install chromium
    npm test
    npm run test:e2e

## Mettre en ligne

Changer `VERSION` dans `sw.js`, puis envoyer sur `main`. Un fichier ajouté doit aussi entrer dans la liste de `sw.js` (un test le vérifie).

Ne jamais changer l'adresse du site : les données des téléphones y sont attachées.
