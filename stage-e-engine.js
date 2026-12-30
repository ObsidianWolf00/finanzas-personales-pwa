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
 return {estado:deficit>0?'deficit':prudent?'prudente':'normal',configurado:true,fecha_hoy:today,periodo_id:period.id,periodo_inicio:period.inicio,mes_cobro:period.mes_cobro,modo:prudent?'prudente':'normal',horizonte:horizon,fecha_max:window.fecha_max,dias_restantes:days,margen_pct:marginPct,dinero_operativo_minor:operational,recurrentes:recurring,deudas:debts,comprometido_minor:committed,margen_minor:margin,dinero_flexible_minor:flexible,deficit_minor:deficit,gastos_hoy_minor:todayExpenses,limite_diario_minor:dailyLimit,disponible_hoy_minor:availableToday,presupuesto_7_dias_minor:budget7,partidas_recortables:cuttable,otras_monedas:currencies,fondo_emergencia:fund,capacidad_mensual:monthly,alertas:alerts,explicacion:explanations,permite_reparto:flexible>=1000&&!prudent,balances};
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
function buildDistributionPlan(state,plan){
 assertState(state);
 if(!plan||!plan.configurado)throw new Error('Primero configura el período financiero.');
 if(plan.estado==='deficit'||plan.modo==='prudente'||plan.dinero_flexible_minor<1000)return {disponible:false,motivo:plan.estado==='deficit'?'Existe un déficit.':plan.modo==='prudente'?'No se recomienda repartir durante el modo prudente.':'El dinero flexible es inferior a 10 CUP.',flexible_minor:Math.max(0,plan.dinero_flexible_minor||0),lineas:[]};
 const balances=plan.balances||root.FinanzasEngineV2.calculateBalances(state),fund=plan.fondo_emergencia||emergencyFund(state,balances);
 const debtList=(state.deudas||[]).map(d=>root.FinanzasStageDDebtEngine.deriveDebt(state,d,plan.fecha_hoy,plan.horizonte)).filter(d=>d.moneda==='CUP'&&d.tipo!=='compromiso_condicionado'&&['pendiente','parcial'].includes(d.estado_derivado)&&!d.urgente&&d.saldo_pendiente_minor>0).map(d=>({id:d.id,nombre:d.acreedor,prioridad:d.prioridad,fecha_limite:d.fecha_limite,saldo_pendiente_minor:d.saldo_pendiente_minor,necesidad_minor:d.saldo_pendiente_minor,destino:'pago_deuda'}));
 const foreignDebts=(state.deudas||[]).filter(d=>['EUR','USD'].includes(d.moneda)&&d.tipo!=='compromiso_condicionado').map(d=>({...d,derived:root.FinanzasStageDDebtEngine.deriveDebt(state,d,plan.fecha_hoy,plan.horizonte)})).filter(d=>['pendiente','parcial'].includes(d.derived.estado_derivado)&&d.derived.saldo_pendiente_minor>0).map(d=>({id:d.id,deuda_id:d.id,nombre:d.acreedor,prioridad:d.prioridad||'media',fecha_limite:d.fecha_limite||d.cuota_proxima_fecha||null,saldo_pendiente_minor:d.derived.saldo_pendiente_minor,necesidad_minor:Number.MAX_SAFE_INTEGER,reparto_sin_tope:true,destino:'financiacion_deuda_divisa',moneda_financiacion:'CUP',moneda_objetivo:d.moneda}));
 const debtDestinations=[...debtList,...foreignDebts];
 const objectives=(state.asignaciones||[]).filter(a=>a.moneda==='CUP'&&a.tipo==='objetivo'&&a.estado==='activa'&&a.meta_minor>0).map(a=>({id:a.id,nombre:a.nombre,prioridad:a.prioridad||'media',fecha_objetivo:a.fecha_objetivo,saldo_pendiente_minor:Math.max(0,a.meta_minor-(balances.asignaciones[a.id]||0)),necesidad_minor:Math.max(0,a.meta_minor-(balances.asignaciones[a.id]||0)),destino:'objetivo'})).filter(x=>x.necesidad_minor>0);
 const foreignObjectives=(state.asignaciones||[]).filter(a=>['EUR','USD'].includes(a.moneda)&&a.tipo==='objetivo'&&a.estado==='activa'&&a.meta_minor>0&&(balances.asignaciones[a.id]||0)<a.meta_minor).map(a=>{const funding=state.asignaciones.find(x=>x.tipo==='financiacion_objetivo_divisa'&&x.objetivo_divisa_id===a.id&&x.moneda==='CUP'&&!['cancelada','archivada'].includes(x.estado));return {id:a.id,objetivo_id:a.id,asignacion_id:funding?.id||null,nombre:a.nombre,prioridad:a.prioridad||'media',fecha_objetivo:a.fecha_objetivo,necesidad_minor:Number.MAX_SAFE_INTEGER,reparto_sin_tope:true,destino:'financiacion_objetivo_divisa',moneda_financiacion:'CUP',moneda_objetivo:a.moneda};});
 const objectiveDestinations=[...objectives,...foreignObjectives];
 const cfg=state.config?.pesos_reparto||{},weights={flexible:Math.max(0,Number(cfg.flexible??50)),fondo:Math.max(0,Number(cfg.fondo??20)),deudas:Math.max(0,Number(cfg.deudas??10)),objetivos:Math.max(0,Number(cfg.objetivos??10)),largo_plazo:Math.max(0,Number(cfg.largo_plazo??10)),libre:Math.max(0,Number(cfg.libre??0))};
 if(fund.necesidad_minor>0&&fund.hito_vigente_minor&&fund.saldo_minor<fund.hito_vigente_minor/2){const minFlexible=Math.max(0,Number(state.config?.flexible_minimo_pct??40));weights.fondo+=10;weights.flexible=Math.max(minFlexible,weights.flexible-10);}
 else if(!fund.necesidad_minor)weights.fondo=0;
 const entries=[
  {key:'fondo',weight:fund.necesidad_minor>0?weights.fondo:0,cap:fund.necesidad_minor>0?fund.necesidad_minor:0},
  {key:'deudas',weight:debtDestinations.length?weights.deudas:0,cap:debtDestinations.some(x=>x.reparto_sin_tope)?null:sum(debtDestinations,x=>x.necesidad_minor)},
  {key:'objetivos',weight:objectiveDestinations.length?weights.objetivos:0,cap:objectiveDestinations.some(x=>x.reparto_sin_tope)?null:sum(objectiveDestinations,x=>x.necesidad_minor)},
  {key:'largo_plazo',weight:weights.largo_plazo,cap:null},
  {key:'libre',weight:weights.libre,cap:null},
  {key:'flexible',weight:weights.flexible,cap:null}
 ];
 const split=weightedSplit(plan.dinero_flexible_minor,entries);
 const amount=key=>split.alloc[key]||0;
 const lines=[];
 if(amount('fondo')>0)lines.push({destino:'fondo_emergencia',asignacion_id:fund.asignacion_id,importe_minor:amount('fondo'),razon:'Avanza hacia el hito de '+fund.hito_meses+(fund.hito_meses===1?' mes':' meses')+' de gasto esencial.'});
 function distributeItems(group,total,list){
  let remaining=total;const ordered=[...list].sort(allocationOrder),priorities=['alta','media','baja'];
  for(const priority of priorities){if(remaining<=0)break;const tier=ordered.filter(x=>(x.prioridad||'media')===priority);
   for(const item of tier.filter(x=>!x.reparto_sin_tope)){if(remaining<=0)break;const part=Math.min(remaining,item.necesidad_minor);if(part>0){lines.push({destino:item.destino||group,referencia_id:item.id,deuda_id:item.deuda_id||null,asignacion_id:item.asignacion_id||null,objetivo_id:item.objetivo_id||null,nombre:item.nombre,importe_minor:part,moneda_financiacion:item.moneda_financiacion||'CUP',moneda_objetivo:item.moneda_objetivo||'CUP',razon:'Prioridad '+priority+'; hasta cubrir la necesidad definida.'});remaining-=part;}}
   const open=tier.filter(x=>x.reparto_sin_tope);if(open.length&&remaining>0){const base=Math.floor(remaining/open.length/100)*100;let extra=remaining-base*open.length;for(const item of open){const part=base+(extra>=100?100:0);if(extra>=100)extra-=100;if(part>0)lines.push({destino:item.destino,referencia_id:item.id,deuda_id:item.deuda_id||null,asignacion_id:item.asignacion_id||null,objetivo_id:item.objetivo_id||null,nombre:item.nombre,importe_minor:part,moneda_financiacion:'CUP',moneda_objetivo:item.moneda_objetivo,razon:item.destino==='financiacion_objetivo_divisa'?'Apartado CUP propuesto para comprar '+item.moneda_objetivo+' y avanzar en este objetivo.':'Apartado CUP propuesto para comprar '+item.moneda_objetivo+' y pagar esta deuda.'});remaining-=part;}}
  }return remaining;
 }
 distributeItems('pago_deuda',amount('deudas'),debtDestinations);
 distributeItems('objetivo',amount('objetivos'),objectiveDestinations);
 if(amount('largo_plazo')>0){const a=(state.asignaciones||[]).find(x=>x.tipo==='ahorro_largo_plazo'&&x.moneda==='CUP'&&!['cancelada','archivada'].includes(x.estado));if(a)lines.push({destino:'ahorro_largo_plazo',asignacion_id:a.id,importe_minor:amount('largo_plazo'),razon:'Ahorro patrimonial de largo plazo, sin meta fija.'});}
 if(amount('libre')>0){const a=(state.asignaciones||[]).find(x=>x.tipo==='ahorro_libre'&&x.moneda==='CUP'&&!['cancelada','archivada'].includes(x.estado));if(a)lines.push({destino:'ahorro_libre',asignacion_id:a.id,importe_minor:amount('libre'),razon:'Ahorro libre opcional.'});}
 const assigned=sum(lines.filter(x=>x.destino!=='pago_deuda'&&x.destino!=='objetivo'),x=>x.importe_minor)+sum(lines.filter(x=>x.destino==='pago_deuda'||x.destino==='objetivo'),x=>x.importe_minor);
 const flexible=plan.dinero_flexible_minor-assigned;
 if(flexible>0)lines.push({destino:'flexible',importe_minor:flexible,razon:'Importe que queda disponible para gastos y ocio.'});
 return {disponible:true,fecha:plan.fecha_hoy,periodo_id:plan.periodo_id,dinero_flexible_minor:plan.dinero_flexible_minor,lineas:lines,flexible_minor:flexible,explicacion:'Las aportaciones son propuestas. No se mueve dinero ni se paga ninguna deuda hasta que confirmes cada acción.',pesos_aplicados:weights};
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
