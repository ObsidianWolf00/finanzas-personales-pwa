const test=require('node:test');const assert=require('node:assert/strict');const storage=require('../data-layer.js');require('../finance-engine.js');const stage=require('../stage-d-engine.js');
function fixture(){const s=storage.baseState('2026-12-01');s.cuentas=[{id:'account-cash',nombre:'Efectivo',moneda:'CUP',tipo:'efectivo',operativa:true,saldo_inicial_minor:100000,fecha_saldo_inicial:'2026-12-01',estado:'activa'}];return s}
function recurring(s,fields={}){return {id:'r1',nombre:'Almuerzo',categoria_id:s.categorias.find(x=>x.nombre==='Alimentación').id,moneda:'CUP',importe_minor:2000,frecuencia:'laboral',proxima_fecha:'2026-12-01',naturaleza:'esencial',estado:'activo',variabilidad_pct:0,...fields}}
test('ocurrencias laborales respetan días habituales y excepciones',()=>{const s=fixture();s.config.excepciones_laborales=[{fecha_inicio:'2026-12-02',fecha_fin:'2026-12-02',tipo:'no_trabajado'},{fecha_inicio:'2026-12-05',fecha_fin:'2026-12-05',tipo:'trabajado'}];s.recurrentes=[recurring(s)];assert.deepEqual(stage.calculateOccurrences(s,'2026-12-01','2026-12-07').map(x=>x.fecha),['2026-12-01','2026-12-03','2026-12-04','2026-12-05','2026-12-07']);});
test('compromiso incluye variabilidad porcentual',()=>{const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10,variabilidad_pct:10})];assert.equal(stage.calculateOccurrences(s,'2026-12-01','2026-12-31')[0].importe_minor,2200);});
test('frecuencia mensual limita al último día del mes',()=>{const s=fixture();const r=recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-01-31',dia_mes:31});assert.equal(stage.nextDate(r,'2026-01-31'),'2026-02-28');});
test('frecuencia cada N días y mensualización',()=>{const s=fixture();const r=recurring(s,{frecuencia:'cada_n_dias',n_dias:10,proxima_fecha:'2026-12-01'});assert.equal(stage.nextDate(r,r.proxima_fecha),'2026-12-11');assert.equal(stage.monthlyEstimate(r,s.config),6000);});
test('ocurrencia mensual vencida conserva su fecha original sin crear movimiento',()=>{const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-11-20',dia_mes:20})];const x=stage.calculateOccurrences(s,'2026-12-01','2026-12-31');assert.equal(x[0].fecha,'2026-11-20');assert.equal(x[0].vencida,true);assert.equal(s.movimientos.length,0);});
test('un pago vinculado suprime la ocurrencia diaria de ese día',()=>{const s=fixture();s.recurrentes=[recurring(s)];s.movimientos.push({id:'m1',tipo:'gasto',estado:'vigente',fecha:'2026-12-01',recurrente_id:'r1'});assert.equal(stage.calculateOccurrences(s,'2026-12-01','2026-12-01').length,0);});
test('registrar pago vincula movimiento y avanza próxima fecha no diaria',()=>{const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];const n=stage.applyPayment(s,'r1',{id:'m2',fecha:'2026-12-10',hoy:'2026-12-10',importe_minor:2100,cuenta_id:'account-cash'});assert.equal(n.movimientos[0].recurrente_id,'r1');assert.equal(n.movimientos[0].proxima_fecha_previa,'2026-12-10');assert.equal(n.recurrentes[0].proxima_fecha,'2027-01-10');});
test('omitir vencido avanza sin registrar gasto',()=>{const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-11-10',dia_mes:10})];const n=stage.skipOccurrence(s,'r1','2026-12-01');assert.equal(n.recurrentes[0].proxima_fecha,'2026-12-10');assert.equal(n.movimientos.length,0);});

test('anular un pago vinculado restaura la fecha y no retrocede pagos posteriores',()=>{const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];let n=stage.applyPayment(s,'r1',{id:'pay1',fecha:'2026-12-10',hoy:'2026-12-10',importe_minor:2000,cuenta_id:'account-cash'});n=stage.applyPayment(n,'r1',{id:'pay2',fecha:'2027-01-10',hoy:'2027-01-10',importe_minor:2000,cuenta_id:'account-cash'});n=storage&&require('../finance-engine.js').cancelMovement(n,'pay1','error');assert.equal(n.recurrentes[0].proxima_fecha,'2027-02-10');n=require('../finance-engine.js').cancelMovement(n,'pay2','error');assert.equal(n.recurrentes[0].proxima_fecha,'2026-12-10');});

test('frecuencia semanal respeta dia_semana desde proxima_fecha',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'semanal',proxima_fecha:'2026-12-02',dia_semana:1})];
 assert.deepEqual(stage.calculateOccurrences(s,'2026-12-01','2026-12-20').map(x=>x.fecha),['2026-12-07','2026-12-14']);
});
test('pagar recurrente semanal avanza desde la ocurrencia real y conserva la fecha previa',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'semanal',proxima_fecha:'2026-12-02',dia_semana:1})];
 const n=stage.applyPayment(s,'r1',{id:'weekly-pay',fecha:'2026-12-07',hoy:'2026-12-07',importe_minor:2000,cuenta_id:'account-cash'});
 assert.equal(n.movimientos[0].proxima_fecha_previa,'2026-12-02');
 assert.equal(n.movimientos[0].proxima_fecha_cubierta,'2026-12-07');
 assert.equal(n.recurrentes[0].proxima_fecha,'2026-12-14');
});
test('vincular un gasto existente cubre la ocurrencia y permite restaurarla al anular',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 s.movimientos.push({id:'existing-expense',tipo:'gasto',fecha:'2026-12-10',importe_minor:1800,moneda:'CUP',descripcion:'Almuerzo pagado',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'});
 const linked=stage.linkExistingPayment(s,'r1','existing-expense','2026-12-10');
 assert.equal(linked.movimientos[0].recurrente_id,'r1');
 assert.equal(linked.movimientos[0].proxima_fecha_previa,'2026-12-10');
 assert.equal(linked.recurrentes[0].proxima_fecha,'2027-01-10');
 const restored=require('../finance-engine.js').cancelMovement(linked,'existing-expense','Prueba');
 assert.equal(restored.recurrentes[0].proxima_fecha,'2026-12-10');
});
test('no permite vincular un gasto ya asociado o de otra moneda',()=>{
 const s=fixture();s.recurrentes=[recurring(s)];
 s.movimientos.push({id:'linked',tipo:'gasto',fecha:'2026-12-01',importe_minor:2000,moneda:'CUP',descripcion:'Ya vinculado',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente',recurrente_id:'other'});
 assert.throws(()=>stage.linkExistingPayment(s,'r1','linked'),/ya está vinculado/);
 s.movimientos[0]={...s.movimientos[0],recurrente_id:null,moneda:'EUR'};
 assert.throws(()=>stage.linkExistingPayment(s,'r1','linked'),/moneda/);
});

test('no permite registrar pagos recurrentes con fecha futura',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 assert.throws(()=>stage.applyPayment(s,'r1',{id:'future-pay',fecha:'2026-12-03',hoy:'2026-12-02',importe_minor:2000,cuenta_id:'account-cash'}),/todavía no has realizado/);
});

test('pago anticipado cubre explícitamente una ocurrencia futura sin ocultar las anteriores',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 const paid=stage.applyPayment(s,'r1',{id:'advance-pay',fecha:'2026-12-03',hoy:'2026-12-03',ocurrencia_fecha:'2027-02-10',importe_minor:2000,cuenta_id:'account-cash'});
 assert.equal(paid.movimientos[0].fecha,'2026-12-03');
 assert.equal(paid.movimientos[0].proxima_fecha_cubierta,'2027-02-10');
 assert.equal(paid.recurrentes[0].proxima_fecha,'2026-12-10');
 assert.deepEqual(stage.calculateOccurrences(paid,'2026-12-01','2027-03-31').map(x=>x.fecha),['2026-12-10','2027-01-10','2027-03-10']);
});
test('pago anticipado no puede duplicar la misma ocurrencia',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 const paid=stage.applyPayment(s,'r1',{id:'advance-pay',fecha:'2026-12-03',hoy:'2026-12-03',ocurrencia_fecha:'2027-01-10',importe_minor:2000,cuenta_id:'account-cash'});
 assert.throws(()=>stage.applyPayment(paid,'r1',{id:'duplicate',fecha:'2026-12-04',hoy:'2026-12-04',ocurrencia_fecha:'2027-01-10',importe_minor:2000,cuenta_id:'account-cash'}),/ya tiene un pago/);
});
test('pagar la ocurrencia actual después de una futura anticipada conserva el hueco pagado',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 let n=stage.applyPayment(s,'r1',{id:'future',fecha:'2026-12-03',hoy:'2026-12-03',ocurrencia_fecha:'2027-01-10',importe_minor:2000,cuenta_id:'account-cash'});
 n=stage.applyPayment(n,'r1',{id:'current',fecha:'2026-12-10',hoy:'2026-12-10',importe_minor:2000,cuenta_id:'account-cash'});
 assert.deepEqual(stage.calculateOccurrences(n,'2026-12-01','2027-02-28').map(x=>x.fecha),['2027-02-10']);
});


test('vincular gasto existente a una ocurrencia futura conserva la próxima ocurrencia pendiente',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 s.movimientos.push({id:'future-existing-expense',tipo:'gasto',fecha:'2026-12-03',importe_minor:1800,moneda:'CUP',descripcion:'Pago anticipado',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'});
 const linked=stage.linkExistingPayment(s,'r1','future-existing-expense','2026-12-03','2027-01-10');
 assert.equal(linked.movimientos[0].fecha,'2026-12-03');
 assert.equal(linked.movimientos[0].proxima_fecha_cubierta,'2027-01-10');
 assert.equal(linked.recurrentes[0].proxima_fecha,'2026-12-10');
 assert.deepEqual(stage.calculateOccurrences(linked,'2026-12-01','2027-02-28').map(x=>x.fecha),['2026-12-10','2027-02-10']);
});
test('vincular primero una ocurrencia futura y después la actual evita duplicar la futura',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 s.movimientos.push(
  {id:'future-expense',tipo:'gasto',fecha:'2026-12-03',importe_minor:1800,moneda:'CUP',descripcion:'Pago futuro',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'},
  {id:'current-expense',tipo:'gasto',fecha:'2026-12-10',importe_minor:1900,moneda:'CUP',descripcion:'Pago actual',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'}
 );
 let n=stage.linkExistingPayment(s,'r1','future-expense','2026-12-03','2027-01-10');
 n=stage.linkExistingPayment(n,'r1','current-expense','2026-12-10','2026-12-10');
 assert.equal(n.recurrentes[0].proxima_fecha,'2027-01-10');
 assert.deepEqual(stage.calculateOccurrences(n,'2026-12-01','2027-02-28').map(x=>x.fecha),['2027-02-10']);
});
test('no permite vincular ocurrencia futura que no respeta la frecuencia ni duplicar una ya cubierta',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 s.movimientos.push({id:'existing-future',tipo:'gasto',fecha:'2026-12-03',importe_minor:1800,moneda:'CUP',descripcion:'Pago',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'});
 assert.throws(()=>stage.linkExistingPayment(s,'r1','existing-future','2026-12-03','2027-01-11'),/no corresponde/);
 const linked=stage.linkExistingPayment(s,'r1','existing-future','2026-12-03','2027-01-10');
 const duplicateState={...linked,movimientos:[...linked.movimientos,{id:'duplicate-expense',tipo:'gasto',fecha:'2026-12-04',importe_minor:1800,moneda:'CUP',descripcion:'Otro pago',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'}]};
 assert.throws(()=>stage.linkExistingPayment(duplicateState,'r1','duplicate-expense','2026-12-04','2027-01-10'),/ya tiene un pago/);
});


test('anular la ocurrencia actual no salta una futura que ya estaba pagada',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 s.movimientos.push(
  {id:'future-first',tipo:'gasto',fecha:'2026-12-03',importe_minor:1800,moneda:'CUP',descripcion:'Pago futuro',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'},
  {id:'current-second',tipo:'gasto',fecha:'2026-12-10',importe_minor:1900,moneda:'CUP',descripcion:'Pago actual',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'}
 );
 let n=stage.linkExistingPayment(s,'r1','future-first','2026-12-03','2027-01-10');
 n=stage.linkExistingPayment(n,'r1','current-second','2026-12-10','2026-12-10');
 n=require('../finance-engine.js').cancelMovement(n,'current-second','Anulación de prueba');
 assert.equal(n.recurrentes[0].proxima_fecha,'2026-12-10');
 assert.deepEqual(stage.calculateOccurrences(n,'2026-12-01','2027-02-28').map(x=>x.fecha),['2026-12-10','2027-02-10']);
});
test('anular el pago anticipado mantiene el avance de la ocurrencia actual ya pagada',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-12-10',dia_mes:10})];
 s.movimientos.push(
  {id:'future-first',tipo:'gasto',fecha:'2026-12-03',importe_minor:1800,moneda:'CUP',descripcion:'Pago futuro',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'},
  {id:'current-second',tipo:'gasto',fecha:'2026-12-10',importe_minor:1900,moneda:'CUP',descripcion:'Pago actual',cuenta_id:'account-cash',categoria_id:s.recurrentes[0].categoria_id,naturaleza:'esencial',estado:'vigente'}
 );
 let n=stage.linkExistingPayment(s,'r1','future-first','2026-12-03','2027-01-10');
 n=stage.linkExistingPayment(n,'r1','current-second','2026-12-10','2026-12-10');
 n=require('../finance-engine.js').cancelMovement(n,'future-first','Anulación de prueba');
 assert.equal(n.recurrentes[0].proxima_fecha,'2027-01-10');
 assert.deepEqual(stage.calculateOccurrences(n,'2026-12-01','2027-02-28').map(x=>x.fecha),['2027-01-10','2027-02-10']);
});

test('recurrentes diarios y laborales exponen ocurrencias pasadas sin resolver',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'laboral',proxima_fecha:'2026-12-01'})];
 const rows=stage.calculateOccurrences(s,'2026-12-03','2026-12-05');
 assert.deepEqual(rows.map(x=>[x.fecha,x.vencida]),[['2026-12-01',true],['2026-12-02',true],['2026-12-03',false],['2026-12-04',false]]);
});
test('omitir ocurrencia laboral registra historial y no vuelve a mostrarla',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'laboral',proxima_fecha:'2026-12-01'})];
 const skipped=stage.skipOccurrence(s,'r1','2026-12-03','2026-12-01');
 assert.equal(skipped.historial_recurrentes[0].estado,'omitida');
 assert.deepEqual(stage.calculateOccurrences(skipped,'2026-12-03','2026-12-03').map(x=>x.fecha),['2026-12-02','2026-12-03']);
});
test('omitir ocurrencia mensual conserva el historial y avanza la fecha programada',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-11-10',dia_mes:10})];
 const skipped=stage.skipOccurrence(s,'r1','2026-12-03','2026-11-10');
 assert.equal(skipped.historial_recurrentes[0].fecha,'2026-11-10');
 assert.equal(skipped.recurrentes[0].proxima_fecha,'2026-12-10');
});
test('pagar ocurrencia laboral vencida mantiene fecha real y fecha cubierta separadas',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'laboral',proxima_fecha:'2026-12-01'})];
 const paid=stage.applyPayment(s,'r1',{id:'late-workday-pay',fecha:'2026-12-03',hoy:'2026-12-03',ocurrencia_fecha:'2026-12-01',importe_minor:2000,cuenta_id:'account-cash'});
 assert.equal(paid.movimientos[0].fecha,'2026-12-03');
 assert.equal(paid.movimientos[0].proxima_fecha_cubierta,'2026-12-01');
 assert.deepEqual(stage.calculateOccurrences(paid,'2026-12-03','2026-12-03').map(x=>x.fecha),['2026-12-02','2026-12-03']);
});

test('pago anticipado laboral cubre una fecha futura sin alterar la fecha real',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'laboral',proxima_fecha:'2026-12-01'})];
 const paid=stage.applyPayment(s,'r1',{id:'advance-workday-pay',fecha:'2026-12-03',hoy:'2026-12-03',ocurrencia_fecha:'2026-12-04',importe_minor:2000,cuenta_id:'account-cash'});
 assert.equal(paid.movimientos[0].fecha,'2026-12-03');
 assert.equal(paid.movimientos[0].proxima_fecha_cubierta,'2026-12-04');
 assert.deepEqual(stage.calculateOccurrences(paid,'2026-12-03','2026-12-04').map(x=>x.fecha),['2026-12-01','2026-12-02','2026-12-03']);
});

test('omitir ocurrencia semanal vencida avanza desde el día programado',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'semanal',proxima_fecha:'2026-12-02',dia_semana:1})];
 const skipped=stage.skipOccurrence(s,'r1','2026-12-10','2026-12-07');
 assert.equal(skipped.recurrentes[0].proxima_fecha,'2026-12-14');
 assert.equal(skipped.historial_recurrentes[0].fecha,'2026-12-07');
});


test('vincular gasto laboral vencido conserva la ocurrencia cubierta aunque la fecha real sea distinta',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'laboral',proxima_fecha:'2026-12-01'})];
 s.movimientos.push({id:'late-existing',tipo:'gasto',estado:'vigente',fecha:'2026-12-03',importe_minor:2000,moneda:'CUP',descripcion:'Almuerzo registrado',cuenta_id:'account-cash'});
 const linked=stage.linkExistingPayment(s,'r1','late-existing','2026-12-04','2026-12-02');
 assert.equal(linked.movimientos[0].recurrente_id,'r1');
 assert.equal(linked.movimientos[0].proxima_fecha_cubierta,'2026-12-02');
 assert.deepEqual(stage.calculateOccurrences(linked,'2026-12-04','2026-12-04').map(x=>x.fecha),['2026-12-01','2026-12-03','2026-12-04']);
});

test('cada período de cobro genera una ocurrencia al iniciar un período nuevo',()=>{
 const s=fixture();
 s.periodos=[{id:'p0',inicio:'2026-11-01',mes_cobro:'2026-10',cierre:'2026-11-30'},{id:'p1',inicio:'2026-12-15',mes_cobro:'2026-12',cierre:null},{id:'p2',inicio:'2027-01-05',mes_cobro:'2027-01',cierre:null}];
 s.recurrentes=[recurring(s,{frecuencia:'cada_periodo',proxima_fecha:'2026-12-02',importe_minor:60000,naturaleza:'importante'})];
 assert.deepEqual(stage.calculateOccurrences(s,'2026-12-16','2027-01-10').map(x=>x.fecha),['2026-12-15','2027-01-05']);
 const paid=stage.applyPayment(s,'r1',{id:'pay-period',fecha:'2026-12-16',hoy:'2026-12-16',importe_minor:60000,cuenta_id:'account-cash',ocurrencia_fecha:'2026-12-15'});
 assert.equal(paid.recurrentes[0].proxima_fecha,'2026-12-16');
 assert.deepEqual(stage.calculateOccurrences(paid,'2026-12-16','2027-01-10').map(x=>x.fecha),['2027-01-05']);
 assert.equal(stage.monthlyEstimate(s.recurrentes[0],s.config),60000);
});
test('cada período de cobro puede omitirse y vincularse a un gasto existente',()=>{
 const s=fixture();
 s.periodos=[{id:'p0',inicio:'2026-12-15',mes_cobro:'2026-12',cierre:null}];
 s.recurrentes=[recurring(s,{frecuencia:'cada_periodo',proxima_fecha:'2026-12-02',importe_minor:60000,naturaleza:'importante'})];
 const skipped=stage.skipOccurrence(s,'r1','2026-12-16','2026-12-15');
 assert.equal(skipped.recurrentes[0].proxima_fecha,'2026-12-16');
 const linkState=fixture();
 linkState.periodos=s.periodos;
 linkState.recurrentes=s.recurrentes;
 linkState.movimientos.push({id:'expense-period',tipo:'gasto',fecha:'2026-12-15',importe_minor:60000,moneda:'CUP',cuenta_id:'account-cash',estado:'vigente'});
 const linked=stage.linkExistingPayment(linkState,'r1','expense-period','2026-12-16','2026-12-15');
 assert.equal(linked.movimientos[0].recurrente_id,'r1');
 assert.equal(linked.recurrentes[0].proxima_fecha,'2026-12-16');
});

test('anular un pago por período devuelve solo esa ocurrencia a pendiente sin duplicar períodos posteriores',()=>{
 const s=fixture();
 s.periodos=[
  {id:'p0',inicio:'2026-11-01',mes_cobro:'2026-10',cierre:'2026-11-30'},
  {id:'p1',inicio:'2026-12-15',mes_cobro:'2026-12',cierre:null},
  {id:'p2',inicio:'2027-01-05',mes_cobro:'2027-01',cierre:null}
 ];
 s.recurrentes=[recurring(s,{frecuencia:'cada_periodo',proxima_fecha:'2026-12-02',importe_minor:60000,naturaleza:'importante'})];
 let paid=stage.applyPayment(s,'r1',{id:'pay-period-1',fecha:'2026-12-16',hoy:'2026-12-16',importe_minor:60000,cuenta_id:'account-cash',ocurrencia_fecha:'2026-12-15'});
 paid=stage.applyPayment(paid,'r1',{id:'pay-period-2',fecha:'2027-01-06',hoy:'2027-01-06',importe_minor:60000,cuenta_id:'account-cash',ocurrencia_fecha:'2027-01-05'});
 assert.deepEqual(stage.calculateOccurrences(paid,'2026-12-16','2027-01-10').map(x=>x.fecha),[]);
 const undone=require('../finance-engine.js').cancelMovement(paid,'pay-period-1','Deshecho al instante');
 assert.equal(undone.recurrentes[0].proxima_fecha,'2026-12-02');
 assert.deepEqual(stage.calculateOccurrences(undone,'2026-12-16','2027-01-10').map(x=>x.fecha),['2026-12-15']);
 assert.equal(undone.movimientos.find(x=>x.id==='pay-period-2').estado,'vigente');
});

test('cada período de cobro equivale a un período financiero entre cobros principales',()=>{
 const s=fixture();
 const r=recurring(s,{frecuencia:'cada_periodo',importe_minor:12500,proxima_fecha:'2026-12-05'});
 assert.equal(stage.monthlyEstimate(r,s.config),12500);
});

test('el nuevo período identifica todas las ocurrencias vencidas por período y permite omitirlas sin gasto',()=>{
 const s=fixture();
 s.periodos=[
  {id:'old',inicio:'2026-11-01',mes_cobro:'2026-10',cierre:'2026-11-30'},
  {id:'current',inicio:'2026-12-01',mes_cobro:'2026-11',cierre:'2026-12-20'},
  {id:'new',inicio:'2026-12-21',mes_cobro:'2026-12',cierre:null}
 ];
 s.recurrentes=[recurring(s,{frecuencia:'cada_periodo',proxima_fecha:'2026-10-01',importe_minor:60000,naturaleza:'importante'})];
 const overdue=stage.calculateOccurrences(s,'2026-12-21','2026-12-21').filter(x=>x.vencida);
 assert.deepEqual(overdue.map(x=>x.fecha),['2026-11-01','2026-12-01']);
 let next=s;
 for(const item of overdue)next=stage.skipOccurrence(next,item.recurrente_id,'2026-12-21',item.fecha);
 assert.deepEqual(next.historial_recurrentes.map(x=>x.fecha),['2026-11-01','2026-12-01']);
 assert.equal(next.movimientos.length,0);
 assert.deepEqual(stage.calculateOccurrences(next,'2026-12-21','2026-12-21').map(x=>x.fecha),['2026-12-21']);
});

test('confirmar una ocurrencia vencida la mantiene comprometida y evita volver a preguntar',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-11-10',dia_mes:10})];
 const confirmed=stage.confirmOccurrence(s,'r1','2026-12-03','2026-11-10');
 assert.equal(confirmed.movimientos.length,0);
 assert.equal(confirmed.ocurrencias_confirmadas.length,1);
 const occurrence=stage.calculateOccurrences(confirmed,'2026-12-03','2026-12-03')[0];
 assert.equal(occurrence.fecha,'2026-11-10');
 assert.equal(occurrence.vencida,true);
 assert.equal(occurrence.confirmada,true);
 assert.equal(stage.calculateOccurrences(confirmed,'2026-12-03','2026-12-03').filter(x=>x.vencida&&!x.confirmada).length,0);
 assert.equal(stage.confirmOccurrence(confirmed,'r1','2026-12-03','2026-11-10').ocurrencias_confirmadas.length,1);
});

test('una ocurrencia confirmada todavía puede omitirse después desde la gestión de recurrentes',()=>{
 const s=fixture();s.recurrentes=[recurring(s,{frecuencia:'mensual',proxima_fecha:'2026-11-10',dia_mes:10})];
 const confirmed=stage.confirmOccurrence(s,'r1','2026-12-03','2026-11-10');
 const skipped=stage.skipOccurrence(confirmed,'r1','2026-12-03','2026-11-10');
 assert.equal(skipped.historial_recurrentes[0].estado,'omitida');
 assert.equal(stage.calculateOccurrences(skipped,'2026-12-03','2026-12-03').length,0);
});
