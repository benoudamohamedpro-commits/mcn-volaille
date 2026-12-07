# MCN Volaille

Site vitrine de MCN Volaille – grossiste en volaille 100 % halal pour les professionnels (Belgique et Luxembourg), publié avec GitHub Pages.

- `docs/` : le site en ligne (copie statique de la boutique Shopify rjs1zp-00.myshopify.com).
- `docs/images/` : toutes les images en WebP, nom SEO, plusieurs tailles (jusqu'à la taille d'origine, jamais agrandies).
- `images-originales/` : les images d'origine en pleine résolution.
- `outils/` : scripts pour refaire la copie. Noms SEO et textes alternatifs des images : `outils/images.json`.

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

Le mettre dans `SITE` (`outils/config.mjs`), relancer `node copier-site.mjs` (crée `docs/CNAME`), envoyer sur GitHub, puis le régler dans Settings → Pages.

## Différences avec la boutique Shopify

- Pas de panier, de compte client ni de recherche (le site est statique).
- Formulaires de contact retirés : seul le numéro de téléphone (+32 (0)488 39 51 22) est affiché à leur place.
- « Ma boutique » (nom de la boutique Shopify) remplacé par « MCN Volaille » dans les titres et métadonnées.
- Pied de page : « Commerce électronique propulsé par Shopify » remplacé par le lien « Plan du site ».
- Aucune mention de Shopify dans le site : boutons de paiement, scripts et marqueurs retirés ; le mot est remplacé par « vitrine » dans le code (classes, dossiers `cdn/vitrine`, `cdn/theme`) ; politique de confidentialité sans les passages sur Shopify.
- Page « Plan du site » (`/pages/plan-du-site`) et `sitemap.xml` ajoutés.
- Balises Hn corrigées (texte et aspect inchangés) : H1 de l'accueil = titre de la bannière (« Grossiste Volaille – Pour les professionnels ») au lieu de « Ma boutique » ; titres des produits dans les grilles en H2 ; libellés d'interface (filtres, retrait en boutique) en paragraphe.
- Page 404 : « Page not found » traduit en « Page introuvable ».
