const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-b-ui.js','utf8');
const css=fs.readFileSync('styles.css','utf8');
test('Cuentas agrupa por moneda y muestra la última conciliación en cada fila',()=>{
 assert.match(ui,/\['CUP','EUR','USD'\]\.map\(currency=>\{/);
 assert.match(ui,/Última conciliación: '\+last/);
 assert.match(ui,/a\.ultima_conciliacion\?\.fecha/);
 assert.match(ui,/Nunca conciliada/);
 assert.match(css,/\.account-currency-group/);
});
test('el patrimonio neto muestra por moneda la composición cuentas + por cobrar - deudas',()=>{
 assert.match(ui,/Patrimonio neto · '\+currency/);
 assert.match(ui,/Cuentas '\+money\(accounts,currency\)\+' \+ Por cobrar '\+money\(receivable,currency\)\+' − Deudas '\+money\(debt,currency\)/);
 assert.match(ui,/b\.patrimonio_neto\[currency\]/);
});

test('el detalle de cuenta ofrece transferir, archivar con saldo cero y filtrar su historial en Movimientos',()=>{
 assert.match(ui,/data-detail-transfer-account=/);
 assert.match(ui,/data-detail-archive-account=/);
 assert.match(ui,/balance===0\?/);
 assert.match(ui,/tipo:'transferencia',moneda:current\.moneda,cuenta_origen_id:current\.id/);
 assert.match(ui,/data-detail-account-movements=/);
 assert.match(ui,/movementFilters\.account=id/);
 assert.match(ui,/movementScope='rango'/);
 assert.match(ui,/window\.goto\?\.\('movimientos'\)/);
});
