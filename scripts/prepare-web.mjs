import { mkdir, copyFile } from 'node:fs/promises';

const files = [
  'index.html',
  'styles.css',
  'app.js',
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
console.log('Recursos web preparados en www/');
