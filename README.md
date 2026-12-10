# MCN Volaille

Site vitrine de MCN Volaille – grossiste en volaille 100 % halal pour les professionnels (Belgique et Luxembourg), publié sur https://mcn-volaille.be (GitHub Pages).

- `docs/` : le site en ligne (copie statique de la boutique Shopify rjs1zp-00.myshopify.com).
- `docs/images/` : toutes les images en WebP, nom SEO, plusieurs tailles (jusqu'à la taille d'origine, jamais agrandies).
- `images-originales/` : les images d'origine en pleine résolution.
- `outils/` : scripts pour refaire la copie. Noms SEO et textes alternatifs des images : `outils/images.json`.
- Balises SEO de chaque page (title, meta description, Open Graph, H1, noindex) : `outils/seo.json`, appliquées par `outils/seo.mjs` (lancé à la fin de `copier-site.mjs`, ou seul avec `node seo.mjs`). Pages en noindex (doublons) : `/collections`, `/collections/all`, `/collections/frontpage`, 404. Données structurées : fiche entreprise (adresse, téléphone) sur l'accueil ; blocs Produit retirés (prix 0,00 € et « épuisé »). `seo.mjs` retire aussi les filtres « Disponibilité » et « Prix » des collections (site vitrine) et place, sur ordinateur, le bouton « Nous contacter » des fiches sous la description.
- Carte « Où nous trouver » de l'accueil : `outils/carte.mjs` (comme BVM Rénovation, sans le contour rouge). Plan OpenStreetMap, Belgique + Luxembourg entourés en or (`outils/zone-livraison.json`, Natural Earth, copié dans `docs/assets/`), point sur l'entrepôt.
- Icône du site (favicon, pour Google et les navigateurs) : `outils/icone.mjs`, lancé à la fin de `copier-site.mjs`. Fichiers dans `outils/icone/` (faits à partir du logo, fond blanc, tailles multiples de 48 comme Google le demande). Le fichier `googlea3de6977d44866e9.html` valide le site dans la Search Console : ne pas l'enlever.

## Mettre le site à jour après un changement sur Shopify

```bash
cd outils
npm install
node copier-site.mjs --frais
node verifier.mjs
```

Une nouvelle image sur Shopify : lui donner un nom SEO et un texte alternatif dans `outils/images.json` (le script liste celles qui manquent), puis relancer.
Puis envoyer les changements sur GitHub (`git add -A`, `git commit`, `git push`).

## Nom de domaine

mcn-volaille.be (OVH). Zone DNS : 4 entrées A vers GitHub (185.199.108.153, .109, .110, .111) et www en CNAME vers benoudamohamedpro-commits.github.io. Les MX (mails OVH) sont gardés.

## Différences avec la boutique Shopify

- Pas de panier, de compte client ni de recherche (le site est statique).
- Formulaires de contact retirés : seul le numéro de téléphone (+32 (0)488 39 51 22) est affiché à leur place.
- « Ma boutique » (nom de la boutique Shopify) remplacé par « MCN Volaille » dans les titres et métadonnées.
- Pied de page : « Commerce électronique propulsé par Shopify » remplacé par le lien « Plan du site ».
- Aucune mention de Shopify dans le site : boutons de paiement, scripts et marqueurs retirés ; le mot est remplacé par « vitrine » dans le code (classes, dossiers `cdn/vitrine`, `cdn/theme`) ; politique de confidentialité sans les passages sur Shopify.
- Page « Plan du site » (`/pages/plan-du-site`) et `sitemap.xml` ajoutés.
- Balises Hn corrigées (texte et aspect inchangés) : H1 de l'accueil = titre de la bannière (« Grossiste Volaille – Pour les professionnels ») au lieu de « Ma boutique » ; titres des produits dans les grilles en H2 ; libellés d'interface (filtres, retrait en boutique) en paragraphe.
- Page 404 : « Page not found » traduit en « Page introuvable ».
