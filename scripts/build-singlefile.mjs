import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'dist');
fs.mkdirSync(outDir, { recursive: true });

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

html = html.replace('<link rel="stylesheet" href="styles.css" />', `<style>\n${css}\n</style>`);

const scripts = [
  'js/bull.js',
  'js/data.js',
  'js/indicators.js',
  'js/strategy.js',
  'js/engine.js',
  'js/charts.js',
  'js/tools-data.js',
  'js/tools-render.js',
  'js/feeds.js',
  'js/app.js'
];

for (const s of scripts) {
  const code = fs.readFileSync(path.join(root, s), 'utf8');
  // Use function replacer so '$' sequences in JS stay literal!
  html = html.replace(`<script src="${s}"></script>`, () => `<script>\n${code}\n</script>`);
}

const outPath = path.join(outDir, 'trader_pro_tester.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built ${outPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
