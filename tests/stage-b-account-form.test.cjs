const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'stage-b-ui.js'), 'utf8');

test('el formulario de cuentas controla sus propios errores de validación', () => {
  assert.ok(source.includes('<form id="v2AccountForm" novalidate>'));
  assert.ok(source.includes('id="v2AccountFormError" class="error" role="alert"'));
  assert.ok(source.includes('form.elements.name.focus()'));
  assert.ok(source.includes('Selecciona una moneda válida'));
  assert.ok(source.includes('Selecciona un tipo de cuenta válido'));
});

test('el saldo inicial admite coma o punto y limita a dos decimales', () => {
  assert.ok(source.includes('name="opening" type="text" inputmode="decimal"'));
  assert.ok(source.includes("replace(',','.')"));
  assert.ok(source.includes('/^\\\\d+(?:\\\\.\\\\d{1,2})?$/'));
});
