// D2 — motor de deudas y obligaciones
const test=require('node:test');const assert=require('node:assert/strict');
const storage=require('../data-layer.js');const finance=require('../finance-engine.js');const debtEngine=require('../stage-d-debt-engine.js');
function fixture(){const s=storage.baseState('2026-12-01');s.cuentas=[{id:'account-cash',nombre:'Efectivo',moneda:'CUP',tipo:'efectivo',operativa:true,saldo_inicial_minor:100000,fecha_saldo_inicial:'2026-12-01',estado:'activa'}];return s}
function debt(fields={}){return {id:'debt-1',acreedor:'Acreedor de prueba',tipo:'deuda_real',moneda:'CUP',importe_original_minor:10000,fecha_registro:'2026-12-01',fecha_limite:'2026-12-20',prioridad:'media',cuota_minor:2000,cuota_frecuencia:'mensual',cuota_proxima_fecha:'2026-12-10',notas:'',...fields}}
function addDebt(s,fields={}){return debtEngine.saveDebt(s,debt(fields))}
test('valida datos obligatorios y cuota',()=>{
 const s=fixture();assert.throws(()=>debtEngine.saveDebt(s,debt({acreedor:''})),/acreedor/);
 assert.throws(()=>debtEngine.saveDebt(s,debt({moneda:'GBP'})),/moneda/);
 assert.throws(()=>debtEngine.saveDebt(s,debt({cuota_frecuencia:'cada_n_dias',cuota_n_dias:0})),/intervalo/);
});
test('calcula saldo y estado derivados a partir de pagos reales',()=>{
 let s=addDebt(fixture());s=debtEngine.registerPayment(s,'debt-1',{id:'p1',fecha:'2026-12-02',importe_minor:3000,cuenta_id:'account-cash'});
 const d=debtEngine.deriveDebt(s,s.deudas[0],'2026-12-02','2026-12-10');
 assert.equal(d.saldo_pendiente_minor,7000);assert.equal(d.total_pagado_minor,3000);assert.equal(d.estado_derivado,'parcial');
});
test('una cuota parcial pide confirmación y solo avanza si el usuario la acepta',()=>{
 let s=addDebt(fixture());
 const pending=debtEngine.registerPayment(s,'debt-1',{id:'p0',fecha:'2026-12-02',importe_minor:1000,cuenta_id:'account-cash'});
 assert.equal(pending.requires_installment_confirmation,true);
 s=debtEngine.registerPayment(s,'debt-1',{id:'p1',fecha:'2026-12-02',importe_minor:1000,cuenta_id:'account-cash',cuenta_como_cuota:false});
 assert.equal(s.deudas[0].cuota_proxima_fecha,'2026-12-10');
 s=debtEngine.registerPayment(s,'debt-1',{id:'p2',fecha:'2026-12-03',hoy:'2026-12-03',importe_minor:1000,cuenta_id:'account-cash',cuenta_como_cuota:true});
 assert.equal(s.deudas[0].cuota_proxima_fecha,'2027-01-10');
 s=finance.cancelMovement(s,'p2','Prueba');
 assert.equal(s.deudas[0].cuota_proxima_fecha,'2026-12-10');
});
test('un pago igual o superior a la cuota avanza automáticamente',()=>{
 let s=addDebt(fixture());s=debtEngine.registerPayment(s,'debt-1',{id:'p1',fecha:'2026-12-10',hoy:'2026-12-10',importe_minor:2500,cuenta_id:'account-cash'});
 assert.equal(s.deudas[0].cuota_proxima_fecha,'2027-01-10');
});
test('bloquea pagos superiores al saldo pendiente y pagos en otra moneda',()=>{
 let s=addDebt(fixture());
 assert.throws(()=>debtEngine.registerPayment(s,'debt-1',{id:'p1',fecha:'2026-12-02',importe_minor:11000,cuenta_id:'account-cash'}),/supera el saldo/);
 s.deudas[0]={...s.deudas[0],moneda:'EUR'};
 assert.throws(()=>debtEngine.registerPayment(s,'debt-1',{id:'p2',fecha:'2026-12-02',importe_minor:1000,cuenta_id:'account-cash'}),/moneda/);
});
test('compromete el saldo completo si es urgente y solo cuotas si no lo es',()=>{
 let s=addDebt(fixture(),{fecha_limite:'2026-12-20',cuota_proxima_fecha:'2026-12-05'});
 assert.equal(debtEngine.commitments(s,'2026-12-02','2026-12-10').total_minor,2000);
 s.deudas[0]={...s.deudas[0],fecha_limite:'2026-12-10'};
 assert.equal(debtEngine.commitments(s,'2026-12-02','2026-12-10').total_minor,10000);
});
test('compromiso condicionado es informativo y no entra en pagos comprometidos',()=>{
 let s=addDebt(fixture(),{tipo:'compromiso_condicionado',fecha_limite:'2026-11-01'});
 const d=debtEngine.deriveDebt(s,s.deudas[0],'2026-12-02','2026-12-10');
 assert.equal(d.informativo,true);assert.equal(d.vencida,false);
 assert.equal(debtEngine.commitments(s,'2026-12-02','2026-12-10').total_minor,0);
 assert.throws(()=>debtEngine.registerPayment(s,'debt-1',{id:'p1',fecha:'2026-12-02',importe_minor:1000,cuenta_id:'account-cash'}),/no admite pagos/);
});
test('la cuota mensual conserva el día ancla al pasar por febrero',()=>{
 let s=addDebt(fixture(),{cuota_proxima_fecha:'2027-01-31'});
 assert.equal(s.deudas[0].cuota_dia_mes,31);
 assert.equal(debtEngine.nextInstallmentDate(s.deudas[0],'2027-02-28'),'2027-03-31');
});
test('condonar exige motivo y excluye el saldo restante del patrimonio',()=>{
 let s=addDebt(fixture());
 assert.throws(()=>debtEngine.cancelDebt(s,'debt-1',''),/motivo/);
 const before=require('../finance-engine.js').calculateBalances(s).patrimonio_neto.CUP;
 s=debtEngine.cancelDebt(s,'debt-1','Condonación acordada');
 assert.equal(s.deudas[0].estado,'cancelada');
 const cancelled=debtEngine.deriveDebt(s,s.deudas[0],'2026-12-02','2026-12-10');
 assert.equal(cancelled.saldo_pendiente_minor,0);assert.equal(cancelled.importe_condonado_minor,10000);
 assert.equal(require('../finance-engine.js').calculateBalances(s).patrimonio_neto.CUP,before+10000);
});
test('edición no permite reducir el importe por debajo de lo ya pagado',()=>{
 let s=addDebt(fixture());s=debtEngine.registerPayment(s,'debt-1',{id:'p1',fecha:'2026-12-02',importe_minor:4000,cuenta_id:'account-cash'});
 assert.throws(()=>debtEngine.saveDebt(s,{...s.deudas[0],importe_original_minor:3000}),/pagos ya realizados/);
});

test('protege la programación de cuotas ante edición o reversión del pago',()=>{
 let s=addDebt(fixture());s=debtEngine.registerPayment(s,'debt-1',{id:'p1',fecha:'2026-12-10',hoy:'2026-12-10',importe_minor:2000,cuenta_id:'account-cash'});
 assert.throws(()=>finance.reverseMovement(s,'p1',{id:'rev1'}),/Anula el pago/);
 assert.throws(()=>finance.editMovement(s,'p1',{importe_minor:1500}),/Anula el pago/);
});

test('no permite registrar pagos de deuda con fecha futura',()=>{
 let s=addDebt(fixture());
 assert.throws(()=>debtEngine.registerPayment(s,'debt-1',{id:'future',fecha:'2026-12-03',hoy:'2026-12-02',importe_minor:1000,cuenta_id:'account-cash'}),/todavía no has realizado/);
});
