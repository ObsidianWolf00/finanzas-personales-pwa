const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-b-ui.js','utf8');
test('el fondo de emergencia muestra hitos de uno, tres y seis meses',()=>{
 assert.match(ui,/finalTarget=fund\.hitos_minor\[2\]/);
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


test('la barra del fondo marca visualmente los hitos de 1, 3 y 6 meses',()=>{
 assert.match(ui,/left:16\.666%/);
 assert.match(ui,/left:50%/);
 assert.match(ui,/calc\(100% - 2px\)/);
});

test('la confirmación de retirada usa mes en singular y meses en plural',()=>{
 assert.match(ui,/beforeFund\.hito_meses===1\?' mes':' meses'/);
});


test('los objetivos en divisas usan anillos y no barras de progreso',()=>{
 assert.match(ui,/foreign-goal-row[\s\S]*goal-progress-ring/);
 assert.doesNotMatch(ui,/foreign-goal-row[\s\S]{0,500}class=\"progress\"/);
});

test('las cuentas por cobrar muestran importes sin una barra de progreso adicional',()=>{
 assert.doesNotMatch(ui,/receivable-card[\s\S]*?class=\"progress\"/);
});
