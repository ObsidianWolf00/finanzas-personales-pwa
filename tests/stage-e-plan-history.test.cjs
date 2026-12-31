const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'stage-e-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('el presupuesto presenta obligaciones previstas en EUR y USD por separado',()=>{
  assert.match(source,/const foreign=plan\.otras_monedas\|\|\[\]/);
  assert.match(source,/Obligaciones en otras monedas/);
  assert.match(source,/Saldo insuficiente/);
  assert.match(source,/money\(row\.saldo_minor,row\.moneda\)/);
  assert.match(source,/money\(row\.comprometido_minor,row\.moneda\)/);
});
test('el historial de decisiones se consulta dentro de Reparto, sin crear una cuarta pestaña', () => {
  assert.doesNotMatch(source, /\['historial','Historial de planes'\]/);
  assert.match(source, /tab==='reparto'&&historyVisible/);
  assert.match(source, /data-e-plan-history/);
  assert.match(source, /data-e-back-reparto/);
  assert.match(source, /function renderPlanHistory\(el,tabs\)/);
});

test('el historial ordena decisiones y muestra período, estado y líneas de reparto', () => {
  assert.match(source, /filter\(p=>p\.tipo==='reparto'\)\.sort/);
  assert.match(source, /periods\.find\(p=>p\.id===record\.periodo_id\)/);
  assert.match(source, /record\.decision==='aceptado'\?'Aceptado'/);
  assert.match(source, /record\.lineas\|\|\[\]/);
  assert.match(source, /Asignaciones de la propuesta/);
});

test('el historial diferencia aportaciones ejecutadas y pagos de deuda confirmados', () => {
  assert.match(source, /movimientos_aportacion\|\|\[\]/);
  assert.match(source, /Aportaciones registradas/);
  assert.match(source, /pagos_deuda_minor\|\|\{\}/);
  assert.match(source, /Pagos de deuda confirmados/);
  assert.match(source, /No se aceptaron aportaciones en esta propuesta/);
});


test('el reparto distingue la financiación CUP de objetivos EUR/USD y no registra aportaciones en moneda extranjera',()=>{
  assert.match(source,/financiacion_objetivo_divisa/);
  assert.match(source,/allocation\.moneda/);
  assert.match(source,/line\.moneda_objetivo/);
  assert.match(source,/Apartar CUP para objetivo en divisas/);
  assert.match(source,/financiacion_deuda_divisa/);
  assert.match(source,/deuda_divisa_id/);
});

test('el formulario de objetivos no exige financiación manual y delega la propuesta CUP al planificador',()=>{
  assert.doesNotMatch(index,/goalFundingAmount|Apartar mensualmente para comprar divisa/);
  assert.match(index,/el planificador propondrá una partida en CUP para comprar divisas/i);
  const stageB=fs.readFileSync(path.join(root,'stage-b-ui.js'),'utf8');assert.doesNotMatch(stageB,/goalFundingAmount|financiacion_mensual_cup_minor/);
});

test('las acciones del plan usan UUID compatible con WebView sin crypto.randomUUID',()=>{
  assert.match(source,/const uuid=\(\)=>root\.crypto\?\.randomUUID\?\.\(\)\|\|/);
  assert.doesNotMatch(source,/crypto\.randomUUID\(\)/);
  assert.match(source,/id:uuid\(\)/);
});
test('el formulario común de deuda permite cuentas activas de la moneda de la obligación',()=>{
  const debtUi=fs.readFileSync(path.join(root,'stage-d-debt-ui.js'),'utf8');
  assert.match(debtUi,/data\.cuentas\.filter\(a=>a\.estado==='activa'&&a\.moneda===d\.moneda\)/);
  assert.match(debtUi,/if\(!paymentAccount\.operativa&&!await root\.appConfirm/);
});
