import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const files = [
  'index.html',
  'styles.css',
  'app.js',
  'data-layer.js',
  'finance-engine.js',
  'stage-b-ui.js',
  'stage-c-engine.js',
  'stage-c-ui.js',
  'stage-d-engine.js',
  'stage-d-ui.js',
  'stage-d-debt-engine.js',
  'stage-d-debt-ui.js',
  'stage-e-engine.js',
  'stage-e-ui.js',
  'sw.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'seed-data.json'
];

await mkdir('www', { recursive: true });
for (const file of files) {
  await copyFile(file, `www/${file}`);
}

const indexPath = 'www/index.html';
let html = await readFile(indexPath, 'utf8');
const appScript = '<script src="app.js"></script>';
if (!html.includes(appScript)) {
  throw new Error('No se encontró el punto de entrada app.js en index.html');
}
html = html.replace(
  appScript,
  '<script type="module" src="capacitor-bridge.js"></script>\n  ' + appScript
);
await writeFile(indexPath, html);

execFileSync('npx', [
  'esbuild',
  'capacitor-bridge.js',
  '--bundle',
  '--format=esm',
  '--outfile=www/capacitor-bridge.js'
], { stdio: 'inherit' });

console.log('Recursos web y puente nativo preparados en www/');
