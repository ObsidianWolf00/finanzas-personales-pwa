const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=name=>fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
const app=read('app.js'), movement=read('stage-b-ui.js'), calendar=read('stage-c-ui.js'), recurring=read('stage-d-ui.js'), debt=read('stage-d-debt-ui.js'), plan=read('stage-e-ui.js'), categories=read('stage-g-category-ui.js'), settings=read('stage-g-settings-ui.js');

test('la aplicación expone diálogos propios de confirmación, entrada y aviso',()=>{
 assert.match(app,/window\.appDialog=appDialog;window\.appConfirm=appConfirm;window\.appPrompt=appPrompt;window\.appAlert=appAlert/);
 assert.match(app,/cancel\.hidden=!cancelLabel/);
 assert.match(app,/inputValue=.*inputMaxLength=/);
});

test('recuperar e importar copias usan confirmación propia',()=>{
 assert.match(app,/await appConfirm\('Recuperar copia interna'/);
 assert.match(app,/await appConfirm\('Importar copia de seguridad'/);
 assert.doesNotMatch(app,/if\(!confirm\(/);
});

test('ocurrencias, categorías y preferencias no dependen de cuadros nativos',()=>{
 assert.match(recurring,/await root\.appConfirm\?\.\('Omitir ocurrencia'/);
 assert.doesNotMatch(recurring,/\bconfirm\s*\(/);
 assert.match(categories,/root\.appDialog\?\.\(\{title:'Renombrar categoría'/);
 assert.match(categories,/await root\.appConfirm\?\.\('Archivar categoría'/);
 assert.doesNotMatch(categories,/\b(?:confirm|prompt)\s*\(/);
 assert.match(settings,/await root\.appConfirm\?\.\('Restablecer preferencias'/);
 assert.doesNotMatch(settings,/\bconfirm\s*\(/);
});

test('el reparto usa confirmaciones propias para pausar y aceptar la propuesta',()=>{
 assert.match(plan,/await root\.appConfirm\?\.\('Pausar gasto recurrente'/);
 assert.match(plan,/await root\.appConfirm\?\.\('Confirmar reparto'/);
 assert.doesNotMatch(plan,/\bconfirm\s*\(/);
});

test('movimientos, calendario y pago de deudas no usan diálogos nativos',()=>{
 assert.match(movement,/async function submitMovement/);
 assert.match(movement,/window\.appConfirm\('Segunda confirmación · Fondo de emergencia'/);
 assert.match(movement,/window\.appDialog\(\{title:'Anular movimiento'/);
 assert.doesNotMatch(movement,/\b(?:confirm|prompt|alert)\s*\(/);
 assert.doesNotMatch(calendar,/\b(?:confirm|prompt|alert)\s*\(/);
 assert.match(debt,/await root\.appConfirm\?\.\('Pagar desde una reserva'/);
 assert.doesNotMatch(debt,/\b(?:confirm|prompt|alert)\s*\(/);
});
