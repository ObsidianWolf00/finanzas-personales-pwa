const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'stage-g-settings-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

test('el asistente no ofrece una opción para repetir la configuración', () => {
  assert.doesNotMatch(source, /gRepeatAssistant|Repetir asistente/);
  assert.match(source, /if\(progress\?\.completado\)return/);
});

test('el asistente conserva el paso y puede reanudarse desde Inicio', () => {
  assert.match(source, /asistente_primer_uso:\{\.\.\.previous,paso:stepNo===9\?8:stepNo/);
  assert.match(source, /assistantPendingCard/);
  assert.match(source, /assistantPendingButton/);
  assert.match(source, /addEventListener\('click',startAssistant\)/);
});

test('una migración nunca se trata como instalación nueva por carecer de movimientos', () => {
  assert.match(source, /!data\.metadatos\?\.migrado_desde&&!data\.metadatos\?\.fecha_inicio_real&&\(data\.movimientos\|\|\[\]\)\.length===0&&\(data\.periodos\|\|\[\]\)\.length===0&&\(data\.cuentas\|\|\[\]\)\.every\(account=>Number\(account\.saldo_inicial_minor\|\|0\)===0\)/);
  assert.match(source, /Boolean\(data\.metadatos\?\.migrado_desde\|\|/);
  assert.doesNotMatch(source, /Conciliar saldos/);
});

test('la configuración completada no vuelve a iniciar el asistente', () => {
  assert.match(source, /if\(progress&&!progress\.completado&&!progress\.salida_pendiente\)startAssistant\(\)/);
  assert.ok(index.includes('v' + pkg.version));
});

test('un cierre inesperado reanuda el asistente, pero la salida voluntaria deja solo el aviso pendiente',()=>{
  assert.match(source,/salida_pendiente:!completed&&exitPending/);
  assert.match(source,/setWizard\(step,false,true\)/);
  assert.match(source,/setWizard\(step,false,true\);root\.goto\?\.\('inicio'\)/);
  assert.match(source,/salida_pendiente:false/);
  assert.match(source,/if\(progress&&!progress\.completado&&!progress\.salida_pendiente\)startAssistant\(\)/);
});

test('el resumen pendiente se conserva al salir y se retoma sin repetir el paso 8',()=>{
  assert.match(source,/resumen_pendiente:stepNo===9/);
  assert.match(source,/progress\?\.resumen_pendiente\?9/);
  assert.match(source,/gWizardFinish/);
  assert.match(source,/Ver mi presupuesto de hoy/);
});
