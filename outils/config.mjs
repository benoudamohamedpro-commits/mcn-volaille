// Réglages de la copie. Quand le nom de domaine est connu, le mettre dans SITE puis relancer copier-site.mjs.
export default {
  HOST: 'rjs1zp-00.myshopify.com',
  SITE: 'https://benoudamohamedpro-commits.github.io',
  // Seul moyen de contact affiché à la place des formulaires
  TEL: '+32488395122',
  TEL_AFFICHE: '+32 (0)488 39 51 22',
  NOM: 'MCN Volaille',

  // Corrections des balises Hn (skill refonte-site-identique) : [sélecteur, nouvelle balise].
  // Seule la balise change : le texte et la classe (donc l'aspect) restent les mêmes.
  titres: () => [
    // Titres des produits dans les grilles : H2
    ['h3.mcn-card__name', 'h2'],
    ['h3.product-grid-view-zoom-out--details', 'h2'],
    // Libellés d'interface (filtres) : pas des titres
    ['h3.visually-hidden', 'p'],
    ['h2.theme-drawer__title', 'p'],
    // Encart « retrait en boutique » d'une fiche produit
    ['h2.visually-hidden', 'p'],
    ['h4.pickup-location__h4', 'p'],
  ],

  // Accueil : le H1 caché disait « Ma boutique » ; il reprend le titre de la bannière principale.
  h1Accueil: 'Grossiste Volaille – Pour les professionnels',
};
