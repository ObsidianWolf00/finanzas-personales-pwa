(function(root){
'use strict';
const $=id=>document.getElementById(id);
const E=()=>root.FinanzasStageEEngine;
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const displayDate=value=>root.formatDisplayDate?.(value)||String(value||'');
const money=(n,c='CUP')=>new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format((n||0)/100)+' '+c;
const formatWholeCup=value=>new Intl.NumberFormat('es-ES',{useGrouping:'always',maximumFractionDigits:0}).format(Math.max(0,Math.floor(value||0)));
const parseWholeCup=raw=>{const value=String(raw??'').trim().replace(/\s/g,'').replace(/\./g,'');return value===''?NaN:Number(value)};
const parseLocalizedAmount=raw=>{let value=String(raw??'').trim().replace(/\s/g,'');if(!value)return NaN;if(value.includes(',')&&value.includes('.'))value=value.replace(/\./g,'').replace(',','.');else if(value.includes(','))value=value.replace(',','.');return Number(value)};
const uuid=()=>root.crypto?.randomUUID?.()||'v2-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const whole=(n,c='CUP')=>new Intl.NumberFormat('es-ES',{useGrouping:'always',maximumFractionDigits:0}).format(Math.floor((n||0)/100))+' '+c;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaultOperationalAccount=(currency='CUP')=>data?.cuentas?.find(a=>a.estado==='activa'&&a.operativa&&a.moneda===currency)?.id||null;
let data=null,plan=null,tab='presupuesto',proposal=null,simulation=null,historyVisible=false;
function current(){data=root.FinanzasStorageV2.readCurrent();return data}
function offerExtraordinaryIncomeDistribution(amount){
 current();if(!data)return false;
 plan=E().calculatePlan(data,today());tab='reparto';historyVisible=false;
 const next=E().buildDistributionPlan(data,plan,{base_minor:amount,origen:'extraordinario'});
 proposal=next.disponible?next:null;
 renderHome();renderPlan();
 return Boolean(proposal);
}
function refresh(){
 try{
  current();if(!data)return;
  plan=E().calculatePlan(data,today());
  renderHome();renderPlan();
 }catch(error){console.error('No se pudo calcular el plan financiero:',error);if($('stageEHome'))$('stageEHome').innerHTML='<div class="note-card"><strong>No se pudo calcular el presupuesto</strong><p>'+esc(error.message)+'</p></div>'}
}
function moneyProgress(used,total){
 const pct=total>0?Math.min(100,100*used/total):0;
 return '<div class="e-progress"><span style="width:'+pct+'%"></span></div>';
}
function payHomeMarkup(){
 const engine=root.FinanzasStageCEngine,period=engine?.currentPeriod(data),cfg=data.config||{},days=cfg.dias_cobro||{min:4,habitual:8,max:10};
 if(!period){
  return '<article class="e-card e-pay"><div class="eyebrow">COBRO</div><h3>Próximo cobro</h3><p class="muted">Todavía no hay un período financiero configurado. Confirma la fecha del último cobro para calcular la próxima ventana.</p><button class="text-button" data-e-goto-pay>Configurar cobro</button></article>';
 }
 const window=engine.calculatePayWindow(period,today(),cfg),target=window.mes_objetivo;
 const min=engine.monthDate(target,days.min),usual=engine.monthDate(target,days.habitual),max=window.fecha_max;
 let working=0;for(let date=min;date<=max;date=engine.addDays(date,1)){if(engine.isWorkingDay(cfg,date))working++;}
 const lateDays=window.modo==='prudente'?Math.max(1,engine.daysBetweenInclusive(max,today())-1):0;
 const payStatus=window.modo==='prudente'
  ?'<div class="e-banner warning"><strong>Cobro retrasado: día '+lateDays+'</strong><span>El cobro aún no está registrado. El presupuesto se calcula a 7 días y se mantiene el modo prudente hasta que confirmes el ingreso recibido.</span></div>'
  :'<div class="e-pay-window"><span>Esperado entre</span><strong>'+displayDate(min)+' – '+displayDate(max)+'</strong><small>Día habitual: '+displayDate(usual)+'</small></div>';
 return '<article class="e-card e-pay"><div class="section-head"><div><div class="eyebrow">COBRO</div><h3>Próximo ingreso principal</h3></div><button class="text-button" data-e-goto-pay>'+'Registrar cobro'+'</button></div>'+
 payStatus+
 '<div class="e-pay-calendar"><span>Calendario laboral asociado</span><strong>'+working+' días laborales previstos</strong><small>Ventana de cobro: días '+days.min+'–'+days.max+' de '+target+'</small></div></article>';
}
function renderHome(){
 const el=$('stageEHome');if(!el||!plan)return;
 const balances=plan.balances||E().calculatePlan(data,today()).balances;
 const cupTotal=balances.por_cuenta_y_moneda?.CUP||0,cupReserved=balances.reservado_por_moneda?.CUP||0,cupOperational=balances.dinero_operativo_CUP||0;
 const eurTotal=balances.por_cuenta_y_moneda?.EUR||0,usdTotal=balances.por_cuenta_y_moneda?.USD||0,eurOperational=balances.dinero_operativo_por_moneda?.EUR||0,usdOperational=balances.dinero_operativo_por_moneda?.USD||0,eurReserved=balances.reservado_por_moneda?.EUR||0,usdReserved=balances.reservado_por_moneda?.USD||0;
 const reserveAlert=plan.alertas?.find(a=>a.codigo==='reservas_descubiertas');
 const moneySummary='<article class="e-card e-money-summary"><div class="section-head"><h3>Tu dinero en CUP</h3><button class="text-button" data-e-goto-money>Ver cuentas</button></div><div class="e-money-main"><span>Operativo</span><strong>'+money(cupOperational)+'</strong></div><div class="e-money-breakdown"><div><span>Reservado</span><strong>'+money(cupReserved)+'</strong></div><div><span>Total</span><strong>'+money(cupTotal)+'</strong></div></div>'+((eurTotal||usdTotal)?'<div class="e-foreign-summary">'+(eurTotal?'<div><span>EUR · Operativo</span><strong>'+money(eurOperational,'EUR')+'</strong><span>Reservado</span><strong>'+money(eurReserved,'EUR')+'</strong><span>Total</span><strong>'+money(eurTotal,'EUR')+'</strong></div>':'')+(usdTotal?'<div><span>USD · Operativo</span><strong>'+money(usdOperational,'USD')+'</strong><span>Reservado</span><strong>'+money(usdReserved,'USD')+'</strong><span>Total</span><strong>'+money(usdTotal,'USD')+'</strong></div>':'')+'</div>':'')+'</article>';
 const reserveBanner=reserveAlert?'<div class="e-banner critical"><strong>Reservas descubiertas</strong><span>'+esc(reserveAlert.mensaje)+'</span><button class="text-button" data-e-goto-reserves>Retirar de una reserva</button></div>':'';
 if(!plan.configurado){
  el.innerHTML=moneySummary+reserveBanner+payHomeMarkup()+'<article class="e-card e-neutral"><div class="eyebrow">PRESUPUESTO PERSONAL</div><h2>Completa tu configuración</h2><p>Confirma la fecha y el mes de tu último cobro en «Calendario laboral». Hasta entonces no calcularemos un límite diario ni asumiremos ingresos.</p><button class="button button-primary" id="eConfigurePeriod">Configurar período</button></article>';
  $('eConfigurePeriod').onclick=()=>root.goto?.('calendario');bindHomeLinks(el);el.querySelectorAll('[data-e-goto-pay]').forEach(b=>b.onclick=()=>{
  const period=window.FinanzasStageCEngine?.currentPeriod(data);
  if(!period){root.goto?.('calendario');return;}
  root.openMovementV2?.(null,{tipo:'ingreso',moneda:'CUP',cuenta_id:defaultOperationalAccount('CUP'),subtipo:'habitual',es_cobro_principal:true,descripcion:'Cobro principal',mes_cobro:window.FinanzasStageCEngine?.suggestPayMonth(today())});
 });return;
 }
 const mode=plan.estado==='deficit'?'critical':plan.modo==='prudente'?'warning':'ok';
 const headline=plan.estado==='deficit'?'Faltan '+money(plan.deficit_minor):whole(plan.disponible_hoy_minor);
 const status=plan.estado==='deficit'?'Déficit antes del cobro':plan.modo==='prudente'?'Modo prudente':'Modo normal';
 const excludedCount=(plan.recurrentes?.excluded?.length||0)+(plan.deudas?.excluded?.length||0);
 const statusBanner=plan.estado==='deficit'?'<div class="e-banner critical"><strong>Déficit</strong><span>Hay que reducir partidas discrecionales y después importantes. No se recomiendan aportaciones ni se utilizan reservas.</span><button class="text-button" data-e-goto-plan>Ver qué se puede recortar</button></div>':plan.modo==='prudente'?'<div class="e-banner warning"><strong>Cobro retrasado</strong><span>Presupuesto calculado a siete días, con margen de seguridad mayor.</span>'+(excludedCount?'<button class="text-button" data-e-goto-plan>Ver qué se dejó fuera</button>':'')+'</div>':'';
 const bar=moneyProgress(plan.gastos_hoy_minor,plan.limite_diario_minor);
 const items=[...plan.recurrentes.items.map(x=>({...x,tipo:'Recurrente'})),...plan.deudas.items.map(x=>({...x,fecha:x.fecha_compromiso||x.fecha_limite||null,nombre:x.acreedor,tipo:'Deuda'}))].sort((a,b)=>String(a.fecha||'9999-12-31').localeCompare(String(b.fecha||'9999-12-31'))).slice(0,3);
 const next=items.length?items.map(x=>'<div class="e-due-row"><span>'+esc(displayDate(x.fecha))+'</span><strong>'+esc(x.nombre)+'</strong><small>'+x.tipo+'</small><b>'+money(x.importe_minor)+'</b></div>').join(''):'<p class="muted">No hay compromisos CUP pendientes dentro del horizonte.</p>';
 const homeAlerts=plan.alertas.filter(a=>!['reservas_descubiertas','periodo_no_configurado'].includes(a.codigo)).sort((a,b)=>({critica:0,advertencia:1,informativa:2}[a.nivel]??9)-({critica:0,advertencia:1,informativa:2}[b.nivel]??9)).slice(0,3);
 const alerts=homeAlerts.map((a,i)=>'<div class="e-alert '+(a.nivel==='critica'?'critical':a.nivel==='advertencia'?'warning':'')+'"><strong>'+esc(a.nivel==='critica'?'Crítica':a.nivel==='advertencia'?'Aviso':'Información')+'</strong><span>'+esc(a.mensaje)+'</span><button type="button" class="text-button" data-e-alert-index="'+i+'">'+esc(root.alertActionLabel?.(a)||'Resolver')+'</button></div>').join('');
 const latestIncome=(data.movimientos||[]).filter(m=>m.tipo==='ingreso'&&m.es_cobro_principal&&m.estado!=='anulado').sort((a,b)=>b.fecha.localeCompare(a.fecha))[0];
 const hasPlan=data.planes.some(p=>p.tipo==='reparto'&&p.periodo_id===plan.periodo_id);
 const newPay=latestIncome&&latestIncome.fecha===plan.periodo_inicio&&!hasPlan?'<div class="e-banner info"><strong>Nuevo período</strong><span>Ya registraste el cobro principal. Puedes revisar una propuesta de reparto sin mover dinero automáticamente.</span><button class="text-button" data-e-plan-tab="reparto">Ver plan de reparto</button></div>':'';
 el.innerHTML=
 '<article class="e-card e-budget '+mode+'"><div class="e-card-head"><div><div class="eyebrow">PUEDES GASTAR HOY</div><div class="e-main-value">'+headline+'</div></div><span class="e-mode">'+status+'</span></div>'+
 (plan.estado==='deficit'?'<p>Tu dinero flexible es negativo. El límite diario queda en cero.</p>':'<p>Límite diario orientativo · '+whole(plan.limite_diario_minor)+'</p>')+
 '<div class="e-budget-meta"><span>Gastado hoy: '+money(plan.gastos_hoy_minor)+'</span><span>Límite: '+whole(plan.limite_diario_minor)+'</span></div>'+bar+
 '<div class="e-budget-foot"><div><strong>'+whole(plan.presupuesto_7_dias_minor)+'</strong><small>Próximos 7 días</small></div><div><strong>'+esc(displayDate(plan.modo==='prudente'?plan.horizonte:plan.fecha_max||plan.horizonte))+'</strong><small>'+(plan.modo==='prudente'?'Horizonte prudente':'Fecha máxima de cobro')+'</small></div><div><strong>'+plan.dias_restantes+'</strong><small>Días restantes</small></div></div>'+
 '<div class="button-row e-quick"><button class="button button-outline" id="eQuickExpense">− Gasto</button><button class="button button-outline" id="eQuickIncome">+ Ingreso</button></div><button class="text-button" data-e-plan-tab="presupuesto">¿Cómo se calculó?</button></article>'+
 moneySummary+reserveBanner+statusBanner+newPay+
 '<article class="e-card"><div class="section-head"><h3>Comprometido hasta el cobro</h3><button class="text-button" data-e-plan-tab="presupuesto">Ver todo</button></div><div class="e-commit-total">'+money(plan.comprometido_minor)+' <small>+ margen '+money(plan.margen_minor)+'</small></div>'+next+'</article>'+
 payHomeMarkup()+(alerts?'<article class="e-card"><div class="section-head"><h3>Alertas</h3><button type="button" class="text-button" data-e-all-alerts>Ver todas</button></div>'+alerts+'</article>':'');
 $('eQuickExpense').onclick=()=>root.openMovementV2?.(null,{tipo:'gasto',moneda:'CUP',cuenta_id:defaultOperationalAccount('CUP')});
 $('eQuickIncome').onclick=()=>root.openMovementV2?.(null,{tipo:'ingreso',moneda:'CUP',cuenta_id:defaultOperationalAccount('CUP')});
 bindHomeLinks(el);
 el.querySelectorAll('[data-e-goto-pay]').forEach(b=>b.onclick=()=>root.goto?.('calendario'));
 el.querySelectorAll('[data-e-alert-index]').forEach(b=>b.onclick=()=>root.openAlertDestination?.(homeAlerts[Number(b.dataset.eAlertIndex)]));
 el.querySelector('[data-e-all-alerts]')?.addEventListener('click',()=>root.goto?.('alertas'));
 el.querySelectorAll('[data-e-goto-plan]').forEach(b=>b.onclick=()=>{root.goto?.('plan');showPlanTab('presupuesto')});
 el.querySelectorAll('[data-e-plan-tab]').forEach(b=>b.onclick=()=>{root.goto?.('plan');showPlanTab(b.dataset.ePlanTab)});
}
function bindHomeLinks(el){
 el.querySelectorAll('[data-e-goto-money]').forEach(b=>b.onclick=()=>{root.goto?.('cuentas');root.showMoneyTab?.('cuentas')});
 el.querySelectorAll('[data-e-goto-reserves]').forEach(b=>b.onclick=()=>{root.goto?.('cuentas');root.showMoneyTab?.('reservas')});
}
function renderPlan(){
 const el=$('stageEPlan'),rec=$('stageDRecurringApp');if(!el||!plan)return;
 const tabs='<div class="e-tabs">'+[['presupuesto','Presupuesto'],['recurrentes','Recurrentes'],['reparto','Reparto']].map(([v,l])=>'<button class="e-tab '+(tab===v?'active':'')+'" data-e-tab="'+v+'">'+l+'</button>').join('')+'</div>';
 if(tab==='reparto'&&historyVisible){if(rec)rec.classList.add('hidden');el.classList.remove('hidden');renderPlanHistory(el,tabs);return;}
 if(tab==='recurrentes'){
  el.classList.remove('hidden');el.innerHTML=tabs;if(rec)rec.classList.remove('hidden');
  bindTabs(el);root.refreshStageD?.();return;
 }
 if(rec)rec.classList.add('hidden');el.classList.remove('hidden');
 if(!plan.configurado){
  el.innerHTML=tabs+'<div class="note-card"><strong>Período sin configurar</strong><p>Confirma la fecha del último cobro y el mes trabajado para activar el cálculo.</p><button class="button button-primary" id="ePlanConfigure">Configurar período</button></div>';
  $('ePlanConfigure').onclick=()=>root.goto?.('calendario');bindTabs(el);return;
 }
 if(tab==='presupuesto'){renderBudget(el,tabs)}
 else {renderDistribution(el,tabs)}
 bindTabs(el);
}
function renderPlanHistory(el,tabs){
 const records=[...(data.planes||[])].filter(p=>p.tipo==='reparto').sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||'')||(b.creado_en||'').localeCompare(a.creado_en||''));
 const periods=data.periodos||[];
 const cards=records.map(record=>{
  const period=periods.find(p=>p.id===record.periodo_id);
  const periodLabel=period?displayDate(period.inicio)+' → '+(period.cierre?displayDate(period.cierre):'abierto'):'Período no disponible';
  const decision=record.decision==='aceptado'?'Aceptado':record.decision==='rechazado'?'Rechazado':'Propuesta registrada';
  const lines=(record.lineas||[]).map(line=>{
   const paid=line.destino==='pago_deuda'?(record.pagos_deuda_minor?.[line.referencia_id]||0):0;
   const status=line.destino==='pago_deuda'?(paid>0?'Pago confirmado: '+money(paid)+' · resto pendiente':'Pago sugerido · pendiente de registrar'):'';
   return '<div class="e-due-row"><strong>'+esc(labelFor(line.destino))+'</strong><span>'+esc(line.nombre||line.razon||'')+(status?' · '+esc(status):'')+'</span><b>'+money(line.importe_minor||0)+'</b></div>';
  }).join('');
  const contributions=(record.movimientos_aportacion||[]).map(id=>data.movimientos.find(m=>m.id===id)).filter(Boolean);
  const contributionHtml=contributions.length?'<h4>Aportaciones registradas</h4>'+contributions.map(m=>'<div class="e-due-row"><span>'+esc(displayDate(m.fecha))+' · '+esc(m.descripcion||'Aportación')+'</span><b>'+money(m.importe_minor,m.moneda)+'</b></div>').join(''):'';
  const debtRows=Object.entries(record.pagos_deuda_minor||{}).filter(([,amount])=>amount>0).map(([id,amount])=>{const debt=data.deudas.find(d=>d.id===id);return '<div class="e-due-row"><span>'+esc(debt?.acreedor||'Deuda no disponible')+' · pagos confirmados</span><b>'+money(amount,debt?.moneda||'CUP')+'</b></div>'}).join('');
  return '<article class="e-card e-plan-history-card"><div class="section-head"><div><h3>'+decision+'</h3><p class="muted">'+esc(displayDate(record.fecha)||'Fecha no disponible')+' · '+esc(periodLabel)+'</p></div><span class="e-mode">'+(record.decision==='aceptado'?'Registrado':'Sin aportaciones')+'</span></div>'+(lines?'<h4>Asignaciones de la propuesta</h4>'+lines:'<p class="muted">No se aceptaron aportaciones en esta propuesta.</p>')+contributionHtml+(debtRows?'<h4>Pagos de deuda confirmados</h4>'+debtRows:'')+'</article>';
 }).join('');
 el.innerHTML=tabs+'<button type="button" class="text-button" data-e-back-reparto>Volver a Reparto</button><article class="e-card"><h3>Historial de decisiones de reparto</h3><p class="muted">Aquí aparecen las propuestas aceptadas o rechazadas por período. Las aportaciones solo figuran como ejecutadas cuando existe un movimiento real vinculado; los pagos de deuda se registran por separado.</p></article>'+(cards||'<div class="empty">Todavía no hay decisiones de reparto guardadas.</div>');
 bindTabs(el);el.querySelector('[data-e-back-reparto]')?.addEventListener('click',()=>{historyVisible=false;renderPlan()});
}
function bindTabs(el){el.querySelectorAll('[data-e-tab]').forEach(b=>b.onclick=()=>showPlanTab(b.dataset.eTab))}
function showPlanTab(next){tab=next;proposal=null;simulation=null;historyVisible=false;renderPlan();if(next==='recurrentes')root.refreshStageD?.()}
function renderBudget(el,tabs){
 const prudent=plan.modo==='prudente';
 const commitments=[...plan.recurrentes.items.map(x=>({...x,tipo:'Recurrente',fecha:x.fecha})),...plan.deudas.items.map(x=>({...x,tipo:'Deuda',fecha:x.fecha_compromiso||x.fecha_limite||null,nombre:x.acreedor}))].sort((a,b)=>String(a.fecha||'9999-12-31').localeCompare(String(b.fecha||'9999-12-31')));
 const grouped=new Map(),displayGroups=[];
 commitments.forEach(item=>{if(item.tipo==='Recurrente'&&item.recurrente_id){let group=grouped.get(item.recurrente_id);if(!group){group={fecha:item.fecha,nombre:item.nombre,tipo:'Recurrente',items:[]};grouped.set(item.recurrente_id,group);displayGroups.push(group)}group.items.push(item);if(item.fecha<group.fecha)group.fecha=item.fecha}else displayGroups.push({fecha:item.fecha,nombre:item.nombre,tipo:item.tipo,items:[item]})});
 displayGroups.sort((a,b)=>String(a.fecha||'9999-12-31').localeCompare(String(b.fecha||'9999-12-31')));
 const commitmentRow=x=>'<button type="button" class="e-due-row e-commit-action" '+(x.tipo==='Recurrente'?'data-e-open-recurring="'+esc(x.recurrente_id)+'"':'data-e-open-debt="'+esc(x.deuda_id)+'"')+'><span>'+esc(displayDate(x.fecha))+'</span><strong>'+esc(x.nombre)+'</strong><small>'+x.tipo+' · <span class="e-nature-chip">'+esc(x.naturaleza||('Prioridad '+(x.prioridad||'media')) )+'</span>'+(x.vencida?'<span class="e-overdue-chip">Vencido</span>':'')+(x.tipo==='Recurrente'&&x.naturaleza==='discrecional'?' · Se puede recortar':'')+'</small><b>'+money(x.importe_minor)+'</b></button>';
 const items=displayGroups.map(group=>{if(group.items.length===1)return commitmentRow(group.items[0]);const total=group.items.reduce((sum,item)=>sum+item.importe_minor,0),last=group.items[group.items.length-1].fecha;return '<details class="e-commit-group"><summary><span><strong>'+esc(group.nombre)+' × '+group.items.length+'</strong><small>'+esc(displayDate(group.fecha))+' – '+esc(displayDate(last))+'</small></span><b>'+money(total)+'</b></summary><div class="e-commit-group-items">'+group.items.map(commitmentRow).join('')+'</div></details>'}).join('');
 const excluded=[...plan.recurrentes.excluded,...plan.deudas.excluded];
 const cut=plan.partidas_recortables.map(x=>'<div class="e-due-row e-cut-row"><strong>'+esc(x.nombre)+'</strong><span>'+esc(x.naturaleza)+'</span><b>'+money(x.importe_minor)+'</b><div class="e-cut-actions"><button type="button" class="text-button" data-e-cut-pause data-e-cut-id="'+esc(x.recurrente_id)+'">Pausar</button><button type="button" class="text-button" data-e-cut-edit data-e-cut-id="'+esc(x.recurrente_id)+'">Editar</button></div></div>').join('');
 const excludedHtml=excluded.length?'<article class="e-card"><h3>No comprometido por modo prudente</h3><p class="muted">No se reserva mientras el cobro esté retrasado; volverá a contarse cuando registres el cobro. No se cancela ni se modifica automáticamente: puedes mantener, pausar o editar cada partida.</p>'+excluded.map(x=>'<div class="e-due-row"><strong>'+esc(x.nombre||x.acreedor)+'</strong><span>'+esc(x.motivo||'')+'</span><b>'+money(x.importe_minor)+'</b></div>').join('')+'</article>':'';
 const deficitHtml=plan.estado==='deficit'?'<article class="e-card e-deficit"><h3>Qué se puede recortar</h3><p>Orden sugerido: primero discrecionales, después importantes. Nunca se recomiendan recortes de partidas esenciales.</p>'+(cut||'<p class="muted">No hay recurrentes discrecionales o importantes identificados para recortar.</p>')+'<p class="muted">1. Recortar el dinero flexible. 2. Pausar aportaciones a objetivos y ahorros. 3. Aplazar deudas no urgentes. 4. Usar el fondo de emergencia solo como último recurso y con autorización.</p></article>':'';
 const explain=plan.explicacion.map(x=>x.concepto==='Límite diario'?'<div class="e-explain-row"><span>Límite diario</span><b>= '+whole(x.importe_minor)+' por día ('+new Intl.NumberFormat('es-ES',{useGrouping:'always',maximumFractionDigits:0}).format(Math.floor((plan.dinero_flexible_minor+plan.gastos_hoy_minor)/100))+' ÷ '+plan.dias_restantes+' días)</b><small>Dinero flexible más los gastos de hoy, distribuido entre los días restantes.</small></div>':'<div class="e-explain-row"><span>'+esc(x.concepto)+'</span><b>'+x.signo+' '+money(x.importe_minor)+'</b><small>'+esc(x.detalle)+'</small></div>').join('');
 const assumptions='<div class="e-assumptions"><h4>Qué se asumió</h4><p>Fecha máxima de cobro: '+esc(displayDate(plan.fecha_max||plan.horizonte))+'</p><p>Modo: '+(prudent?'Prudente':'Normal')+'</p><p>Partidas excluidas: '+(excluded.length?excluded.map(x=>esc(x.nombre||x.acreedor)).join(', '):'Ninguna')+'</p></div>';
 const capacity=plan.capacidad_mensual;
 const capacityHtml=capacity?(capacity.datos_insuficientes?'<article class="e-card"><h3>Capacidad mensual</h3><p>Datos insuficientes: define un ingreso conservador habitual para evaluar la sostenibilidad de nuevos gastos.</p></article>':'<article class="e-card"><h3>Capacidad mensual estimada</h3><div class="e-due-row"><span>Ingreso conservador</span><b>'+money(capacity.ingreso_conservador_minor)+'</b></div><div class="e-due-row"><span>Compromisos mensuales</span><b>− '+money(capacity.comprometido_mensual_minor)+'</b></div><div class="e-due-row"><span>Margen ('+plan.margen_pct+' %)</span><b>− '+money(capacity.margen_minor)+'</b></div><div class="e-proposal-total"><span>Capacidad mensual</span><strong>'+money(capacity.capacidad_mensual_minor)+'</strong></div><p class="muted">Se usa el menor de los últimos tres cobros habituales principales en CUP; si no hay historial, se utiliza el valor manual configurado.</p></article>') : '';
 const foreign=plan.otras_monedas||[];
 const foreignHtml='<article class="e-card"><h3>Obligaciones en otras monedas</h3><p class="muted">Estas obligaciones se calculan por separado. No se convierten a CUP ni se descuentan del dinero operativo en CUP.</p>'+(foreign.length?foreign.map(row=>{
  const items=[...(row.deudas||[]).map(x=>({nombre:x.nombre,fecha:x.fecha,tipo:'Deuda',importe_minor:x.importe_minor})),...(row.recurrentes||[]).map(x=>({nombre:x.nombre,fecha:x.fecha,tipo:'Recurrente',importe_minor:x.importe_minor}))].map(x=>'<div class="e-due-row"><span>'+esc(displayDate(x.fecha)||'')+'</span><strong>'+esc(x.nombre||x.tipo)+'</strong><small>'+x.tipo+'</small><b>'+money(x.importe_minor,row.moneda)+'</b></div>').join('');
  return '<div class="e-card"><div class="e-card-head"><strong>'+row.moneda+'</strong><span class="e-mode">'+(row.alcanza?'Saldo suficiente':'Saldo insuficiente')+'</span></div><div class="e-due-row"><span>Disponible en cuentas</span><b>'+money(row.saldo_minor,row.moneda)+'</b></div><div class="e-due-row"><span>Obligaciones previstas</span><b>'+money(row.comprometido_minor,row.moneda)+'</b></div>'+items+'</div>';
 }).join(''):'<p class="muted">Sin obligaciones previstas en EUR o USD dentro de este horizonte.</p>')+'</article>';
 const mode=prudent?'<div class="e-banner warning"><strong>Modo prudente</strong><span>Tu cobro se retrasó. Calculamos solo hasta '+esc(displayDate(plan.horizonte))+' con un margen mayor y sin comprometer gastos discrecionales ni cuotas bajas no vencidas.</span></div>':'<div class="e-banner info"><strong>Modo normal</strong><span>Horizonte hasta '+esc(displayDate(plan.horizonte))+' · '+plan.dias_restantes+' días.</span></div>';
 const stackedTotal=Math.max(1,plan.dinero_operativo_minor);
 const bar='<div class="e-stack"><button type="button" class="committed" data-e-segment="committed" style="width:'+Math.min(100,100*plan.comprometido_minor/stackedTotal)+'%" aria-label="Comprometido '+money(plan.comprometido_minor)+'"></button><button type="button" class="margin" data-e-segment="margin" style="width:'+Math.min(100,100*plan.margen_minor/stackedTotal)+'%" aria-label="Margen '+money(plan.margen_minor)+'"></button><button type="button" class="flexible" data-e-segment="flexible" style="width:'+Math.max(0,Math.min(100,100*Math.max(0,plan.dinero_flexible_minor)/stackedTotal))+'%" aria-label="Flexible '+money(Math.max(0,plan.dinero_flexible_minor))+'"></button></div><div class="e-legend"><span>Comprometido '+money(plan.comprometido_minor)+'</span><span>Margen '+money(plan.margen_minor)+'</span><span>Flexible '+money(Math.max(0,plan.dinero_flexible_minor))+'</span></div><p id="eSegmentExplanation" class="muted" aria-live="polite">Pulsa un tramo para ver qué representa.</p>';
 const delayTable=sim=>{
  if(!sim?.plan)return '<p class="muted">No hay resultados de simulación.</p>';
  const delayed=sim.plan;
  const rows=[
   {label:'Comprometido',before:plan.comprometido_minor,after:delayed.comprometido_minor,format:money},
   {label:'Margen de seguridad',before:plan.margen_minor,after:delayed.margen_minor,format:money},
   {label:'Dinero flexible',before:plan.dinero_flexible_minor,after:delayed.dinero_flexible_minor,format:money},
   {label:'Límite diario',before:plan.limite_diario_minor,after:delayed.limite_diario_minor,format:whole}
  ];
  const delta=(value,format)=>value===0?format(0):(value>0?'+':'−')+format(Math.abs(value));
  return '<p><strong>Horizonte simulado: '+esc(displayDate(sim.horizonte))+'</strong></p><div class="e-delay-table-wrap"><table class="e-delay-table"><thead><tr><th>Concepto</th><th>Plan actual</th><th>Con retraso</th><th>Diferencia</th></tr></thead><tbody>'+
   rows.map(row=>'<tr><th>'+row.label+'</th><td>'+row.format(row.before)+'</td><td>'+row.format(row.after)+'</td><td>'+delta(row.after-row.before,row.format)+'</td></tr>').join('')+
   '</tbody></table></div>'+(delayed.dinero_flexible_minor<0?'<p class="error">El retraso produciría un déficit de '+money(Math.abs(delayed.dinero_flexible_minor))+'.</p>':'<p class="muted">La simulación no muestra déficit.</p>');
 };
 el.innerHTML=tabs+mode+capacityHtml+foreignHtml+
 '<div class="stat-grid"><article class="stat"><span>Hoy puedes gastar</span><strong>'+whole(plan.disponible_hoy_minor)+'</strong><small>Límite diario '+whole(plan.limite_diario_minor)+'</small></article><article class="stat"><span>Próximos 7 días</span><strong>'+whole(plan.presupuesto_7_dias_minor)+'</strong><small>'+plan.dias_restantes+' días en el horizonte</small></article></div>'+
 '<article class="e-card"><h3>Dinero operativo</h3><div class="e-main-value small">'+money(plan.dinero_operativo_minor)+'</div>'+bar+'<p class="muted">El dinero flexible se obtiene al restar los compromisos y el margen al dinero operativo. Las reservas no forman parte de él.</p></article>'+
 '<article class="e-card"><h3>Comprometido hasta el cobro</h3><div class="e-commit-total">'+money(plan.comprometido_minor)+' <small>Margen '+money(plan.margen_minor)+'</small></div>'+(items||'<p class="muted">No hay compromisos CUP en este horizonte.</p>')+'</article>'+
 excludedHtml+deficitHtml+
 '<article class="e-card"><h3>¿Cómo se calculó?</h3>'+explain+assumptions+'<p class="muted">El dinero flexible es un límite de planificación, no una obligación de gastar. Los ingresos previstos no aumentan el saldo.</p></article>'+
 '<article class="e-card"><h3>Simular retraso del cobro</h3><p class="muted">Compara el plan actual con un posible retraso. La simulación no modifica movimientos, cuentas ni períodos.</p><button class="button button-outline" id="eOpenDelay" type="button">Simular retraso</button></article>'+
 '<dialog id="eDelaySheet" class="dialog e-delay-sheet" aria-labelledby="eDelayTitle"><div class="dialog-head"><h2 id="eDelayTitle">Simular retraso del cobro</h2><button type="button" class="close" id="eDelayClose" aria-label="Cerrar">×</button></div><p class="muted">Indica cuántos días se retrasaría el cobro. Se recalculan los compromisos, el margen, el dinero flexible y el límite diario sin guardar cambios.</p><label>Días de retraso<input id="eDelayDays" type="number" min="0" max="60" value="'+Number(data.config?.dias_prorroga??7)+'"></label><div class="button-row"><button class="button button-primary" id="eSimulate" type="button">Calcular simulación</button></div><div id="eDelayResult">'+(simulation?delayTable(simulation):'<p class="muted">Aún no has ejecutado una simulación.</p>')+'</div></dialog>';
 $('eOpenDelay').onclick=()=>$('eDelaySheet').showModal();
 $('eDelayClose').onclick=()=>$('eDelaySheet').close();
 $('eSimulate').onclick=()=>{try{simulation=E().simulateDelay(data,today(),Number($('eDelayDays').value));$('eDelayResult').innerHTML=delayTable(simulation)}catch(e){$('eDelayResult').innerHTML='<p class="error">'+esc(e.message)+'</p>'}};
 el.querySelectorAll('[data-e-open-recurring]').forEach(b=>b.onclick=()=>{try{root.manageStageDRecurringFromPlan?.(b.dataset.eOpenRecurring,'edit')}catch(error){root.alert(error.message)}});
 el.querySelectorAll('[data-e-open-debt]').forEach(b=>b.onclick=()=>{try{root.showStageDDebtFromPlan?.(b.dataset.eOpenDebt)}catch(error){root.alert(error.message)}});
 const segmentDetails={committed:'Comprometido: dinero reservado para gastos recurrentes y cuotas de deuda que vencen dentro del horizonte.',margin:'Margen de seguridad: cantidad adicional apartada para imprevistos, calculada como porcentaje de los compromisos.',flexible:'Flexible: dinero operativo que queda después de restar compromisos y margen. No incluye reservas.'};
 el.querySelectorAll('[data-e-segment]').forEach(b=>b.onclick=()=>{const host=$('eSegmentExplanation');if(host)host.textContent=segmentDetails[b.dataset.eSegment]||''});
 el.querySelectorAll('[data-e-cut-pause]').forEach(b=>b.onclick=()=>{if(!root.confirm('Se pausará este gasto recurrente. No se borrarán pagos ni movimientos ya registrados. ¿Continuar?'))return;try{root.manageStageDRecurringFromPlan?.(b.dataset.eCutId,'pause')}catch(error){root.alert(error.message)}});
 el.querySelectorAll('[data-e-cut-edit]').forEach(b=>b.onclick=()=>{try{root.manageStageDRecurringFromPlan?.(b.dataset.eCutId,'edit')}catch(error){root.alert(error.message)}});
}
function renderDistribution(el,tabs){
 const historyButton='<button type="button" class="text-button" data-e-plan-history>Ver historial de planes</button>';
 const bindHistory=()=>el.querySelector('[data-e-plan-history]')?.addEventListener('click',()=>{historyVisible=true;renderPlan()});
 const hasDecision=data.planes.some(p=>p.tipo==='reparto'&&p.periodo_id===plan.periodo_id);
 if(!plan.permite_reparto&&proposal?.origen!=='extraordinario'){
  el.innerHTML=tabs+'<article class="e-card"><h3>Reparto no disponible</h3><p>'+(plan.estado==='deficit'?'Existe un déficit: primero hay que cubrir los compromisos y necesidades.':plan.modo==='prudente'?'Durante el modo prudente no se recomiendan aportaciones.':'El dinero flexible es inferior a 10 CUP.')+'</p>'+historyButton+'</article>';bindHistory();return;
 }
 if(hasDecision&&!proposal){
  const saved=data.planes.filter(p=>p.tipo==='reparto'&&p.periodo_id===plan.periodo_id).at(-1);
  const debts=(saved.lineas||[]).filter(x=>x.destino==='pago_deuda').map(x=>{const d=data.deudas.find(y=>y.id===x.referencia_id);if(!d)return '';const outstanding=root.FinanzasEngineV2.debtOutstanding(data,d.id);const paid=saved.pagos_deuda_minor?.[d.id]||0;const amount=Math.min(outstanding,Math.max(0,x.importe_minor-paid));return amount>0?'<div class="e-due-row"><strong>'+esc(d.acreedor)+'</strong><span>Pago sugerido</span><b>'+money(amount)+'</b><button class="button button-outline" data-e-pay-debt="'+d.id+'" data-e-pay-amount="'+amount+'" data-e-plan-id="'+saved.id+'">Registrar pago</button></div>':''}).join('');
  el.innerHTML=tabs+'<article class="e-card"><h3>Decisión registrada</h3><p>Ya registraste la decisión «'+esc(saved.decision)+'» para este período. No repetiremos la propuesta automáticamente, pero puedes solicitar otra a demanda.</p>'+(debts?'<h4>Pagos de deuda pendientes de confirmar</h4><p class="muted">No se ha pagado ninguna deuda automáticamente. Registra solo los pagos que decidas realizar.</p>'+debts:'')+'<button class="button button-outline" id="eReplan">Preparar otra propuesta</button>'+historyButton+'</article>';
  el.querySelectorAll('[data-e-pay-debt]').forEach(b=>b.onclick=()=>paySuggestedDebt(b.dataset.ePayDebt,Number(b.dataset.ePayAmount),b.dataset.ePlanId));
  $('eReplan').onclick=()=>{try{proposal=E().buildDistributionPlan(data,plan);renderPlan()}catch(e){root.alert(e.message)}};bindHistory();
  return;
 }
 if(!proposal){
  const householdInvite=!(data.config?.reparto?.hogar?.activo)?'<div class="e-banner info"><strong>¿Quieres aportar al hogar?</strong><span>Puedes activar una propuesta prudente de aporte desde Configuración → Reparto.</span><button class="text-button" id="eInviteHousehold">Configurar aporte</button></div>':'';
  el.innerHTML=tabs+householdInvite+'<article class="e-card"><h3>Planificar reparto</h3><p>El dinero flexible después de compromisos y margen es '+money(plan.dinero_flexible_minor)+'. La cascada protege una parte para tus gastos y propone aportes voluntarios. Nada se ejecuta sin tu confirmación.</p><button class="button button-primary" id="eCreateProposal">Preparar propuesta</button>'+historyButton+'</article>';bindHistory();
  $('eInviteHousehold')?.addEventListener('click',()=>root.goto?.('configuracion'));
  $('eCreateProposal').onclick=()=>{try{proposal=E().buildDistributionPlan(data,plan);renderDistribution(el,tabs)}catch(e){root.alert(e.message)}};return;
 }
 const protectedMarkup=proposal.protegido_minor>0?'<div class="e-proposal-protected"><strong>Protegido para gastar: '+money(proposal.protegido_minor)+'</strong><small>No editable. Este importe permanece disponible para gastos del período.</small></div>':'';
 const householdWarning=proposal.aporte_hogar_aviso?'<p class="muted">'+(proposal.aporte_hogar_estimado?'~ ':'')+esc(proposal.aporte_hogar_aviso)+'</p>':'';
 const lines=proposal.lineas.map((x,i)=>'<div class="e-proposal-row"><div><strong>'+esc(labelFor(x.destino))+'</strong><small>'+esc(x.nombre||x.razon)+'</small></div>'+(x.destino==='flexible'?'<strong data-e-flexible-line>'+money(x.importe_minor)+'</strong>':'<label class="e-amount-edit"><input type="text" inputmode="numeric" value="'+formatWholeCup(x.importe_minor/100)+'" data-e-line-amount="'+i+'"> CUP'+(x.destino==='aporte_hogar'&&proposal.aporte_hogar_estimado?' · ~ estimado':'')+'</label>')+'</div>').join('');
 const householdPercent=proposal.aporte_hogar_porcentaje_ingreso!==null&&proposal.aporte_hogar_porcentaje_ingreso!==undefined?'<p class="muted">Equivale al '+proposal.aporte_hogar_porcentaje_ingreso+' % del cobro principal neto registrado.</p>':'';
 const hasHouseholdBase=(data.recurrentes||[]).some(r=>r.estado==='activo'&&r.frecuencia==='cada_periodo'&&String(r.nombre||'').trim().toLowerCase()==='aporte al hogar');
 const householdBaseNote=proposal.aporte_hogar_base_recurrente?'<p class="muted">La base de '+money(proposal.capacidad_hogar_minor)+' ya está reservada como gasto recurrente; esta propuesta solo distribuye el excedente.</p>':'';
 const householdBaseButton=data.config?.reparto?.hogar?.activo&&proposal.historial_periodos?.length>=2&&proposal.capacidad_hogar_minor>0&&!hasHouseholdBase?'<button type="button" class="button button-outline" id="eSetHouseholdBase">Establecer base segura como recurrente ('+money(proposal.capacidad_hogar_minor)+')</button>':'';
 el.innerHTML=tabs+'<article class="e-card"><h3>Propuesta de reparto</h3><p>Importes redondeados a CUP entero. Puedes reducir o ajustar cada línea antes de aceptar; las aportaciones son voluntarias.</p>'+protectedMarkup+householdWarning+householdPercent+householdBaseNote+householdBaseButton+lines+'<div class="e-proposal-total"><span>Dinero flexible inicial</span><strong>'+money(proposal.dinero_flexible_minor)+'</strong></div><div class="e-proposal-total"><span>Dinero flexible final</span><strong id="eFlexibleFinal">'+money(proposal.dinero_flexible_minor)+'</strong></div><p id="eProposalWarning" class="error" role="alert"></p><p class="muted">'+esc(proposal.explicacion)+'</p><div class="button-row"><button class="button button-primary" id="eAcceptProposal">Aceptar aportaciones</button><button class="button button-outline" id="eRejectProposal">Rechazar</button></div>'+historyButton+'</article>';
 const updateFlexible=()=>{
  const values=proposal.lineas.map((line,i)=>{const input=el.querySelector('[data-e-line-amount="'+i+'"]');if(line.destino==='flexible')return 0;const parsed=parseWholeCup(input?.value||'0');return Number.isSafeInteger(parsed)&&parsed>=0?parsed*100:NaN});
  const invalid=values.some(value=>!Number.isSafeInteger(value));
  const consumed=proposal.lineas.reduce((sum,line,i)=>sum+(line.destino==='flexible'?0:(Number.isSafeInteger(values[i])?values[i]:0)),0);
  const remaining=proposal.dinero_flexible_minor-consumed;
  const valid=!invalid&&remaining>=0;
  const display=money(Math.max(0,remaining));
  const total=el.querySelector('#eFlexibleFinal'),line=el.querySelector('[data-e-flexible-line]'),warning=el.querySelector('#eProposalWarning'),accept=el.querySelector('#eAcceptProposal');
  if(total)total.textContent=display;
  if(line)line.textContent=display;
  if(warning)warning.textContent=invalid?'Introduce importes enteros en CUP.':valid?'':'Las partidas editadas superan el dinero flexible inicial por '+money(-remaining)+'. Reduce algún importe para continuar.';
  if(accept)accept.disabled=!valid;
 };
 el.querySelectorAll('[data-e-line-amount]').forEach(input=>input.addEventListener('input',updateFlexible));
 updateFlexible();
 $('eSetHouseholdBase')?.addEventListener('click',()=>{
  try{
   const category=data.categorias.find(x=>x.estado==='activa'&&String(x.nombre||'').trim().toLowerCase()==='familia y relaciones');
   if(!category)throw new Error('No existe una categoría activa Familia y relaciones.');
   const next=window.FinanzasStageDEngine.saveRecurring(data,{id:uuid(),nombre:'Aporte al hogar',importe_minor:proposal.capacidad_hogar_minor,moneda:'CUP',categoria_id:category.id,naturaleza:'importante',frecuencia:'cada_periodo',proxima_fecha:window.FinanzasStageCEngine.addDays(today(),1),n_dias:1,dia_semana:1,dia_mes:1,variabilidad_pct:0,estado:'activo',notas:'Base segura recurrente de aporte al hogar.'});
   persist(next);renderPlan();root.showToast?.('Base segura del hogar configurada como recurrente.');
  }catch(error){root.alert(error.message)}
 });
 $('eAcceptProposal').onclick=acceptProposal;
 $('eRejectProposal').onclick=()=>recordDecision('rechazado',[]);bindHistory();
}
function labelFor(dest){return ({fondo_emergencia:'Fondo de emergencia',ahorro_largo_plazo:'Ahorro a largo plazo',ahorro_libre:'Ahorro libre',objetivo:'Objetivo',financiacion_objetivo_divisa:'Apartar CUP para objetivo en divisas',financiacion_deuda_divisa:'Apartar CUP para deuda en divisas',pago_deuda:'Pago de deuda',aporte_hogar:'Aporte al hogar',flexible:'Dinero flexible'})[dest]||dest}
function persist(next){root.FinanzasStorageV2.saveState(next);data=root.FinanzasStorageV2.readCurrent();proposal=null;simulation=null;if(root.refreshStageB)root.refreshStageB();else refresh();root.refreshStageD?.();root.refreshStageDDebt?.();root.refreshStageGAlerts?.()}
function recordDecision(decision,lines){
 const record={id:uuid(),tipo:'reparto',periodo_id:plan.periodo_id,fecha:today(),decision,lineas:lines,creado_en:new Date().toISOString()};
 const next={...data,planes:[...(data.planes||[]),record]};persist(next);
}
function acceptProposal(){
 try{
  const selected=proposal.lineas.map((line,i)=>{
   if(line.destino==='flexible')return {...line};
   const input=document.querySelector('[data-e-line-amount="'+i+'"]');
   const value=parseWholeCup(input?.value??formatWholeCup(line.importe_minor/100));
   if(!Number.isSafeInteger(value)||value<0||value>Math.floor(line.importe_minor/100))throw new Error('Revisa los importes de la propuesta.');
   return {...line,importe_minor:value*100};
  });
  const contributionLines=selected.filter(x=>['fondo_emergencia','ahorro_largo_plazo','ahorro_libre','objetivo','financiacion_objetivo_divisa','financiacion_deuda_divisa'].includes(x.destino)&&x.importe_minor>0);
  const contributionTotal=contributionLines.reduce((n,x)=>n+x.importe_minor,0);
  const debtTotal=selected.filter(x=>x.destino==='pago_deuda').reduce((n,x)=>n+x.importe_minor,0);
  const householdTotal=selected.filter(x=>x.destino==='aporte_hogar').reduce((n,x)=>n+x.importe_minor,0);
  if(contributionTotal+debtTotal+householdTotal>proposal.dinero_flexible_minor)throw new Error('Las líneas de la propuesta superan el dinero flexible disponible.');
  const flexibleLine=selected.find(x=>x.destino==='flexible');
  if(flexibleLine)flexibleLine.importe_minor=Math.max(0,proposal.dinero_flexible_minor-contributionTotal-debtTotal);
  if(contributionTotal>Math.max(0,plan.dinero_operativo_minor))throw new Error('Las aportaciones superan el dinero operativo disponible.');
  if(!root.confirm('Se registrarán aportaciones por '+money(contributionTotal)+'. El aporte al hogar ('+money(householdTotal)+') abrirá un gasto para que lo confirmes; no se registrará automáticamente. No se pagará ninguna deuda automáticamente. ¿Confirmas?'))return;
  let next=data;const movementIds=[];
  for(const line of contributionLines){
   let allocationId=line.asignacion_id||line.referencia_id;
   if(line.destino==='financiacion_objetivo_divisa'){
    const goal=next.asignaciones.find(a=>a.id===line.objetivo_id&&a.tipo==='objetivo'&&['EUR','USD'].includes(a.moneda)&&a.estado==='activa');
    if(!goal)throw new Error('El objetivo en divisas ya no está activo. Actualiza la propuesta.');
    let funding=next.asignaciones.find(a=>a.tipo==='financiacion_objetivo_divisa'&&a.objetivo_divisa_id===goal.id&&a.moneda==='CUP'&&!['cancelada','archivada'].includes(a.estado));
    if(!funding){const now=new Date().toISOString();funding={id:uuid(),nombre:'Compra de divisa · '+goal.nombre,moneda:'CUP',tipo:'financiacion_objetivo_divisa',objetivo_divisa_id:goal.id,estado:'activa',meta_minor:0,prioridad:goal.prioridad||'media',fecha_objetivo:goal.fecha_objetivo||null,creado_en:now,actualizado_en:now};next={...next,asignaciones:[...next.asignaciones,funding]};}
    allocationId=funding.id;line.asignacion_id=allocationId;
   }else if(line.destino==='financiacion_deuda_divisa'){
    const debt=next.deudas.find(d=>d.id===line.deuda_id&&['EUR','USD'].includes(d.moneda)&&!['cancelada','saldada'].includes(d.estado));
    if(!debt)throw new Error('La deuda en divisas ya no está pendiente. Actualiza la propuesta.');
    let funding=next.asignaciones.find(a=>a.tipo==='financiacion_deuda_divisa'&&a.deuda_divisa_id===debt.id&&a.moneda==='CUP'&&!['cancelada','archivada'].includes(a.estado));
    if(!funding){const now=new Date().toISOString();funding={id:uuid(),nombre:'Compra de divisa · Deuda '+debt.acreedor,moneda:'CUP',tipo:'financiacion_deuda_divisa',deuda_divisa_id:debt.id,estado:'activa',meta_minor:0,prioridad:debt.prioridad||'media',fecha_objetivo:debt.fecha_limite||debt.cuota_proxima_fecha||null,creado_en:now,actualizado_en:now};next={...next,asignaciones:[...next.asignaciones,funding]};}
    allocationId=funding.id;line.asignacion_id=allocationId;
   }
   const allocation=next.asignaciones.find(a=>a.id===allocationId);
   if(!allocation)throw new Error('No se encontró la reserva u objetivo '+line.nombre+'.');
   const movement={id:uuid(),tipo:'aportacion',fecha:today(),importe_minor:line.importe_minor,moneda:allocation.moneda,descripcion:line.destino==='financiacion_objetivo_divisa'?'Apartado CUP para comprar '+(line.moneda_objetivo||'divisa')+': '+line.nombre:'Aportación desde plan de reparto: '+(line.nombre||labelFor(line.destino)),asignacion_id:allocationId,estado:'vigente'};
   next=root.FinanzasEngineV2.appendMovement(next,movement);movementIds.push(movement.id);
  }
  const record={id:uuid(),tipo:'reparto',periodo_id:plan.periodo_id,fecha:today(),decision:'aceptado',origen:proposal.origen||'periodo',lineas:selected.filter(line=>line.destino!=='aporte_hogar'),protegido_gasto_minor:proposal.protegido_minor||0,movimientos_aportacion:movementIds,pagos_deuda_minor:{},creado_en:new Date().toISOString()};
  next={...next,planes:[...(next.planes||[]),record]};persist(next);
  if(householdTotal>0){
   const family=next.categorias.find(x=>String(x.nombre||'').trim().toLowerCase()==='familia y relaciones');
   const account=next.cuentas.find(x=>x.estado==='activa'&&x.moneda==='CUP'&&x.operativa)||next.cuentas.find(x=>x.estado==='activa'&&x.moneda==='CUP');
   root.openMovementV2?.(null,{tipo:'gasto',fecha:today(),moneda:'CUP',importe_minor:householdTotal,categoria_id:family?.id||'',naturaleza:'importante',descripcion:'Aporte al hogar',cuenta_id:account?.id||'',origen_reparto:'hogar'});
  }
 }catch(error){root.alert(error.message)}
}
function paySuggestedDebt(id,amount,planId){
 const debt=data.deudas.find(x=>x.id===id);if(!debt)return;
 const accounts=data.cuentas.filter(a=>a.estado==='activa'&&a.operativa&&a.moneda==='CUP');
 if(!accounts.length){root.alert('No hay una cuenta CUP operativa activa.');return}
 const value=root.prompt('Importe a pagar a '+debt.acreedor+' (máximo sugerido '+money(amount)+'):',String(Math.floor(amount/100)));
 if(value===null)return;const minor=Math.round(parseLocalizedAmount(value)*100);if(!Number.isSafeInteger(minor)||minor<=0||minor>amount){root.alert('Importe no válido.');return}
 const accountChoice=root.prompt('Cuenta de pago:\n'+accounts.map((a,i)=>(i+1)+'. '+a.nombre).join('\n')+'\nEscribe el número:','1');
 if(accountChoice===null)return;const account=accounts[Number(accountChoice)-1];if(!account){root.alert('Cuenta no válida.');return}
 try{
  const details={id:uuid(),fecha:today(),hoy:today(),importe_minor:minor,cuenta_id:account.id,descripcion:'Pago a '+debt.acreedor};
  let next=root.FinanzasStageDDebtEngine.registerPayment(data,id,details);
  if(next.requires_installment_confirmation){details.cuenta_como_cuota=root.confirm('El pago es inferior a la cuota. ¿Quieres que cuente como cuota pagada y avance la próxima fecha?');next=root.FinanzasStageDDebtEngine.registerPayment(data,id,details)}
  if(!root.confirm('Registrar el pago de '+money(minor)+' desde '+account.nombre+'?'))return;
  if(planId)next={...next,planes:(next.planes||[]).map(p=>p.id===planId?{...p,pagos_deuda_minor:{...(p.pagos_deuda_minor||{}),[id]:(p.pagos_deuda_minor?.[id]||0)+minor}}:p)};
  persist(next);
 }catch(error){root.alert(error.message)}
}
root.offerExtraordinaryIncomeDistribution=offerExtraordinaryIncomeDistribution;
root.showPlanTab=showPlanTab;
root.refreshStageE=refresh;
root.initStageE=refresh;
root.paySuggestedDebt=paySuggestedDebt;
})(typeof window!=='undefined'?window:globalThis);
