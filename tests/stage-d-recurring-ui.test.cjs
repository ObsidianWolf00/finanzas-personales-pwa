const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-d-ui.js','utf8');
test('el formulario recurrente solo muestra los campos propios de la frecuencia elegida',()=>{
 assert.match(ui,/function updateFrequencyFields\(\)/);
 assert.match(ui,/id="stageDOpenCalendar"/);
 assert.match(ui,/window\.goto\?\.\('calendario'\)/);
 assert.match(ui,/stageDNdaysField','cada_n_dias/);
 assert.match(ui,/stageDWeekdayField','semanal/);
 assert.match(ui,/stageDMonthdayField','mensual/);
 assert.match(ui,/elements\.frecuencia\.onchange=updateFrequencyFields/);
});
test('las frecuencias recurrentes se presentan en lenguaje natural',()=>{
 for(const phrase of ['Cada día laborable','Semanal, ','Mensual, día ','Anual, ','Cada '])assert.ok(ui.includes(phrase));
 assert.match(ui,/esc\(frequencyLabel\(r\)\)/);
});
test('las operaciones recurrentes usan identificadores compatibles con Android WebView',()=>{
 assert.match(ui,/const uuid=\(\)=>window\.crypto\?\.randomUUID\?\.\(\)\|\|/);
 assert.doesNotMatch(ui,/crypto\.randomUUID\(\)/);
});
