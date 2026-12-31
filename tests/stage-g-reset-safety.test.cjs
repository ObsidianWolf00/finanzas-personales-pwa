const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const dataLayer = fs.readFileSync(require.resolve('../data-layer.js'), 'utf8');

test('el restablecimiento exige una copia externa confirmada en la sesión', () => {
  assert.match(app, /externalBackupConfirmedThisSession\s*=\s*false/);
  assert.match(app, /if\(!externalBackupConfirmedThisSession\)/);
  assert.match(app, /checkboxLabel:'Ya tengo una copia guardada fuera de este dispositivo'/);
  assert.match(app, /if\(checkbox&&!checkbox\.checked\)/);
  assert.match(app, /if\(!alreadySaved\)\{showToast\('Restablecimiento cancelado/);
});

test('el restablecimiento usa un diálogo propio y exige escribir exactamente RESTABLECER', () => {
  const resetHandler = app.slice(app.indexOf("$('resetBtn').onclick"), app.indexOf("document.querySelectorAll('[data-close]')"));
  assert.match(app, /function appDialog\(/);
  assert.match(app, /function appConfirm\(/);
  assert.match(app, /function appPrompt\(/);
  assert.match(resetHandler, /await appPrompt\('Confirmación final'/);
  assert.match(resetHandler, /confirmation!=='RESTABLECER'/);
  assert.doesNotMatch(resetHandler, /\b(?:confirm|prompt)\(/);
  assert.ok(resetHandler.indexOf("confirmation!=='RESTABLECER'") < resetHandler.indexOf('resetToInitial()'));
});

test('la confirmación de copia externa también usa el diálogo propio', () => {
  assert.match(app, /checkboxLabel:'Ya tengo una copia guardada fuera de este dispositivo'/);
  assert.match(app, /cancelLabel='Cancelar'/);
});

test('el almacenamiento crea una copia interna antes de restablecer', () => {
  const reset = dataLayer.slice(dataLayer.indexOf('function resetToInitial'), dataLayer.indexOf('async function sha256'));
  assert.match(reset, /createSnapshot\(current, 'Antes de restablecer todos los datos'\)/);
  assert.match(reset, /writeAtomic\(initial\)/);
});

// Regresión alpha66: copia externa confirmada y confirmación escrita antes del borrado.
