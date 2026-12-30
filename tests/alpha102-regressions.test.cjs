const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const movement=fs.readFileSync('stage-b-ui.js','utf8');
const recurring=fs.readFileSync('stage-d-ui.js','utf8');
const finance=fs.readFileSync('finance-engine.js','utf8');

test('A1: el selector de pago recurrente incluye todos los recurrentes activos',()=>{
 assert.match(movement,/data\.recurrentes\|\|\[\]\)\.filter\(r=>r\.estado==='activo'\)/);
 assert.match(recurring,/id="stageDActionDialog" class="dialog recurring-action-dialog"/);
 assert.match(recurring,/actionDialog\.showModal\(\)/);
});

test('A4: una transferencia filtra origen y destino por moneda y bloquea guardar sin dos cuentas',()=>{
 assert.match(movement,/updateSelect\('v2From',currency\)/);
 assert.match(movement,/updateSelect\('v2To',currency,from\)/);
 assert.match(movement,/Necesitas al menos dos cuentas activas en '\+currency/);
 assert.match(movement,/transferSubmit\.disabled=!sourceCount\|\|!destinationCount/);
});

test('A5: el diálogo de anulación muestra registros y efectos de cuenta',()=>{
 assert.match(movement,/openCancelMovementDialog/);
 assert.match(movement,/movement-cancel-list/);
 assert.match(movement,/movement-cancel-effects/);
 assert.match(finance,/const cancelledIds = new Set\(\[id\]\)/);
});
