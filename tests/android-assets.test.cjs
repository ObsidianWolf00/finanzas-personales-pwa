const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('el empaquetado Android incluye todos los scripts locales declarados en index.html', () => {
  const html = readFileSync('index.html', 'utf8');
  const prepare = readFileSync('scripts/prepare-web.mjs', 'utf8');
  const fileList = prepare.match(/const files = \[([\s\S]*?)\];/);
  assert.ok(fileList, 'No se encontró la lista de recursos del empaquetado');

  const copiedFiles = new Set([...fileList[1].matchAll(/'([^']+)'/g)].map(match => match[1]));
  const scriptFiles = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+\.js)["'][^>]*>/g)]
    .map(match => match[1])
    .filter(file => file !== 'capacitor-bridge.js');

  for (const file of scriptFiles) {
    assert.ok(copiedFiles.has(file), `El APK no copiaría el script declarado: ${file}`);
  }
  assert.ok(copiedFiles.has('stage-f-engine.js'));
  assert.ok(copiedFiles.has('stage-f-ui.js'));
});
