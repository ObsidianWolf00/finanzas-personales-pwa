const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-b-ui.js','utf8');
const index=fs.readFileSync('index.html','utf8');

test('las cuentas archivadas se muestran aparte y permiten consultar su historial',()=>{
 assert.match(index,/id="v2ArchivedAccountPanel"/);
 assert.match(index,/id="v2ArchivedAccountList"/);
 assert.match(ui,/const archivedAccounts = \(\) => data\.cuentas\.filter\(x => x\.estado === 'archivada'\)/);
 assert.match(ui,/data-account-detail=/);
 assert.match(ui,/data-account-edit=/);
 assert.match(ui,/const archivedAccountList=\$\('v2ArchivedAccountList'\)[\s\S]*?archivedAccountList\.addEventListener\('click',handleAccountListClick\)/);
});

test('una cuenta archivada puede restaurarse conservando su registro',()=>{
 assert.match(ui,/data-account-restore=/);
 assert.match(ui,/a\.id===account\.id\?\{\.\.\.a,estado:'activa',actualizado_en:new Date\(\)\.toISOString\(\)\}:a/);
 assert.match(ui,/Se conservarán su saldo, historial y conciliaciones/);
 assert.match(ui,/Cuenta restaurada\./);
});

test('la restauración evita duplicar nombres entre cuentas activas',()=>{
 assert.match(ui,/a\.estado==='activa'&&a\.nombre\.trim\(\)\.toLocaleLowerCase\('es'\)===account\.nombre\.trim\(\)\.toLocaleLowerCase\('es'\)/);
 assert.match(ui,/Ya existe una cuenta activa con ese nombre/);
});

test('el detalle de una cuenta archivada no ofrece conciliarla hasta restaurarla',()=>{
 assert.match(ui,/account\.estado==='archivada'\?'[\s\S]*?restaurarla desde la sección Cuentas archivadas/);
});

test('el formulario guarda el nombre definido al crear y editar y limpia errores al abrir',()=>{
 assert.match(ui,/const nextAccount=current\?\{\.\.\.current,nombre:name,/);
 assert.match(ui,/\{id:uuid\(\),nombre:name,moneda:currency/);
 assert.match(ui,/\$\('v2AccountFormError'\)\.textContent='';[\s\S]*?form\.dataset\.accountId/);
});
