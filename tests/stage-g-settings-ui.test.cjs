const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const settings=fs.readFileSync('stage-g-settings-ui.js','utf8');
const plan=fs.readFileSync('stage-e-ui.js','utf8');
test('Configuración concentra los seis deslizadores de reparto y muestra el total en vivo',()=>{
 assert.match(settings,/WEIGHTS\.map\(\(\[key,label\]\)=>'<label>'\+label\+' \(%\)<input name="weight_'\+key\+'" type="range"/);
 assert.match(settings,/Total de pesos:/);
 assert.match(settings,/aria-live="polite"/);
 assert.match(settings,/validateSettings\(config\)/);
 assert.match(settings,/values\.reduce\(\(a,b\)=>a\+b,0\)!==100/);
});
test('Plan no duplica los ajustes de pesos ni los datos manuales del planificador',()=>{
 assert.doesNotMatch(plan,/function weightsMarkup\(/);
 assert.doesNotMatch(plan,/function manualSettingsMarkup\(/);
 assert.doesNotMatch(plan,/function bindWeightsForm\(/);
 assert.doesNotMatch(plan,/function bindManualSettings\(/);
});
test('Configuración permite restablecer valores iniciales sin modificar datos financieros',()=>{
 assert.match(settings,/gResetSettings/);
 assert.match(settings,/<h3>Apariencia<\\/h3>/);
 assert.match(settings,/name="theme"/);
 assert.match(settings,/tema:f\.theme\.value/);
 assert.match(settings,/No se modificarán cuentas, movimientos, deudas ni reservas/);
});
