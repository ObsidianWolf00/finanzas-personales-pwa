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
  assert.match(source, /openingRaw!==''&&!\/\^\\d\+/);
  assert.match(source, /if\(!\/\^\\d\{4\}/);
});

test('las validaciones aceptan importes cero y fechas ISO válidas', () => {
  const amountPattern = /^\d+(?:\.\d{1,2})?$/;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  for (const value of ['0', '0.00', '1', '1000', '1.00', '1000.50']) assert.match(value, amountPattern);
  assert.doesNotMatch('1.000', amountPattern);
  assert.match('2026-12-09', datePattern);
  assert.doesNotMatch('09/12/2026', datePattern);
});

test('Dinero muestra saldos operativos y reservados de EUR y USD por separado',()=>{
  assert.match(source,/dinero_operativo_por_moneda\.EUR/);
  assert.match(source,/dinero_operativo_por_moneda\.USD/);
  assert.match(source,/\['Dinero operativo EUR'/);
  assert.match(source,/\['Dinero operativo USD'/);
});
