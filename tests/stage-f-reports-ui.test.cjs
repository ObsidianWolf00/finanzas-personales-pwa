const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-f-ui.js','utf8');
const css=fs.readFileSync('styles.css','utf8');
test('Informes permite alternar período actual, períodos cerrados y mes natural',()=>{
 assert.match(ui,/let periodMode='actual'/);
 assert.match(ui,/id="reportPeriodFilter"/);
 assert.match(ui,/value="actual">Período actual/);
 assert.match(ui,/value="cerrados">Períodos cerrados/);
 assert.match(ui,/value="mes">Mes natural/);
 assert.match(ui,/fecha_inicio_real/);
 assert.match(ui,/summarizePeriod\(data,monthStart/);
});
test('Informes presenta barras por categoría y una barra segmentada por naturaleza',()=>{
 assert.match(ui,/class="report-bar"/);
 assert.match(ui,/pct\.toFixed\(2\)/);
 assert.match(ui,/class="report-nature-stack"/);
 for(const nature of ['esencial','importante','discrecional','extraordinario'])assert.ok(css.includes('.segment-'+nature));
 assert.match(ui,/class=\"report-segment segment-/);
 assert.match(css,/\.report-bar/);
 assert.match(css,/\.report-nature-stack/);
});
test('Informes conserva resumen, recurrentes y patrimonio neto separado por moneda',()=>{
 assert.match(ui,/Ingresos recibidos/);
 assert.match(ui,/Gastos por categoría/);
 assert.match(ui,/Gastos por naturaleza/);
 assert.match(ui,/recurrentes_previsto_vs_real/);
 assert.match(ui,/Patrimonio neto por moneda/);
 assert.match(ui,/Períodos cerrados/);
});

test('previsto frente a real presenta diferencia con previsión mensual prorrateada',()=>{
  assert.match(source,/report-recurring-table/);
  assert.match(source,/Diferencia/);
  assert.match(source,/previsto_mensual_minor\*periodDays\/30\.4375/);
  assert.match(source,/prorrateada por la duración de este período/);
});
