const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-b-ui.js','utf8');
test('las tarjetas de objetivos muestran prioridad, progreso restante y días hasta la fecha objetivo',()=>{
 assert.match(ui,/Prioridad '\+esc\(a\.prioridad\|\|'media'\)/);
 assert.match(ui,/remaining=a\.meta_minor>0\?Math\.max\(0,a\.meta_minor-balance\)/);
 assert.match(ui,/Faltan '\+money\(remaining,a\.moneda\)/);
 assert.match(ui,/targetDays>=0\?targetDays\+' días restantes'/);
 assert.match(ui,/vencida hace '\+Math\.abs\(targetDays\)/);
});

test('las tarjetas de objetivos usan un anillo de progreso accesible',()=>{
 assert.match(ui,/goal-progress-ring/);
 assert.match(ui,/aria-label="Progreso del objetivo:/);
 assert.match(ui,/--goal-progress:/);
});
