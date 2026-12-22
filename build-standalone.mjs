import { readFileSync, writeFileSync } from 'node:fs';

const MODULES = [
  'js/core/rng.js',
  'js/data/positions.js',
  'js/core/physical.js',
  'js/data/teams.js',
  'js/data/colleges.js',
  'js/data/cities.js',
  'js/data/names.js',
  'js/core/state.js',
  'js/core/career.js',
  'js/core/match.js',
  'js/data/events.js',
  'js/core/engine.js',
  'js/ui/avatar.js',
  'js/ui/app.js',
  'js/main.js',
];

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
  return { html, js };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { html, js } = buildStandalone();
  writeFileSync(new URL('GridironLife.html', import.meta.url), html);
  console.log(`GridironLife.html généré (${Math.round(html.length / 1024)} Ko, script ${Math.round(js.length / 1024)} Ko).`);
  console.log('Ouvre ce fichier dans un navigateur : aucune installation ni serveur nécessaire.');
}
