// Vérifie la copie : restes de Shopify, liens internes cassés, fichiers manquants.
// Usage : node verifier.mjs [dossier du site]
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(process.argv[2] || path.join(import.meta.dirname, '..', 'docs'));

async function walk(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    out.push(...(e.isDirectory() ? await walk(p) : [p]));
  }
  return out;
}

async function exists(rel) {
  const clean = decodeURIComponent(rel.split(/[?#]/)[0]);
  const candidates = clean.endsWith('/') ? [clean + 'index.html'] : [clean, clean + '.html', clean + '/index.html'];
  for (const c of candidates) {
    try {
      if ((await fs.stat(path.join(ROOT, c))).isFile()) return true;
    } catch {}
  }
  return false;
}

const files = await walk(ROOT);
const html = files.filter((f) => f.endsWith('.html') && !/[\\/]google[0-9a-f]+\.html$/.test(f)); // sauf le fichier de validation Search Console
let size = 0;
for (const f of files) size += (await fs.stat(f)).size;
console.log(`${files.length} fichiers, ${(size / 1048576).toFixed(1)} Mo, ${html.length} pages`);

const leftovers = new Map();
const broken = new Set();
for (const f of html) {
  const text = await fs.readFile(f, 'utf8');
  for (const m of text.matchAll(/.{0,60}(myshopify\.com|cdn\.shopify\.com|shopifysvc|fonts\.googleapis|fonts\.gstatic).{0,40}/g)) {
    const key = m[0].replace(/\s+/g, ' ');
    leftovers.set(key, (leftovers.get(key) || 0) + 1);
  }
  for (const m of text.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const u = m[1].replace(/&amp;/g, '&');
    if (u.startsWith('//')) continue;
    if (!(await exists(u))) broken.add(`${path.relative(ROOT, f)} -> ${u}`);
  }
  for (const m of text.matchAll(/srcset="([^"]*)"/g)) {
    for (const part of m[1].split(',')) {
      const u = part.trim().split(/\s+/)[0];
      if (u.startsWith('/') && !u.startsWith('//') && !(await exists(u))) broken.add(`${path.relative(ROOT, f)} -> ${u}`);
    }
  }
}
console.log('\nRestes externes :');
for (const [k, v] of leftovers) console.log(`  ${v}x ${k}`);
console.log(`\nLiens internes cassés : ${broken.size}`);
for (const b of [...broken].slice(0, 40)) console.log('  ' + b);

// Images : uniquement du WebP, toutes avec un texte alternatif ; titres : un seul H1, pas de saut de niveau
const { load } = await import('cheerio');
let problems = 0;
for (const f of html) {
  const text = await fs.readFile(f, 'utf8');
  const $ = load(text);
  const rel = path.relative(ROOT, f);
  const raster = [...text.matchAll(/[\w\/.-]+\.(?:jpe?g|png|gif|avif)(?=[?"'\s)])/gi)].map((m) => m[0]).filter((u) => !/^https?:\/\/(?!.*myshopify)/.test(u))
    .filter((u) => !/^\/(?:icone-192|apple-touch-icon)\.png$/.test(u)); // icône du site : PNG voulu (Google, Apple)
  if (raster.length) (problems++, console.log(`${rel} : images non WebP ${[...new Set(raster)].slice(0, 5).join(', ')}`));
  if (text.includes('__WEBP')) (problems++, console.log(`${rel} : repère d'image non remplacé`));
  $('img').each((_, el) => {
    const src = $(el).attr('src') || '';
    if (!$(el).attr('alt') && !src.startsWith('data:')) (problems++, console.log(`${rel} : image sans texte alternatif ${src}`));
  });
  const levels = $('h1,h2,h3,h4,h5,h6').map((_, el) => Number(el.tagName[1])).get();
  const h1 = levels.filter((l) => l === 1).length;
  if (h1 !== 1) (problems++, console.log(`${rel} : ${h1} H1`));
  for (let i = 1; i < levels.length; i++) if (levels[i] > levels[i - 1] + 1) (problems++, console.log(`${rel} : saut H${levels[i - 1]} → H${levels[i]}`));
}
console.log(`\nImages et titres : ${problems ? problems + ' problème(s)' : 'OK'}`);

// Aucune mention de Shopify (texte, code, noms de fichiers)
let shop = 0;
for (const f of files) {
  if (/shopify/i.test(path.relative(ROOT, f))) (shop++, console.log(`Nom de fichier avec Shopify : ${path.relative(ROOT, f)}`));
  if (!/\.(html|css|js|json|xml|txt|svg)$/.test(f)) continue;
  const n = ((await fs.readFile(f, 'utf8')).match(/shopify|shop pay|myshopify/gi) || []).length;
  if (n) (shop++, console.log(`${path.relative(ROOT, f)} : ${n} mention(s) de Shopify`));
}
console.log(`Mentions de Shopify : ${shop ? shop + ' fichier(s)' : 'aucune'}`);
