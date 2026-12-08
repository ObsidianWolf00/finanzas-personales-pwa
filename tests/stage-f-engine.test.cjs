const test=require('node:test');
const assert=require('node:assert/strict');
const storage=require('../data-layer');
const finance=require('../finance-engine');
const stageC=require('../stage-c-engine');
require('../stage-d-engine');
require('../stage-d-debt-engine');
require('../stage-e-engine');
const stageF=require('../stage-f-engine');
function fixture(){
 let s=storage.baseState('2026-12-01');
 s.cuentas=[{id:'account-cash',nombre:'Efectivo',moneda:'CUP',tipo:'efectivo',operativa:true,saldo_inicial_minor:100000,fecha_saldo_inicial:'2026-12-01',estado:'activa'}];
 s.asignaciones.push({id:'goal-trip',nombre:'Viaje',tipo:'objetivo',moneda:'CUP',estado:'activa',meta_minor:30000,prioridad:'media'});
 s=finance.appendMovement(s,{id:'save-trip',tipo:'aportacion',fecha:'2026-11-20',importe_minor:40000,moneda:'CUP',descripcion:'Ahorro para viaje',asignacion_id:'goal-trip',estado:'vigente'});
 return s;
}
test('pausar y reanudar un objetivo conserva íntegro el saldo reservado',()=>{
 const s=fixture(),paused=stageF.setGoalStatus(s,'goal-trip','pausada');
 assert.equal(stageF.balanceOf(paused,'goal-trip'),40000);
 assert.equal(paused.asignaciones.find(x=>x.id==='goal-trip').estado,'pausada');
 const resumed=stageF.setGoalStatus(paused,'goal-trip','activa');
 assert.equal(resumed.asignaciones.find(x=>x.id==='goal-trip').estado,'activa');
 assert.equal(resumed.movimientos.length,s.movimientos.length);
});
test('no permite marcar cumplido un objetivo por debajo de su meta',()=>{
 const s=fixture();s.asignaciones=s.asignaciones.map(x=>x.id==='goal-trip'?{...x,meta_minor:50000}:x);
 assert.throws(()=>stageF.setGoalStatus(s,'goal-trip','cumplida'),/no alcanza su meta/);
});
test('reducir la meta no retira dinero y puede completar el objetivo',()=>{
 const s=fixture(),next=stageF.updateGoal(s,'goal-trip',{meta_minor:35000,prioridad:'alta'});
 assert.equal(stageF.balanceOf(next,'goal-trip'),40000);
 assert.equal(next.asignaciones.find(x=>x.id==='goal-trip').estado,'cumplida');
 assert.equal(next.movimientos.length,s.movimientos.length);
});
test('cancelar y reasignar a ahorro libre conserva el patrimonio y libera el objetivo',()=>{
 const s=fixture(),before=finance.calculateBalances(s);
 const result=stageF.cancelGoal(s,'goal-trip','ahorro_libre',{fecha:'2026-12-01',withdrawal_id:'withdraw-1',contribution_id:'contribution-1'});
 const after=finance.calculateBalances(result.state);
 assert.equal(result.importe_minor,40000);
 assert.equal(after.asignaciones['goal-trip']||0,0);
 assert.equal(after.asignaciones['allocation-free'],40000);
 assert.equal(after.dinero_operativo_CUP,before.dinero_operativo_CUP);
 assert.equal(after.patrimonio_neto.CUP,before.patrimonio_neto.CUP);
 assert.equal(result.state.asignaciones.find(x=>x.id==='goal-trip').estado,'cancelada');
});
test('cancelar y liberar el saldo lo devuelve al dinero operativo',()=>{
 const s=fixture(),before=finance.calculateBalances(s);
 const result=stageF.cancelGoal(s,'goal-trip','liberar',{fecha:'2026-12-01',withdrawal_id:'withdraw-2'});
 const after=finance.calculateBalances(result.state);
 assert.equal(after.dinero_operativo_CUP,before.dinero_operativo_CUP+40000);
 assert.equal(after.patrimonio_neto.CUP,before.patrimonio_neto.CUP);
});
test('cancelar y reasignar a otro objetivo mueve el saldo sin crear dinero',()=>{
 let s=fixture();
 s.asignaciones.push({id:'goal-car',nombre:'Auto',tipo:'objetivo',moneda:'CUP',estado:'activa',meta_minor:100000,prioridad:'baja'});
 const result=stageF.cancelGoal(s,'goal-trip','objetivo',{target_id:'goal-car',fecha:'2026-12-01',withdrawal_id:'withdraw-3',contribution_id:'contribution-3'});
 assert.equal(stageF.balanceOf(result.state,'goal-car'),40000);
 assert.equal(stageF.balanceOf(result.state,'goal-trip'),0);
 assert.equal(finance.calculateBalances(result.state).patrimonio_neto.CUP,100000);
});
test('usar objetivo cumplido registra retirada y no crea gasto ficticio',()=>{
 const s=fixture();
 const result=stageF.useGoalForPurpose(s,'goal-trip',{fecha:'2026-12-01',importe_minor:30000,withdrawal_id:'use-1'});
 assert.equal(result.importe_minor,30000);
 assert.equal(stageF.balanceOf(result.state,'goal-trip'),10000);
 assert.equal(result.state.movimientos.at(-1).tipo,'retirada');
 assert.equal(result.state.movimientos.some(x=>x.tipo==='gasto'&&x.descripcion.includes('Viaje')),false);
});
test('no permite archivar objetivos con saldo ni objetivos activos',()=>{
 assert.throws(()=>stageF.archiveGoal(fixture(),'goal-trip'),/dinero reservado/);
 const empty={...fixture(),movimientos:[]};
 assert.throws(()=>stageF.archiveGoal(empty,'goal-trip'),/completa o cancela/);
});
test('archivar un objetivo cancelado sin saldo conserva el historial',()=>{
 const s=fixture(),cancelled=stageF.cancelGoal(s,'goal-trip','liberar',{fecha:'2026-12-01'}).state;
 const archived=stageF.archiveGoal(cancelled,'goal-trip');
 assert.equal(archived.asignaciones.find(x=>x.id==='goal-trip').estado,'archivada');
 assert.equal(archived.movimientos.length,s.movimientos.length+1);
});

test('sincroniza como cumplido un objetivo cuyo saldo alcanza la meta',()=>{
 const s=fixture();
 const next=stageF.syncGoalCompletion(s);
 assert.equal(next.asignaciones.find(x=>x.id==='goal-trip').estado,'cumplida');
 assert.equal(next.movimientos.length,s.movimientos.length);
});
test('no modifica objetivos que no alcanzan su meta ni crea escrituras innecesarias',()=>{
 const s=fixture();
 s.asignaciones=s.asignaciones.map(x=>x.id==='goal-trip'?{...x,meta_minor:50000}:x);
 assert.equal(stageF.syncGoalCompletion(s),s);
});
test('rechaza reasignar a un objetivo de otra moneda',()=>{
 const s=fixture();
 s.asignaciones.push({id:'goal-eur',nombre:'Viaje EUR',tipo:'objetivo',moneda:'EUR',estado:'activa',meta_minor:10000});
 assert.throws(()=>stageF.cancelGoal(s,'goal-trip','objetivo',{target_id:'goal-eur'}),/monedas distintas/);
});

test('al cerrar un período calcula el sobrante con el plan anterior sin contarlo como ingreso',()=>{
 let s=fixture();
 s.periodos=[{id:'period-before',inicio:'2026-11-04',mes_cobro:'2026-11',cierre:null}];
 const cash=s.cuentas.find(x=>x.id==='account-cash');
 const result=stageC.registerPrimaryIncome(s,{fecha:'2026-12-08',mes_cobro:'2026-12',hoy:'2026-12-08',importe_minor:50000,cuenta_id:cash.id},finance);
 const closed=result.state.periodos.find(x=>x.id==='period-before');
 assert.equal(closed.resumen.sobrante_minor,60000);
 assert.equal(closed.resumen.ingresos_minor,0);
 assert.equal(closed.resumen.ingresos_por_moneda_minor.CUP||0,0);
 assert.equal(result.state.movimientos.at(-1).importe_minor,50000);
});

test('el resumen compara referencia mensual estimada con pagos recurrentes reales sin sumarlos',()=>{
 let s=fixture();
 s.recurrentes.push({id:'rec-data',nombre:'Datos móviles',importe_minor:10000,moneda:'CUP',frecuencia:'mensual',estado:'activo',variabilidad_pct:0});
 s.movimientos.push({id:'rec-paid',tipo:'gasto',estado:'vigente',fecha:'2026-11-25',importe_minor:9000,moneda:'CUP',descripcion:'Datos móviles',recurrente_id:'rec-data'});
 const summary=stageC.summarizePeriod(s,'2026-11-01','2026-12-01');
 const row=summary.recurrentes_previsto_vs_real.find(x=>x.recurrente_id==='rec-data');
 assert.equal(row.previsto_mensual_minor,10000);
 assert.equal(row.pagado_en_periodo_minor,9000);
 assert.equal(row.cantidad_pagos,1);
});
test('rechaza una fecha objetivo que tiene formato pero no existe',()=>{
 const s=fixture();
 assert.throws(()=>stageF.updateGoal(s,'goal-trip',{fecha_objetivo:'2026-02-30'}),/no existe/);
});

test('un uso parcial conserva el estado cumplido cuando ya se alcanzó la meta',()=>{
 const s=fixture();
 const result=stageF.useGoalForPurpose(s,'goal-trip',{fecha:'2026-12-01',importe_minor:10000,withdrawal_id:'use-partial'});
 assert.equal(stageF.balanceOf(result.state,'goal-trip'),30000);
 assert.equal(result.state.asignaciones.find(x=>x.id==='goal-trip').estado,'cumplida');
});

test('registra acontecimientos de ciclo de vida sin crear movimientos financieros',()=>{
 const s=fixture(),paused=stageF.setGoalStatus(s,'goal-trip','pausada');
 assert.equal(paused.asignaciones.find(x=>x.id==='goal-trip').historial_estado.at(-1).tipo,'pausado');
 const resumed=stageF.setGoalStatus(paused,'goal-trip','activa');
 assert.equal(resumed.asignaciones.find(x=>x.id==='goal-trip').historial_estado.at(-1).tipo,'reanudad');
 assert.equal(resumed.movimientos.length,s.movimientos.length);
});
test('archivar conserva el motivo de cancelación como procedencia',()=>{
 const cancelled=stageF.cancelGoal(fixture(),'goal-trip','liberar',{fecha:'2026-12-01'}).state;
 const archived=stageF.archiveGoal(cancelled,'goal-trip'),goal=archived.asignaciones.find(x=>x.id==='goal-trip');
 assert.equal(goal.archive_reason,'cancelled');
 assert.equal(goal.historial_estado.at(-1).tipo,'archivado');
});
test('archivar un objetivo cumplido exige que la reserva se haya utilizado',()=>{
 let s=stageF.updateGoal(fixture(),'goal-trip',{meta_minor:40000});
 const withoutFunds={...s,movimientos:s.movimientos.filter(m=>m.asignacion_id!=='goal-trip')};
 assert.throws(()=>stageF.archiveGoal(withoutFunds,'goal-trip'),/utiliza su reserva/);
 s=stageF.useGoalForPurpose(s,'goal-trip',{fecha:'2026-12-01',importe_minor:40000}).state;
 const archived=stageF.archiveGoal(s,'goal-trip'),goal=archived.asignaciones.find(x=>x.id==='goal-trip');
 assert.equal(goal.archive_reason,'completed_used');
 assert.equal(goal.ultimo_uso.importe_minor,40000);
});
