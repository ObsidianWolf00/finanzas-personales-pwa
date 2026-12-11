const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const dataLayer = fs.readFileSync(require.resolve('../data-layer.js'), 'utf8');

test('el restablecimiento exige una copia externa confirmada en la sesión', () => {
  assert.match(app, /externalBackupConfirmedThisSession\s*=\s*false/);
  assert.match(app, /if\(!externalBackupConfirmedThisSession\)/);
  assert.match(app, /await exportData\(\)/);
  assert.match(app, /if\(!externalBackupConfirmedThisSession\)\{showToast\('Restablecimiento cancelado/);
});

test('el restablecimiento exige escribir exactamente RESTABLECER antes de borrar', () => {
  const resetHandler = app.slice(app.indexOf("$('resetBtn').onclick"), app.indexOf("document.querySelectorAll('[data-close]')"));
  assert.match(resetHandler, /prompt\(/);
  assert.match(resetHandler, /confirmation!=='RESTABLECER'/);
  assert.ok(resetHandler.indexOf("confirmation!=='RESTABLECER'") < resetHandler.indexOf('resetToInitial()'));
});

test('el almacenamiento crea una copia interna antes de restablecer', () => {
  const reset = dataLayer.slice(dataLayer.indexOf('function resetToInitial'), dataLayer.indexOf('async function sha256'));
  assert.match(reset, /createSnapshot\(current, 'Antes de restablecer todos los datos'\)/);
  assert.match(reset, /writeAtomic\(initial\)/);
});

// Regresión para alpha66: el restablecimiento requiere respaldo externo y confirmación explícita.
