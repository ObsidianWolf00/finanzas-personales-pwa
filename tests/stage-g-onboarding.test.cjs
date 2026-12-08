const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const settings = fs.readFileSync(path.join(__dirname, '..', 'stage-g-settings-ui.js'), 'utf8');
const styles = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
const accounts = fs.readFileSync(path.join(__dirname, '..', 'stage-b-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('el asistente vuelve a leer el estado persistido antes de guardar el progreso', () => {
  assert.match(settings, /function setWizard\(stepNo,completed=false\)\{\s*read\(\);/);
  assert.match(settings, /function advanceWizard\(host\)\{\s*\/\/ Recupera el estado persistido más reciente[\s\S]*?\s*read\(\);/);
});

test('el recurrente creado desde el asistente se vuelve a cargar antes de renderizarlo', () => {
  assert.match(settings, /openStageDRecurringFromAssistant\?\.\(host,\(\)=>\{read\(\);renderWizard\(\)\}\)/);
});

test('el paso de cuentas contempla todas las monedas y permite marcar cualquier cuenta como operativa', () => {
  assert.match(settings, /const accounts=data\.cuentas\.filter\(a=>a\.estado==='activa'\)/);
  assert.match(settings, /const ACCOUNT_TEMPLATES=\[/);
  assert.match(settings, /data-wizard-account-template/);
  assert.match(settings, /function openWizardAccountEditor\(template\)/);
  assert.match(settings, /moneda:currency,tipo:type,operativa:operational/);
  assert.match(settings, /form\.elements\.classification\.value=template\?\.operational\?'operativa':'reserva'/);
  assert.doesNotMatch(settings, /gNewAccountOperational/);
});

test('el tema oscuro conserva el acento azul más profundo', () => {
  assert.match(styles, /:root\[data-theme="oscuro"\]\{[^}]*--blue:#285bd6/);
});

test('Dinero permite crear, editar y archivar cuentas desde la lista de cuentas', () => {
  assert.match(index, /id="v2NewAccount"/);
  assert.match(accounts, /function openAccountEditor\(account=null\)/);
  assert.match(accounts, /moneda:currency,tipo:type,operativa:operational/);
  assert.match(accounts, /data-account-edit/);
  assert.match(accounts, /data-account-archive/);
  assert.match(accounts, /No puedes cambiar la moneda de una cuenta que ya tiene movimientos/);
});

test('el asistente exige al menos una cuenta antes de avanzar al paso de saldos', () => {
  assert.match(settings, /if\(!data\.cuentas\.some\(a=>a\.estado==='activa'\)\)throw new Error\('Añade al menos una cuenta/);
});
