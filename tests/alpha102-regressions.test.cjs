const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const movement=fs.readFileSync('stage-b-ui.js','utf8');
const recurring=fs.readFileSync('stage-d-ui.js','utf8');
const finance=fs.readFileSync('finance-engine.js','utf8');

test('A1: el selector de pago recurrente incluye todos los recurrentes activos',()=>{
 assert.match(movement,/data\.recurrentes\|\|\[\]\)\.filter\(r=>r\.estado==='activo'&&\(r\.frecuencia!=='cada_periodo'\|\|firstDueByRecurring\.has\(r\.id\)\)\)/);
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

test('los importes visibles y editables usan miles y coma decimal',()=>{
 const files=['stage-b-ui.js','stage-c-ui.js','stage-d-ui.js','stage-d-debt-ui.js','stage-e-ui.js','stage-g-settings-ui.js'];
 for(const file of files){
  const source=fs.readFileSync(file,'utf8');
  assert.match(source,/useGrouping:'always'/,file+' debe agrupar miles');
 }
 assert.match(fs.readFileSync('stage-b-ui.js','utf8'),/inputmode="decimal"/);
 assert.match(fs.readFileSync('stage-c-ui.js','utf8'),/inputmode="decimal"/);
 assert.match(fs.readFileSync('stage-d-ui.js','utf8'),/parseLocalizedAmount/);
 assert.match(fs.readFileSync('stage-e-ui.js','utf8'),/formatWholeCup/);
});
test('la transferencia solo permite cuentas del mismo tipo de moneda y bloquea si no hay destino',()=>{
 const movement=fs.readFileSync('stage-b-ui.js','utf8');
 assert.match(movement,/const refreshTransferAvailability=/);
 assert.match(movement,/destinationCount/);
 assert.match(movement,/if\(transferSubmit\)transferSubmit\.disabled=/);
 assert.match(movement,/a\.moneda===currency/);
});
test('la anulación de adelanto muestra la cadena y el efecto de cuentas',()=>{
 const movement=fs.readFileSync('stage-b-ui.js','utf8');
 const engine=fs.readFileSync('finance-engine.js','utf8');
 assert.match(movement,/recovery-reversal|reversa_de/);
 assert.match(movement,/saldo anterior/);
 assert.match(movement,/saldo posterior/);
 assert.match(engine,/recovery\.tipo !== 'recuperacion_adelanto'/);
 assert.match(engine,/cancelledIds\.add\(reversal\.id\)/);
});
test('el horizonte prudente usa la fecha calculada de hoy más seis días y no sustituye vencimientos ausentes',()=>{
 const planner=fs.readFileSync('stage-c-engine.js','utf8');
 const ui=fs.readFileSync('stage-e-ui.js','utf8');
 assert.match(planner,/addDays\(today,config\.dias_prorroga-1\)/);
 assert.match(ui,/fecha:x\.fecha_compromiso\|\|x\.fecha_limite\|\|null/);
 assert.doesNotMatch(ui,/fecha:x\.fecha_compromiso\|\|x\.fecha_limite\|\|plan\.horizonte/);
});

test('la propuesta permite fijar la base segura del hogar como recurrente por período',()=>{
 const ui=fs.readFileSync('stage-e-ui.js','utf8');
 const recurring=fs.readFileSync('stage-d-ui.js','utf8');
 const engine=fs.readFileSync('stage-d-engine.js','utf8');
 assert.match(ui,/id="eSetHouseholdBase"/);
 assert.match(ui,/nombre:'Aporte al hogar'/);
 assert.match(ui,/frecuencia:'cada_periodo'/);
 assert.match(ui,/categoria_id:category\.id,naturaleza:'importante'/);
 assert.match(recurring,/Cada período de cobro/);
 assert.match(engine,/cada_periodo/);
});

test('A9: gasto e ingreso muestran Deshacer durante seis segundos y anulan con el motivo requerido',()=>{
 const movement=fs.readFileSync('stage-b-ui.js','utf8');
 assert.match(movement,/function showMovementUndoToast\(movementId\)/);
 assert.match(movement,/movementUndoTimer=setTimeout\(\(\)=>\{toast\.classList\.remove\('show','toast-with-action'\)/);
 assert.match(movement,/cancelMovement\(data,movementId,'Deshecho al instante'\)/);
 assert.match(movement,/const undoMovementId=!id&&\['gasto','ingreso'\]\.includes\(type\)\?m\.id:null/);
});

test('los pagos sugeridos y el aporte al hogar no se reservan hasta confirmar su acción',()=>{
 const planner=fs.readFileSync('stage-e-ui.js','utf8');
 assert.match(planner,/flexibleLine\.importe_minor=Math\.max\(0,proposal\.dinero_flexible_minor-contributionTotal\)/);
 assert.match(planner,/lineas:selected\.filter\(line=>line\.destino!=='aporte_hogar'\)/);
 assert.match(planner,/if\(householdTotal>0\)[\s\S]*openMovementV2\?\.\(null,\{tipo:'gasto'[\s\S]*origen_reparto:'hogar'/);
});


test('el pago sugerido desde reparto abre el formulario común y solo se registra al confirmar',()=>{
 const planner=fs.readFileSync('stage-e-ui.js','utf8');
 const debt=fs.readFileSync('stage-d-debt-ui.js','utf8');
 const start=planner.indexOf('function paySuggestedDebt'),end=planner.indexOf('\nroot.offerExtraordinaryIncomeDistribution',start);
 const pay=planner.slice(start,end);
 assert.match(pay,/showStageDDebtFromPlan\(id,planId\|\|null,amount\)/);
 assert.doesNotMatch(pay,/registerPayment/);
 assert.match(debt,/window\.showStageDDebtFromPlan=\(id,planId=null,suggestedAmount=null\)/);
 assert.match(debt,/action=planId\?\{type:'pay',id,planId,suggestedAmount\}:null/);
 assert.match(debt,/Number\.isSafeInteger\(action\.suggestedAmount\)/);
 assert.match(debt,/pagos_deuda_minor/);
 assert.match(debt,/action\.planId/);
});

test('el historial distingue los pagos de deuda sugeridos de los pagos realmente confirmados',()=>{
 const planner=fs.readFileSync('stage-e-ui.js','utf8');
 assert.match(planner,/Pago sugerido · pendiente de registrar/);
 assert.match(planner,/Pago confirmado: '\+money\(paid\)/);
 assert.match(planner,/Asignaciones de la propuesta/);
 assert.match(planner,/Aceptar una propuesta no paga deudas/);
});

test('M20: la pantalla de déficit identifica recurrentes esenciales sin proponer modificarlos automáticamente',()=>{
 const planner=fs.readFileSync('stage-e-ui.js','utf8');
 assert.match(planner,/diagnostico_deficit_esencial/);
 assert.match(planner,/Recurrentes esenciales que influyen en el déficit/);
 assert.match(planner,/Revisar recurrente/);
 assert.match(planner,/No se ha modificado ni pausado ningún gasto/);
});
