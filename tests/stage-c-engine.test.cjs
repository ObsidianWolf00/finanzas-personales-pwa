const test=require('node:test');
const assert=require('node:assert/strict');
const stage=require('../stage-c-engine');
const storage=require('../data-layer');
const movement=require('../finance-engine');
function config(){return {dias_cobro:{min:4,habitual:8,max:10},margen_pct:10,margen_prudente_pct:20,dias_prorroga:7,dias_laborales:[1,2,3,4,5],excepciones_laborales:[]};}
function state(){const s=storage.baseState('2026-12-01');s.cuentas=[{id:'account-cash',nombre:'Efectivo',moneda:'CUP',tipo:'efectivo',operativa:true,saldo_inicial_minor:100000,fecha_saldo_inicial:'2026-12-01',estado:'activa'},{id:'account-eur',nombre:'Reserva EUR',moneda:'EUR',tipo:'divisas',operativa:false,saldo_inicial_minor:0,fecha_saldo_inicial:'2026-12-01',estado:'activa'}];return s;}
test('la ventana de cobro usa el máximo del mes siguiente y cuenta ambos extremos',()=>{
 const p={inicio:'2026-11-08',mes_cobro:'2026-11',cierre:null};
 const result=stage.calculatePayWindow(p,'2026-12-01',config());
 assert.equal(result.fecha_max,'2026-12-10');assert.equal(result.horizonte,'2026-12-10');assert.equal(result.dias_restantes,10);assert.equal(result.modo,'normal');
});
test('el modo prudente se activa después de la fecha máxima y mueve la prórroga día a día',()=>{
 const p={inicio:'2026-11-08',mes_cobro:'2026-11',cierre:null};
 const result=stage.calculatePayWindow(p,'2026-12-11',config());
 assert.equal(result.modo,'prudente');assert.equal(result.horizonte,'2026-12-17');assert.equal(result.dias_restantes,7);assert.equal(result.margen_pct,20);
});
test('los días de cobro se validan y se ajustan al último día de febrero',()=>{
 const c=config();c.dias_cobro={min:4,habitual:8,max:31};
 assert.equal(stage.calculatePayWindow({mes_cobro:'2026-01'},'2026-02-01',c).fecha_max,'2026-02-28');
 c.dias_cobro={min:10,habitual:8,max:20};assert.throws(()=>stage.validateConfig(c),/mínimo ≤ habitual/);
});
test('el mes sugerido pasa al siguiente desde el día 20, incluso al cambiar de año',()=>{
 assert.equal(stage.suggestPayMonth('2026-12-20'),'2027-01');
 assert.equal(stage.suggestPayMonth('2026-12-19'),'2026-12');
});
test('el calendario laboral aplica excepciones por rango y permite trabajar un sábado excepcional',()=>{
 const c=config();
 c.excepciones_laborales=[{fecha_inicio:'2026-12-21',fecha_fin:'2026-12-23',tipo:'no_trabajado'},{fecha_inicio:'2026-12-26',fecha_fin:'2026-12-26',tipo:'trabajado'}];
 assert.equal(stage.isWorkingDay(c,'2026-12-22'),false);
 assert.equal(stage.isWorkingDay(c,'2026-12-26'),true);
 assert.equal(stage.isWorkingDay(c,'2026-12-28'),true);
 assert.equal(stage.isWorkingDay(c,'2026-12-27'),false);
});
test('un cobro principal crea movimiento real y abre período sin inventar previsiones',()=>{
 const s=state(),cash=s.cuentas.find(a=>a.id==='account-cash');
 const result=stage.registerPrimaryIncome(s,{fecha:'2026-12-08',mes_cobro:'2026-12',hoy:'2026-12-08',importe_minor:386000,cuenta_id:cash.id},movement);
 assert.equal(result.state.movimientos.length,1);
 assert.equal(result.state.movimientos[0].tipo,'ingreso');
 assert.equal(result.state.movimientos[0].es_cobro_principal,true);
 assert.equal(result.state.movimientos[0].importe_minor,386000);
 assert.equal(result.state.periodos.length,1);
 assert.equal(stage.currentPeriod(result.state).inicio,'2026-12-08');
});
test('un nuevo cobro cierra el período anterior con resumen y abre el siguiente',()=>{
 let s=state();const cash=s.cuentas.find(a=>a.id==='account-cash');
 s.periodos=[{id:'p1',inicio:'2026-11-08',mes_cobro:'2026-11',cierre:null}];
 s.movimientos=[{id:'g1',tipo:'gasto',estado:'vigente',fecha:'2026-11-10',importe_minor:2500,categoria_id:s.categorias[0].id,naturaleza:'esencial'}];
 const result=stage.registerPrimaryIncome(s,{fecha:'2026-12-08',mes_cobro:'2026-12',hoy:'2026-12-08',importe_minor:400000,cuenta_id:cash.id},movement);
 const closed=result.state.periodos.find(p=>p.id==='p1');
 assert.equal(closed.cierre,'2026-12-08');assert.equal(closed.resumen.gastos_consumo_minor,2500);
 assert.equal(result.state.periodos.length,2);assert.equal(stage.currentPeriod(result.state).mes_cobro,'2026-12');
});
test('el cierre guarda días, gasto no modelado y capacidad real para la cascada de reparto',()=>{
 let s=state();s.periodos=[{id:'p-capacity',inicio:'2026-11-08',mes_cobro:'2026-11',cierre:null}];
 s.deudas.push({id:'debt-capacity',acreedor:'Cuota',moneda:'CUP',tipo:'deuda_real',importe_original_minor:30000,cuota_minor:8000,estado:'pendiente'});
 s.movimientos=[
  {id:'unmodeled',tipo:'gasto',estado:'vigente',fecha:'2026-11-10',moneda:'CUP',importe_minor:2500},
  {id:'recurring',tipo:'gasto',estado:'vigente',fecha:'2026-11-11',moneda:'CUP',importe_minor:1000,recurrente_id:'rec-1'},
  {id:'contribution',tipo:'aportacion',estado:'vigente',fecha:'2026-11-12',moneda:'CUP',importe_minor:1500,asignacion_id:'allocation-emergency'},
  {id:'household',tipo:'gasto',estado:'vigente',fecha:'2026-11-13',moneda:'CUP',importe_minor:500,origen_reparto:'hogar'},
  {id:'overpayment',tipo:'pago_deuda',estado:'vigente',fecha:'2026-11-14',moneda:'CUP',importe_minor:10000,deuda_id:'debt-capacity'}
 ];
 const cash=s.cuentas.find(a=>a.id==='account-cash');
 const result=stage.registerPrimaryIncome(s,{fecha:'2026-12-08',mes_cobro:'2026-12',hoy:'2026-12-08',importe_minor:400000,cuenta_id:cash.id},movement);
 const summary=result.closed_period.resumen;
 assert.equal(summary.dias,30);
 assert.equal(summary.gasto_no_modelado_minor,3000);
 assert.equal(summary.capacidad_real_minor,summary.sobrante_minor+4000);
});

test('no permite cobro duplicado en fecha, fecha no posterior o cuenta de otra moneda',()=>{
 const s=state(),cash=s.cuentas.find(a=>a.id==='account-cash');
 const once=stage.registerPrimaryIncome(s,{fecha:'2026-12-08',mes_cobro:'2026-12',importe_minor:10000,cuenta_id:cash.id},movement).state;
 assert.throws(()=>stage.registerPrimaryIncome(once,{fecha:'2026-12-08',mes_cobro:'2026-12',importe_minor:10000,cuenta_id:cash.id},movement),/Ya existe/);
 once.periodos[0].inicio='2026-12-08';once.movimientos=[];
 assert.throws(()=>stage.registerPrimaryIncome(once,{fecha:'2026-12-08',mes_cobro:'2026-12',importe_minor:10000,cuenta_id:cash.id},movement),/posterior/);
 assert.throws(()=>stage.registerPrimaryIncome(s,{fecha:'2026-12-08',mes_cobro:'2026-12',importe_minor:10000,cuenta_id:'account-eur'},movement),/cuenta activa en CUP/);
});
test('una excepción laboral inválida no se guarda',()=>{
 const c=config();assert.throws(()=>stage.addWorkException(c,{fecha_inicio:'2026-12-12',fecha_fin:'2026-12-10',tipo:'no_trabajado'}),/fin.*anterior/);
});

test('la inicialización del período no registra un ingreso ni modifica los saldos',()=>{ const s=state(); s.movimientos.push({id:'old-income',tipo:'ingreso',fecha:'2026-11-08',importe_minor:100000,moneda:'CUP',estado:'vigente'}); const before=s.movimientos.length; const next=stage.initializePeriod(s,{inicio:'2026-11-08',mes_cobro:'2026-11'}); assert.equal(next.movimientos.length,before); assert.equal(next.periodos.length,1); assert.equal(next.periodos[0].origen,'inicio_confirmado'); assert.equal(stage.currentPeriod(next).inicio,'2026-11-08'); });

test('no se puede inicializar un segundo período abierto',()=>{ const s=stage.initializePeriod(state(),{inicio:'2026-11-08',mes_cobro:'2026-11'}); assert.throws(()=>stage.initializePeriod(s,{inicio:'2026-12-08',mes_cobro:'2026-12'}),/Ya existe/); });

test('rechaza un cobro fechado en el futuro respecto al reloj local inyectado',()=>{ const s=state(),cash=s.cuentas.find(a=>a.id==='account-cash'); assert.throws(()=>stage.registerPrimaryIncome(s,{fecha:'2026-12-09',hoy:'2026-12-08',mes_cobro:'2026-12',importe_minor:10000,cuenta_id:cash.id},movement),/todavía no has recibido/); });

test('el calendario admite domingo como día laboral habitual',()=>{ const c=config(); c.dias_laborales=[1,2,3,4,5,7]; assert.equal(stage.validateConfig(c),true); assert.equal(stage.isWorkingDay(c,'2026-12-27'),true); });

test('el calendario mensual cuenta jornadas y refleja excepciones en la cuadrícula',()=>{
 const c=config();
 c.excepciones_laborales=[
  {fecha_inicio:'2026-12-22',fecha_fin:'2026-12-23',tipo:'no_trabajado',motivo:'Vacaciones'},
  {fecha_inicio:'2026-12-26',fecha_fin:'2026-12-26',tipo:'trabajado',motivo:'Guardia'}
 ];
 const month=stage.getWorkCalendar(c,'2026-12');
 assert.equal(month.dias_laborales,22);
 assert.equal(month.dias_no_laborales,9);
 assert.equal(month.excepciones_no_trabajadas,2);
 assert.equal(month.excepciones_trabajadas,1);
 assert.equal(month.days.find(d=>d.fecha==='2026-12-22').working,false);
 assert.equal(month.days.find(d=>d.fecha==='2026-12-26').working,true);
 assert.equal(month.days.find(d=>d.fecha==='2026-12-26').exception.motivo,'Guardia');
});
test('el calendario mensual rechaza meses inválidos',()=>assert.throws(()=>stage.getWorkCalendar(config(),'2026-13'),/mes del calendario no es válido/));

