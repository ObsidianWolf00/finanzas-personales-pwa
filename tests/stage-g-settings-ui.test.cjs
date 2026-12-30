const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const settings=fs.readFileSync('stage-g-settings-ui.js','utf8');
const plan=fs.readFileSync('stage-e-ui.js','utf8');
test('Configuración deja de mostrar pesos y expone la cascada automática y el aporte al hogar',()=>{
 assert.doesNotMatch(settings,/WEIGHTS\.map\(/);
 assert.doesNotMatch(settings,/Total de pesos:/);
 assert.match(settings,/name="householdActive"/);
 assert.match(settings,/Quiero aportar al hogar/);
 assert.match(settings,/name="householdFixed"/);
 assert.match(settings,/name="householdCap"/);
 assert.match(settings,/Configuración avanzada/);
 assert.match(settings,/gResetAdvanced/);
 assert.match(settings,/Los porcentajes de deuda, objetivos y largo plazo deben sumar 100 %/);
});
test('Plan no duplica los ajustes de pesos ni los datos manuales del planificador',()=>{
 assert.doesNotMatch(plan,/function weightsMarkup\(/);
 assert.doesNotMatch(plan,/function manualSettingsMarkup\(/);
 assert.doesNotMatch(plan,/function bindWeightsForm\(/);
 assert.doesNotMatch(plan,/function bindManualSettings\(/);
});
test('Configuración permite restablecer valores iniciales sin modificar datos financieros',()=>{
 assert.match(settings,/gResetSettings/);
 assert.match(settings,/<h3>Apariencia<\/h3>/);
 assert.match(settings,/name="theme"/);
 assert.match(settings,/tema:f\.theme\.value/);
 assert.match(settings,/No se modificarán cuentas, movimientos, deudas ni reservas/);
});

test('cada ajuste de Configuración explica su efecto junto al campo correspondiente',()=>{
 for(const hint of ['Primer día en que puede llegar el cobro.','Fecha más frecuente de recepción.','Límite usado para calcular el presupuesto con prudencia.','Margen ampliado cuando el cobro se retrasa.','Días adicionales del horizonte prudente.','Vacío: se calcula desde los recurrentes esenciales activos.','Vacío: se estima a partir de los cobros principales habituales.','Gasto protegido mínimo (%)','Gasto protegido máximo (%)','Aporte al fondo bajo el 50 % del hito (%)','Extra hogar sobre la base (%)'])assert.ok(settings.includes(hint),hint);
 for(const key of ['flexible','fondo','deudas','objetivos','largo_plazo','libre'])assert.match(settings,new RegExp(key+":'"));
});


test('el mes del período actual se muestra como texto y explica cómo cambiarlo',()=>{
 assert.match(settings,/settings-static-field/);
 assert.match(settings,/Para cambiarlo, registra el cobro/);
 assert.doesNotMatch(settings,/Mes del período actual<input value=/);
});

test('los ajustes avanzados de la cascada permanecen plegados hasta que el usuario los abre',()=>{
 assert.match(settings,/<details class="settings-advanced">/);
 assert.match(settings,/<summary>Configuración avanzada<\/summary>/);
 assert.match(fs.readFileSync('styles.css','utf8'),/settings-advanced/);
});
