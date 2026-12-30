const test = require('node:test');
const assert = require('node:assert/strict');
const storage = require('../data-layer.js');
const engine = require('../finance-engine.js');

function fixture() {
  const state = storage.baseState('2026-12-01');
  state.cuentas = [
    {id:'account-cash',nombre:'Efectivo',moneda:'CUP',tipo:'efectivo',operativa:true,saldo_inicial_minor:0,fecha_saldo_inicial:'2026-12-01',estado:'activa'},
    {id:'account-card',nombre:'Tarjeta',moneda:'CUP',tipo:'tarjeta',operativa:true,saldo_inicial_minor:0,fecha_saldo_inicial:'2026-12-01',estado:'activa'},
    {id:'account-eur',nombre:'Reserva EUR',moneda:'EUR',tipo:'divisas',operativa:false,saldo_inicial_minor:0,fecha_saldo_inicial:'2026-12-01',estado:'activa'},
    {id:'account-usd',nombre:'Reserva USD',moneda:'USD',tipo:'divisas',operativa:false,saldo_inicial_minor:0,fecha_saldo_inicial:'2026-12-01',estado:'activa'}
  ];
  const cash = state.cuentas.find(x => x.id === 'account-cash');
  const card = state.cuentas.find(x => x.id === 'account-card');
  const eur = state.cuentas.find(x => x.id === 'account-eur');
  const usd = state.cuentas.find(x => x.id === 'account-usd');
  cash.saldo_inicial_minor = 100000;
  card.saldo_inicial_minor = 50000;
  eur.saldo_inicial_minor = 10000;
  usd.saldo_inicial_minor = 20000;
  return state;
}
function movement(fields) {
  return {
    id: fields.id || 'm-' + Math.random().toString(36).slice(2),
    fecha: '2026-12-01',
    descripcion: 'Prueba',
    estado: 'vigente',
    ...(fields.tipo === 'gasto' ? { naturaleza: 'discrecional' } : {}),
    ...(fields.tipo === 'ingreso' ? { subtipo: 'habitual' } : {}),
    ...(fields.tipo === 'adelanto' ? { persona: 'Prueba' } : {}),
    ...fields
  };
}
function add(state, fields) {
  const normalized = { ...fields };
  if (normalized.tipo === 'gasto' && !normalized.categoria_id) normalized.categoria_id = state.categorias[0].id;
  return engine.appendMovement(state, movement(normalized));
}

test('ingreso, gasto y transferencia producen saldos derivados correctos', () => {
  let state = fixture();
  state = add(state, { tipo: 'ingreso', cuenta_id: 'account-cash', importe_minor: 25000, moneda: 'CUP' });
  state = add(state, { tipo: 'gasto', cuenta_id: 'account-card', importe_minor: 5000, moneda: 'CUP' });
  state = add(state, { tipo: 'transferencia', cuenta_origen_id: 'account-cash', cuenta_destino_id: 'account-card', importe_minor: 10000, moneda: 'CUP' });
  const b = engine.calculateBalances(state);
  assert.equal(b.cuentas['account-cash'], 115000);
  assert.equal(b.cuentas['account-card'], 55000);
  assert.equal(b.por_cuenta_y_moneda.CUP, 170000);
});

test('aportación y retirada solo modifican asignaciones, no cuentas ni patrimonio', () => {
  let state = fixture();
  state = add(state, { tipo: 'aportacion', asignacion_id: 'allocation-emergency', importe_minor: 20000, moneda: 'CUP' });
  let b = engine.calculateBalances(state);
  assert.equal(b.dinero_operativo_CUP, 130000);
  assert.equal(b.patrimonio_neto.CUP, 150000);
  state = add(state, { tipo: 'retirada', asignacion_id: 'allocation-emergency', importe_minor: 5000, moneda: 'CUP' });
  b = engine.calculateBalances(state);
  assert.equal(b.asignaciones['allocation-emergency'], 15000);
  assert.equal(b.patrimonio_neto.CUP, 150000);
});

test('cambio de divisa descuenta y acredita monedas separadas', () => {
  let state = fixture();
  state = add(state, {
    tipo: 'cambio_divisa', moneda: 'CUP', importe_minor: 10000,
    importe_entregado_minor: 10000, importe_recibido_minor: 2500,
    comision_minor: 500, cuenta_origen_id: 'account-cash', cuenta_destino_id: 'account-eur'
  });
  const b = engine.calculateBalances(state);
  assert.equal(b.cuentas['account-cash'], 90000);
  assert.equal(b.cuentas['account-eur'], 12500);
  assert.equal(b.por_cuenta_y_moneda.CUP, 140000);
  assert.equal(b.por_cuenta_y_moneda.EUR, 12500);
});

test('reversión de cambio de divisa restaura ambas cuentas en sus monedas originales', () => {
  let state = fixture();
  state = add(state, {
    id: 'fx-reversal-original', tipo: 'cambio_divisa', moneda: 'CUP', importe_minor: 10000,
    importe_entregado_minor: 10000, importe_recibido_minor: 2500, comision_minor: 500,
    cuenta_origen_id: 'account-cash', cuenta_destino_id: 'account-eur'
  });
  state = engine.reverseMovement(state, 'fx-reversal-original', { id: 'fx-reversal' });
  const balances = engine.calculateBalances(state);
  assert.equal(balances.cuentas['account-cash'], 100000);
  assert.equal(balances.cuentas['account-eur'], 10000);
  assert.deepEqual(balances.por_cuenta_y_moneda, { CUP: 150000, EUR: 10000, USD: 20000 });
  assert.throws(() => engine.reverseMovement(state, 'fx-reversal-original'), /ya fue revertido/);
});

test('cambio de divisa rechaza comisión superior al importe entregado y cuentas de igual moneda', () => {
  const state = fixture();
  assert.throws(() => add(state, {
    tipo: 'cambio_divisa', moneda: 'CUP', importe_minor: 10000,
    importe_entregado_minor: 10000, importe_recibido_minor: 2500, comision_minor: 10001,
    cuenta_origen_id: 'account-cash', cuenta_destino_id: 'account-eur'
  }), /comisión no puede superar/);
  assert.throws(() => add(state, {
    tipo: 'cambio_divisa', moneda: 'CUP', importe_minor: 10000,
    importe_entregado_minor: 10000, importe_recibido_minor: 2500,
    cuenta_origen_id: 'account-cash', cuenta_destino_id: 'account-card'
  }), /monedas diferentes/);
});

test('adelanto y recuperación mantienen el importe pendiente por cobrar', () => {
  let state = fixture();
  state = add(state, {
    id: 'advance-1', tipo: 'adelanto', cuenta_id: 'account-cash',
    importe_minor: 10000, importe_por_cobrar_minor: 8000, moneda: 'CUP'
  });
  state = add(state, {
    tipo: 'recuperacion_adelanto', cuenta_id: 'account-card',
    adelanto_id: 'advance-1', importe_minor: 3000, moneda: 'CUP'
  });
  const b = engine.calculateBalances(state);
  assert.equal(b.por_cobrar.CUP, 5000);
  assert.equal(b.cuentas['account-cash'], 90000);
  assert.equal(b.cuentas['account-card'], 53000);
});

test('pago de deuda reduce cuenta y patrimonio; no se registra como gasto de consumo', () => {
  let state = fixture();
  state.deudas.push({ id: 'debt-1', tipo: 'deuda_real', moneda: 'CUP', importe_original_minor: 30000, estado: 'pendiente' });
  state = add(state, { tipo: 'pago_deuda', cuenta_id: 'account-cash', deuda_id: 'debt-1', importe_minor: 5000, moneda: 'CUP' });
  const b = engine.calculateBalances(state);
  assert.equal(b.cuentas['account-cash'], 95000);
  assert.equal(b.deudas_pendientes.CUP, 25000);
  assert.equal(b.patrimonio_neto.CUP, 120000);
  assert.throws(() => add(state, { tipo: 'pago_deuda', cuenta_id: 'account-cash', deuda_id: 'debt-1', importe_minor: 26000, moneda: 'CUP' }), /supera el saldo pendiente/);
});

test('anulación conserva el movimiento y elimina sus efectos', () => {
  let state = fixture();
  state = add(state, { id: 'expense-1', tipo: 'gasto', cuenta_id: 'account-cash', importe_minor: 1200, moneda: 'CUP' });
  state = engine.cancelMovement(state, 'expense-1', 'Registro duplicado');
  assert.equal(state.movimientos.length, 1);
  assert.equal(state.movimientos[0].estado, 'anulado');
  assert.equal(state.movimientos[0].motivo_anulacion, 'Registro duplicado');
  assert.equal(engine.calculateBalances(state).cuentas['account-cash'], 100000);
});

test('reversión crea un contramovimiento y bloquea una segunda reversión', () => {
  let state = fixture();
  state = add(state, { id: 'expense-2', tipo: 'gasto', cuenta_id: 'account-cash', importe_minor: 2500, moneda: 'CUP' });
  state = engine.reverseMovement(state, 'expense-2', { id: 'reverse-2' });
  assert.equal(engine.calculateBalances(state).cuentas['account-cash'], 100000);
  assert.throws(() => engine.reverseMovement(state, 'expense-2'), /ya fue revertido/);
});

test('edición conserva historial y no permite cambiar tipo ni moneda', () => {
  let state = fixture();
  state = add(state, { id: 'expense-3', tipo: 'gasto', cuenta_id: 'account-cash', importe_minor: 2500, moneda: 'CUP' });
  state = engine.editMovement(state, 'expense-3', { importe_minor: 3000, descripcion: 'Gasto corregido' });
  const edited = state.movimientos[0];
  assert.equal(edited.importe_minor, 3000);
  assert.equal(edited.historial_cambios.length, 2);
  assert.throws(() => engine.editMovement(state, 'expense-3', { tipo: 'ingreso' }), /No se puede cambiar el tipo/);
  assert.throws(() => engine.editMovement(state, 'expense-3', { moneda: 'EUR' }), /No se puede cambiar la moneda/);
});

test('conciliación calcula la diferencia y solo crea ajuste tras confirmación', () => {
  const state = fixture();
  const preview = engine.reconciliationPreview(state, 'account-cash', 102500);
  assert.equal(preview.diferencia_minor, 2500);
  assert.equal(preview.requiere_confirmacion, true);
  const adjusted = engine.createReconciliation(state, preview, { id: 'reconcile-1', motivo: 'Saldo bancario' });
  assert.equal(engine.calculateBalances(adjusted).cuentas['account-cash'], 102500);
});

test('conciliación sin diferencia guarda fecha e historial sin crear movimiento', () => {
  const state = fixture();
  const preview = engine.reconciliationPreview(state, 'account-cash', 100000);
  const reconciled = engine.createReconciliation(state, preview, { fecha: '2026-12-10', resultado: 'sin_diferencia', motivo: 'Conteo físico' });
  assert.equal(reconciled.movimientos.length, 0);
  const account = reconciled.cuentas.find(x => x.id === 'account-cash');
  assert.equal(account.ultima_conciliacion.fecha, '2026-12-10');
  assert.equal(account.historial_conciliaciones.length, 1);
  assert.equal(account.ultima_conciliacion.movimiento_id, null);
});

test('conciliación clasificada como gasto o ingreso crea movimiento normal y conserva el saldo real', () => {
  let state = fixture();
  let preview = engine.reconciliationPreview(state, 'account-cash', 98000);
  state = engine.createReconciliation(state, preview, {
    id: 'reconcile-expense', fecha: '2026-12-10', resultado: 'gasto_no_registrado',
    categoria_id: state.categorias[0].id, naturaleza: 'extraordinario'
  });
  assert.equal(engine.calculateBalances(state).cuentas['account-cash'], 98000);
  assert.equal(state.movimientos[0].tipo, 'gasto');
  preview = engine.reconciliationPreview(state, 'account-cash', 100500);
  state = engine.createReconciliation(state, preview, {
    id: 'reconcile-income', fecha: '2026-12-11', resultado: 'ingreso_no_registrado'
  });
  assert.equal(engine.calculateBalances(state).cuentas['account-cash'], 100500);
  assert.equal(state.movimientos[1].tipo, 'ingreso');
  assert.equal(state.cuentas.find(x => x.id === 'account-cash').historial_conciliaciones.length, 2);
});

test('conciliación de una cuenta de reserva no altera el dinero operativo CUP', () => {
  const state = fixture();
  const preview = engine.reconciliationPreview(state, 'account-eur', 12500);
  const reconciled = engine.createReconciliation(state, preview, { id: 'reserve-reconcile', resultado: 'ajuste' });
  const balances = engine.calculateBalances(reconciled);
  assert.equal(balances.cuentas['account-eur'], 12500);
  assert.equal(balances.dinero_operativo_CUP, 150000);
  assert.equal(reconciled.movimientos[0].moneda, 'EUR');
});

test('patrimonio y reservas permanecen separados por moneda', () => {
  const state = fixture();
  const b = engine.calculateBalances(state);
  assert.deepEqual(b.patrimonio_neto, { CUP: 150000, EUR: 10000, USD: 20000 });
  assert.equal(b.dinero_operativo_CUP, 150000);
  assert.equal(b.reservado_por_moneda.EUR, 10000);
  assert.equal(b.reservado_por_moneda.USD, 20000);
});

test('las reversiones restauran correctamente saldos pendientes de deudas y adelantos', () => {
  let state = fixture();
  state.deudas.push({ id: 'debt-reverse', tipo: 'deuda_real', moneda: 'CUP', importe_original_minor: 10000, estado: 'pendiente' });
  state = add(state, { id: 'debt-payment', tipo: 'pago_deuda', cuenta_id: 'account-cash', deuda_id: 'debt-reverse', importe_minor: 5000, moneda: 'CUP' });
  state = engine.reverseMovement(state, 'debt-payment', { id: 'debt-payment-reversal' });
  assert.equal(engine.debtOutstanding(state, 'debt-reverse'), 10000);

  state = add(state, {
    id: 'advance-reverse', tipo: 'adelanto', cuenta_id: 'account-cash',
    importe_minor: 8000, importe_por_cobrar_minor: 8000, moneda: 'CUP'
  });
  state = add(state, {
    id: 'recovery-reverse', tipo: 'recuperacion_adelanto', cuenta_id: 'account-card',
    adelanto_id: 'advance-reverse', importe_minor: 3000, moneda: 'CUP'
  });
  state = engine.reverseMovement(state, 'recovery-reverse', { id: 'recovery-reversal' });
  assert.equal(engine.advanceOutstanding(state, 'advance-reverse'), 8000);
});

test('C19: anular un adelanto cancela sus recuperaciones activas e ignora las ya revertidas', () => {
  let state = fixture();
  state = add(state, {
    id: 'advance-linked', tipo: 'adelanto', cuenta_id: 'account-cash',
    importe_minor: 10000, importe_por_cobrar_minor: 10000, moneda: 'CUP'
  });
  state = add(state, {
    id: 'recovery-reverted', tipo: 'recuperacion_adelanto', cuenta_id: 'account-card',
    adelanto_id: 'advance-linked', importe_minor: 5000, moneda: 'CUP'
  });
  state = engine.reverseMovement(state, 'recovery-reverted', {id:'recovery-reversal'});
  state = add(state, {
    id: 'recovery-active', tipo: 'recuperacion_adelanto', cuenta_id: 'account-card',
    adelanto_id: 'advance-linked', importe_minor: 3000, moneda: 'CUP'
  });
  assert.throws(() => engine.reverseMovement(state, 'advance-linked'), /recuperaciones vinculadas/);
  const cancelled=engine.cancelMovement(state,'advance-linked','Error de registro');
  const byId=id=>cancelled.movimientos.find(m=>m.id===id);
  assert.equal(byId('advance-linked').estado,'anulado');
  assert.equal(byId('recovery-active').estado,'anulado');
  assert.equal(byId('recovery-reverted').estado,'anulado');
  assert.equal(byId('recovery-reversal').estado,'anulado');
  const balances=engine.calculateBalances(cancelled);
  assert.equal(balances.cuentas['account-cash'],100000);
  assert.equal(balances.cuentas['account-card'],50000);
});

test('rechaza transferencias entre monedas y movimientos con importes no enteros', () => {
  const state = fixture();
  assert.throws(() => add(state, {
    tipo: 'transferencia', cuenta_origen_id: 'account-cash', cuenta_destino_id: 'account-eur',
    importe_minor: 1000, moneda: 'CUP'
  }), /moneda/);
  assert.throws(() => add(state, {
    tipo: 'gasto', cuenta_id: 'account-cash', importe_minor: 10.5, moneda: 'CUP'
  }), /entero no negativo/);
});

test('no permite revertir una aportación cuyo saldo reservado ya fue utilizado', () => {
  let state = fixture();
  state = add(state, { id: 'fund-reverse-used', tipo: 'aportacion', asignacion_id: 'allocation-emergency', importe_minor: 20000, moneda: 'CUP' });
  state = add(state, { id: 'release-reverse-used', tipo: 'retirada', asignacion_id: 'allocation-emergency', importe_minor: 5000, moneda: 'CUP' });
  assert.throws(() => engine.reverseMovement(state, 'fund-reverse-used'), /dinero reservado ya fue utilizada/);
  state = engine.reverseMovement(state, 'release-reverse-used', { id: 'restore-release-first' });
  state = engine.reverseMovement(state, 'fund-reverse-used', { id: 'reverse-fund-after-release' });
  const balances = engine.calculateBalances(state);
  assert.equal(balances.asignaciones['allocation-emergency'], 0);
  assert.equal(balances.dinero_operativo_CUP, 150000);
});

test('no permite revertir una retirada si el dinero liberado ya se gastó', () => {
  let state = fixture();
  state.cuentas.find(account => account.id === 'account-card').saldo_inicial_minor = 0;
  state = add(state, { id: 'fund-before-release', tipo: 'aportacion', asignacion_id: 'allocation-emergency', importe_minor: 20000, moneda: 'CUP' });
  state = add(state, { id: 'release-before-spend', tipo: 'retirada', asignacion_id: 'allocation-emergency', importe_minor: 10000, moneda: 'CUP' });
  state = add(state, { id: 'spend-released', tipo: 'gasto', cuenta_id: 'account-cash', importe_minor: 90000, moneda: 'CUP' });
  assert.equal(engine.calculateBalances(state).dinero_operativo_CUP, 0);
  assert.throws(() => engine.reverseMovement(state, 'release-before-spend'), /dinero liberado ya no está disponible/);
  state = engine.reverseMovement(state, 'spend-released', { id: 'restore-spent-money' });
  state = engine.reverseMovement(state, 'release-before-spend', { id: 'reverse-release-after-spend' });
  assert.equal(engine.calculateBalances(state).asignaciones['allocation-emergency'], 20000);
});

test('una retirada no puede dejar una asignación en saldo negativo', () => {
  let state = fixture();
  state = add(state, { tipo: 'aportacion', asignacion_id: 'allocation-emergency', importe_minor: 5000, moneda: 'CUP' });
  assert.throws(() => add(state, {
    tipo: 'retirada', asignacion_id: 'allocation-emergency', importe_minor: 5001, moneda: 'CUP'
  }), /supera el saldo disponible/);
});

test('los gastos exigen naturaleza y rechazan fechas imposibles', () => {
  const state = fixture();
  assert.throws(() => add(state, {
    tipo: 'gasto', cuenta_id: 'account-cash', importe_minor: 100, moneda: 'CUP',
    naturaleza: 'opcional'
  }), /naturaleza válida/);
  assert.throws(() => engine.appendMovement(state, movement({
    tipo: 'ingreso', cuenta_id: 'account-cash', importe_minor: 100, moneda: 'CUP',
    fecha: '2026-02-30'
  })), /no existe en el calendario/);
});

test('los pagos de deudas condicionadas no se vinculan como deuda exigible', () => {
  const state = fixture();
  state.deudas.push({ id: 'debt-conditional', tipo: 'compromiso_condicionado', moneda: 'CUP', importe_original_minor: 10000, estado: 'pendiente' });
  assert.throws(() => add(state, {
    tipo: 'pago_deuda', cuenta_id: 'account-cash', deuda_id: 'debt-conditional',
    importe_minor: 1000, moneda: 'CUP'
  }), /obligación confirmada/);
});

test('los movimientos nuevos exigen los datos mínimos de su tipo', () => {
  const state=fixture();
  assert.throws(()=>engine.appendMovement(state,movement({
    tipo:'gasto',cuenta_id:'account-cash',importe_minor:100,moneda:'CUP',naturaleza:'esencial'
  })),/categoría/);
  assert.throws(()=>engine.appendMovement(state,movement({
    tipo:'ingreso',cuenta_id:'account-cash',importe_minor:100,moneda:'CUP',subtipo:''
  })),/subtipo válido/);
  assert.throws(()=>engine.appendMovement(state,movement({
    tipo:'adelanto',cuenta_id:'account-cash',importe_minor:100,moneda:'CUP',persona:''
  })),/indicar a quién/);
});

test('rechaza un tipo de movimiento desconocido en el cálculo de saldos', () => {
  const state=fixture();
  state.movimientos.push({id:'unknown',tipo:'tipo_inventado',estado:'vigente'});
  assert.throws(()=>engine.calculateBalances(state),/tipo de movimiento no reconocido/);
});

test('anular y editar movimientos migrados conserva el nuevo estado y el historial al guardar desde la interfaz antigua', () => {
  const local = new Map();
  global.localStorage = {
    getItem(key) { return local.has(key) ? local.get(key) : null; },
    setItem(key,value) { local.set(key,String(value)); },
    removeItem(key) { local.delete(key); }
  };
  const legacy = {
    version:1, opening:{cash:100,card:0,eur:0},
    transactions:[
      {id:'legacy-expense',type:'expense',date:'2026-11-01',concept:'Gasto antiguo',amount:10,currency:'CUP',account:'cash',category:'Alimentación'},
      {id:'legacy-income',type:'income',date:'2026-11-02',concept:'Ingreso antiguo',amount:50,currency:'CUP',account:'cash'}
    ],goals:[],planInputs:{income:'',obligations:0}
  };
  const state=storage.migrateLegacy(legacy,{today:'2026-12-01'});
  let changed=engine.cancelMovement(state,'legacy-expense','Duplicado');
  changed=engine.editMovement(changed,'legacy-income',{descripcion:'Ingreso corregido'});
  storage.saveState(changed);
  storage.saveLegacyState(storage.legacyView(changed));
  const persisted=storage.readCurrent();
  assert.equal(persisted.movimientos.find(m=>m.id==='legacy-expense').estado,'anulado');
  assert.equal(persisted.movimientos.find(m=>m.id==='legacy-income').descripcion,'Ingreso corregido');
  assert.equal(persisted.movimientos.find(m=>m.id==='legacy-income').historial_cambios.length,1);
});

test('las cuentas operativas y de reserva se clasifican por separado en CUP, EUR y USD',()=>{
  const state=fixture();
  state.cuentas.push(
    {id:'account-cup-reserve',nombre:'Reserva CUP',moneda:'CUP',tipo:'efectivo',operativa:false,saldo_inicial_minor:7000,fecha_saldo_inicial:'2026-12-01',estado:'activa'},
    {id:'account-eur-operational',nombre:'EUR operativo',moneda:'EUR',tipo:'efectivo',operativa:true,saldo_inicial_minor:5000,fecha_saldo_inicial:'2026-12-01',estado:'activa'},
    {id:'account-usd-operational',nombre:'USD operativo',moneda:'USD',tipo:'banco',operativa:true,saldo_inicial_minor:6000,fecha_saldo_inicial:'2026-12-01',estado:'activa'}
  );
  const b=engine.calculateBalances(state);
  assert.equal(b.dinero_operativo_CUP,150000);
  assert.deepEqual(b.dinero_operativo_por_moneda,{CUP:150000,EUR:5000,USD:6000});
  assert.deepEqual(b.reservado_por_moneda,{CUP:7000,EUR:10000,USD:20000});
  assert.deepEqual(b.por_cuenta_y_moneda,{CUP:157000,EUR:15000,USD:26000});
});

test('las asignaciones EUR y USD se descuentan del operativo y se suman a reservas sin conversiones',()=>{
  let state=fixture();
  state.cuentas.push(
    {id:'account-eur-operational',nombre:'EUR operativo',moneda:'EUR',tipo:'efectivo',operativa:true,saldo_inicial_minor:5000,fecha_saldo_inicial:'2026-12-01',estado:'activa'},
    {id:'account-usd-operational',nombre:'USD operativo',moneda:'USD',tipo:'banco',operativa:true,saldo_inicial_minor:6000,fecha_saldo_inicial:'2026-12-01',estado:'activa'}
  );
  state.asignaciones.push(
    {id:'goal-eur',nombre:'Objetivo EUR',moneda:'EUR',tipo:'objetivo',estado:'activa'},
    {id:'goal-usd',nombre:'Objetivo USD',moneda:'USD',tipo:'objetivo',estado:'activa'}
  );
  state=engine.appendMovement(state,{id:'fund-eur',tipo:'aportacion',fecha:'2026-12-02',importe_minor:2000,moneda:'EUR',asignacion_id:'goal-eur',descripcion:'Aportación EUR'});
  state=engine.appendMovement(state,{id:'fund-usd',tipo:'aportacion',fecha:'2026-12-02',importe_minor:3000,moneda:'USD',asignacion_id:'goal-usd',descripcion:'Aportación USD'});
  const b=engine.calculateBalances(state);
  assert.deepEqual(b.dinero_operativo_por_moneda,{CUP:150000,EUR:3000,USD:3000});
  assert.deepEqual(b.reservado_por_moneda,{CUP:0,EUR:12000,USD:23000});
  assert.deepEqual(b.por_cuenta_y_moneda,{CUP:150000,EUR:15000,USD:26000});
  assert.deepEqual(b.patrimonio_neto,{CUP:150000,EUR:15000,USD:26000});
});

test('cuentas operativas y reservas EUR/USD se contabilizan por separado sin conversiones implícitas',()=>{
  const state=storage.baseState('2026-12-01');
  state.cuentas=[
    {id:'cup-op',nombre:'CUP operativo',moneda:'CUP',tipo:'efectivo',operativa:true,saldo_inicial_minor:25000,estado:'activa'},
    {id:'eur-op',nombre:'EUR operativo',moneda:'EUR',tipo:'divisas',operativa:true,saldo_inicial_minor:10000,estado:'activa'},
    {id:'eur-res',nombre:'EUR reserva',moneda:'EUR',tipo:'divisas',operativa:false,saldo_inicial_minor:4000,estado:'activa'},
    {id:'usd-op',nombre:'USD operativo',moneda:'USD',tipo:'divisas',operativa:true,saldo_inicial_minor:14000,estado:'activa'},
    {id:'usd-res',nombre:'USD reserva',moneda:'USD',tipo:'divisas',operativa:false,saldo_inicial_minor:6000,estado:'activa'}
  ];
  state.asignaciones=[{id:'eur-goal',tipo:'objetivo',nombre:'Objetivo EUR',moneda:'EUR',estado:'activa'}];
  state.deudas=[];state.movimientos=[
    {id:'eur-transfer',tipo:'transferencia',fecha:'2026-12-02',cuenta_origen_id:'eur-op',cuenta_destino_id:'eur-res',importe_minor:1000,moneda:'EUR',estado:'vigente'},
    {id:'eur-income',tipo:'ingreso',fecha:'2026-12-02',cuenta_id:'eur-op',importe_minor:500,moneda:'EUR',estado:'vigente'},
    {id:'eur-goal-fund',tipo:'aportacion',fecha:'2026-12-02',asignacion_id:'eur-goal',importe_minor:2000,moneda:'EUR',estado:'vigente'},
    {id:'usd-expense',tipo:'gasto',fecha:'2026-12-02',cuenta_id:'usd-op',importe_minor:2000,moneda:'USD',estado:'vigente'}
  ];
  const balances=engine.calculateBalances(state);
  assert.equal(balances.dinero_operativo_por_moneda.CUP,25000);
  assert.equal(balances.dinero_operativo_por_moneda.EUR,7500);
  assert.equal(balances.dinero_operativo_por_moneda.USD,12000);
  assert.equal(balances.reservado_por_moneda.EUR,7000);
  assert.equal(balances.reservado_por_moneda.USD,6000);
  assert.equal(balances.por_cuenta_y_moneda.EUR,14500);
  assert.equal(balances.por_cuenta_y_moneda.USD,18000);
  assert.equal(balances.patrimonio_neto.EUR,14500);
  assert.equal(balances.patrimonio_neto.USD,18000);
});
