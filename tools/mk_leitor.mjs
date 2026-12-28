// node tools/mk_leitor.mjs           junta o leitor em marca/leitor.js (precisa do esbuild: npm i esbuild fora do repositório, com NODE_PATH)
// node tools/mk_leitor.mjs marcas    refaz catalogo/marcas.json com os textos que estão em catalogo-textos/
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { marca } from './marca.mjs';
const R = path.resolve(import.meta.dirname, '..');
if (process.argv[2] === 'marcas') {
  const dest = path.join(R, 'catalogo/marcas.json'); let O = {}; try { O = JSON.parse(fs.readFileSync(dest, 'utf8')); } catch {}
  for (const f of fs.readdirSync(path.join(R, 'catalogo-textos'))) { const id = f.replace('.txt', ''); if (fs.existsSync(path.join(R, 'catalogo/editais', id + '.json'))) O[id] = marca(fs.readFileSync(path.join(R, 'catalogo-textos', f), 'utf8')).map(x => x.toString(36)).join(' '); }
  fs.writeFileSync(dest, '{\n' + Object.keys(O).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(O[k])).join(',\n') + '\n}\n'); console.log(Object.keys(O).length, 'editais');
} else {
  const { build } = createRequire(import.meta.url)('esbuild');
  const pesos = { name: 'pesos', setup(b) { b.onLoad({ filter: /questoes\.mjs$/ }, a => ({ contents: fs.readFileSync(a.path, 'utf8').replace("import fs from 'node:fs';", "import PESOS from './pesos_materia.json';").replace(/JSON\.parse\(fs\.readFileSync\([^;]*?'utf8'\)\)\.m/, 'PESOS.m'), loader: 'js', resolveDir: path.dirname(a.path) })); } };
  await build({ entryPoints: [path.join(R, 'tools/leitor_app.mjs')], bundle: true, minify: true, format: 'iife', target: 'es2020', outfile: path.join(R, 'marca/leitor.js'), plugins: [pesos], charset: 'utf8', legalComments: 'none' });
  console.log('marca/leitor.js', fs.statSync(path.join(R, 'marca/leitor.js')).size);
}
