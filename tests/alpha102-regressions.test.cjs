const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const movement=fs.readFileSync('stage-b-ui.js','utf8');
const recurring=fs.readFileSync('stage-d-ui.js','utf8');
const finance=fs.readFileSync('finance-engine.js','utf8');

test('A1: el selector de pago recurrente incluye todos los recurrentes activos',()=>{
 assert.match(movement,/data\.recurrentes\|\|\[\]\)\.filter\(r=>r\.estado==='activo'\)/);
 assert.match(recurring,/root\.openMovementV2\(null,\{tipo:'gasto'/);
 assert.match(movement,/defaults\.recurrente_id/);
 assert.match(movement,/v2Recurring/);
 assert.match(fs.readFileSync('styles.css','utf8'),/\.movement-entry-dialog[\s\S]*height: 100%/);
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

test('el ingreso extraordinario ofrece abrir la cascada con el importe recibido',()=>{
 const movement=fs.readFileSync('stage-b-ui.js','utf8');
 const planner=fs.readFileSync('stage-e-ui.js','utf8');
 assert.match(movement,/showExtraordinaryIncomeOffer/);
 assert.match(movement,/Ver cómo repartirlo/);
 assert.match(movement,/m\.subtipo==='extraordinario'&&m\.moneda==='CUP'&&m\.importe_minor>=1000/);
 assert.match(planner,/buildDistributionPlan\(data,plan,\{base_minor:amount,origen:'extraordinario'\}\)/);
 assert.match(planner,/origen:proposal\.origen\|\|'periodo'/);
});

test('ningún formulario genérico preselecciona categoría y naturaleza espera su elección',()=>{
 const movement=fs.readFileSync('stage-b-ui.js','utf8');
 const recurring=fs.readFileSync('stage-d-ui.js','utf8');
 assert.match(movement,/id="v2Category" required><option value="" selected>Selecciona una categoría/);
 assert.match(movement,/id="v2Nature" required disabled/);
 assert.match(recurring,/name="categoria_id" required><option value="" selected>Selecciona una categoría/);
 assert.match(recurring,/name="naturaleza" required disabled/);
});

test('el formulario de ingreso no permite marcar cobro principal y enlaza al formulario único',()=>{
 const movement=fs.readFileSync('stage-b-ui.js','utf8');
 const calendar=fs.readFileSync('stage-c-ui.js','utf8');
 assert.doesNotMatch(movement,/v2PrimaryIncome|v2PayMonth/);
 assert.match(movement,/v2HabitualNote/);
 assert.match(movement,/v2OpenPrimaryIncome/);
 assert.match(calendar,/openPrimaryIncomeForm/);
 assert.match(calendar,/goto\?\.\('calendario'\)/);
});

test('el tema oscuro conserva contraste en hojas, calendarios y estados pulsados',()=>{
 const css=fs.readFileSync('styles.css','utf8');
 assert.match(css,/:root\[data-theme="oscuro"\] \.dialog/);
 assert.match(css,/:root\[data-theme="oscuro"\] \.button-primary:active/);
 assert.match(css,/:root\[data-theme="oscuro"\] \.calendar-day/);
 assert.match(css,/:root\[data-theme="oscuro"\] \.button-danger/);
 assert.match(css,/prefers-color-scheme:dark[\s\S]*\.dialog/);
});

test('la confirmación de importación usa saltos de línea reales y fechas legibles',()=>{
 const app=fs.readFileSync('app.js','utf8');
 assert.match(app,/toLocaleString\('es-ES',\{dateStyle:'medium',timeStyle:'short'\}\)/);
 assert.match(app,/formatDisplayDate\(summary\.desde\)/);
 assert.match(app,/formatDisplayDate\(summary\.hasta\)/);
 assert.match(app,/\]\.filter\(\(line,index\)=>line!==''\|\|index===6\)\.join\('\\n'\)/);
});
