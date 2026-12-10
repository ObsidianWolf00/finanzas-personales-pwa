const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'stage-b-ui.js'), 'utf8');

test('la edición de cambios de divisa y adelantos muestra sus campos específicos', () => {
  assert.match(source, /if\(editing&&!\['cambio_divisa','adelanto'\]\.includes\(type\)\)/);
  assert.match(source, /if \(type === 'cambio_divisa'\) \{/);
  assert.match(source, /if \(type === 'adelanto'\) \{/);
  assert.match(source, /changes\.importe_recibido_minor = minor\('v2Received'\)/);
  assert.match(source, /changes\.importe_por_cobrar_minor = minor\('v2Receivable'\)/);
});

test('los demás tipos conservan la restricción de edición parcial', () => {
  assert.match(source, /En esta versión solo puedes modificar la fecha y la descripción/);
});
