// Copie statique de la boutique Shopify MCN Volaille vers le dossier docs/ (GitHub Pages).
// Toutes les images sont reprises en pleine résolution, converties en WebP (plusieurs tailles),
// renommées avec un nom SEO et décrites par un texte alternatif (voir images.json).
//
// Usage : node copier-site.mjs            (utilise le cache des pages déjà téléchargées)
//         node copier-site.mjs --frais    (retélécharge tout depuis Shopify)
import * as cheerio from 'cheerio';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import CONFIG from './config.mjs';

const { HOST, SITE, NOM } = CONFIG;
const SRC = `https://${HOST}`;
const DOMAIN = new URL(SITE).host;
const ROOT = path.join(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'docs');
const ORIG_DIR = path.join(ROOT, 'images-originales');
const CACHE = path.join(import.meta.dirname, 'cache');
const FRESH = process.argv.includes('--frais');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

const START_PAGES = ['/', '/collections/all', '/collections', '/pages/contact'];
const PAGE_RE = /^\/(?:(?:products|collections|pages|policies)\/[\w.-]+|collections|blogs\/[\w.-]+(?:\/[\w.-]+)?)?$/;

// Tailles produites pour chaque image (jamais plus grande que l'original, 2400 px au plus)
const LADDER = [240, 360, 480, 640, 800, 1000, 1200, 1600, 2000, 2400];
const MAX_W = 2400;

const IMAGES = JSON.parse(await fs.readFile(path.join(import.meta.dirname, 'images.json'), 'utf8').catch(() => '{}'));

// --------------------------------------------------------------------------------------------
// Téléchargement (avec cache disque et respect de la limite de requêtes de Shopify)

let lastPage = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, { accept = '*/*', isPage = false } = {}) {
  const key = createHash('md5').update(accept + ' ' + url).digest('hex');
  const file = path.join(CACHE, key);
  if (!(FRESH && isPage)) {
    try {
      const meta = JSON.parse(await fs.readFile(file + '.json', 'utf8'));
      return { ...meta, body: await fs.readFile(file + '.bin') };
    } catch {}
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    if (isPage) {
      const wait = lastPage + 1500 - Date.now();
      if (wait > 0) await sleep(wait);
      lastPage = Date.now();
    }
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'fr-BE,fr;q=0.9' } });
    } catch (e) {
      console.log(`  connexion impossible (${e.cause?.code || e.message}), nouvel essai dans 10 s : ${url.replace(SRC, '')}`);
      await sleep(10000);
      continue;
    }
    if (res.status === 429 || res.status === 430) {
      const after = Number(res.headers.get('retry-after')) || 30;
      console.log(`  limite Shopify atteinte, pause ${after + 3} s (${url.replace(SRC, '')})`);
      await sleep((after + 3) * 1000);
      continue;
    }
    const out = { status: res.status, ok: res.ok, type: res.headers.get('content-type') || '' };
    const body = Buffer.from(await res.arrayBuffer());
    // La page 404 est gardée aussi (sinon elle serait redemandée à chaque copie)
    if (res.ok || res.status === 404) {
      await fs.mkdir(CACHE, { recursive: true });
      await fs.writeFile(file + '.bin', body);
      await fs.writeFile(file + '.json', JSON.stringify(out));
    }
    return { ...out, body };
  }
  return { status: 429, ok: false, type: '', body: Buffer.alloc(0) };
}

async function writeFile(rel, data) {
  const file = path.join(OUT, decodeURIComponent(rel));
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, data);
}

// --------------------------------------------------------------------------------------------
// Adresses des fichiers

const ASSET_RE = new RegExp(
  [
    String.raw`(?:https?:)?\/\/${HOST.replace(/\./g, '\\.')}\/cdn\/(?:shop|fonts)\/[^\s"'()<>\\]+`,
    String.raw`(?:https?:)?\/\/cdn\.shopify\.com\/s\/files\/[^\s"'()<>\\]+`,
    String.raw`https:\/\/cdn\.shopify\.com\/storefront\/standard-events\.js`,
    String.raw`https:\/\/fonts\.googleapis\.com\/css2\?[^\s"'<>\\]+`,
    String.raw`https:\/\/fonts\.gstatic\.com\/[^\s"'()<>\\]+`,
    String.raw`(?<=["'(\s,])\/cdn\/(?:shop|fonts)\/[^\s"'()<>\\]+`,
  ].join('|'),
  'g'
);
const RASTER_RE = /\.(?:jpe?g|png|gif|webp|avif|heic)$/i;

const decode = (u) => u.replace(/&amp;/g, '&');

function toAbsolute(raw, base = SRC) {
  const u = decode(raw);
  if (u.startsWith('//')) return 'https:' + u;
  if (u.startsWith('/')) return SRC + u;
  return new URL(u, base).href;
}

// Chemin Shopify d'une image : files/x.png, products/x.jpg, t/3/assets/x.png...
function imageKey(abs) {
  const url = new URL(abs);
  let p = url.pathname;
  if (url.hostname === 'cdn.shopify.com' && p.startsWith('/s/files/')) p = '/cdn/shop/' + p.split('/').slice(7).join('/');
  if (!p.startsWith('/cdn/shop/') || !RASTER_RE.test(p)) return null;
  return decodeURIComponent(p.slice('/cdn/shop/'.length));
}

function localPathFor(abs) {
  const url = new URL(abs);
  if (url.hostname === 'fonts.googleapis.com') return '/cdn/gfonts/' + createHash('md5').update(abs).digest('hex').slice(0, 10) + '.css';
  if (url.hostname === 'fonts.gstatic.com') return '/cdn/gfonts/' + createHash('md5').update(abs).digest('hex').slice(0, 10) + path.posix.extname(url.pathname);
  let p = url.pathname;
  if (url.hostname === 'cdn.shopify.com' && p.startsWith('/s/files/')) p = '/cdn/shop/' + p.split('/').slice(7).join('/');
  else if (url.hostname === 'cdn.shopify.com') p = '/cdn/shopify' + p;
  const params = [...url.searchParams].filter(([k]) => k !== 'v');
  if (params.length) {
    const suffix = params.map(([k, v]) => `${k}-${v}`.replace(/[^\w.-]/g, '_')).join('_');
    const ext = path.posix.extname(p);
    p = p.slice(0, p.length - ext.length) + '__' + suffix + ext;
  }
  return p;
}

const assets = new Map(); // url absolue -> chemin local
const pending = [];
const images = new Map(); // clé -> { url, used: Set, alts: Set }
const failed = [];

// Les images sont remplacées par un repère, résolu une fois les WebP produits.
function imageToken(abs, pagePath) {
  const key = imageKey(abs);
  const url = new URL(abs);
  if (!images.has(key)) images.set(key, { url: url.origin + url.pathname, used: new Set(), alts: new Set() });
  if (pagePath) images.get(key).used.add(pagePath);
  const w = url.searchParams.get('width');
  const h = url.searchParams.get('height');
  return `__WEBP__${encodeURIComponent(key)}__${w ? 'w' + w : h ? 'h' + h : 'max'}__`;
}

function register(raw, base, pagePath) {
  let abs;
  try {
    abs = toAbsolute(raw, base);
  } catch {
    return raw;
  }
  if (imageKey(abs)) return imageToken(abs, pagePath);
  if (!assets.has(abs)) {
    assets.set(abs, localPathFor(abs));
    pending.push(abs);
  }
  return assets.get(abs);
}

const rewriteAssets = (text, base, pagePath) => text.replace(ASSET_RE, (m) => register(m, base, pagePath));

const ESCAPED_RE = new RegExp(String.raw`https?:\\\/\\\/${HOST.replace(/\./g, '\\.')}((?:\\\/[^"\s\\]*)*)`, 'g');

function rewriteEscaped(text, pagePath) {
  return text.replace(ESCAPED_RE, (_, rest) => {
    const p = rest.replace(/\\\//g, '/');
    const target = p.startsWith('/cdn/') ? SITE + register(SRC + p, SRC, pagePath) : SITE + p;
    return target.replace(/\//g, '\\/');
  });
}

function finishPage(html, base, pagePath) {
  html = rewriteAssets(html, base, pagePath);
  html = rewriteEscaped(html, pagePath);
  return html.replaceAll(SRC, SITE).replaceAll(`http://${HOST}`, SITE).replaceAll(`//${HOST}`, '//' + DOMAIN);
}

// --------------------------------------------------------------------------------------------
// Nettoyage d'une page : on retire ce qui ne marche qu'avec Shopify

const SCRIPT_SRC_BLOCK = /trekkie|\/cdn\/s\/|\/cdn\/wpm\/|shopifycloud|checkouts\/internal|standard-actions|shop-js|web-components\/account|page-view-event/;
const SCRIPT_TEXT_BLOCK = [
  'shopify.content_for_header',
  '"accessToken"',
  'Shopify).modules',
  'SignInWithShop',
  'featureAssets',
  'var __st=',
  'PaypalV4',
  "const t='contact',e='account'",
  'var userAgent = navigator.userAgent',
  'webmcp_adapter',
  'Shopify.PaymentButton',
  'portableWalletsHideBuyerConsent',
  'shopify-buyer-consent',
  '__TREKKIE_SHIM_QUEUE',
  'wpmLoader',
  'ShopifyAnalytics',
  'customDocumentWrite',
  '"customer":null',
  'shopify-chat',
  "from '@theme/section-hydration'",
  'Function.prototype.bind.bind(Function.prototype.call)',
  'var o=[];function n(){o.push(Array.prototype.slice.apply(arguments))',
];

// Les formulaires de contact sont remplacés par le numéro de téléphone (demande du 2026-12-07)
const PHONE_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';
const PHONE_CSS = `<style>
  .mcn-tel-wrap { display: flex; justify-content: center; margin: 1.75rem 0 .5rem; }
  .mcn-tel { display: inline-flex; align-items: center; gap: .7rem; padding: 1rem 2.2rem; border-radius: 9999px; font-weight: 700; font-size: clamp(1.1rem, 3.2vw, 1.45rem); text-decoration: none; background: #141414; color: #fff !important; box-shadow: 0 14px 34px rgba(0,0,0,.3); transition: filter .15s ease, transform .15s ease; }
  .mcn-tel:hover { filter: brightness(1.2); }
  .mcn-tel:active { transform: scale(.97); }
  .mcn-tel svg { width: 1.15em; height: 1.15em; flex: none; }
  .mcn-tel--or { background: var(--mcn-gold-grad, #D4AF37); color: #141414 !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 4px 14px rgba(212,175,55,.22); }
</style>`;
const phoneBlock = (gold) =>
  `<p class="mcn-tel-wrap"><a class="mcn-tel${gold ? ' mcn-tel--or' : ''}" href="tel:${CONFIG.TEL}">${PHONE_SVG}${CONFIG.TEL_AFFICHE}</a></p>`;

// Nom de la boutique Shopify (« Ma boutique ») remplacé par le vrai nom dans les titres et métadonnées.
const renameShop = (text) =>
  text.replace(/Ma boutique/g, NOM).replace(new RegExp(`(${NOM})\\s*–\\s*${NOM}`, 'g'), '$1');

function cleanPage(html) {
  const $ = cheerio.load(html);

  $('title').each((_, el) => void $(el).text(renameShop($(el).text())));
  $('meta[content*="Ma boutique"]').each((_, el) => void $(el).attr('content', renameShop($(el).attr('content'))));
  $('script[type="application/ld+json"]').each((_, el) => void $(el).text(renameShop($(el).text())));
  $('img[alt="Ma boutique"]').attr('alt', NOM);
  $('.visually-hidden, a[href="/"]').filter((_, el) => $(el).text().trim() === 'Ma boutique').text(NOM);

  // Panier, ajout rapide et connexion client n'existent pas sur un site statique
  $('#shopify-section-cart-drawer-section, cart-drawer-component, quick-add-dialog, dialog.quick-add-modal').remove();
  $('#shopify-accelerated-checkout-styles, link[href*="shopifycloud"]').remove();
  $('a[href*="customer_authentication"]').remove();
  // Mention « propulsé par Shopify » (fausse ici) remplacée par le lien vers le plan du site
  $('a[href*="utm_campaign=poweredby"]').replaceWith('<a href="/pages/plan-du-site">Plan du site</a>');

  $('script').each((_, el) => {
    const src = $(el).attr('src') || '';
    const text = $(el).html() || '';
    const type = $(el).attr('type') || '';
    if (src && SCRIPT_SRC_BLOCK.test(src)) return void $(el).remove();
    if (type === 'speculationrules') return void $(el).remove();
    if (!src && SCRIPT_TEXT_BLOCK.some((s) => text.includes(s))) return void $(el).remove();
    if (!src && /^\s*var Shopify = Shopify \|\| \{\};/.test(text)) return void $(el).remove();
  });

  $('link').each((_, el) => {
    const rel = ($(el).attr('rel') || '').toLowerCase();
    const href = $(el).attr('href') || '';
    if (/prefetch|preconnect|dns-prefetch/.test(rel) && !href.includes(`/cdn/shop/t/`)) return void $(el).remove();
    if (rel === 'ucp' || rel === 'buy' || /oembed|atom/.test($(el).attr('type') || '')) return void $(el).remove();
  });
  $('meta[name^="shopify-"], meta[name="request-id"], meta[id^="shopify-"]').remove();

  // En-tête : compte client, panier et recherche n'existent pas sur un site statique
  $('header-actions .account-button, header-actions a[href="/cart"], header-actions cart-icon, header-actions [class*="cart-drawer"]').remove();
  $('header-actions').find('cart-drawer-component, .header-actions__cart-icon').remove();
  $('header [aria-label="Rechercher"], header [aria-label="Compte"], header [aria-label="Panier"]').each((_, el) => {
    const wrapper = $(el).closest('search-button, .search-action, [class*="search-action"], cart-drawer-component');
    (wrapper.length ? wrapper : $(el)).remove();
  });
  $('predictive-search-component, dialog.search-modal, .search-modal').remove();
  $('shopify-chat, shopify-store, shopify-account, #chat-drawer').remove();

  // Pied de page : liens « Mon compte » et « Rechercher », newsletter (pas de serveur pour l'enregistrer)
  $('a[href="/account"], a[href="/search"], a[href="/account/login"]').closest('li').remove();
  $('form[action="/contact#contact_form"] input[name="contact[tags]"][value*="newsletter"]').closest('form').closest('div, section').remove();

  // Formulaires de contact : remplacés par le numéro de téléphone (fond doré de l'accueil : bouton noir)
  const forms = $('form').filter((_, el) => /contact/.test($(el).attr('action') || '') || $(el).attr('id') === 'contact_form');
  forms.each((_, el) => void $(el).replaceWith(phoneBlock(!$(el).closest('.mcn-ct').length)));
  if (forms.length) $('head').append(PHONE_CSS);

  // Restes de Shopify : boutons de paiement, styles et scripts du paiement accéléré, marqueurs
  $('.shopify-payment-button, [id^="shopify-accelerated-checkout"], [id^="shopify-buyer-consent"]').remove();
  $('style').filter((_, el) => /#shopify-buyer-consent|shopify-payment-button__|shopify-subscription-policy/.test($(el).html() || '') && !/mcn-/.test($(el).html() || '')).remove();
  $('script').filter((_, el) => /o\.Shopify=o\.Shopify|Shopify\.webmcp|shopifycloud/.test($(el).html() || '')).remove();
  $('[data-shopify]').removeAttr('data-shopify');
  // Le thème lit quelques réglages d'un objet global (mode éditeur...) : on le garde, vide
  $('head').prepend('<script>window.Shopify = window.Shopify || { designMode: false, loadFeatures: function () {} };</script>');
  $('#in-context-paypal-metadata, #shop-js-analytics, [data-shop-id]').remove();

  // Politique de confidentialité : texte généré par Shopify, on retire ce qui parle de Shopify
  const policy = $('.shopify-policy__body');
  if (policy.length) {
    policy.find('h2').filter((_, el) => /Relation avec Shopify/.test($(el).text())).each((_, el) => {
      let next = $(el).next();
      while (next.length && next[0].tagName !== 'h2') {
        const after = next.next();
        next.remove();
        next = after;
      }
      $(el).remove();
    });
    policy.find('p, li').each((_, el) => {
      let html = $(el).html();
      html = html
        .replace(/Ma boutique s’appuie sur Shopify, qui nous permet de vous fournir les Services\.\s*/g, '')
        .replace(/À Shopify, à des fournisseurs/g, 'À des fournisseurs')
        .replace(/Par exemple, nous utilisons Shopify pour proposer[^.]*\.\s*/g, '')
        .replace(/Pour en savoir plus sur la manière dont Shopify[\s\S]*?privacy\.shopify\.com\/en(<\/a>)?\.?\s*/g, '')
        .replace(/Ma boutique/g, NOM);
      $(el).html(html);
    });
  }

  return $;
}

// --------------------------------------------------------------------------------------------
// Images : alt et tailles WebP

function imagesPass($, base, pagePath) {
  const shopImage = (u) => {
    if (!u) return null;
    try {
      const abs = toAbsolute(u, base);
      return imageKey(abs) ? abs : null;
    } catch {
      return null;
    }
  };

  $('img, source').each((_, el) => {
    const $el = $(el);
    const src = $el.attr('src') || $el.attr('data-src');
    const srcset = $el.attr('srcset') || $el.attr('data-srcset');
    const first = shopImage(src) || shopImage((srcset || '').trim().split(/\s+/)[0]);
    if (!first) return;
    const key = imageKey(first);

    if (srcset) {
      const parts = srcset.split(',').map((s) => s.trim().split(/\s+/));
      const descriptors = parts.map((p) => p[1] || '');
      if (descriptors.every((d) => /w$/.test(d)) && $el.attr('sizes')) {
        $el.attr($el.attr('srcset') ? 'srcset' : 'data-srcset', `__WEBPSET__${encodeURIComponent(key)}__`);
        imageToken(first, pagePath);
      } else {
        const out = parts.map(([u, d]) => (shopImage(u) ? imageToken(toAbsolute(u, base), pagePath) : u) + (d ? ' ' + d : ''));
        $el.attr($el.attr('srcset') ? 'srcset' : 'data-srcset', out.join(', '));
      }
    }
    if (src && shopImage(src)) $el.attr($el.attr('src') ? 'src' : 'data-src', imageToken(toAbsolute(src, base), pagePath));

    if (el.tagName === 'img') {
      const info = images.get(key);
      if ($el.attr('alt')) info.alts.add($el.attr('alt'));
      if (IMAGES[key]?.alt) $el.attr('alt', IMAGES[key].alt);
    }
  });

  // Aperçus pour les réseaux sociaux : adresse complète obligatoire
  $('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"]').each((_, el) => {
    const u = shopImage($(el).attr('content'));
    if (u) $(el).attr('content', SITE + imageToken(u, pagePath));
  });
  $('meta[property="og:image:width"], meta[property="og:image:height"]').remove();
}

// --------------------------------------------------------------------------------------------
// Titres Hn : un seul H1 par page, pas de saut de niveau (skill refonte-site-identique)

// Le thème met en forme h2, h3... avec ses variables --font-hN--* : on donne à la nouvelle balise
// les valeurs de l'ancienne, pour que l'aspect (taille, interligne, marges) ne bouge pas.
const FONT_VARS = ['family', 'style', 'weight', 'size', 'line-height', 'letter-spacing', 'case', 'spacing'];

function retag($, el, tag) {
  const $el = $(el);
  const from = el.tagName.toLowerCase();
  if (/^h[1-6]$/.test(from) && /^h[1-6]$/.test(tag)) {
    const keep = FONT_VARS.map((v) => `--font-${tag}--${v}: var(--font-${from}--${v});`).join(' ');
    el.attribs.style = ((el.attribs.style || '').trim() + ' ' + keep).trim();
  }
  const attrs = Object.entries(el.attribs || {})
    .map(([k, v]) => ` ${k}="${String(v).replace(/"/g, '&quot;')}"`)
    .join('');
  $el.replaceWith(`<${tag}${attrs}>${$el.html()}</${tag}>`);
}

function headingsPass($, pagePath) {
  const extra = CONFIG.titres?.(pagePath) || [];
  for (const [selector, tag] of extra) $(selector).each((_, el) => retag($, el, tag));
  // Marges par défaut du navigateur pour un h2 (le h3 d'origine n'en avait pas)
  if ($('h2.product-grid-view-zoom-out--details').length) {
    $('head').append('<style>:where(h2.product-grid-view-zoom-out--details){margin-block:0}</style>');
  }
  if (pagePath === '/' && CONFIG.h1Accueil) $('h1.visually-hidden').first().text(CONFIG.h1Accueil);
  if (pagePath === '/404') $('h1').filter((_, el) => $(el).text().trim() === 'Page not found').text('Page introuvable');
}

// --------------------------------------------------------------------------------------------
// Page « Plan du site » (modèle Sacoche Vélo France : Produits / Collections / Articles de blog)

const titles = new Map(); // page -> titre H1
const linksByPage = new Map(); // page -> liens internes, dans l'ordre de la page

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function writeSitemapPage() {
  // Même ordre que sur Shopify : produits comme dans « Tous les produits », collections comme dans « Collections »
  const fromPage = (page) => [...new Set(linksByPage.get(page) || [])];
  const list = (re, page) => [...new Set([...fromPage(page), ...titles.keys()])].filter((p) => re.test(p) && titles.has(p));
  const block = (id, title, pages) =>
    pages.length
      ? `<section class="sitemap-block" aria-labelledby="${id}"><h2 class="sitemap-title" id="${id}">${title}</h2><ul class="sitemap-list">${pages
          .map((p) => `<li class="sitemap-item"><a href="${p}" class="sitemap-link">${esc(titles.get(p))}</a></li>`)
          .join('')}</ul></section>`
      : '';
  const content = `<div class="shopify-section section-wrapper plan-du-site">
  <div class="section section--page-width">
    <div class="content">
      <div class="section-header-template"><h1 class="mb-none">Plan du site</h1></div>
      <div class="sitemap-container">
        ${block('sitemap-products', 'Produits', list(/^\/products\//, '/collections/all'))}
        ${block('sitemap-collections', 'Collections', list(/^\/collections\/(?!all$)[\w.-]+$/, '/collections'))}
        ${block('sitemap-blogs', 'Articles de blog', list(/^\/blogs\/[\w.-]+\/[\w.-]+$/, '/'))}
      </div>
    </div>
  </div>
  <style>
    .plan-du-site .content { padding: 40px 20px 0; }
    .plan-du-site .section-header-template { padding: 0 1rem; }
    .sitemap-container { display: flex; flex-wrap: wrap; gap: 2rem; padding: 2rem 1rem; }
    .sitemap-block { flex: 1 1 300px; min-width: 280px; }
    .sitemap-title { font-size: 1.5rem; margin-bottom: 1rem; color: #444; }
    .sitemap-list { list-style: none; padding-left: 0; margin: 0; }
    .sitemap-item { margin-bottom: 0.5rem; }
    .sitemap-link { color: #555; text-decoration: none; transition: color 0.2s ease; }
    .sitemap-link:hover { color: #222; text-decoration: underline; }
  </style>
</div>`;
  const $ = cheerio.load(await fs.readFile(path.join(OUT, 'pages', 'contact.html'), 'utf8'));
  $('main').attr('data-template', 'page.sitemap').html(content);
  $('title').text(`Plan du site | ${NOM}`);
  $('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]').attr('content', `Plan du site ${NOM} : tous nos produits et collections.`);
  $('meta[property="og:title"], meta[name="twitter:title"]').attr('content', `Plan du site | ${NOM}`);
  $('link[rel="canonical"], meta[property="og:url"]').each((_, el) => {
    const attr = el.tagName === 'link' ? 'href' : 'content';
    $(el).attr(attr, `${SITE}/pages/plan-du-site`);
  });
  await writeFile('pages/plan-du-site.html', $.html());
}

// --------------------------------------------------------------------------------------------

function pageFile(p) {
  return p === '/' ? 'index.html' : p.slice(1) + '.html';
}

async function copyPages() {
  const seen = new Set();
  const queue = [...START_PAGES];
  const pages = [];
  while (queue.length) {
    const p = queue.shift();
    if (seen.has(p)) continue;
    seen.add(p);
    const res = await get(SRC + p, { accept: 'text/html', isPage: true });
    if (!res.ok) {
      failed.push(`${res.status} ${p}`);
      continue;
    }
    const raw = res.body.toString('utf8');
    const links = cheerio.load(raw);
    const found = [];
    links('main a[href], a[href]').each((_, el) => {
      const href = (links(el).attr('href') || '').replace(SRC, '').split(/[?#]/)[0];
      if (!PAGE_RE.test(href)) return;
      if (links(el).closest('main').length) found.push(href);
      if (!seen.has(href)) queue.push(href);
    });
    linksByPage.set(p, found);
    titles.set(p, links('main h1').first().text().replace(/\s+/g, ' ').trim());
    const $ = cleanPage(raw);
    imagesPass($, SRC + p, p);
    headingsPass($, p);
    await writeFile(pageFile(p), finishPage($.html(), SRC + p, p));
    pages.push(p);
    console.log('page', p);
  }
  for (const p of pages) {
    if (p !== '/' && pages.some((o) => o.startsWith(p + '/'))) {
      await fs.copyFile(path.join(OUT, pageFile(p)), path.join(OUT, p.slice(1), 'index.html'));
    }
  }
  return pages;
}

async function copy404() {
  const res = await get(SRC + '/page-qui-n-existe-pas', { accept: 'text/html', isPage: true });
  const $ = cleanPage(res.body.toString('utf8'));
  imagesPass($, SRC, '/404');
  headingsPass($, '/404');
  await writeFile('404.html', finishPage($.html(), SRC, '/404'));
}

async function copyAssets() {
  while (pending.length) {
    const batch = pending.splice(0, 6);
    await Promise.all(
      batch.map(async (abs) => {
        const local = assets.get(abs);
        const res = await get(abs);
        if (!res.ok) return void failed.push(`${res.status} ${abs}`);
        if (/css|javascript/.test(res.type) || /\.(css|js)$/.test(local)) {
          let text = rewriteAssets(res.body.toString('utf8'), abs);
          if (local.endsWith('.css')) {
            text = text.replace(/url\((['"]?)(?!data:|https?:|\/|#)([^'")]+)\1\)/g, (_, q, rel) => `url(${q}${register(rel, abs)}${q})`);
          }
          await writeFile(local, text);
        } else {
          await writeFile(local, res.body);
        }
      })
    );
  }
}

// --------------------------------------------------------------------------------------------
// Production des WebP

const slug = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/_[0-9a-f]{8}-[0-9a-f-]{27,}/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const made = new Map(); // clé -> { nom, w, h, widths }

async function makeImages() {
  await fs.mkdir(ORIG_DIR, { recursive: true });
  const names = new Set();
  for (const [key, info] of images) {
    const ext = path.extname(key).toLowerCase();
    const accept = ext === '.png' ? 'image/png' : ext === '.gif' ? 'image/gif' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    const res = await get(info.url, { accept });
    if (!res.ok) {
      failed.push(`${res.status} ${info.url}`);
      continue;
    }
    const nom = IMAGES[key]?.nom || slug(path.basename(key, ext));
    if (names.has(nom)) throw new Error(`Nom d'image en double : ${nom}`);
    names.add(nom);
    await fs.writeFile(path.join(ORIG_DIR, nom + ext), res.body);

    const img = sharp(res.body, { animated: ext === '.gif' }).rotate();
    const meta = await img.metadata();
    const origW = meta.autoOrient?.width || meta.width;
    const origH = meta.autoOrient?.height || meta.height;
    const top = Math.min(origW, MAX_W);
    const widths = [...new Set([...LADDER.filter((w) => w < top), top])];
    const hasAlpha = meta.hasAlpha;
    for (const w of widths) {
      const file = path.join(OUT, 'images', `${nom}-${w}.webp`);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await sharp(res.body, { animated: ext === '.gif' })
        .rotate()
        .resize({ width: w, withoutEnlargement: true })
        .webp({ quality: hasAlpha ? 90 : 85, alphaQuality: 100, effort: 6, smartSubsample: true })
        .toBuffer()
        .then((buf) => fs.writeFile(file, buf)); // fs gère les chemins Windows longs, pas sharp
    }
    made.set(key, { nom, w: origW, h: origH, widths });
  }
}

function resolveToken(key, spec) {
  const m = made.get(key);
  if (!m) return null;
  let want = m.widths.at(-1);
  if (spec.startsWith('w')) want = Number(spec.slice(1));
  if (spec.startsWith('h')) want = Math.round((Number(spec.slice(1)) * m.w) / m.h);
  const w = m.widths.find((x) => x >= want) || m.widths.at(-1);
  return `/images/${m.nom}-${w}.webp`;
}

async function walk(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    out.push(...(e.isDirectory() ? await walk(p) : [p]));
  }
  return out;
}

async function resolveTokens() {
  for (const file of await walk(OUT)) {
    if (!/\.(html|css|js|json)$/.test(file)) continue;
    let text = await fs.readFile(file, 'utf8');
    if (!text.includes('__WEBP')) continue;
    text = text
      .replace(/__WEBPSET__([^_]+(?:_[^_]+)*?)__/g, (_, k) => {
        const m = made.get(decodeURIComponent(k));
        return m ? m.widths.map((w) => `/images/${m.nom}-${w}.webp ${w}w`).join(', ') : _;
      })
      .replace(/__WEBP__([^_]+(?:_[^_]+)*?)__((?:w|h)\d+|max)__/g, (all, k, spec) => resolveToken(decodeURIComponent(k), spec) || all);
    await fs.writeFile(file, text);
  }
}

async function writeExtras(pages) {
  const urls = [...pages, '/pages/plan-du-site']
    .filter((p) => !p.startsWith('/policies/'))
    .map((p) => `  <url><loc>${SITE}${p}</loc></url>`)
    .join('\n');
  await writeFile('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  await writeFile('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  if (!DOMAIN.endsWith('github.io')) await writeFile('CNAME', DOMAIN + '\n');
  await writeFile('.nojekyll', '');
  // Validation Google Search Console (2026-12-10) : ne pas enlever, sinon le site n'est plus validé.
  await writeFile('googlea3de6977d44866e9.html', 'google-site-verification: googlea3de6977d44866e9.html');
}

// Plus aucune mention de Shopify dans le site (demande du 2026-12-07) : le mot est remplacé partout,
// de la même façon dans le HTML, le CSS et le JS (noms de classes, dossiers), pour que tout marche pareil.
async function stripShopifyNames() {
  const swap = (m) => (m === m.toUpperCase() ? 'VITRINE' : m[0] === 'S' ? 'Vitrine' : 'vitrine');
  for (const file of await walk(OUT)) {
    if (!/\.(html|css|js|json|xml|txt|svg)$/.test(file)) continue;
    const text = await fs.readFile(file, 'utf8');
    const out = text.replaceAll('/cdn/shop/', '/cdn/theme/').replace(/shopify/gi, swap);
    if (out !== text) await fs.writeFile(file, out);
  }
  // Dossiers : cdn/shop -> cdn/theme, cdn/shopify -> cdn/vitrine
  for (const [from, to] of [['shopify', 'vitrine'], ['shop', 'theme']]) {
    const src = path.join(OUT, 'cdn', from);
    try {
      await fs.rename(src, path.join(OUT, 'cdn', to));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
}

// Liste des images (pour images.json) : clé, nom, taille d'origine, pages, ancien texte alternatif
async function writeReport() {
  const list = [...images].map(([key, info]) => ({
    cle: key,
    nom: made.get(key)?.nom,
    taille: made.get(key) ? `${made.get(key).w}x${made.get(key).h}` : null,
    alt: IMAGES[key]?.alt || null,
    ancien_alt: [...info.alts],
    pages: [...info.used].slice(0, 6),
  }));
  await fs.writeFile(path.join(import.meta.dirname, 'rapport-images.json'), JSON.stringify(list, null, 2));
  const missing = list.filter((x) => !IMAGES[x.cle]);
  if (missing.length) console.log(`\n${missing.length} image(s) sans nom SEO ni texte alternatif dans images.json :\n  ` + missing.map((x) => x.cle).join('\n  '));
}

await fs.rm(OUT, { recursive: true, force: true });
await fs.rm(ORIG_DIR, { recursive: true, force: true });
const pages = await copyPages();
await copy404();
await copyAssets();
await writeSitemapPage();
await makeImages();
await resolveTokens();
await writeExtras(pages);
await stripShopifyNames();
await import('./seo.mjs'); // balises SEO de chaque page (seo.json)
await import('./carte.mjs'); // carte « Où nous trouver » (zone de livraison)
await import('./icone.mjs'); // icône du site (favicon) pour Google
await writeReport();
console.log(`\n${pages.length} pages, ${assets.size} fichiers, ${made.size} images (${[...made.values()].reduce((n, m) => n + m.widths.length, 0)} WebP).`);
if (failed.length) console.log('Échecs :\n' + failed.join('\n'));
