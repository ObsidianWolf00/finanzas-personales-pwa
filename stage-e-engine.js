/* Etapa E — planificador financiero puro v2.0.
 * Sin DOM ni almacenamiento. Todas las cantidades son enteros en unidades menores.
 */
(function(root){
'use strict';
const moneyKeys=['flexible','fondo','deudas','objetivos','largo_plazo','libre'];
const PRIORITY={alta:0,media:1,baja:2};
const parse=(value)=>root.FinanzasStageCEngine.parseDate(value);
const addDays=(value,n)=>root.FinanzasStageCEngine.addDays(value,n);
const floorDiv=(a,b)=>b>0?Math.floor(a/b):0;
const active=m=>m.estado!=='anulado';
function sum(list,fn){return list.reduce((n,x)=>n+fn(x),0)}
function assertState(state){
 if(!state||!Array.isArray(state.cuentas)||!Array.isArray(state.movimientos)||!Array.isArray(state.recurrentes)||!Array.isArray(state.deudas)||!Array.isArray(state.asignaciones))throw new Error('El estado financiero no tiene la estructura necesaria para planificar.');
 for(const name of ['FinanzasEngineV2','FinanzasStageCEngine','FinanzasStageDEngine','FinanzasStageDDebtEngine'])if(!root[name])throw new Error('No está disponible '+name+'.');
}
function emergencyFund(state,balances){
 const allocation=(state.asignaciones||[]).find(a=>a.tipo==='fondo_emergencia'&&a.moneda==='CUP'&&!['cancelada','archivada'].includes(a.estado));
 const balance=allocation?(balances.asignaciones[allocation.id]||0):0;
 const manual=state.config?.gasto_esencial_mensual_manual_minor;
 const essentials=(state.recurrentes||[]).filter(r=>r.estado==='activo'&&r.moneda==='CUP'&&r.naturaleza==='esencial');
 const calculated=sum(essentials,r=>root.FinanzasStageDEngine.monthlyEstimate(r,state.config||{}));
 const monthly=Number.isSafeInteger(manual)&&manual>=0?manual:(calculated>0?Math.ceil(calculated/500)*500:0);
 const ceilWholeCup=amount=>Math.ceil(amount/100)*100;
 const milestones=monthly>0?[ceilWholeCup(monthly),ceilWholeCup(monthly*3),ceilWholeCup(monthly*6)]:[];
 const current=milestones.findIndex(target=>balance<target);
 return {asignacion_id:allocation?.id||null,saldo_minor:balance,gasto_esencial_mensual_minor:monthly,hitos_minor:milestones,hito_vigente_minor:current>=0?milestones[current]:null,hito_meses:current>=0?[1,3,6][current]:null,necesidad_minor:current>=0?Math.max(0,milestones[current]-balance):0,completo:monthly>0&&current<0,datos_insuficientes:monthly<=0};
}
function recurringCommitments(state,today,horizon,prudent){
 const occurrences=root.FinanzasStageDEngine.calculateOccurrences(state,today,horizon);
 const included=[],excluded=[];
 for(const item of occurrences){
  if(item.moneda!=='CUP')continue;
  if(prudent&&item.naturaleza==='discrecional'){excluded.push({...item,motivo:'No comprometido por modo prudente'});continue;}
  included.push(item);
 }
 return {total_minor:sum(included,x=>x.importe_minor),items:included,excluded,all:occurrences};
}
function debtCommitments(state,today,horizon,prudent){
 const engine=root.FinanzasStageDDebtEngine;
 const items=[],excluded=[];
 for(const debt of state.deudas||[]){
  if(debt.moneda!=='CUP'||debt.tipo==='compromiso_condicionado'||['cancelada','saldada'].includes(debt.estado))continue;
  const derived=engine.deriveDebt(state,debt,today,horizon);
  if(!['pendiente','parcial'].includes(derived.estado_derivado)||derived.saldo_pendiente_minor<=0)continue;
  const isOverdue=Boolean((debt.fecha_limite&&debt.fecha_limite<today)||(debt.cuota_proxima_fecha&&debt.cuota_proxima_fecha<today));
  let amount=0,reason='';
  if(derived.urgente){amount=derived.saldo_pendiente_minor;reason=isOverdue?'Deuda vencida':'Vence antes del cobro';}
  else if(debt.cuota_minor){
   const dates=engine.installmentDates(debt,today,horizon,derived.saldo_pendiente_minor);
   amount=sum(dates,x=>x.importe_minor);
   if(debt.cuota_proxima_fecha<today)amount=Math.min(derived.saldo_pendiente_minor,amount+debt.cuota_minor);
   reason='Cuotas dentro del horizonte';
  }
  if(prudent&&debt.prioridad==='baja'&&!isOverdue&&!derived.urgente){if(amount>0)excluded.push({deuda_id:debt.id,acreedor:debt.acreedor,importe_minor:amount,motivo:'No comprometido por modo prudente'});continue;}
  if(amount>0)items.push({deuda_id:debt.id,acreedor:debt.acreedor,importe_minor:Math.min(amount,derived.saldo_pendiente_minor),urgente:derived.urgente,vencida:isOverdue,prioridad:debt.prioridad,fecha_limite:debt.fecha_limite||null,fecha_compromiso:debt.cuota_minor?(debt.cuota_proxima_fecha||null):(debt.fecha_limite||null),razon:reason});
 }
 return {total_minor:sum(items,x=>x.importe_minor),items,excluded};
}
function currencyObligations(state,today,horizon,balances){
 const rows=[];
 for(const currency of ['EUR','USD']){
  const available=Math.max(0,balances.dinero_operativo_por_moneda?.[currency]||0);
  const debts=[];
  for(const debt of state.deudas||[]){
   if(debt.moneda!==currency||debt.tipo==='compromiso_condicionado'||['cancelada','saldada'].includes(debt.estado))continue;
   const d=root.FinanzasStageDDebtEngine.deriveDebt(state,debt,today,horizon);
   if(d.saldo_pendiente_minor>0&&(d.urgente||debt.cuota_proxima_fecha&&debt.cuota_proxima_fecha<=horizon)){
    const amount=d.urgente?d.saldo_pendiente_minor:Math.min(d.saldo_pendiente_minor,debt.cuota_minor||d.saldo_pendiente_minor);
    debts.push({deuda_id:debt.id,nombre:debt.acreedor,importe_minor:amount,fecha:debt.fecha_limite||debt.cuota_proxima_fecha});
   }
  }
  const recurring=root.FinanzasStageDEngine.calculateOccurrences(state,today,horizon).filter(x=>x.moneda===currency);
  const total=sum(debts,x=>x.importe_minor)+sum(recurring,x=>x.importe_minor);
  if(total>0)rows.push({moneda:currency,saldo_minor:available,comprometido_minor:total,alcanza:available>=total,deudas:debts,recurrentes:recurring});
 }
 return rows;
}
function monthlyCapacity(state,excludeRecurringId){
 const incomes=(state.movimientos||[]).filter(m=>active(m)&&m.tipo==='ingreso'&&m.subtipo==='habitual'&&m.es_cobro_principal&&m.moneda==='CUP'&&Number.isSafeInteger(m.importe_minor)&&m.importe_minor>0).sort((a,b)=>b.fecha.localeCompare(a.fecha)).slice(0,3);
 const manual=state.config?.ingreso_conservador_manual_minor;
 const conservative=incomes.length?Math.min(...incomes.map(x=>x.importe_minor)):(Number.isSafeInteger(manual)&&manual>0?manual:null);
 const recurring=sum((state.recurrentes||[]).filter(r=>r.estado==='activo'&&r.moneda==='CUP'&&r.id!==excludeRecurringId),r=>root.FinanzasStageDEngine.monthlyEstimate(r,state.config||{}));
 const debt=sum((state.deudas||[]).filter(d=>d.moneda==='CUP'&&d.tipo!=='compromiso_condicionado'&&['pendiente','parcial'].includes(d.estado)&&root.FinanzasEngineV2.debtOutstanding(state,d.id)>0&&d.cuota_minor>0),d=>{
  if(d.cuota_frecuencia==='mensual')return d.cuota_minor;
  if(d.cuota_frecuencia==='cada_n_dias'&&d.cuota_n_dias>0)return Math.round(d.cuota_minor*30/d.cuota_n_dias);
  return 0;
 });
 const committed=recurring+debt,margin=floorDiv(committed*(state.config?.margen_pct??10),100);
 return {ingreso_conservador_minor:conservative,ingresos_considerados:incomes.map(x=>({fecha:x.fecha,importe_minor:x.importe_minor})),comprometido_mensual_minor:committed,margen_minor:margin,capacidad_mensual_minor:conservative===null?null:conservative-committed-margin,datos_insuficientes:conservative===null};
}
function evaluateRecurringCandidate(state,candidate,today,existingPlan){
 assertState(state);parse(today);
 if(!candidate||candidate.moneda!=='CUP')throw new Error('La evaluación de nuevos gastos recurrentes solo admite CUP.');
 const capacity=monthlyCapacity(state,candidate.id),plan=existingPlan||calculatePlan(state,today),monthly=root.FinanzasStageDEngine.monthlyEstimate(candidate,state.config||{}),fund=plan.fondo_emergencia||emergencyFund(state,plan.balances||root.FinanzasEngineV2.calculateBalances(state));
 if(capacity.datos_insuficientes)return {estado:'datos_insuficientes',capacidad:capacity,importe_mensualizado_minor:monthly,holgura_minor:null,fondo_emergencia:fund,dinero_flexible_actual_minor:plan.configurado?plan.dinero_flexible_minor:null,simulacion_retraso:null};
 const holgura=capacity.capacidad_mensual_minor-monthly;
 let status='con_cautela';
 if(holgura<0)status='no';
 else if(holgura>=Math.ceil(capacity.ingreso_conservador_minor*0.10)&&plan.configurado&&plan.dinero_flexible_minor>=candidate.importe_minor&&(candidate.naturaleza==='esencial'||(fund.gasto_esencial_mensual_minor>0&&fund.saldo_minor>=fund.gasto_esencial_mensual_minor)))status='si';
 let simulation=null;
 if(plan.configurado){try{simulation=simulateDelay(state,today,state.config?.dias_prorroga??7)}catch(error){simulation={error:error.message}}}
 return {estado:status,capacidad:capacity,importe_mensualizado_minor:monthly,primer_pago_minor:candidate.importe_minor,holgura_minor:holgura,fondo_emergencia:fund,dinero_flexible_actual_minor:plan.configurado?plan.dinero_flexible_minor:null,simulacion_retraso:simulation};
}
function calculatePlan(state,today,options={}){
 assertState(state);parse(today);
 const balances=root.FinanzasEngineV2.calculateBalances(state);
 const period=root.FinanzasStageCEngine.currentPeriod(state);
 if(!period){
  return {estado:'sin_periodo',fecha_hoy:today,balances,configurado:false,alertas:[{codigo:'periodo_no_configurado',nivel:'informativa',mensaje:'Completa la configuración del período financiero para calcular un presupuesto fiable.'}]};
 }
 const window=root.FinanzasStageCEngine.calculatePayWindow(period,today,state.config);
 if(window.modo==='sin_configurar')return {estado:'sin_periodo',fecha_hoy:today,balances,configurado:false};
 let horizon=options.horizonte||window.horizonte;
 parse(horizon);
 if(horizon<today)throw new Error('El horizonte no puede ser anterior a hoy.');
 const prudent=window.modo==='prudente'&&!options.ignorar_modo_prudente;
 const recurring=recurringCommitments(state,today,horizon,prudent);
 const debts=debtCommitments(state,today,horizon,prudent);
 const committed=recurring.total_minor+debts.total_minor;
 const marginPct=prudent?state.config.margen_prudente_pct:state.config.margen_pct;
 const margin=floorDiv(committed*marginPct,100);
 const operational=balances.dinero_operativo_CUP;
 const flexible=operational-committed-margin;
 const days=root.FinanzasStageCEngine.daysBetweenInclusive(today,horizon);
 const todayExpenses=sum((state.movimientos||[]).filter(m=>active(m)&&m.tipo==='gasto'&&m.moneda==='CUP'&&m.fecha===today&&!m.recurrente_id),m=>m.importe_minor);
 const dailyBase=flexible+todayExpenses;
 const dailyLimit=dailyBase<=0?0:floorDiv(dailyBase,days*100)*100;
 const availableToday=Math.max(0,dailyLimit-todayExpenses);
 const budget7=dailyLimit*Math.min(7,days);
 const deficit=Math.max(0,-flexible);
 // Diagnóstico contrafactual: cuantifica recurrentes esenciales incluidos en este
 // horizonte sin afirmar que sean la única causa si el déficit persiste al excluirlos.
 const essentialGroups=new Map();
 for(const item of recurring.items.filter(x=>x.naturaleza==='esencial')){
  const key=item.recurrente_id||item.nombre;
  const group=essentialGroups.get(key)||{recurrente_id:item.recurrente_id||null,nombre:item.nombre,importe_minor:0,ocurrencias:0};
  group.importe_minor+=item.importe_minor;group.ocurrencias+=1;essentialGroups.set(key,group);
 }
 const essentialTotal=sum([...essentialGroups.values()],x=>x.importe_minor);
 const commitmentsWithoutEssentials=Math.max(0,committed-essentialTotal);
 const marginWithoutEssentials=floorDiv(commitmentsWithoutEssentials*marginPct,100);
 const deficitWithoutEssentials=Math.max(0,commitmentsWithoutEssentials+marginWithoutEssentials-operational);
 const essentialDiagnosis=deficit>0&&essentialTotal>0?{
  importe_minor:essentialTotal,
  deficit_sin_recurrentes_esenciales_minor:deficitWithoutEssentials,
  explican_completamente:deficitWithoutEssentials===0,
  recurrentes:[...essentialGroups.values()].sort((a,b)=>b.importe_minor-a.importe_minor)
 }:null;
 const overdueRecurring=(state.recurrentes||[]).filter(r=>{if(r.estado!=='activo'||r.moneda!=='CUP'||['diaria','laboral'].includes(r.frecuencia))return false;const due=r.frecuencia==='semanal'?root.FinanzasStageDEngine.weeklyDateOnOrAfter(r,r.proxima_fecha):r.proxima_fecha;return due<today&&!((state.movimientos||[]).some(m=>active(m)&&m.tipo==='gasto'&&m.recurrente_id===r.id&&m.fecha>=due));});
 const overdueDebts=(state.deudas||[]).filter(d=>d.moneda==='CUP'&&d.tipo!=='compromiso_condicionado'&&!['cancelada','saldada'].includes(d.estado)&&d.fecha_limite&&d.fecha_limite<today&&root.FinanzasStageDDebtEngine.deriveDebt(state,d,today,horizon).saldo_pendiente_minor>0);
 const cuttable=[...recurring.items.filter(x=>x.naturaleza==='discrecional').map(x=>({...x,tipo:'recurrente',recortable:true})),...recurring.items.filter(x=>x.naturaleza==='importante').map(x=>({...x,tipo:'recurrente',recortable:true}))].sort((a,b)=>(a.naturaleza==='discrecional'?0:1)-(b.naturaleza==='discrecional'?0:1)||a.fecha.localeCompare(b.fecha));
 const currencies=currencyObligations(state,today,horizon,balances);
 const fund=emergencyFund(state,balances);
 const monthly=monthlyCapacity(state);
 const alerts=[];
 if(deficit>0)alerts.push({codigo:'deficit',nivel:'critica',importe_minor:deficit,mensaje:'El dinero operativo no alcanza para cubrir los compromisos y el margen de seguridad.'});
 if(prudent)alerts.push({codigo:'modo_prudente',nivel:'critica',mensaje:'El cobro se ha retrasado. Se calcula a un horizonte móvil de siete días con un margen mayor.'});
 const uncoveredCurrencies=['CUP','EUR','USD'].filter(currency=>(balances.dinero_operativo_por_moneda?.[currency]??(currency==='CUP'?operational:0))<0);
 if(uncoveredCurrencies.length)alerts.push({codigo:'reservas_descubiertas',nivel:'critica',monedas:uncoveredCurrencies,mensaje:'Las asignaciones protegidas superan el saldo operativo en '+uncoveredCurrencies.join(', ')+'.'});
 for(const d of overdueDebts)alerts.push({codigo:'deuda_vencida',nivel:'critica',deuda_id:d.id,mensaje:'Hay una deuda vencida con saldo pendiente: '+d.acreedor+'.'});
 for(const r of overdueRecurring)alerts.push({codigo:'recurrente_vencido',nivel:'advertencia',recurrente_id:r.id,mensaje:'Confirma si ya pagaste el gasto recurrente '+r.nombre+'.'});
 for(const d of debts.items.filter(x=>!x.vencida&&x.urgente))alerts.push({codigo:'deuda_proxima',nivel:'advertencia',deuda_id:d.deuda_id,mensaje:'Una deuda vence dentro del horizonte: '+d.acreedor+'.'});
 for(const row of currencies)if(!row.alcanza)alerts.push({codigo:'obligacion_otra_moneda',nivel:'advertencia',moneda:row.moneda,mensaje:'El saldo en '+row.moneda+' no cubre las obligaciones previstas.'});
 if(monthly.datos_insuficientes)alerts.push({codigo:'datos_insuficientes',nivel:'informativa',mensaje:'Define un ingreso conservador habitual para evaluar la sostenibilidad mensual.'});
 else if(monthly.capacidad_mensual_minor<0)alerts.push({codigo:'capacidad_mensual_negativa',nivel:'advertencia',mensaje:'Los compromisos mensuales superan el ingreso conservador.'});
 if(fund.datos_insuficientes)alerts.push({codigo:'gasto_esencial_sin_definir',nivel:'informativa',mensaje:'Define el gasto esencial mensual para calcular los hitos del fondo de emergencia.'});
 else if(fund.hito_vigente_minor&&fund.saldo_minor<floorDiv(fund.hito_vigente_minor,2))alerts.push({codigo:'fondo_bajo',nivel:'informativa',mensaje:'El fondo de emergencia está por debajo del 50 % del hito vigente.'});
 const explanations=[
  {concepto:'Dinero operativo',importe_minor:operational,signo:'+',detalle:'Saldo CUP de cuentas operativas menos asignaciones protegidas.'},
  {concepto:'Comprometido hasta '+horizon,importe_minor:committed,signo:'−',detalle:'Recurrentes activos y cuotas/deudas que vencen dentro del horizonte.'},
  {concepto:'Margen de seguridad ('+marginPct+' %)',importe_minor:margin,signo:'−',detalle:'Margen aplicado al importe comprometido.'},
  {concepto:'Dinero flexible',importe_minor:flexible,signo:'=',detalle:'Dinero restante para gastos no modelados y decisiones voluntarias.'},
  {concepto:'Límite diario',importe_minor:dailyLimit,signo:'÷',detalle:'Dinero flexible más gastos de hoy, dividido entre '+days+' días.'}
 ];
 return {estado:deficit>0?'deficit':prudent?'prudente':'normal',configurado:true,fecha_hoy:today,periodo_id:period.id,periodo_inicio:period.inicio,mes_cobro:period.mes_cobro,modo:prudent?'prudente':'normal',horizonte:horizon,fecha_max:window.fecha_max,dias_restantes:days,margen_pct:marginPct,dinero_operativo_minor:operational,recurrentes:recurring,deudas:debts,comprometido_minor:committed,margen_minor:margin,dinero_flexible_minor:flexible,deficit_minor:deficit,diagnostico_deficit_esencial:essentialDiagnosis,gastos_hoy_minor:todayExpenses,limite_diario_minor:dailyLimit,disponible_hoy_minor:availableToday,presupuesto_7_dias_minor:budget7,partidas_recortables:cuttable,otras_monedas:currencies,fondo_emergencia:fund,capacidad_mensual:monthly,alertas:alerts,explicacion:explanations,permite_reparto:flexible>=1000&&!prudent,balances};
}
function allocationOrder(a,b){
 const pa=PRIORITY[a.prioridad]??1,pb=PRIORITY[b.prioridad]??1;
 if(pa!==pb)return pa-pb;
 const da=a.fecha_limite||a.fecha_objetivo||'9999-12-31',db=b.fecha_limite||b.fecha_objetivo||'9999-12-31';
 if(da!==db)return da.localeCompare(db);
 return (a.saldo_pendiente_minor??a.necesidad_minor??0)-(b.saldo_pendiente_minor??b.necesidad_minor??0);
}
function weightedSplit(total,entries){
 let remaining=total,activeEntries=entries.filter(x=>x.weight>0),alloc={};
 for(let guard=0;guard<entries.length+2&&remaining>0&&activeEntries.length;guard++){
  const weightSum=sum(activeEntries,x=>x.weight);
  if(weightSum<=0)break;
  const round=remaining,proposals=activeEntries.map(x=>({entry:x,amount:floorDiv(round*x.weight,weightSum*100)*100}));
  const capped=proposals.filter(p=>p.entry.cap!=null&&p.amount>p.entry.cap-(alloc[p.entry.key]||0));
  if(!capped.length){
   for(const p of proposals)alloc[p.entry.key]=(alloc[p.entry.key]||0)+p.amount;
   remaining-=sum(proposals,p=>p.amount);
   break;
  }
  for(const p of capped){
   const room=Math.max(0,p.entry.cap-(alloc[p.entry.key]||0));
   alloc[p.entry.key]=(alloc[p.entry.key]||0)+room;remaining-=room;
  }
  const cappedKeys=new Set(capped.map(p=>p.entry.key));
  activeEntries=activeEntries.filter(x=>!cappedKeys.has(x.key));
 }
 return {alloc,remaining};
}
function buildDistributionPlan(state,plan,options={}){
 assertState(state);
 if(!plan||!plan.configurado)throw new Error('Primero configura el período financiero.');
 const base=Number.isSafeInteger(options.base_minor)&&options.base_minor>=0?options.base_minor:plan.dinero_flexible_minor;
 if(plan.estado==='deficit'||plan.modo==='prudente'||base<1000)return {disponible:false,motivo:plan.estado==='deficit'?'Existe un déficit.':plan.modo==='prudente'?'No se recomienda repartir durante el modo prudente.':'El importe disponible es inferior a 10 CUP.',flexible_minor:Math.max(0,base||0),lineas:[]};
 const floorCup=value=>Math.floor(Math.max(0,value)/100)*100;
 const advanced={gasto_protegido_min_pct:40,gasto_protegido_max_pct:80,fondo_tasa_bajo_pct:40,fondo_tasa_alto_pct:25,hogar_extra_pct:50,deuda_pct:35,objetivos_pct:35,largo_plazo_pct:30,...(state.config?.reparto?.avanzado||{})};
 const balances=plan.balances||root.FinanzasEngineV2.calculateBalances(state),fund=plan.fondo_emergencia||emergencyFund(state,balances);
 const period=root.FinanzasStageCEngine.currentPeriod(state);
 const closed=(state.periodos||[]).filter(p=>p.cierre).sort((a,b)=>(b.cierre||b.inicio).localeCompare(a.cierre||a.inicio));
 const history=closed.map(p=>{
  const end=p.cierre||plan.fecha_hoy;
  const movements=(state.movimientos||[]).filter(m=>m.estado!=='anulado'&&m.fecha>=p.inicio&&m.fecha<end);
  const days=Number.isSafeInteger(p.resumen?.dias)&&p.resumen.dias>0?p.resumen.dias:Math.max(1,root.FinanzasStageCEngine.daysBetweenInclusive(p.inicio,root.FinanzasStageCEngine.addDays(end,-1)));
  const unmodeled=Number.isSafeInteger(p.resumen?.gasto_no_modelado_minor)?p.resumen.gasto_no_modelado_minor:sum(movements.filter(m=>m.tipo==='gasto'&&m.moneda==='CUP'&&!m.recurrente_id&&!m.deuda_id),m=>m.importe_minor||0);
  const voluntary=sum(movements.filter(m=>m.tipo==='aportacion'&&m.moneda==='CUP'),m=>m.importe_minor||0);
  const household=sum(movements.filter(m=>m.tipo==='gasto'&&m.moneda==='CUP'&&m.origen_reparto==='hogar'),m=>m.importe_minor||0);
  const overpaid=sum(movements.filter(m=>m.tipo==='pago_deuda'&&m.moneda==='CUP'),m=>{
   const debt=(state.deudas||[]).find(d=>d.id===m.deuda_id);
   return debt?.cuota_minor?Math.max(0,(m.importe_minor||0)-debt.cuota_minor):0;
  });
  const capacity=Number.isSafeInteger(p.resumen?.capacidad_real_minor)?p.resumen.capacidad_real_minor:Math.max(0,p.resumen?.sobrante_minor||0)+voluntary+household+overpaid;
  return {dias:days,gasto_no_modelado_minor:unmodeled,capacidad_real_minor:capacity};
 }).filter(x=>x.dias>=7).slice(0,3);
 const currentDays=period?Math.max(1,root.FinanzasStageCEngine.daysBetweenInclusive(period.inicio,plan.fecha_max||plan.horizonte||plan.fecha_hoy)):30;
 const daily=history.filter(x=>x.dias>0).map(x=>x.gasto_no_modelado_minor/x.dias);
 const median=values=>{if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2};
 const medianDaily=median(daily);
 const gh=medianDaily==null?null:medianDaily*currentDays;
 const protectedSpend=floorCup(Math.min(base*advanced.gasto_protegido_max_pct/100,Math.max(gh??0,base*advanced.gasto_protegido_min_pct/100)));
 const r1=Math.max(0,base-protectedSpend);
 const milestone=fund.hito_vigente_minor||0;
 const rate=fund.completo?0:fund.necesidad_minor>0&&milestone>0?(fund.saldo_minor<milestone/2?advanced.fondo_tasa_bajo_pct/100:advanced.fondo_tasa_alto_pct/100):0;
 const fundContribution=floorCup(Math.min(Math.max(0,fund.necesidad_minor||0),r1*rate));
 const k=Math.max(0,r1-fundContribution);
 const householdConfig=state.config?.reparto?.hogar||{activo:false,importe_fijo_minor:null,tope_minor:null};
 const householdBaseRecurring=(state.recurrentes||[]).find(r=>r.estado==='activo'&&r.frecuencia==='cada_periodo'&&(r.origen_reparto==='hogar'||String(r.nombre||'').trim().toLowerCase()==='aporte al hogar'))||null;
 let household=0,householdEstimated=false,householdWarning='',householdBase=0,householdExtra=0;
 if(history.length>=2)householdBase=Math.min(...history.map(x=>x.capacidad_real_minor));
 if(householdBaseRecurring)householdBase=householdBaseRecurring.importe_minor;
 if(householdConfig.activo){
  const fixed=Number.isSafeInteger(householdConfig.importe_fijo_minor)&&householdConfig.importe_fijo_minor>0?householdConfig.importe_fijo_minor:null;
  if(householdBaseRecurring){
   const excess=Math.max(0,k-householdBase);
   householdExtra=Math.floor(excess*advanced.hogar_extra_pct/100);
   household=Math.min(excess,fixed??householdExtra);
   if(k<householdBase)householdWarning='La base recurrente de '+(householdBase/100)+' CUP ya está reservada; este mes no hay excedente adicional.';
  }else if(fixed){
   household=Math.min(k,fixed);
  }else if(history.length>=2){
   householdExtra=Math.floor(Math.max(0,k-householdBase)*advanced.hogar_extra_pct/100);
   household=Math.min(k,householdBase+householdExtra);
   if(k<householdBase)householdWarning='Este mes solo alcanza para '+(Math.floor(k/100))+' CUP';
  }else{
   householdEstimated=true;
   household=Math.floor(k*advanced.hogar_extra_pct/100);
   householdWarning='Estimación prudente: mejorará con más períodos';
  }
  if(Number.isSafeInteger(householdConfig.tope_minor)&&householdConfig.tope_minor>0)household=Math.min(household,householdConfig.tope_minor);
  household=Math.floor(Math.max(0,household)/500)*500;
  if(!householdBaseRecurring&&history.length>=2&&k<householdBase)householdWarning='Este mes solo alcanza para '+(household/100)+' CUP';
 }
 const r3=Math.max(0,k-household);
 const debtList=(state.deudas||[]).map(d=>root.FinanzasStageDDebtEngine.deriveDebt(state,d,plan.fecha_hoy,plan.horizonte)).filter(d=>d.moneda==='CUP'&&d.tipo!=='compromiso_condicionado'&&['pendiente','parcial'].includes(d.estado_derivado)&&!d.urgente&&d.saldo_pendiente_minor>0).map(d=>({id:d.id,nombre:d.acreedor,prioridad:d.prioridad,fecha_limite:d.fecha_limite,saldo_pendiente_minor:d.saldo_pendiente_minor,necesidad_minor:d.saldo_pendiente_minor,destino:'pago_deuda'}));
 const foreignDebts=(state.deudas||[]).filter(d=>['EUR','USD'].includes(d.moneda)&&d.tipo!=='compromiso_condicionado').map(d=>({...d,derived:root.FinanzasStageDDebtEngine.deriveDebt(state,d,plan.fecha_hoy,plan.horizonte)})).filter(d=>['pendiente','parcial'].includes(d.derived.estado_derivado)&&d.derived.saldo_pendiente_minor>0).map(d=>({id:d.id,deuda_id:d.id,nombre:d.acreedor,prioridad:d.prioridad||'media',fecha_limite:d.fecha_limite||d.cuota_proxima_fecha||null,saldo_pendiente_minor:d.derived.saldo_pendiente_minor,necesidad_minor:Number.MAX_SAFE_INTEGER,reparto_sin_tope:true,destino:'financiacion_deuda_divisa',moneda_financiacion:'CUP',moneda_objetivo:d.moneda}));
 const debtDestinations=[...debtList,...foreignDebts];
 const objectives=(state.asignaciones||[]).filter(a=>a.moneda==='CUP'&&a.tipo==='objetivo'&&a.estado==='activa'&&a.meta_minor>0).map(a=>({id:a.id,nombre:a.nombre,prioridad:a.prioridad||'media',fecha_objetivo:a.fecha_objetivo,saldo_pendiente_minor:Math.max(0,a.meta_minor-(balances.asignaciones[a.id]||0)),necesidad_minor:Math.max(0,a.meta_minor-(balances.asignaciones[a.id]||0)),destino:'objetivo'})).filter(x=>x.necesidad_minor>0);
 const foreignObjectives=(state.asignaciones||[]).filter(a=>['EUR','USD'].includes(a.moneda)&&a.tipo==='objetivo'&&a.estado==='activa'&&a.meta_minor>0&&(balances.asignaciones[a.id]||0)<a.meta_minor).map(a=>{const funding=state.asignaciones.find(x=>x.tipo==='financiacion_objetivo_divisa'&&x.objetivo_divisa_id===a.id&&x.moneda==='CUP'&&!['cancelada','archivada'].includes(x.estado));return {id:a.id,objetivo_id:a.id,asignacion_id:funding?.id||null,nombre:a.nombre,prioridad:a.prioridad||'media',fecha_objetivo:a.fecha_objetivo,necesidad_minor:Number.MAX_SAFE_INTEGER,reparto_sin_tope:true,destino:'financiacion_objetivo_divisa',moneda_financiacion:'CUP',moneda_objetivo:a.moneda};});
 const objectiveDestinations=[...objectives,...foreignObjectives];
 const longTerm=(state.asignaciones||[]).find(a=>a.tipo==='ahorro_largo_plazo'&&a.moneda==='CUP'&&!['cancelada','archivada'].includes(a.estado));
 const free=(state.asignaciones||[]).find(a=>a.tipo==='ahorro_libre'&&a.moneda==='CUP'&&!['cancelada','archivada'].includes(a.estado));
 const categoryEntries=[
  {key:'deudas',weight:debtDestinations.length?advanced.deuda_pct:0,cap:debtDestinations.some(x=>x.reparto_sin_tope)?null:sum(debtDestinations,x=>x.necesidad_minor)},
  {key:'objetivos',weight:objectiveDestinations.length?advanced.objetivos_pct:0,cap:objectiveDestinations.some(x=>x.reparto_sin_tope)?null:sum(objectiveDestinations,x=>x.necesidad_minor)},
  {key:'largo_plazo',weight:longTerm?advanced.largo_plazo_pct:0,cap:null}
 ];
 const categorySplit=weightedSplit(r3,categoryEntries);
 const categoryAmount=key=>floorCup(categorySplit.alloc[key]||0);
 const lines=[];
 if(fundContribution>0&&fund.asignacion_id)lines.push({destino:'fondo_emergencia',asignacion_id:fund.asignacion_id,importe_minor:fundContribution,razon:'Aporte del '+Math.round(rate*100)+' % del remanente inicial, hasta completar el hito de '+fund.hito_meses+' meses.'});
 if(household>0)lines.push({destino:'aporte_hogar',importe_minor:household,razon:householdBaseRecurring?'Base recurrente '+(householdBase/100)+' CUP ya reservada; solo se distribuye el excedente.':householdEstimated?'Estimación prudente del 50 % del remanente disponible.':householdConfig.importe_fijo_minor?'Importe fijo configurado para el hogar.':'Base segura '+(householdBase/100)+' + extra '+(householdExtra/100)+' (la mitad de lo que superó tu base).'});
 function distributeItems(group,total,list){
  let remaining=total;const ordered=[...list].sort(allocationOrder),priorities=['alta','media','baja'];
  for(const priority of priorities){if(remaining<=0)break;const tier=ordered.filter(x=>(x.prioridad||'media')===priority);
   for(const item of tier.filter(x=>!x.reparto_sin_tope)){if(remaining<=0)break;const part=Math.min(remaining,item.necesidad_minor);if(part>0){lines.push({destino:item.destino||group,referencia_id:item.id,deuda_id:item.deuda_id||null,asignacion_id:item.asignacion_id||null,objetivo_id:item.objetivo_id||null,nombre:item.nombre,importe_minor:part,moneda_financiacion:item.moneda_financiacion||'CUP',moneda_objetivo:item.moneda_objetivo||'CUP',razon:'Prioridad '+priority+'; hasta cubrir la necesidad definida.'});remaining-=part;}}
   const open=tier.filter(x=>x.reparto_sin_tope);if(open.length&&remaining>0){const baseAmount=floorCup(remaining/open.length);let extra=remaining-baseAmount*open.length;for(const item of open){const part=baseAmount+(extra>=100?100:0);if(extra>=100)extra-=100;if(part>0)lines.push({destino:item.destino,referencia_id:item.id,deuda_id:item.deuda_id||null,asignacion_id:item.asignacion_id||null,objetivo_id:item.objetivo_id||null,nombre:item.nombre,importe_minor:part,moneda_financiacion:'CUP',moneda_objetivo:item.moneda_objetivo,razon:item.destino==='financiacion_objetivo_divisa'?'Apartado CUP propuesto para comprar '+item.moneda_objetivo+' y avanzar en este objetivo.':'Apartado CUP propuesto para comprar '+item.moneda_objetivo+' y pagar esta deuda.'});remaining-=part;}}
  }return remaining;
 }
 let remaining=0;
 remaining+=distributeItems('pago_deuda',categoryAmount('deudas'),debtDestinations);
 remaining+=distributeItems('objetivo',categoryAmount('objetivos'),objectiveDestinations);
 const longAmount=categoryAmount('largo_plazo')+remaining;
 if(longAmount>0&&longTerm)lines.push({destino:'ahorro_largo_plazo',asignacion_id:longTerm.id,importe_minor:longAmount,razon:'Ahorro patrimonial de largo plazo, sin meta fija.'});
 else {
  const freeAmount=remaining+(longTerm?0:categorySplit.remaining);
  if(freeAmount>0&&free)lines.push({destino:'ahorro_libre',asignacion_id:free.id,importe_minor:freeAmount,razon:'No hay otros destinos con necesidad; el remanente pasa a ahorro libre.'});
 }
 const allocated=lines.reduce((n,x)=>n+x.importe_minor,0);
 const flexible=Math.max(0,base-allocated);
 if(flexible>0)lines.push({destino:'flexible',importe_minor:flexible,razon:'Importe que queda disponible para gastos y ocio.'});
 const mainIncome=sum((state.movimientos||[]).filter(m=>m.estado!=='anulado'&&m.tipo==='ingreso'&&m.es_cobro_principal&&m.moneda==='CUP'&&(!period||m.fecha>=period.inicio)),m=>m.importe_minor||0);
 return {disponible:true,fecha:plan.fecha_hoy,periodo_id:plan.periodo_id,dinero_flexible_minor:base,lineas:lines,flexible_minor:flexible,protegido_minor:protectedSpend,gh_minor:gh==null?null:Math.round(gh),historial_periodos:history,capacidad_hogar_minor:householdBase,extra_hogar_minor:householdExtra,aporte_hogar_minor:household,aporte_hogar_estimado:householdEstimated,aporte_hogar_aviso:householdWarning,aporte_hogar_base_recurrente:Boolean(householdBaseRecurring),aporte_hogar_porcentaje_ingreso:mainIncome>0?Math.round(household/mainIncome*10000)/100:null,ajustes_avanzados:advanced,origen:options.origen||'periodo',explicacion:'La propuesta usa una cascada automática. No se mueve dinero ni se paga ninguna deuda hasta que confirmes cada acción.'};
}
function simulateDelay(state,today,days){
 assertState(state);if(!Number.isInteger(days)||days<0||days>60)throw new Error('El retraso simulado debe estar entre 0 y 60 días.');
 const period=root.FinanzasStageCEngine.currentPeriod(state);if(!period)throw new Error('No hay un período financiero configurado.');
 const base=root.FinanzasStageCEngine.calculatePayWindow(period,today,state.config);
 const horizon=addDays(base.modo==='prudente'?base.horizonte:base.fecha_max,days);
 const actual=calculatePlan(state,today,{horizonte:horizon});
 return {dias_retraso:days,horizonte:horizon,plan:actual,solo_simulacion:true};
}
const api={emergencyFund,recurringCommitments,debtCommitments,currencyObligations,monthlyCapacity,evaluateRecurringCandidate,calculatePlan,buildDistributionPlan,simulateDelay};
root.FinanzasStageEEngine=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
