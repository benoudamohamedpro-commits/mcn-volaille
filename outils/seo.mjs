// Balises SEO du site (demande du 2026-12-10) : title, meta description, Open Graph / Twitter, H1,
// noindex des pages en double, données structurées. Les textes sont dans seo.json (une entrée par page).
// Lancé à la fin de copier-site.mjs ; peut aussi être lancé seul : node seo.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import * as cheerio from 'cheerio';
import CONFIG from './config.mjs';

const OUT = path.join(import.meta.dirname, '..', 'docs');
const SEO = JSON.parse(await fs.readFile(path.join(import.meta.dirname, 'seo.json'), 'utf8'));
const { SITE, NOM, TEL } = CONFIG;

// Fiche entreprise (accueil) : adresse et téléphone affichés sur le site, livraison Belgique et Luxembourg.
const LOGO = `${SITE}/images/logo-mcn-volaille-grossiste-poulet-halal-980.webp`;
const ENTREPRISE = {
  '@context': 'https://schema.org',
  '@type': 'WholesaleStore',
  name: NOM,
  legalName: 'MCN SRL',
  url: SITE,
  logo: LOGO,
  image: LOGO,
  telephone: TEL,
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Rue Nestor Martin 301',
    postalCode: '1082',
    addressLocality: 'Berchem-Sainte-Agathe',
    addressRegion: 'Bruxelles',
    addressCountry: 'BE',
  },
  areaServed: [
    { '@type': 'Country', name: 'Belgique' },
    { '@type': 'Country', name: 'Luxembourg' },
  ],
};

async function walk(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

// docs/index.html -> /, docs/collections/index.html -> /collections, docs/products/x.html -> /products/x
function pagePath(file) {
  const rel = path.relative(OUT, file).replace(/\\/g, '/').replace(/\.html$/, '');
  if (rel === 'index') return '/';
  return '/' + rel.replace(/\/index$/, '');
}

function setMeta($, attr, key, value) {
  let tag = $(`meta[${attr}="${key}"]`);
  if (!tag.length) {
    tag = $(`<meta ${attr}="${key}">`);
    $('head title').first().after('\n', tag);
  }
  tag.attr('content', value);
}

const noindex = new Set(Object.keys(SEO).filter((p) => SEO[p].noindex));
const h1s = Object.fromEntries(Object.entries(SEO).filter(([, v]) => v.h1).map(([p, v]) => [p, v.h1]));

for (const file of await walk(OUT)) {
  const p = pagePath(file);
  const s = SEO[p];
  const $ = cheerio.load(await fs.readFile(file, 'utf8'));

  if (s?.title) {
    $('title').text(s.title);
    setMeta($, 'property', 'og:title', s.title);
    setMeta($, 'name', 'twitter:title', s.title);
  }
  if (s?.description) {
    setMeta($, 'name', 'description', s.description);
    setMeta($, 'property', 'og:description', s.description);
    setMeta($, 'name', 'twitter:description', s.description);
  }
  if (s?.h1) $('h1').first().text(s.h1);
  if (s?.noindex) setMeta($, 'name', 'robots', 'noindex, follow');

  // Données structurées
  $('script[type="application/ld+json"]').each((_, el) => {
    const text = $(el).text();
    // Adresses d'images cassées (« .webp&width=500 ») : on garde l'image seule
    let fixed = text.replace(/(\.(?:webp|jpe?g|png))(?:\\u0026|&amp;|&)width=\d+/g, '$1');
    let data;
    try {
      data = JSON.parse(fixed);
    } catch {
      data = null;
    }
    // Produits : prix 0,00 € et « épuisé » (vente sur devis) -> bloc Produit retiré
    if (data?.['@type'] === 'Product') return void $(el).remove();
    // Accueil : fiche entreprise complète (adresse, téléphone, zone de livraison)
    if (p === '/' && data?.['@type'] === 'Organization') fixed = JSON.stringify(ENTREPRISE);
    if (fixed !== text) $(el).text(fixed);
  });
  $('meta[property^="og:price:"]').remove();

  // Site vitrine, sans commande (2026-12-10) : pas de filtres « Disponibilité » et « Prix » sur les collections
  // sur ordinateur (le tri reste) ; sur téléphone, plus de bouton « Filtrer » (il n'ouvrait plus que le tri).
  $('.facets__filters-wrapper, .facets-toggle__wrapper, #filters-drawer').remove();

  // Fiches produit (2026-12-10) : sur ordinateur, le bouton « Nous contacter » va à droite, sous la description,
  // au lieu d'être centré sous la photo. Sur téléphone, rien ne change.
  if (p.startsWith('/products/') && !$('.mcn-pdp-contact--ordi').length) {
    const desc = $('main .product-information .product-details rte-formatter').first();
    const contact = $('.mcn-pdp-contact').first();
    if (desc.length && contact.length) {
      desc.after(contact.clone().addClass('mcn-pdp-contact--ordi'));
      $('head').append(`<style id="mcn-pdp-ordi">
  .mcn-pdp-contact--ordi { display: none; }
  @media screen and (min-width: 750px) {
    .mcn-pdp-contact.mcn-pdp-contact--ordi { display: flex; justify-content: flex-start; padding: 0; margin-top: 1.5rem; }
    .vitrine-section:has(> .mcn-pdp-contact) { display: none; }
  }
</style>`);
    }
  }

  // Plan du site : pas de lien vers les pages en noindex, et même nom que le H1 de la page
  if (p === '/pages/plan-du-site') {
    $('a.sitemap-link').each((_, a) => {
      const href = $(a).attr('href');
      if (noindex.has(href)) $(a).closest('li').remove();
      else if (h1s[href]) $(a).text(h1s[href]);
    });
  }

  await fs.writeFile(file, $.html());
}

// sitemap.xml sans les pages en noindex
const sitemapFile = path.join(OUT, 'sitemap.xml');
const sitemap = await fs.readFile(sitemapFile, 'utf8');
const lines = sitemap.split('\n').filter((l) => {
  const m = l.match(/<loc>([^<]*)<\/loc>/);
  return !(m && noindex.has(m[1].replace(SITE, '') || '/'));
});
await fs.writeFile(sitemapFile, lines.join('\n'));

console.log(`SEO : ${Object.keys(SEO).length} pages réglées, ${noindex.size} en noindex.`);
