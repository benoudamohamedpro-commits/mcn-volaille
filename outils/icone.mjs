// Icône du site (favicon), pour Google et les navigateurs — ajoutée le 2026-12-10.
// Copie les fichiers de outils/icone/ (faits à partir du logo, fond blanc carré, tailles multiples de 48 comme Google le demande)
// à la racine du site, puis ajoute les liens dans le <head> de chaque page.
// Corrige aussi l'adresse du logo dans les données structurées (« .webp&width=500 » = image introuvable).
// Lancé à la fin de copier-site.mjs. Peut être relancé seul : node outils/icone.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', 'docs');
const SRC = path.join(HERE, 'icone');

for (const f of await fs.readdir(SRC)) await fs.copyFile(path.join(SRC, f), path.join(OUT, f));

const LIENS = [
  '<link rel="icon" href="/favicon.ico" sizes="48x48">',
  '<link rel="icon" type="image/png" sizes="192x192" href="/icone-192.png">',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
].join('\n');

async function pagesHtml(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!['cdn', 'images', 'assets', 'files', 'fonts'].includes(e.name)) out.push(...(await pagesHtml(p)));
    } else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

let n = 0;
for (const file of await pagesHtml(OUT)) {
  const avant = await fs.readFile(file, 'utf8');
  let t = avant;
  if (!t.includes('href="/favicon.ico"')) t = t.replace(/<\/head>/i, `${LIENS}\n</head>`);
  t = t.replace(/(\.(?:webp|jpe?g|png))\\u0026width=\d+/g, '$1');
  if (t !== avant) {
    await fs.writeFile(file, t);
    n++;
  }
}
console.log(`Icône du site : ${n} pages mises à jour.`);
