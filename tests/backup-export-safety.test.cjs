const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

test('la exportación Android solo marca respaldo tras una respuesta explícita de guardado', () => {
  assert.match(app, /const saved=Boolean\(result&&result\.cancelled===false\);\s*if\(saved\)markBackupExported\(\);/);
  assert.match(app, /result\?\.cancelled\?'Exportación cancelada'/);
});

test('la exportación web exige confirmar que el archivo quedó guardado fuera de la aplicación', () => {
  assert.match(app, /a\.click\(\);a\.remove\(\);[\s\S]*?const saved=await appConfirm\('Confirmar copia externa'/);
  assert.match(app, /if\(saved\)markBackupExported\(\);/);
  assert.match(app, /Descarga iniciada, pero la copia externa no fue confirmada/);
});

test('el restablecimiento exige marcar la confirmación de copia externa antes de continuar', () => {
  assert.match(app, /checkboxLabel:'Ya tengo una copia guardada fuera de este dispositivo'/);
  assert.match(app, /if\(checkbox&&!checkbox\.checked\)\{error\.textContent=/);
  assert.match(app, /externalBackupConfirmedThisSession=true;/);
  assert.match(app, /Escribe exactamente RESTABLECER/);
});
test('las fechas de copias son legibles y no muestran segundos ni la palabra snapshot',()=>{
 assert.match(app,/dateStyle:'medium',timeStyle:'short'/);
 assert.match(app,/Se creará primero una copia interna de recuperación/);
 assert.doesNotMatch(app,/snapshot interno/i);
});

test('la pantalla de copias muestra estado, aviso de privacidad y no duplica saldos iniciales',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.match(html,/id="backupStatus"/);
 assert.match(html,/Tus datos se guardan solo en este teléfono/);
 assert.doesNotMatch(html,/<h3>Saldos iniciales<\/h3>/);
});
test('el resumen de importación incluye validación, esquema y fecha de inicio real',()=>{
 assert.match(app,/checksum SHA-256/);
 assert.match(app,/Esquema de datos:/);
 assert.match(app,/fecha_inicio_real/);
 assert.match(app,/Ya usas datos reales/);
 assert.match(app,/function renderBackupStatus/);
});
