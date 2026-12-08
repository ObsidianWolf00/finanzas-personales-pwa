import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const files = [
  'index.html',
  'styles.css',
  'app.js',
  'data-layer.js',
  'finance-engine.js',
  'stage-f-engine.js',
  'stage-b-ui.js',
  'stage-c-engine.js',
  'stage-c-ui.js',
  'stage-d-engine.js',
  'stage-d-ui.js',
  'stage-d-debt-engine.js',
  'stage-d-debt-ui.js',
  'stage-e-engine.js',
  'stage-e-ui.js',
  'stage-f-ui.js',
  'stage-g-ui.js',
  'stage-g-category-engine.js',
  'stage-g-category-ui.js',
  'stage-g-settings-ui.js',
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
const nativeServiceWorkerScript = `  <script>
    window.__FINANZAS_NATIVE_CACHE_CLEANUP__ = (async () => {
      try {
        let changed = false;
        if ('serviceWorker' in navigator) {
          if (navigator.serviceWorker.controller) changed = true;
          const registrations = await navigator.serviceWorker.getRegistrations();
          for (const registration of registrations) {
            if (await registration.unregister()) changed = true;
          }
        }
        if ('caches' in window) {
          const names = await caches.keys();
          for (const name of names) {
            if (name.startsWith('finanzas-pwa-') && await caches.delete(name)) {
              changed = true;
            }
          }
        }
        if (changed) {
          window.location.reload();
          return false;
        }
        return true;
      } catch (error) {
        console.error('No se pudo limpiar la caché antigua de la aplicación:', error);
        return true;
      }
    })();
  </script>`;
const serviceWorkerRegistration = `  <script>
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(error => console.error('No se pudo actualizar la aplicación:', error));
    }
  </script>`;
if (!html.includes(serviceWorkerRegistration)) {
  throw new Error('No se encontró el registro del Service Worker para sustituir en Android');
}
html = html.replace(serviceWorkerRegistration, nativeServiceWorkerScript);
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
