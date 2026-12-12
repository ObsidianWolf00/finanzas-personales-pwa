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
