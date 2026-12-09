const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'stage-b-ui.js'), 'utf8');

test('el formulario de cuentas controla sus propios errores de validación', () => {
  assert.match(source, /<form id="v2AccountForm" novalidate>/);
  assert.match(source, /id="v2AccountFormError" class="error" role="alert"/);
  assert.match(source, /form\.elements\.name\.focus\(\)/);
  assert.match(source, /Selecciona una moneda válida/);
  assert.match(source, /Selecciona un tipo de cuenta válido/);
});

test('el saldo inicial admite coma o punto y limita a dos decimales', () => {
  assert.match(source, /name="opening" type="text" inputmode="decimal"/);
  assert.match(source, /replace\(',', '\.'\)/);
  assert.match(source, /\^\\\\d\+\(\?:\\\\\.\\\\d\{1,2\}\)\?\$/);
});
