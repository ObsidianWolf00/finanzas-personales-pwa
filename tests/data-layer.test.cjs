const test = require('node:test');
const assert = require('node:assert/strict');
const storage = require('../data-layer.js');

const legacy = {
  version: 1,
  opening: { cash: 1000, card: 500, eur: 10 },
  transactions: [
    { id: 'i1', type: 'income', date: '2026-11-04', concept: 'Salario', amount: 3860, currency: 'CUP', account: 'card' },
    { id: 'e1', type: 'expense', date: '2026-11-05', concept: 'Almuerzo', amount: 20, currency: 'CUP', account: 'cash', category: 'Alimentación' },
    { id: 't1', type: 'transfer', date: '2026-11-06', concept: 'Traspaso', amount: 100, currency: 'CUP', account: 'cash', destination: 'card' },
    { id: 'a1', type: 'advance', date: '2026-11-07', concept: 'Adelanto', amount: 50, receivableAmount: 50, currency: 'CUP', account: 'cash' },
    { id: 'r1', type: 'recovery', date: '2026-11-08', concept: 'Recuperación', amount: 20, currency: 'CUP', account: 'cash' },
    { id: 'x1', type: 'temporary', date: '2026-11-09', concept: 'Temporal', amount: 5, currency: 'CUP', account: 'cash' },
    { id: 'x2', type: 'reversal', date: '2026-11-10', concept: 'Reversión antigua', amount: 5, currency: 'CUP', account: 'cash' }
  ],
  goals: [{ id: 'g1', name: 'Teléfono', target: 10000, saved: 500, currency: 'CUP' }],
  planInputs: { income: 15000, obligations: 1000 },
  createdAt: '2026-11-01T10:00:00.000Z'
};

test('C18: fusiona fondos de emergencia duplicados por moneda y reapunta aportaciones y retiradas',()=>{
 const state=storage.baseState('2026-12-01');
 const keeper=state.asignaciones.find(a=>a.tipo==='fondo_emergencia');
 keeper.creado_en='2026-01-01T00:00:00.000Z';
 state.asignaciones.push({id:'emergency-second',nombre:'Fondo duplicado',tipo:'fondo_emergencia',moneda:'CUP',estado:'activa',creado_en:'2026-02-01T00:00:00.000Z',historial_estado:[{id:'h2',tipo:'aportado',fecha:'2026-02-02'}]});
 state.movimientos.push(
  {id:'fund-a',tipo:'aportacion',fecha:'2026-02-01',importe_minor:20000,moneda:'CUP',descripcion:'Aporte uno',asignacion_id:keeper.id,estado:'vigente'},
  {id:'fund-b',tipo:'aportacion',fecha:'2026-02-02',importe_minor:30000,moneda:'CUP',descripcion:'Aporte dos',asignacion_id:'emergency-second',estado:'vigente'}
 );
 const merged=storage.mergeDuplicateEmergencyFunds(state);
 assert.equal(merged.changed,true);
 assert.equal(merged.state.asignaciones.filter(a=>a.tipo==='fondo_emergencia'&&a.moneda==='CUP'&&a.estado==='activa').length,1);
 assert.equal(merged.state.movimientos.find(m=>m.id==='fund-b').asignacion_id,keeper.id);
 assert.equal(merged.state.asignaciones.find(a=>a.id==='emergency-second').fusionada_en,keeper.id);
 assert.equal(merged.state.asignaciones.find(a=>a.id===keeper.id).historial_estado.length,1);
 assert.equal(merged.state.movimientos.reduce((sum,m)=>sum+m.importe_minor,0),50000);
});

test('una instalación nueva no crea cuentas automáticamente y la migración antigua conserva sus cuatro cuentas', () => {
  const fresh = storage.baseState('2026-12-01');
  assert.deepEqual(fresh.cuentas, []);
  const migrated = storage.migrateLegacy(legacy, { today: '2026-12-01' });
  assert.deepEqual(migrated.cuentas.map(a=>a.id), ['account-cash','account-card','account-eur','account-usd']);
});

test('migra saldos iniciales a unidades menores y crea CUP/EUR/USD', () => {
  const data = storage.migrateLegacy(legacy, { today: '2026-12-01' });
  assert.equal(data.schema_version, 2);
  assert.equal(data.cuentas.find(x => x.id === 'account-cash').saldo_inicial_minor, 100000);
  assert.equal(data.cuentas.find(x => x.id === 'account-card').saldo_inicial_minor, 50000);
  assert.equal(data.cuentas.find(x => x.id === 'account-eur').saldo_inicial_minor, 1000);
  assert.equal(data.cuentas.find(x => x.id === 'account-usd').saldo_inicial_minor, 0);
});

test('conserva tipos, fechas, importes e identificadores de movimientos antiguos', () => {
  const data = storage.migrateLegacy(legacy, { today: '2026-12-01' });
  assert.equal(data.movimientos.length, legacy.transactions.length);
  assert.deepEqual(data.movimientos.map(x => x.id), ['i1', 'e1', 't1', 'a1', 'r1', 'x1', 'x2']);
  assert.equal(data.movimientos.find(x => x.id === 'e1').importe_minor, 2000);
  assert.equal(data.movimientos.find(x => x.id === 'x1').efecto_legacy, -1);
  assert.equal(data.movimientos.find(x => x.id === 'x2').efecto_legacy, 1);
  assert.equal(data.movimientos.find(x => x.id === 'x2').legacy_type, 'reversal');
});

test('no convierte el importe guardado manualmente de un objetivo en una aportación ficticia', () => {
  const data = storage.migrateLegacy(legacy, { today: '2026-12-01' });
  const goal = data.asignaciones.find(x => x.id === 'g1');
  assert.equal(goal.legacy_saved_pending_minor, 50000);
  assert.equal(goal.legacy_saved_confirmed, false);
  assert.equal(data.metadatos.migration_pending.length, 1);
});

test('no incorpora ingresos previstos al modelo de movimientos', () => {
  const data = storage.migrateLegacy(legacy);
  assert.equal(data.movimientos.some(x => x.descripcion === 'Ingreso previsto'), false);
  assert.equal(data.metadatos.legacy_plan_inputs.solo_informativo, true);
});

test('rechaza estructuras antiguas incompletas sin intentar repararlas silenciosamente', () => {
  assert.throws(() => storage.migrateLegacy({ version: 1, opening: {}, transactions: null }), /estructura v0.1.4/);
});

test('la vista de compatibilidad conserva los movimientos y objetivos migrados', () => {
  const data = storage.migrateLegacy(legacy);
  const view = storage.legacyView(data);
  assert.equal(view.transactions.length, legacy.transactions.length);
  assert.equal(view.transactions.find(x => x.id === 'a1').receivableAmount, 50);
  assert.equal(view.goals.find(x => x.id === 'g1').saved, 500);
});

test('acepta copias JSON originales v0.1.4 y las convierte sin sobrescribir datos', async () => {
  const result = await storage.validateBackup(JSON.stringify(legacy));
  assert.equal(result.migrated, true);
  assert.equal(result.data.schema_version, 2);
  assert.equal(result.summary.movimientos, legacy.transactions.length);
});

function installMemoryStorage() {
  const values = new Map();
  global.localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    clear() { values.clear(); }
  };
  return global.localStorage;
}

test('una instalación realmente nueva inicia sin cuentas predeterminadas', () => {
  installMemoryStorage();
  const view = storage.loadLegacyState({
    version:1,opening:{cash:0,card:0,eur:0,usd:0},transactions:[],goals:[],
    planInputs:{income:'',obligations:0}
  });
  assert.equal(storage.readCurrent().cuentas.length,0);
  assert.equal(view.transactions.length,0);
  delete global.localStorage;
});

test('migra el almacenamiento del dispositivo y conserva un snapshot anterior', () => {
  const local = installMemoryStorage();
  local.setItem(storage.KEYS.legacy, JSON.stringify(legacy));
  const view = storage.loadLegacyState();
  const current = JSON.parse(local.getItem(storage.KEYS.current));
  const snapshots = JSON.parse(local.getItem(storage.KEYS.snapshots));
  assert.equal(view.transactions.length, legacy.transactions.length);
  assert.equal(current.schema_version, 2);
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].motivo, 'Antes de migrar desde v0.1.4');
  delete global.localStorage;
});

test('el adaptador heredado conserva cuentas y categorías personalizadas', () => {
  installMemoryStorage();
  const state=storage.baseState('2026-12-01');
  state.cuentas=[
    {id:'account-cash',nombre:'Efectivo',moneda:'CUP',tipo:'efectivo',operativa:true,saldo_inicial_minor:100000,fecha_saldo_inicial:'2026-12-01',estado:'activa'},
    {id:'custom-wallet',nombre:'Billetera personal',moneda:'CUP',tipo:'billetera',operativa:false,saldo_inicial_minor:45000,fecha_saldo_inicial:'2026-12-01',estado:'activa'}
  ];
  state.categorias.push({id:'custom-category',nombre:'Gastos de mascota',personalizada:true,estado:'activa'});
  storage.saveState(state);
  const legacyView=storage.legacyView(state);
  legacyView.opening.cash=1250;
  storage.saveLegacyState(legacyView);
  const persisted=storage.readCurrent();
  assert.equal(persisted.cuentas.length,2);
  assert.equal(persisted.cuentas.find(a=>a.id==='account-cash').saldo_inicial_minor,125000);
  assert.equal(persisted.cuentas.find(a=>a.id==='custom-wallet').saldo_inicial_minor,45000);
  assert.equal(persisted.categorias.some(c=>c.id==='custom-category'),true);
});

test('restablecer datos crea snapshot y reactiva el asistente inicial', () => {
  installMemoryStorage();
  const state=storage.baseState('2026-12-01');
  state.cuentas.push({id:'custom-wallet',nombre:'Billetera personal',moneda:'CUP',tipo:'billetera',operativa:true,saldo_inicial_minor:50000,fecha_saldo_inicial:'2026-12-01',estado:'activa'});
  state.movimientos.push({id:'expense-1',tipo:'gasto',fecha:'2026-12-01',importe_minor:500,moneda:'CUP',descripcion:'Prueba',cuenta_id:'custom-wallet',estado:'vigente'});
  storage.saveState(state);
  const reset=storage.resetToInitial('2026-12-10');
  const snapshots=JSON.parse(global.localStorage.getItem(storage.KEYS.snapshots));
  assert.equal(reset.cuentas.length,0);
  assert.equal(reset.movimientos.length,0);
  assert.deepEqual(reset.metadatos.asistente_primer_uso,{paso:1,completado:false,iniciado:false,actualizado_en:reset.metadatos.asistente_primer_uso.actualizado_en});
  assert.equal(snapshots.length,1);
  assert.equal(snapshots[0].datos.cuentas[0].id,'custom-wallet');
  assert.equal(storage.readCurrent().metadatos.app_version,storage.APP_VERSION);
  delete global.localStorage;
});

test('exporta una copia con checksum y detecta modificaciones', async () => {
  const local = installMemoryStorage();
  const data = storage.migrateLegacy(legacy);
  local.setItem(storage.KEYS.current, JSON.stringify(data));
  const exported = await storage.exportBackup();
  const validated = await storage.validateBackup(exported);
  assert.equal(validated.data.schema_version, 2);
  assert.equal(JSON.parse(exported).app_version, storage.APP_VERSION);
  const altered = JSON.parse(exported);
  altered.datos.movimientos[0].importe_minor += 1;
  await assert.rejects(() => storage.validateBackup(JSON.stringify(altered)), /checksum SHA-256/);
  delete global.localStorage;
});

test('guarda estados v2 completos mediante la capa atómica', () => {
  installMemoryStorage();
  const state = storage.baseState('2026-12-01');
  storage.saveState(state);
  const persisted = storage.readCurrent();
  assert.equal(persisted.schema_version, 2);
  assert.equal(persisted.cuentas.length, 0);
  assert.equal(persisted.asignaciones.length, 3);
});

test('rechaza un estado v2 incompleto sin alterar el último estado válido', () => {
  installMemoryStorage();
  const state = storage.baseState('2026-12-01');
  storage.saveState(state);
  assert.throws(() => storage.saveState({ schema_version: 2, cuentas: [] }), /estructura v2 válida/);
  assert.equal(storage.readCurrent().cuentas.length, 0);
});

test('el adaptador heredado no degrada movimientos ni asignaciones v2 al guardar', () => {
  installMemoryStorage();
  const state = storage.baseState('2026-12-01');
  state.cuentas.push({id:'account-cash',nombre:'Efectivo',moneda:'CUP',tipo:'efectivo',operativa:true,saldo_inicial_minor:100000,fecha_saldo_inicial:'2026-12-01',estado:'activa'});
  state.asignaciones.push({
    id:'goal-v2',nombre:'Viaje',moneda:'EUR',tipo:'objetivo',estado:'activa',
    meta_minor:50000,prioridad:'alta',notas:'Prioridad alta'
  });
  state.movimientos.push({
    id:'contribution-v2',tipo:'aportacion',fecha:'2026-12-01',importe_minor:2500,
    moneda:'CUP',descripcion:'Aporte al fondo',estado:'vigente',asignacion_id:'allocation-emergency'
  });
  storage.saveState(state);
  const legacy = storage.legacyView(state);
  storage.saveLegacyState(legacy);
  const persisted = storage.readCurrent();
  assert.equal(persisted.movimientos.find(m=>m.id==='contribution-v2').tipo,'aportacion');
  assert.equal(persisted.asignaciones.find(a=>a.id==='goal-v2').prioridad,'alta');
  assert.equal(persisted.asignaciones.find(a=>a.id==='goal-v2').notas,'Prioridad alta');
});

test('rechaza copias con checksum correcto pero referencias financieras rotas', async () => {
  const local=installMemoryStorage();
  local.setItem(storage.KEYS.current,JSON.stringify(storage.migrateLegacy(legacy)));
  const backup=JSON.parse(await storage.exportBackup());
  backup.datos.movimientos[0].cuenta_id='cuenta-inexistente';
  const bytes=new TextEncoder().encode(JSON.stringify(backup.datos));
  const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  backup.checksum_sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  await assert.rejects(()=>storage.validateBackup(JSON.stringify(backup)),/referencia una cuenta inexistente/);
  delete global.localStorage;
});

test('rechaza identificadores duplicados en copias v2', async () => {
  const local=installMemoryStorage();
  local.setItem(storage.KEYS.current,JSON.stringify(storage.migrateLegacy(legacy)));
  const backup=JSON.parse(await storage.exportBackup());
  backup.datos.cuentas.push({...backup.datos.cuentas[0]});
  const bytes=new TextEncoder().encode(JSON.stringify(backup.datos));
  const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  backup.checksum_sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  await assert.rejects(()=>storage.validateBackup(JSON.stringify(backup)),/identificadores duplicados/);
  delete global.localStorage;
});

test('permite listar y recuperar snapshots sin perder el estado reemplazado', () => {
  const local=installMemoryStorage();
  const original=storage.migrateLegacy(legacy);
  local.setItem(storage.KEYS.current,JSON.stringify(original));
  storage.createSnapshot(original,'Antes de una prueba');
  const changed={...original,cuentas:original.cuentas.map(a=>a.id==='account-cash'?{...a,saldo_inicial_minor:999}:a)};
  storage.saveState(changed);
  assert.equal(storage.listSnapshots().length,1);
  const restored=storage.restoreSnapshot(0);
  assert.equal(restored.cuentas.find(a=>a.id==='account-cash').saldo_inicial_minor,100000);
  assert.equal(restored.metadatos.recuperado_de_snapshot.motivo,'Antes de una prueba');
  const snapshots=storage.listSnapshots();
  assert.equal(snapshots.length,2);
  assert.equal(snapshots[0].motivo,'Antes de recuperar una copia interna');
  delete global.localStorage;
});

test('migra y conserva el saldo inicial de USD sin exigirlo en copias antiguas', () => {
  const oldCopy=storage.migrateLegacy(legacy,{today:'2026-12-01'});
  assert.equal(oldCopy.cuentas.find(a=>a.id==='account-usd').saldo_inicial_minor,0);
  const updated={...legacy,opening:{...legacy.opening,usd:125.50}};
  const newCopy=storage.migrateLegacy(updated,{today:'2026-12-01'});
  assert.equal(newCopy.cuentas.find(a=>a.id==='account-usd').saldo_inicial_minor,12550);
  assert.equal(storage.legacyView(newCopy).opening.usd,125.5);
});


test('exporta, importa y restaura conciliaciones con diferencias positivas y negativas', async () => {
  const local = installMemoryStorage();
  const state = storage.baseState('2026-12-10');
  state.cuentas.push({
    id: 'cash-reconcile', nombre: 'Efectivo', moneda: 'CUP', tipo: 'efectivo',
    operativa: true, saldo_inicial_minor: 10000, fecha_saldo_inicial: '2026-12-10', estado: 'activa'
  });
  state.movimientos.push(
    { id: 'reconcile-positive', tipo: 'ajuste_conciliacion', fecha: '2026-12-10', importe_minor: 250, diferencia_minor: 250, moneda: 'CUP', descripcion: 'Diferencia positiva', estado: 'vigente', cuenta_id: 'cash-reconcile' },
    { id: 'reconcile-negative', tipo: 'ajuste_conciliacion', fecha: '2026-12-10', importe_minor: 125, diferencia_minor: -125, moneda: 'CUP', descripcion: 'Diferencia negativa', estado: 'vigente', cuenta_id: 'cash-reconcile' }
  );
  storage.saveState(state);
  const exported = await storage.exportBackup();
  const validated = await storage.validateBackup(exported);
  assert.equal(validated.data.movimientos[0].diferencia_minor, 250);
  assert.equal(validated.data.movimientos[1].diferencia_minor, -125);
  await storage.importBackup(exported);
  assert.equal(storage.readCurrent().movimientos[1].diferencia_minor, -125);
  storage.createSnapshot(storage.readCurrent(), 'Snapshot de conciliación');
  storage.saveState({ ...storage.readCurrent(), movimientos: [] });
  const restored = storage.restoreSnapshot(0);
  assert.equal(restored.movimientos[1].diferencia_minor, -125);
  delete global.localStorage;
});

test('rechaza diferencias de conciliación que no sean enteros seguros', async () => {
  const local = installMemoryStorage();
  const state = storage.baseState('2026-12-10');
  state.movimientos.push({
    id: 'invalid-reconcile', tipo: 'ajuste_conciliacion', fecha: '2026-12-10',
    importe_minor: 100, diferencia_minor: -1.5, moneda: 'CUP',
    descripcion: 'Diferencia inválida', estado: 'vigente'
  });
  local.setItem(storage.KEYS.current, JSON.stringify(state));
  const exported = JSON.parse(await storage.exportBackup());
  const bytes = new TextEncoder().encode(JSON.stringify(exported.datos));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  exported.checksum_sha256 = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  await assert.rejects(() => storage.validateBackup(JSON.stringify(exported)), /diferencia_minor.*importe inválido/);
  delete global.localStorage;
});


test('importa una copia y restaura exactamente el progreso del asistente guardado en ella', async () => {
  const local=installMemoryStorage();
  const backupState=storage.baseState('2026-12-01');
  backupState.metadatos.asistente_primer_uso={
    paso:5,completado:false,iniciado:true,actualizado_en:'2026-12-05T12:00:00.000Z'
  };
  storage.saveState(backupState);
  const backup=await storage.exportBackup();

  const current={...backupState,metadatos:{
    ...backupState.metadatos,
    asistente_primer_uso:{paso:8,completado:false,iniciado:true,actualizado_en:'2026-12-06T12:00:00.000Z'}
  }};
  storage.saveState(current);

  const imported=await storage.importBackup(backup);
  assert.deepEqual(imported.legacy && storage.readCurrent().metadatos.asistente_primer_uso,backupState.metadatos.asistente_primer_uso);
  const snapshots=JSON.parse(local.getItem(storage.KEYS.snapshots));
  assert.equal(snapshots[0].motivo,'Antes de importar una copia');
  assert.equal(snapshots[0].datos.metadatos.asistente_primer_uso.paso,8);
  delete global.localStorage;
});

test('una importación inválida no crea snapshots ni modifica el estado actual', async () => {
  const local=installMemoryStorage();
  const state=storage.baseState('2026-12-01');
  state.metadatos.asistente_primer_uso={
    paso:3,completado:false,iniciado:true,actualizado_en:'2026-12-05T12:00:00.000Z'
  };
  storage.saveState(state);
  const before=JSON.stringify(storage.readCurrent());
  await assert.rejects(()=>storage.importBackup('{copia inválida'),/JSON|copia/i);
  assert.equal(JSON.stringify(storage.readCurrent()),before);
  assert.equal(storage.listSnapshots().length,0);
  delete global.localStorage;
});


test('restablecer reinicia el asistente sin perder el progreso anterior recuperable', () => {
  const local=installMemoryStorage();
  const state=storage.baseState('2026-12-01');
  state.cuentas.push({
    id:'cash-before-reset',nombre:'Efectivo',moneda:'CUP',tipo:'efectivo',
    operativa:true,saldo_inicial_minor:87500,fecha_saldo_inicial:'2026-12-01',estado:'activa'
  });
  state.metadatos.asistente_primer_uso={
    paso:6,completado:false,iniciado:true,actualizado_en:'2026-12-05T12:00:00.000Z'
  };
  storage.saveState(state);

  const fresh=storage.resetToInitial('2026-12-11');
  assert.equal(fresh.cuentas.length,0);
  assert.deepEqual(fresh.metadatos.asistente_primer_uso,{
    paso:1,completado:false,iniciado:false,actualizado_en:fresh.metadatos.asistente_primer_uso.actualizado_en
  });
  assert.equal(storage.listSnapshots()[0].motivo,'Antes de restablecer todos los datos');
  assert.equal(storage.readCurrent().metadatos.asistente_primer_uso.paso,1);

  const restored=storage.restoreSnapshot(0);
  assert.equal(restored.cuentas[0].saldo_inicial_minor,87500);
  assert.equal(restored.metadatos.asistente_primer_uso.paso,6);
  assert.equal(restored.metadatos.asistente_primer_uso.completado,false);
  assert.ok(restored.metadatos.recuperado_de_snapshot);
  delete global.localStorage;
});

test('el resumen de una copia v2 incluye esquema, versión y fecha de inicio real', async()=>{
 installMemoryStorage();
 const data=storage.baseState('2026-12-01');
 data.metadatos.fecha_inicio_real='2026-12-05';
 storage.saveState(data);
 const content=await storage.exportBackup();
 const validated=await storage.validateBackup(content);
 assert.equal(validated.summary.schema_version,2);
 assert.equal(validated.summary.app_version,'0.2.0-alpha.102');
 assert.equal(validated.summary.fecha_inicio_real,'2026-12-05');
 delete global.localStorage;
});
