const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-b-ui.js','utf8');

test('guardar cuenta ejecuta el guardado desde el botón y desde el envío del formulario',()=>{
 assert.match(ui,/const saveAccount=\(\)=>\{/);
 assert.match(ui,/form\.addEventListener\('submit',event=>\{event\.preventDefault\(\);saveAccount\(\);\}\)/);
 assert.match(ui,/saveButton\.addEventListener\('click',event=>\{event\.preventDefault\(\);saveAccount\(\);\}\)/);
 assert.match(ui,/No se pudo guardar la cuenta\. Los datos anteriores se conservaron\./);
});

test('la edición conserva el identificador, el saldo inicial cuando hay historial y el estado de la cuenta',()=>{
 assert.match(ui,/const nextAccount=current\?\{\.\.\.current,nombre:name,moneda:currency,tipo:type,operativa:operational/);
 assert.match(ui,/data\.cuentas\.map\(a=>a\.id===id\?nextAccount:a\)/);
 assert.match(ui,/Cuenta actualizada\./);
});

test('al editar una cuenta sin movimientos se guarda la moneda seleccionada',()=>{
 assert.match(ui,/const nextAccount=current\?\{\.\.\.current,nombre:name,moneda:currency,tipo:type,operativa:operational/);
 assert.match(ui,/form\.elements\.currency\.disabled=currencyLocked/);
 assert.match(ui,/if\(current&&hasMovements&&currency!==current\.moneda\)/);
});

test('crear cuentas no depende de crypto.randomUUID disponible en WebView',()=>{
 assert.match(ui,/const uuid = \(\) => window\.crypto\?\.randomUUID\?\.\(\) \|\| 'v2-'/);
});

test('una cuenta con saldo inicial no puede cambiar de moneda aunque aún no tenga movimientos',()=>{
 assert.match(ui,/const currencyLocked=!!current&&\(hasMovements\|\|Number\(current\.saldo_inicial_minor\|\|0\)!==0\)/);
 assert.match(ui,/if\(currencyLocked&&currency!==current\.moneda\)/);
 assert.match(ui,/form\.elements\.currency\.disabled=currencyLocked/);
});
