const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-b-ui.js','utf8');
test('los formularios comprueban que las cuentas sigan activas y en la moneda correcta',()=>{
 assert.match(ui,/function requireActiveAccount\(id,currency,label='cuenta'\)/);
 assert.match(ui,/requireActiveAccount\(\$\('v2Account'\)\.value,\$\('v2Currency'\)\.value\)/);
 assert.match(ui,/const paymentAccount=requireActiveAccount\(\$\('v2Account'\)\.value,debt\.moneda/);
});
test('las transferencias requieren dos cuentas activas, distintas y de la misma moneda',()=>{
 assert.match(ui,/currency,'cuenta de origen'/);
 assert.match(ui,/currency,'cuenta de destino'/);
 assert.match(ui,/from\.id===to\.id\)throw new Error\('La cuenta de origen y destino deben ser diferentes/);
});
test('el cambio de divisa exige cuentas activas distintas y monedas diferentes',()=>{
 assert.match(ui,/from\.moneda===to\.moneda\)throw new Error\('Las cuentas del cambio deben tener monedas diferentes/);
 assert.match(ui,/fee>given\)throw new Error\('La comisión no puede superar el importe entregado/);
});
test('la recuperación exige un adelanto vigente y una cuenta activa compatible',()=>{
 assert.match(ui,/x\.tipo==='adelanto'&&x\.estado!=='anulado'/);
 assert.match(ui,/Selecciona un adelanto vigente/);
 assert.match(ui,/requireActiveAccount\(\$\('v2Account'\)\.value,advance\.moneda/);
});
test('la edición informa si el movimiento ya no existe y el gasto exige categoría activa',()=>{
 assert.match(ui,/El movimiento que intentas editar ya no existe/);
 assert.match(ui,/Selecciona una categoría activa/);
});
test('el formulario abre el tipo elegido sin mostrar un selector genérico redundante',()=>{
 assert.match(ui,/<input id="v2Type" type="hidden"/);
 assert.doesNotMatch(ui,/<label>Tipo<select id="v2Type"/);
 assert.match(ui,/gasto:'Nuevo gasto',ingreso:'Nuevo ingreso'/);
});

test('el formulario abre el tipo elegido sin mostrar un selector genérico redundante',()=>{
 assert.match(ui,/<input id="v2Type" type="hidden"/);
 assert.doesNotMatch(ui,/<label>Tipo<select id="v2Type"/);
 assert.match(ui,/gasto:'Nuevo gasto',ingreso:'Nuevo ingreso'/);
});
