const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

test('la exportación Android solo marca respaldo tras una respuesta explícita de guardado', () => {
  assert.match(app, /const saved=Boolean\(result&&result\.cancelled===false\);\s*if\(saved\)markBackupExported\(\);/);
  assert.match(app, /result\?\.cancelled\?'Exportación cancelada'/);
});

test('la exportación web exige confirmar que el archivo quedó guardado fuera de la aplicación', () => {
  assert.match(app, /a\.click\(\);a\.remove\(\);[\s\S]*?const saved=confirm\('El navegador inició la descarga/);
  assert.match(app, /if\(saved\)markBackupExported\(\);/);
  assert.match(app, /Descarga iniciada, pero la copia externa no fue confirmada/);
});

test('el restablecimiento no continúa si la exportación no quedó confirmada', () => {
  assert.match(app, /await exportData\(\);\s*if\(!externalBackupConfirmedThisSession\)\{showToast\('Restablecimiento cancelado: primero guarda una copia externa\.'\);return;\}/);
});
