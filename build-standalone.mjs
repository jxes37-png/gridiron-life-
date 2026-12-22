import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODULES = [
  'js/core/rng.js',
  'js/data/positions.js',
  'js/core/physical.js',
  'js/data/teams.js',
  'js/data/colleges.js',
  'js/data/cities.js',
  'js/data/names.js',
  'js/data/portraits.generated.js',
  'js/core/npc.js',
  'js/core/state.js',
  'js/core/career.js',
  'js/core/match.js',
  'js/data/events.js',
  'js/core/engine.js',
  'js/ui/avatar.js',
  'js/ui/portraits.js',
  'js/ui/app.js',
  'js/main.js',
];

const IMAGE_EXT = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };

export function scanPortraits(absDir, publicPrefix = 'assets/portraits') {
  const folders = {};
  const data = {};
  const meta = {};
  if (!existsSync(absDir)) return { folders, data, meta };
  for (const role of readdirSync(absDir, { withFileTypes: true })) {
    if (!role.isDirectory()) continue;
    const files = readdirSync(join(absDir, role.name))
      .filter((f) => IMAGE_EXT[extname(f).toLowerCase()])
      .sort();
    if (!files.length) continue;
    folders[role.name] = files.map((f) => `${publicPrefix}/${role.name}/${f}`);
    data[role.name] = files.map((f) => `data:${IMAGE_EXT[extname(f).toLowerCase()]};base64,${readFileSync(join(absDir, role.name, f)).toString('base64')}`);
    meta[role.name] = {};
    const allFiles = readdirSync(join(absDir, role.name));
    for (const f of allFiles.filter((x) => extname(x).toLowerCase() === '.json')) {
      try {
        meta[role.name][f] = JSON.parse(readFileSync(join(absDir, role.name, f), 'utf8'));
      } catch {
        meta[role.name][f] = {};
      }
    }
  }
  return { folders, data, meta };
}

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

function transform(src, name) {
  let out = src;
  out = out.replace(/import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?/g, '');
  out = out.replace(/export\s*\{[^}]*\};?/g, '');
  out = out.replace(/export\s+(const|let|var|function|class)\s+/g, '$1 ');
  if (/\b(import|export)\s/.test(out)) throw new Error(`Résidu import/export dans ${name}`);
  return out;
}

export function buildStandalone() {
  const assetsDir = fileURLToPath(new URL('assets/portraits', import.meta.url));
  const { folders, data, meta } = scanPortraits(assetsDir);
  writeFileSync(new URL('js/data/portraits.generated.js', import.meta.url), `export const PORTRAIT_FOLDERS = ${JSON.stringify(folders, null, 2)};\nexport const PORTRAIT_META = ${JSON.stringify(meta, null, 2)};\n`);

  const declared = new Map();
  const parts = MODULES.map((path) => {
    const code = transform(read(path), path);
    const declRe = /^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm;
    let m;
    while ((m = declRe.exec(code))) {
      const id = m[1];
      if (declared.has(id)) throw new Error(`Collision de nom « ${id} » entre ${declared.get(id)} et ${path}`);
      declared.set(id, path);
    }
    return `// ==== ${path} ====\n${code}`;
  });
  const dataConst = `const PORTRAIT_DATA = ${JSON.stringify(data)};\n`;
  const js = `(function () {\n'use strict';\n${dataConst}${parts.join('\n')}\n})();`;
  const css = read('css/style.css');
  const html = read('index.html')
    .replace('<link rel="stylesheet" href="css/style.css" />', `<style>\n${css}\n</style>`)
    .replace('<script type="module" src="js/main.js"></script>', `<script>\n${js}\n</script>`);
  const photoCount = Object.values(folders).reduce((a, l) => a + l.length, 0);
  return { html, js, photoCount, dataSize: JSON.stringify(data).length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { html, js, photoCount, dataSize } = buildStandalone();
  writeFileSync(new URL('GridironLife.html', import.meta.url), html);
  console.log(`GridironLife.html généré (${Math.round(html.length / 1024)} Ko, script ${Math.round(js.length / 1024)} Ko, ${photoCount} photo(s) PNJ intégrées, ${Math.round(dataSize / 1024)} Ko de photos).`);
  if (dataSize > 8000000) console.warn('Attention : les photos dépassent 8 Mo, pense à les réduire (256×256 px recommandé).');
  console.log('Ouvre ce fichier dans un navigateur : aucune installation ni serveur nécessaire.');
}
