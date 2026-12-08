const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const settings = fs.readFileSync(path.join(__dirname, '..', 'stage-g-settings-ui.js'), 'utf8');
const styles = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

test('el asistente vuelve a leer el estado persistido antes de guardar el progreso', () => {
  assert.match(settings, /function setWizard\(stepNo,completed=false\)\{\s*read\(\);/);
  assert.match(settings, /function advanceWizard\(host\)\{\s*\/\/ Recupera el estado persistido más reciente[\s\S]*?\s*read\(\);/);
});

test('el recurrente creado desde el asistente se vuelve a cargar antes de renderizarlo', () => {
  assert.match(settings, /openStageDRecurringFromAssistant\?\.\(host,\(\)=>\{read\(\);renderWizard\(\)\}\)/);
});

test('el paso de cuentas contempla todas las monedas y permite marcar cualquier cuenta como operativa', () => {
  assert.match(settings, /const accounts=data\.cuentas\.filter\(a=>a\.estado==='activa'\)/);
  assert.match(settings, /operativa:\$\('gNewAccountOperational'\)\.checked/);
  assert.doesNotMatch(settings, /currency==='CUP'&&\$\('gNewAccountOperational'\)\.checked/);
});

test('el tema oscuro conserva el acento azul más profundo', () => {
  assert.match(styles, /:root\[data-theme="oscuro"\]\{[^}]*--blue:#285bd6/);
});
