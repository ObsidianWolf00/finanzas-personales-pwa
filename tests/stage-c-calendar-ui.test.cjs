const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-c-ui.js','utf8');
test('el calendario permite navegar por meses y consultar el detalle de cada día',()=>{
 assert.match(ui,/id="calendarPrev"/);
 assert.match(ui,/id="calendarNext"/);
 assert.match(ui,/data-calendar-day/);
 assert.match(ui,/calendarSelected=button\.dataset\.calendarDay/);
});
test('la configuración laboral guarda días habituales mediante validación del motor',()=>{
 assert.match(ui,/querySelectorAll\('input\[name="workday"\]:checked'\)/);
 assert.match(ui,/FinanzasStageCEngine\.validateConfig\(next\)/);
 assert.match(ui,/Configuración guardada/);
});
test('las excepciones admiten rangos, tipo, motivo y eliminación individual',()=>{
 assert.match(ui,/name="start"/);
 assert.match(ui,/name="end"/);
 assert.match(ui,/name="type"/);
 assert.match(ui,/name="reason"/);
 assert.match(ui,/FinanzasStageCEngine\.addWorkException/);
 assert.match(ui,/FinanzasStageCEngine\.removeWorkException/);
});