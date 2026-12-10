const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const home = fs.readFileSync(path.join(root, 'stage-e-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('Inicio presenta el resumen CUP y separa las divisas', () => {
  assert.match(home, /Tu dinero en CUP/);
  assert.match(home, /Operativo/);
  assert.match(home, /Reservado/);
  assert.match(home, /por_cuenta_y_moneda\?\.EUR/);
  assert.match(home, /por_cuenta_y_moneda\?\.USD/);
});

test('Inicio conserva el presupuesto, compromisos, cobro y alertas', () => {
  assert.match(home, /PUEDES GASTAR HOY/);
  assert.match(home, /Próximos 7 días/);
  assert.match(home, /Comprometido hasta el cobro/);
  assert.match(home, /Fecha máxima de cobro/);
  assert.match(home, /Alertas/);
});

test('Inicio no conserva los bloques antiguos de movimientos y patrimonio', () => {
  const start = index.indexOf('<section id="view-inicio"');
  const end = index.indexOf('</section>', start);
  const markup = index.slice(start, end);
  assert.doesNotMatch(markup, /Últimos movimientos|hero-card|Patrimonio neto|Por cobrar · CUP/);
  assert.match(markup, /legacy-home-data hidden/);
});

test('las alertas de reservas descubiertas se muestran como estado contextual', () => {
  assert.match(home, /reservas_descubiertas/);
  assert.match(home, /Revisar reservas/);
});


test('los accesos rápidos de Inicio usan el formulario financiero v2 y Ver cuentas abre Cuentas', () => {
  assert.match(home, /root\.openMovementV2\?\.\(null,\{tipo:'gasto'/);
  assert.match(home, /root\.openMovementV2\?\.\(null,\{tipo:'ingreso'/);
  assert.match(home, /root\.showMoneyTab\?\.\('cuentas'\)/);
});

test('Inicio muestra un bloque Cobro independiente con ventana y calendario laboral', () => {
  assert.match(home, /function payHomeMarkup\(\)/);
  assert.match(home, /Próximo ingreso principal/);
  assert.match(home, /Ventana esperada/);
  assert.match(home, /Calendario laboral asociado/);
  assert.match(home, /isWorkingDay\(cfg,date\)/);
  assert.match(home, /data-e-goto-pay/);
});
