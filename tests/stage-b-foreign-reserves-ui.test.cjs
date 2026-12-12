const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-b-ui.js','utf8');

test('Reservas en divisas muestra cuentas no operativas y objetivos separados por moneda',()=>{
 assert.match(ui,/const foreignAccounts=activeAccounts\(\)\.filter\(a=>!a\.operativa/);
 assert.match(ui,/Objetivos en /);
 assert.match(ui,/foreign-goal-row/);
 assert.match(ui,/b\.asignaciones\[goal\.id\]/);
 assert.match(ui,/Cuenta no operativa/);
});
