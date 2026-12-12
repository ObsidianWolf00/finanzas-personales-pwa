const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('stage-b-ui.js','utf8');

test('el detalle explica el efecto financiero y muestra relaciones relevantes',()=>{
 assert.match(source,/function movementEffect\(m\)/);
 assert.match(source,/Efecto financiero/);
 assert.match(source,/Recurrente vinculado/);
 assert.match(source,/Deuda vinculada/);
 assert.match(source,/Historial de cambios/);
});

test('el detalle ofrece acciones y la duplicación abre un movimiento nuevo',()=>{
 assert.match(source,/data-detail-edit/);
 assert.match(source,/data-detail-cancel/);
 assert.match(source,/data-detail-reverse/);
 assert.match(source,/data-detail-duplicate/);
 assert.match(source,/function duplicateMovement\(m\)/);
 assert.match(source,/Copia de /);
 assert.match(source,/v2Principal\)\$\)\?\$\('v2Principal'\)\.checked=false/);
});
