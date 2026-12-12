const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-b-ui.js','utf8');
test('el fondo de emergencia muestra hitos de uno, tres y seis meses',()=>{
 assert.match(ui,/finalTarget=fund\.gasto_esencial_mensual_minor\*6/);
 assert.match(ui,/1 mes/);
 assert.match(ui,/3 meses/);
 assert.match(ui,/6 meses/);
 assert.match(ui,/Siguiente hito/);
});

test('la tarjeta del fondo permite definir o editar el gasto esencial mensual',()=>{
 assert.match(ui,/data-open-essential-settings/);
 assert.match(ui,/Definir gasto esencial/);
 assert.match(ui,/Editar gasto esencial/);
 assert.match(ui,/root\.goto\?\.\('configuracion'\)/);
});
