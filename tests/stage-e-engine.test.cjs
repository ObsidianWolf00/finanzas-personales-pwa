const test = require('node:test');
const assert = require('node:assert/strict');
const storage = require('../data-layer');
const finance = require('../finance-engine');
const stageC = require('../stage-c-engine');
const stageD = require('../stage-d-engine');
const debtEngine = require('../stage-d-debt-engine');
const planner = require('../stage-e-engine');

function fixture({cash=0,card=0,today='2026-12-01',month='2026-11'}={}){
 const state=storage.baseState(today);
 state.cuentas=[
  {id:'account-cash',nombre:'Efectivo',moneda:'CUP',tipo:'efectivo',operativa:true,saldo_inicial_minor:cash,fecha_saldo_inicial:today,estado:'activa'},
  {id:'account-card',nombre:'Tarjeta',moneda:'CUP',tipo:'tarjeta',operativa:true,saldo_inicial_minor:card,fecha_saldo_inicial:today,estado:'activa'},
  {id:'account-eur',nombre:'Reserva EUR',moneda:'EUR',tipo:'divisas',operativa:false,saldo_inicial_minor:0,fecha_saldo_inicial:today,estado:'activa'}
 ];
 state.periodos.push({id:'period-1',inicio:'2026-11-04',mes_cobro:month,cierre:null});
 return state;
}
function recurring(state,{id='r1',amount=10000,date='2026-12-05',nature='esencial',frequency='cada_n_dias',days=30}={}){
 return stageD.saveRecurring(state,{id,nombre:'Transporte',importe_minor:amount,moneda:'CUP',categoria_id:state.categorias[0].id,naturaleza:nature,frecuencia:frequency,proxima_fecha:date,n_dias:days,dia_semana:1,dia_mes:5,variabilidad_pct:0,estado:'activo',cuenta_habitual_id:null});
}
function contribution(state,amount,id='allocation-emergency'){
 return finance.appendMovement(state,{id:'ap-'+amount+'-'+state.movimientos.length,tipo:'aportacion',fecha:'2026-11-20',importe_minor:amount,moneda:'CUP',descripcion:'Aportación de prueba',asignacion_id:id,estado:'vigente'});
}

test('C1: calcula dinero flexible, límite diario y presupuesto semanal sin ingresos previstos',()=>{
 let s=fixture({cash:20000,card:30000});
 s=recurring(s,{amount:10000});
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.dinero_operativo_minor,50000);
 assert.equal(p.comprometido_minor,10000);
 assert.equal(p.margen_minor,1000);
 assert.equal(p.dinero_flexible_minor,39000);
 assert.equal(p.limite_diario_minor,3900);
 assert.equal(p.presupuesto_7_dias_minor,27300);
});

test('el planificador CUP excluye cuentas de reserva y cuentas operativas de otras monedas',()=>{
 let s=fixture({cash:50000});
 s.cuentas.push(
  {id:'cup-reserve',nombre:'Reserva CUP',moneda:'CUP',tipo:'efectivo',operativa:false,saldo_inicial_minor:900000,fecha_saldo_inicial:'2026-12-01',estado:'activa'},
  {id:'eur-operational',nombre:'EUR operativo',moneda:'EUR',tipo:'divisas',operativa:true,saldo_inicial_minor:500000,fecha_saldo_inicial:'2026-12-01',estado:'activa'},
  {id:'usd-reserve',nombre:'Reserva USD',moneda:'USD',tipo:'divisas',operativa:false,saldo_inicial_minor:700000,fecha_saldo_inicial:'2026-12-01',estado:'activa'}
 );
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.dinero_operativo_minor,50000);
 assert.equal(p.balances.dinero_operativo_CUP,50000);
 const proposal=planner.buildDistributionPlan(s,p);
 const distributed=proposal.lineas.reduce((total,line)=>total+line.importe_minor,0);
 assert.equal(proposal.dinero_flexible_minor,50000);
 assert.equal(distributed,50000);
});

test('C2: los gastos de hoy reducen lo disponible hoy, no el límite diario',()=>{
 let s=fixture({cash:20000,card:30000});
 s=recurring(s,{amount:10000});
 s=finance.appendMovement(s,{id:'g-hoy',tipo:'gasto',fecha:'2026-12-01',importe_minor:1500,moneda:'CUP',descripcion:'Gasto de hoy',cuenta_id:'account-cash',categoria_id:s.categorias[0].id,naturaleza:'discrecional',estado:'vigente'});
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.dinero_flexible_minor,37500);
 assert.equal(p.limite_diario_minor,3900);
 assert.equal(p.disponible_hoy_minor,2400);
});

test('C3: las reservas reducen el dinero operativo pero no el patrimonio neto',()=>{
 let s=fixture({cash:50000});
 s=contribution(s,30000);
 s=recurring(s,{amount:10000});
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.dinero_operativo_minor,20000);
 assert.equal(p.dinero_flexible_minor,9000);
 assert.equal(p.limite_diario_minor,900);
 assert.equal(p.balances.patrimonio_neto.CUP,50000);
});

test('C4: el déficit activa alerta crítica y bloquea el reparto',()=>{
 let s=fixture({cash:20000});
 s=recurring(s,{amount:25000});
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.dinero_flexible_minor,-7500);
 assert.equal(p.deficit_minor,7500);
 assert.equal(p.limite_diario_minor,0);
 assert.equal(p.estado,'deficit');
 assert.equal(p.permite_reparto,false);
 assert.equal(planner.buildDistributionPlan(s,p).disponible,false);
 assert.ok(p.alertas.some(x=>x.codigo==='deficit'&&x.nivel==='critica'));
});

test('C5: activa el modo prudente, amplía horizonte y aplica margen prudente',()=>{
 let s=fixture({cash:50000,today:'2026-12-11'});
 s=recurring(s,{amount:10000,date:'2026-12-12'});
 const p=planner.calculatePlan(s,'2026-12-11');
 assert.equal(p.modo,'prudente');
 assert.equal(p.horizonte,'2026-12-17');
 assert.equal(p.dias_restantes,7);
 assert.equal(p.margen_pct,20);
 assert.equal(p.margen_minor,2000);
 assert.equal(p.dinero_flexible_minor,38000);
 assert.equal(p.limite_diario_minor,5400);
 assert.equal(p.presupuesto_7_dias_minor,37800);
 assert.equal(p.permite_reparto,false);
});

test('modo prudente excluye recurrentes discrecionales y deuda baja no urgente, pero conserva la urgente',()=>{
 let s=fixture({cash:100000,today:'2026-12-11'});
 s=recurring(s,{id:'essential',amount:10000,date:'2026-12-12',nature:'esencial'});
 s=recurring(s,{id:'optional',amount:20000,date:'2026-12-13',nature:'discrecional'});
 s.deudas.push(
  {id:'low-urgent',acreedor:'Deuda baja urgente',tipo:'deuda_real',moneda:'CUP',importe_original_minor:50000,fecha_registro:'2026-11-01',fecha_limite:'2026-12-15',prioridad:'baja',estado:'pendiente'},
  {id:'low-not-urgent',acreedor:'Deuda baja no urgente',tipo:'deuda_real',moneda:'CUP',importe_original_minor:30000,fecha_registro:'2026-11-01',cuota_minor:10000,cuota_frecuencia:'mensual',cuota_proxima_fecha:'2026-12-15',cuota_dia_mes:15,prioridad:'baja',estado:'pendiente'}
 );
 const p=planner.calculatePlan(s,'2026-12-11');
 assert.equal(p.recurrentes.total_minor,10000);
 assert.equal(p.deudas.items.length,1);
 assert.equal(p.deudas.items[0].deuda_id,'low-urgent');
 assert.equal(p.deudas.items[0].urgente,true);
 assert.equal(p.deudas.excluded.length,1);
 assert.equal(p.deudas.excluded[0].deuda_id,'low-not-urgent');
 assert.equal(p.recurrentes.excluded.length,1);
 assert.ok(p.recurrentes.excluded[0].motivo.includes('modo prudente'));
});

test('sin período financiero no presenta límites inventados',()=>{
 const s=fixture({cash:50000});
 s.periodos=[];
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.estado,'sin_periodo');
 assert.equal(p.configurado,false);
 assert.equal(p.limite_diario_minor,undefined);
});

test('la simulación de retraso no modifica los datos',()=>{
 let s=fixture({cash:50000});
 s=recurring(s,{amount:10000});
 const before=JSON.stringify(s);
 const result=planner.simulateDelay(s,'2026-12-01',7);
 assert.equal(result.horizonte,'2026-12-17');
 assert.equal(result.solo_simulacion,true);
 assert.equal(JSON.stringify(s),before);
});

test('la simulación de retraso en modo prudente extiende el horizonte vigente',()=>{
 let s=fixture({cash:50000,today:'2026-12-11'});
 s=recurring(s,{amount:10000,date:'2026-12-12'});
 const result=planner.simulateDelay(s,'2026-12-11',7);
 assert.equal(result.horizonte,'2026-12-24');
 assert.equal(result.plan.modo,'prudente');
 assert.equal(result.plan.margen_pct,20);
});

test('capacidad mensual usa el menor de los últimos tres cobros y compromisos mensualizados',()=>{
 let s=fixture({cash:500000});
 for(const [i,amount] of [300000,400000,350000].entries())s=finance.appendMovement(s,{id:'income-'+i,tipo:'ingreso',fecha:'2026-11-'+String(20+i).padStart(2,'0'),importe_minor:amount,moneda:'CUP',descripcion:'Cobro habitual',cuenta_id:'account-cash',subtipo:'habitual',es_cobro_principal:true,mes_cobro:'2026-11',estado:'vigente'});
 s=recurring(s,{amount:100000,date:'2026-12-08',frequency:'mensual'});
 s.deudas.push({id:'monthly-debt',acreedor:'Cuota mensual',tipo:'deuda_real',moneda:'CUP',importe_original_minor:50000,fecha_registro:'2026-11-01',prioridad:'media',estado:'pendiente',cuota_minor:20000,cuota_frecuencia:'mensual',cuota_proxima_fecha:'2026-12-08'});
 const c=planner.monthlyCapacity(s);
 assert.equal(c.ingreso_conservador_minor,300000);
 assert.equal(c.comprometido_mensual_minor,120000);
 assert.equal(c.margen_minor,12000);
 assert.equal(c.capacidad_mensual_minor,168000);
});

test('evalúa candidatos con capacidad, primer pago y fondo de un mes',()=>{
 let s=fixture({cash:500000});
 for(const [i,amount] of [300000,400000,350000].entries())s=finance.appendMovement(s,{id:'income-'+i,tipo:'ingreso',fecha:'2026-11-'+String(20+i).padStart(2,'0'),importe_minor:amount,moneda:'CUP',descripcion:'Cobro habitual',cuenta_id:'account-cash',subtipo:'habitual',es_cobro_principal:true,mes_cobro:'2026-11',estado:'vigente'});
 s=recurring(s,{amount:100000,date:'2026-12-08',frequency:'mensual'});
 s.deudas.push({id:'monthly-debt',acreedor:'Cuota mensual',tipo:'deuda_real',moneda:'CUP',importe_original_minor:50000,fecha_registro:'2026-11-01',prioridad:'media',estado:'pendiente',cuota_minor:20000,cuota_frecuencia:'mensual',cuota_proxima_fecha:'2026-12-08'});
 s=contribution(s,100000);
 s.config.gasto_esencial_mensual_manual_minor=100000;
 const candidate={importe_minor:100000,moneda:'CUP',naturaleza:'importante',frecuencia:'mensual',variabilidad_pct:0};
 assert.equal(planner.evaluateRecurringCandidate(s,candidate,'2026-12-01').estado,'si');
 assert.equal(planner.evaluateRecurringCandidate(s,{...candidate,importe_minor:200000},'2026-12-01').estado,'no');
 const withoutFund={...s,movimientos:s.movimientos.filter(m=>m.tipo!=='aportacion')};
 assert.equal(planner.evaluateRecurringCandidate(withoutFund,candidate,'2026-12-01').estado,'con_cautela');
});

test('obligaciones en EUR comparan el saldo libre tras reservas y no alteran CUP',()=>{
 let s=fixture({cash:100000});
 s.cuentas.find(a=>a.id==='account-eur').saldo_inicial_minor=50000;
 s.cuentas.push({id:'account-eur-operational',nombre:'EUR operativo',moneda:'EUR',tipo:'efectivo',operativa:true,saldo_inicial_minor:70000,fecha_saldo_inicial:'2026-12-01',estado:'activa'});
 s.asignaciones.push({id:'eur-reserve',nombre:'Reserva EUR',tipo:'objetivo',moneda:'EUR',estado:'activa',meta_minor:50000,prioridad:'media'});
 s=finance.appendMovement(s,{id:'eur-save',tipo:'aportacion',fecha:'2026-11-20',importe_minor:30000,moneda:'EUR',descripcion:'Reserva EUR',asignacion_id:'eur-reserve',estado:'vigente'});
 s.deudas.push({id:'eur-debt',acreedor:'Obligación EUR',tipo:'obligacion_confirmada',moneda:'EUR',importe_original_minor:40000,fecha_registro:'2026-11-01',fecha_limite:'2026-12-05',prioridad:'alta',estado:'pendiente'});
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.dinero_operativo_minor,100000);
 assert.equal(p.otras_monedas[0].saldo_minor,40000);
 assert.equal(p.otras_monedas[0].comprometido_minor,40000);
 assert.equal(p.otras_monedas[0].alcanza,true);
});

test('los objetivos EUR/USD participan en el reparto mediante una partida mensual CUP sin conversión',()=>{
 let s=fixture({cash:100000});
 s.asignaciones.push({id:'goal-usd',nombre:'Trámite USD',moneda:'USD',tipo:'objetivo',estado:'activa',meta_minor:70000,prioridad:'alta',fecha_objetivo:'2026-12-15'});
 const p=planner.calculatePlan(s,'2026-12-01');
 const proposal=planner.buildDistributionPlan(s,p);
 const line=proposal.lineas.find(x=>x.destino==='financiacion_objetivo_divisa');
 assert.ok(line);
 assert.equal(line.objetivo_id,'goal-usd');
 assert.equal(line.moneda_financiacion,'CUP');
 assert.equal(line.moneda_objetivo,'USD');
 assert.ok(line.importe_minor>0);
 assert.ok(line.importe_minor<=p.dinero_flexible_minor);
 assert.equal(line.nombre,'Trámite USD');
 assert.equal(s.asignaciones.find(x=>x.id==='goal-usd').financiacion_mensual_cup_minor,undefined);
 assert.equal(s.movimientos.length,0);
});

test('el saldo CUP apartado no se contabiliza como progreso del objetivo USD',()=>{
 let s=fixture({cash:100000});
 s.asignaciones.push({id:'goal-usd',nombre:'Meta USD',moneda:'USD',tipo:'objetivo',estado:'activa',meta_minor:50000,prioridad:'alta',financiacion_mensual_cup_minor:50000});
 s.asignaciones.push({id:'goal-usd-funding',nombre:'Compra de divisa · Meta USD',moneda:'CUP',tipo:'financiacion_objetivo_divisa',objetivo_divisa_id:'goal-usd',estado:'activa',meta_minor:0});
 s=finance.appendMovement(s,{id:'funding-cup',tipo:'aportacion',fecha:'2026-12-01',importe_minor:12000,moneda:'CUP',descripcion:'Apartado para compra de divisa',asignacion_id:'goal-usd-funding',estado:'vigente'});
 const balances=finance.calculateBalances(s);
 assert.equal(balances.asignaciones['goal-usd-funding'],12000);
 assert.equal(balances.asignaciones['goal-usd']||0,0);
 assert.equal(balances.dinero_operativo_CUP,88000);
});

test('un objetivo EUR/USD sin financiación manual recibe una propuesta CUP automática',()=>{
 let s=fixture({cash:100000});s.asignaciones.push({id:'goal-eur',nombre:'Meta EUR',moneda:'EUR',tipo:'objetivo',estado:'activa',meta_minor:10000,prioridad:'media',fecha_objetivo:'2027-03-01'});
 const proposal=planner.buildDistributionPlan(s,planner.calculatePlan(s,'2026-12-01'));const line=proposal.lineas.find(x=>x.destino==='financiacion_objetivo_divisa');
 assert.ok(line);assert.equal(line.objetivo_id,'goal-eur');assert.equal(line.moneda_financiacion,'CUP');assert.equal(line.moneda_objetivo,'EUR');assert.ok(line.importe_minor>0);
});
test('las deudas USD/EUR generan una partida CUP vinculada sin simular un pago extranjero',()=>{
 let s=fixture({cash:100000});s.deudas.push({id:'debt-usd',acreedor:'Trámite USD',tipo:'deuda_real',moneda:'USD',importe_original_minor:7000,fecha_registro:'2026-11-01',fecha_limite:'2027-02-01',prioridad:'alta',estado:'pendiente'});
 const proposal=planner.buildDistributionPlan(s,planner.calculatePlan(s,'2026-12-01'));const line=proposal.lineas.find(x=>x.destino==='financiacion_deuda_divisa');
 assert.ok(line);assert.equal(line.deuda_id,'debt-usd');assert.equal(line.moneda_financiacion,'CUP');assert.equal(line.moneda_objetivo,'USD');assert.ok(line.importe_minor>0);assert.equal(proposal.lineas.some(x=>x.destino==='pago_deuda'&&x.referencia_id==='debt-usd'),false);
});
test('varios objetivos extranjeros de igual prioridad comparten la partida CUP',()=>{
 let s=fixture({cash:100000});s.asignaciones.push({id:'goal-usd-a',nombre:'Meta USD A',moneda:'USD',tipo:'objetivo',estado:'activa',meta_minor:50000,prioridad:'alta'});s.asignaciones.push({id:'goal-eur-b',nombre:'Meta EUR B',moneda:'EUR',tipo:'objetivo',estado:'activa',meta_minor:50000,prioridad:'alta'});
 const proposal=planner.buildDistributionPlan(s,planner.calculatePlan(s,'2026-12-01'));const lines=proposal.lineas.filter(x=>x.destino==='financiacion_objetivo_divisa');assert.equal(lines.length,2);assert.ok(Math.abs(lines[0].importe_minor-lines[1].importe_minor)<=100);
});

test('usa el ingreso conservador manual cuando todavía no hay cobros habituales',()=>{
 let s=fixture({cash:300000});
 s.config.ingreso_conservador_manual_minor=250000;
 s=recurring(s,{amount:100000,date:'2026-12-08',frequency:'mensual'});
 const c=planner.monthlyCapacity(s);
 assert.equal(c.ingreso_conservador_minor,250000);
 assert.equal(c.comprometido_mensual_minor,100000);
 assert.equal(c.margen_minor,10000);
 assert.equal(c.capacidad_mensual_minor,140000);
});

test('las reservas descubiertas en EUR y USD generan alerta sin mezclar monedas',()=>{
 let s=fixture({cash:100000});
 s.cuentas.push({id:'eur-operational',nombre:'EUR operativo',moneda:'EUR',tipo:'efectivo',operativa:true,saldo_inicial_minor:10000,fecha_saldo_inicial:'2026-12-01',estado:'activa'});
 s.asignaciones.push({id:'eur-goal',nombre:'Meta EUR',moneda:'EUR',tipo:'objetivo',estado:'activa',meta_minor:20000,prioridad:'media'});
 s=finance.appendMovement(s,{id:'eur-overfunded',tipo:'aportacion',fecha:'2026-12-01',importe_minor:15000,moneda:'EUR',descripcion:'Aportación EUR',estado:'vigente',asignacion_id:'eur-goal'});
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.balances.dinero_operativo_por_moneda.EUR,-5000);
 const alert=p.alertas.find(x=>x.codigo==='reservas_descubiertas');
 assert.ok(alert);
 assert.deepEqual(alert.monedas,['EUR']);
 assert.match(alert.mensaje,/EUR/);
 assert.equal(p.dinero_operativo_minor,100000);
});


function closedHistory(state,capacities,unmodeled=0){
 capacities.forEach((capacity,index)=>state.periodos.push({
  id:'closed-'+index,inicio:'2026-08-'+String(index+1).padStart(2,'0'),cierre:'2026-08-'+String(index+31).padStart(2,'0'),
  resumen:{dias:30,gasto_no_modelado_minor:unmodeled,capacidad_real_minor:capacity}
 }));
}
function fullEmergencyFund(state,cash=850000){
 state.cuentas.find(a=>a.id==='account-cash').saldo_inicial_minor=cash;
 state.config.gasto_esencial_mensual_manual_minor=100000;
 state=contribution(state,600000);
 return state;
}
function proposalFor(state,today='2026-12-01',flexible=null){
 const plan=planner.calculatePlan(state,today);
 if(flexible!==null)plan.dinero_flexible_minor=flexible;
 return planner.buildDistributionPlan(state,plan);
}

test('C11: cascada automática protege gasto, prioriza fondo y redistribuye deuda/largo plazo',()=>{
 let s=fixture({cash:224360});
 s.config.gasto_esencial_mensual_manual_minor=87000;
 s.deudas.push({id:'debt-low',acreedor:'Deuda B',tipo:'deuda_real',moneda:'CUP',importe_original_minor:120000,fecha_registro:'2026-11-01',prioridad:'baja',estado:'pendiente'});
 const p=proposalFor(s);
 assert.equal(p.protegido_minor,89700);
 assert.equal(p.lineas.find(x=>x.destino==='fondo_emergencia').importe_minor,53800);
 assert.equal(p.lineas.find(x=>x.destino==='pago_deuda').importe_minor,43500);
 assert.equal(p.lineas.find(x=>x.destino==='ahorro_largo_plazo').importe_minor,37300);
 assert.equal(p.flexible_minor,89760);
});

test('C12: aporte hogar usa base mínima histórica y distribuye el excedente',()=>{
 let s=fullEmergencyFund(fixture({cash:850000}));
 closedHistory(s,[90000,140000,60000]);
 s.config.reparto={hogar:{activo:true,importe_fijo_minor:null,tope_minor:null}};
 const p=proposalFor(s);
 assert.equal(p.protegido_minor,100000);
 assert.equal(p.aporte_hogar_minor,105000);
 assert.equal(p.capacidad_hogar_minor,60000);
 assert.equal(p.extra_hogar_minor,45000);
 assert.equal(p.lineas.find(x=>x.destino==='ahorro_largo_plazo').importe_minor,45000);
 assert.equal(p.flexible_minor,100000);
});

test('C13: el aporte hogar se ajusta al remanente cuando baja el dinero flexible',()=>{
 let s=fullEmergencyFund(fixture({cash:720000}));
 closedHistory(s,[90000,140000,60000]);
 s.config.reparto={hogar:{activo:true,importe_fijo_minor:null,tope_minor:null}};
 const p=proposalFor(s,'2026-12-01',120000);
 assert.equal(p.protegido_minor,48000);
 assert.equal(p.aporte_hogar_minor,66000);
 assert.equal(p.extra_hogar_minor,6000);
 assert.equal(p.flexible_minor,48000);
});

test('C14: si el remanente no cubre la base segura, aporta solo lo disponible y avisa',()=>{
 let s=fullEmergencyFund(fixture({cash:690000}));
 closedHistory(s,[90000,140000,60000]);
 s.config.reparto={hogar:{activo:true,importe_fijo_minor:null,tope_minor:null}};
 const p=proposalFor(s,'2026-12-01',90000);
 assert.equal(p.protegido_minor,36000);
 assert.equal(p.aporte_hogar_minor,54000);
 assert.equal(p.aporte_hogar_aviso,'Este mes solo alcanza para 540 CUP');
 assert.equal(p.flexible_minor,36000);
});

test('C15: sin historial, el aporte hogar se estima al 50 % y se redondea hacia abajo a 5 CUP',()=>{
 let s=fixture({cash:224360});
 s.config.gasto_esencial_mensual_manual_minor=87000;
 s.config.reparto={hogar:{activo:true,importe_fijo_minor:null,tope_minor:null}};
 s.deudas.push({id:'debt-low',acreedor:'Deuda B',tipo:'deuda_real',moneda:'CUP',importe_original_minor:120000,fecha_registro:'2026-11-01',prioridad:'baja',estado:'pendiente'});
 const p=proposalFor(s);
 assert.equal(p.aporte_hogar_minor,40000);
 assert.equal(p.aporte_hogar_estimado,true);
 assert.equal(p.lineas.find(x=>x.destino==='pago_deuda').importe_minor,22000);
 assert.equal(p.lineas.find(x=>x.destino==='ahorro_largo_plazo').importe_minor,18800);
 assert.equal(p.flexible_minor,89760);
});

test('C16: gasto no modelado histórico establece el mínimo protegido según la mediana diaria',()=>{
 let s=fullEmergencyFund(fixture({cash:850000}));
 closedHistory(s,[0,0,0],135000);
 const plan=planner.calculatePlan(s,'2026-12-01');
 s.periodos.find(p=>!p.cierre).inicio=stageC.addDays(plan.fecha_max,-29);
 const p=planner.buildDistributionPlan(s,plan);
 p.dinero_flexible_minor=250000;
 assert.equal(p.gh_minor,135000);
 assert.equal(p.protegido_minor,135000);
 assert.equal(p.dinero_flexible_minor-p.protegido_minor,115000);
});

test('un ingreso extraordinario usa su propio importe como base del reparto y conserva su origen',()=>{
 const s=fixture({cash:100000});
 const plan=planner.calculatePlan(s,'2026-12-01');
 plan.dinero_flexible_minor=100000;
 const proposal=planner.buildDistributionPlan(s,plan,{base_minor:10000,origen:'extraordinario'});
 assert.equal(proposal.disponible,true);
 assert.equal(proposal.dinero_flexible_minor,10000);
 assert.equal(proposal.origen,'extraordinario');
 assert.equal(proposal.protegido_minor,4000);
});

test('C17: el gasto esencial calculado se redondea al múltiplo de 5 CUP y el manual se respeta',()=>{
 const s=fixture({cash:0});
 s.recurrentes.push({id:'essential-calc',nombre:'Esencial calculado',importe_minor:86667,moneda:'CUP',categoria_id:s.categorias[0].id,naturaleza:'esencial',frecuencia:'mensual',proxima_fecha:'2026-12-05',variabilidad_pct:0,estado:'activo'});
 let fund=planner.emergencyFund(s,finance.calculateBalances(s));
 assert.equal(fund.gasto_esencial_mensual_minor,87000);
 assert.deepEqual(fund.hitos_minor,[87000,261000,522000]);
 s.config.gasto_esencial_mensual_manual_minor=86667;
 fund=planner.emergencyFund(s,finance.calculateBalances(s));
 assert.equal(fund.gasto_esencial_mensual_minor,86667);
 assert.deepEqual(fund.hitos_minor,[86700,260100,520100]);
});

test('C20: si el período vigente es posterior al mes del cobro, propone el mes siguiente al período',()=>{
 assert.equal(stageC.suggestPayMonth('2026-12-23','2027-01'),'2027-02');
 assert.equal(stageC.suggestPayMonth('2026-12-10','2026-11'),'2026-12');
 assert.equal(stageC.suggestPayMonth('2026-12-23','2026-11'),'2027-01');
});

test('los hitos del fondo de emergencia se redondean hacia arriba al CUP entero',()=>{
 const s=fixture({cash:0});
 s.config.gasto_esencial_mensual_manual_minor=200067;
 s.asignaciones.push({id:'allocation-emergency',nombre:'Fondo',tipo:'fondo_emergencia',moneda:'CUP',estado:'activa'});
 const balances=finance.calculateBalances(s);
 const fund=planner.emergencyFund(s,balances);
 assert.deepEqual(fund.hitos_minor,[200100,600300,1200500]);
 assert.equal(fund.necesidad_minor,200100);
});

test('la base del hogar ya recurrente no se duplica en la siguiente propuesta',()=>{
 let s=fullEmergencyFund(fixture({cash:850000,today:'2026-12-16',month:'2026-12'}));
 closedHistory(s,[90000,140000,60000]);
 s.periodos.find(p=>p.id==='period-1').cierre='2026-12-14';
 s.periodos.push({id:'period-current',inicio:'2026-12-15',mes_cobro:'2026-12',cierre:null});
 const family=s.categorias.find(x=>x.nombre==='Familia y relaciones');
 s=stageD.saveRecurring(s,{id:'household-base',nombre:'Aporte al hogar',importe_minor:60000,moneda:'CUP',categoria_id:family.id,naturaleza:'importante',frecuencia:'cada_periodo',proxima_fecha:'2026-12-02',n_dias:1,dia_semana:1,dia_mes:1,variabilidad_pct:0,estado:'activo'});
 s.config.reparto={hogar:{activo:true,importe_fijo_minor:null,tope_minor:null}};
 const p=proposalFor(s,'2026-12-16',120000);
 assert.equal(p.aporte_hogar_base_recurrente,true);
 assert.equal(p.capacidad_hogar_minor,60000);
 assert.equal(p.aporte_hogar_minor,6000);
 assert.equal(p.extra_hogar_minor,6000);
});

test('M20: identifica el recurrente esencial que explica un déficit',()=>{
 let s=fixture({cash:20000});
 s=recurring(s,{id:'essential-food',amount:25000,nature:'esencial'});
 s.recurrentes[0].nombre='Comida';
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.estado,'deficit');
 assert.equal(p.diagnostico_deficit_esencial.explican_completamente,true);
 assert.equal(p.diagnostico_deficit_esencial.importe_minor,25000);
 assert.deepEqual(p.diagnostico_deficit_esencial.recurrentes.map(x=>x.nombre),['Comida']);
 assert.equal(p.diagnostico_deficit_esencial.deficit_sin_recurrentes_esenciales_minor,0);
});

test('M20: agrupa y cuantifica varios recurrentes esenciales',()=>{
 let s=fixture({cash:20000});
 s=recurring(s,{id:'essential-food',amount:15000,nature:'esencial'});
 s=recurring(s,{id:'essential-home',amount:15000,date:'2026-12-06',nature:'esencial'});
 s.recurrentes[0].nombre='Comida';s.recurrentes[1].nombre='Vivienda';
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.diagnostico_deficit_esencial.importe_minor,30000);
 assert.deepEqual(p.diagnostico_deficit_esencial.recurrentes.map(x=>x.nombre).sort(),['Comida','Vivienda']);
 assert.equal(p.diagnostico_deficit_esencial.explican_completamente,true);
});

test('M20: un recurrente no esencial no se presenta como causa esencial',()=>{
 let s=fixture({cash:20000});
 s=recurring(s,{amount:25000,nature:'importante'});
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.estado,'deficit');
 assert.equal(p.diagnostico_deficit_esencial,null);
});

test('M20: no atribuye el déficit a recurrentes cuando no existen',()=>{
 let s=fixture({cash:0});
 s.deudas.push({id:'urgent-debt',acreedor:'Obligación urgente',tipo:'deuda_real',moneda:'CUP',importe_original_minor:20000,fecha_registro:'2026-11-01',fecha_limite:'2026-12-06',prioridad:'alta',estado:'pendiente'});
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.estado,'deficit');
 assert.equal(p.diagnostico_deficit_esencial,null);
});

test('M20: no afirma que los recurrentes esenciales expliquen todo si persiste déficit sin ellos',()=>{
 let s=fixture({cash:5000});
 s=recurring(s,{amount:10000,nature:'esencial'});
 s.deudas.push({id:'urgent-debt',acreedor:'Obligación urgente',tipo:'deuda_real',moneda:'CUP',importe_original_minor:20000,fecha_registro:'2026-11-01',fecha_limite:'2026-12-06',prioridad:'alta',estado:'pendiente'});
 const p=planner.calculatePlan(s,'2026-12-01');
 assert.equal(p.estado,'deficit');
 assert.ok(p.diagnostico_deficit_esencial);
 assert.equal(p.diagnostico_deficit_esencial.explican_completamente,false);
 assert.ok(p.diagnostico_deficit_esencial.deficit_sin_recurrentes_esenciales_minor>0);
});
