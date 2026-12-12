const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'stage-b-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('los objetivos permiten definir y consultar una fecha objetivo', () => {
  assert.match(index, /id="goalDate"/);
  assert.match(source, /goalDate'\)\.value=goal\?\.fecha_objetivo/);
  assert.match(source, /fecha_objetivo:\$\('goalDate'\)\.value\|\|null/);
  assert.match(source, /Fecha objetivo:/);
});

test('los filtros distinguen objetivos cancelados de objetivos archivados', () => {
  assert.match(index, /value="cancelados">Cancelados/);
  assert.match(index, /value="archivados">Archivados/);
  assert.match(source, /goalStatusFilter==='cancelados'\)return a\.estado==='cancelada'/);
  assert.match(source, /goalStatusFilter==='archivados'\)return a\.estado==='archivada'/);
});

test('el historial individual conserva movimientos y acontecimientos del objetivo', () => {
  assert.match(source, /Ver historial · '\+linked\.length\+' movimientos · '\+events\.length\+' acontecimientos/);
  assert.match(source, /Movimientos financieros/);
  assert.match(source, /Actividad del objetivo/);
});

test('las metas de objetivos se validan en céntimos seguros antes de guardar', () => {
  assert.match(source, /targetMinor=Math\.round\(\(target\+Number\.EPSILON\)\*100\)/);
  assert.match(source, /!Number\.isSafeInteger\(targetMinor\)/);
  assert.match(source, /meta_minor:targetMinor/);
  assert.doesNotMatch(source, /meta_minor:Math\.round\(target\*100\)/);
});
