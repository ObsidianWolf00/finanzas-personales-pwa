const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../finance-engine');

const root = path.join(__dirname, '..');
const stageB = fs.readFileSync(path.join(root, 'stage-b-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function account(id, opening = 50000) {
  return { id, nombre: id, moneda: 'CUP', estado: 'activa', saldo_inicial_minor: opening, operativa: true };
}
function advanceState() {
  return {
    cuentas: [account('cash')], asignaciones: [],
    movimientos: [{
      id: 'advance-1', tipo: 'adelanto', fecha: '2026-12-01',
      moneda: 'CUP', importe_minor: 10000, importe_por_cobrar_minor: 15000,
      cuenta_id: 'cash', persona: 'Persona', descripcion: 'Adelanto', estado: 'vigente'
    }]
  };
}

test('Por cobrar está integrada en Cuentas y no es una pantalla o pestaña independiente', () => {
  assert.doesNotMatch(index, /data-money-tab="por-cobrar"/);
  assert.doesNotMatch(index, /data-money-panel="por-cobrar"/);
  const accountsPanel = index.slice(index.indexOf('data-money-panel="cuentas"'), index.indexOf('data-money-panel="reservas"'));
  assert.match(accountsPanel, /Dinero por recuperar/);
  assert.match(index, /v2ReceivableSummary/);
  assert.match(index, /v2ReceivableFilter/);
  assert.match(stageB, /renderReceivables\(\);/);
});

test('las tres pestañas de Dinero alternan paneles y mantienen sincronizado el estado accesible', () => {
  const start = stageB.indexOf('function showMoneyTab(tab)');
  const end = stageB.indexOf('window.showMoneyTab=showMoneyTab;', start);
  const handler = stageB.slice(start, end);
  for (const tab of ['cuentas', 'reservas', 'deudas']) {
   assert.ok(handler.includes("'" + tab + "'"));
  }
  assert.match(handler, /panel\.classList\.toggle\('hidden',panel\.dataset\.moneyPanel!==selected\)/);
  assert.match(handler, /button\.setAttribute\('aria-selected',String\(active\)\)/);
  assert.match(handler, /if\(selected==='deudas'\)window\.refreshStageDDebt\?\.\(\)/);
  assert.match(stageB, /button\.addEventListener\('click',\(\)=>showMoneyTab\(button\.dataset\.moneyTab\)\)/);
});

test('Por cobrar muestra adelantos, pendiente y el historial de recuperaciones', () => {
  assert.match(stageB, /function renderReceivables\(\)/);
  assert.match(stageB, /advanceOutstanding\(data,advance\.id\)/);
  assert.match(stageB, /recuperacion_adelanto/);
  assert.match(stageB, /Historial · /);
  assert.match(stageB, /data-receivable-recover/);
});

test('la acción de recuperar abre el formulario existente vinculado al adelanto', () => {
  assert.match(stageB, /tipo:'recuperacion_adelanto',adelanto_id:advance\.id/);
  assert.match(stageB, /defaults\.adelanto_id/);
  assert.match(stageB, /openMovement\(null,\{tipo:'recuperacion_adelanto'/);
});

test('el motor descuenta las recuperaciones parciales y cierra el saldo al recuperar todo', () => {
  let state = advanceState();
  assert.equal(Engine.advanceOutstanding(state, 'advance-1'), 15000);
  state = Engine.appendMovement(state, {
    id: 'recovery-1', tipo: 'recuperacion_adelanto', fecha: '2026-12-05',
    moneda: 'CUP', importe_minor: 5000, adelanto_id: 'advance-1',
    cuenta_id: 'cash', descripcion: 'Primera devolución'
  });
  assert.equal(Engine.advanceOutstanding(state, 'advance-1'), 10000);
  state = Engine.appendMovement(state, {
    id: 'recovery-2', tipo: 'recuperacion_adelanto', fecha: '2026-12-08',
    moneda: 'CUP', importe_minor: 10000, adelanto_id: 'advance-1',
    cuenta_id: 'cash', descripcion: 'Devolución final'
  });
  assert.equal(Engine.advanceOutstanding(state, 'advance-1'), 0);
  assert.equal(Engine.calculateBalances(state).cuentas.cash, 55000);
});

test('el motor impide recuperar más dinero del pendiente', () => {
  const state = advanceState();
  assert.throws(() => Engine.appendMovement(state, {
    id: 'recovery-over', tipo: 'recuperacion_adelanto', fecha: '2026-12-05',
    moneda: 'CUP', importe_minor: 15001, adelanto_id: 'advance-1',
    cuenta_id: 'cash', descripcion: 'Importe excesivo'
  }), /supera el importe pendiente/);
});

test('Por cobrar se oculta junto con Cuentas al cambiar a Reservas o Deudas',()=>{
  const accountsStart=index.indexOf('<section class="money-panel" data-money-panel="cuentas">');
  const receivables=index.indexOf('id="v2ReceivableList"',accountsStart);
  const accountsEnd=index.indexOf('</section>',receivables);
  const reservesStart=index.indexOf('data-money-panel="reservas"',accountsStart);
  assert.ok(accountsStart>=0&&receivables>accountsStart&&accountsEnd>receivables&&reservesStart>accountsEnd);
  assert.match(index.slice(accountsStart,accountsEnd),/Dinero por recuperar/);
});
