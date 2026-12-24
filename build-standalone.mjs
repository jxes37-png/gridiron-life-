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

export function scanPortraits(absDir) {
  const meta = {};
  if (!existsSync(absDir)) return { meta };
  for (const role of readdirSync(absDir, { withFileTypes: true })) {
    if (!role.isDirectory()) continue;
    const jsonFiles = readdirSync(join(absDir, role.name))
      .filter((f) => extname(f).toLowerCase() === '.json')
      .sort();
    if (!jsonFiles.length) continue;
    meta[role.name] = {};
    for (const f of jsonFiles) {
      try {
        meta[role.name][f] = JSON.parse(readFileSync(join(absDir, role.name, f), 'utf8'));
      } catch {
        meta[role.name][f] = {};
      }
    }
  }
  return { meta };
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
  const { meta } = scanPortraits(assetsDir);
  writeFileSync(new URL('js/data/portraits.generated.js', import.meta.url), `export const PORTRAIT_META = ${JSON.stringify(meta, null, 2)};\n`);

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
  const js = `(function () {\n'use strict';\n${parts.join('\n')}\n})();`;
  const css = read('css/style.css');
  const html = read('index.html')
    .replace('<link rel="stylesheet" href="css/style.css" />', `<style>\n${css}\n</style>`)
    .replace('<script type="module" src="js/main.js"></script>', `<script>\n${js}\n</script>`);
  return { html, js, photoCount: 0, dataSize: 0 };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { html, js, photoCount, dataSize } = buildStandalone();
  writeFileSync(new URL('GridironLife.html', import.meta.url), html);
  console.log(`GridironLife.html généré (${Math.round(html.length / 1024)} Ko, script ${Math.round(js.length / 1024)} Ko, ${photoCount} photo(s) PNJ intégrées, ${Math.round(dataSize / 1024)} Ko de photos).`);
  console.log('Ouvre ce fichier dans un navigateur : aucune installation ni serveur nécessaire.');
}
