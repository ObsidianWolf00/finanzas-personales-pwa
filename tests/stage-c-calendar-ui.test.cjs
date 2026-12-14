const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-c-ui.js','utf8');
const settings=fs.readFileSync('stage-g-settings-ui.js','utf8');
test('el calendario permite navegar por meses y consultar el detalle de cada día',()=>{
 assert.match(ui,/id="calendarPrev"/);
 assert.match(ui,/id="calendarNext"/);
 assert.match(ui,/data-calendar-day/);
 assert.match(ui,/calendarSelected=button\.dataset\.calendarDay/);
});
test('el calendario laboral guarda solo los días habituales; los parámetros de cobro se gestionan en Configuración',()=>{
 assert.match(ui,/id="stageCWorkdaysForm"/);
 assert.match(ui,/querySelectorAll\('input\[name="workday"\]:checked'\)/);
 assert.match(ui,/FinanzasStageCEngine\.validateConfig\(next\)/);
 assert.match(ui,/Días laborales guardados/);
 assert.match(ui,/refreshStageD\?\.\(\)/);
 assert.match(ui,/refreshStageE\?\.\(\)/);
 assert.match(ui,/refreshStageGAlerts\?\.\(\)/);
 assert.doesNotMatch(ui,/stageCConfigForm|Día mínimo esperado|Margen normal \(%\)/);
 assert.match(settings,/Día mínimo esperado/);
 assert.match(settings,/Margen normal \(%\)/);
});
test('las excepciones admiten rangos, tipo, motivo y eliminación individual',()=>{
 assert.match(ui,/name="start"/);
 assert.match(ui,/name="end"/);
 assert.match(ui,/name="type"/);
 assert.match(ui,/name="reason"/);
 assert.match(ui,/FinanzasStageCEngine\.addWorkException/);
 assert.match(ui,/FinanzasStageCEngine\.removeWorkException/);
});
test('la transición de cobro es pantalla completa y muestra las cuatro cifras y acciones del diseño',()=>{
 assert.ok(ui.includes("['Ingreso registrado',result.movement?.importe_minor,false]"));
 assert.ok(ui.includes("['Sobrante del período anterior',summary.sobrante_minor,false]"));
 assert.ok(ui.includes("['Comprometido del nuevo período',nextPlan?.comprometido_minor,true]"));
 assert.ok(ui.includes("['Dinero flexible del nuevo período',nextPlan?.dinero_flexible_minor,true]"));
 assert.ok(ui.includes('calculatePlan(result.state,today())'));
 assert.ok(ui.includes('No es un ingreso nuevo'));
 assert.ok(ui.includes('data-period-close>Más tarde'));
 assert.ok(ui.includes('data-period-plan>Ver plan de reparto'));
 assert.ok(!ui.includes('Ahora no')&&!ui.includes('Preparar reparto'));
 assert.ok(!ui.includes('Período anterior</h3>'));
 const styles=fs.readFileSync('styles.css','utf8');
 assert.ok(styles.includes('.period-transition-dialog{width:100vw;height:100dvh'));
});
