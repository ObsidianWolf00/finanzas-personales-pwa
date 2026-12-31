(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 let data=null,calendarMonth=today().slice(0,7),calendarSelected=today();
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=n=>new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format((n||0)/100)+' CUP';
const parseLocalizedAmount=raw=>{let value=String(raw??'').trim().replace(/\s/g,'');if(!value)return NaN;if(value.includes(',')&&value.includes('.'))value=value.replace(/\./g,'').replace(',','.');else if(value.includes(','))value=value.replace(',','.');return Number(value)};
 const displayDate=value=>window.formatDisplayDate?.(value)||String(value||'');
 const displayMonth=value=>window.formatDisplayMonth?.(value)||String(value||'');
 const monthOf=d=>d.slice(0,7);
 function toast(message){if(window.showToast)window.showToast(message);else console.warn(message)}
 function persist(){window.FinanzasStorageV2.saveState(data);if(window.refreshLegacyView)window.refreshLegacyView();window.refreshStageB?.();window.refreshStageD?.();window.refreshStageE?.();window.refreshStageGAlerts?.();render()}
 function current(){return window.FinanzasStageCEngine.currentPeriod(data)}
 function shiftMonth(value,delta){const [y,m]=value.split('-').map(Number);const d=new Date(y,m-1+delta,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
 function renderWorkCalendar(config){
  const e=window.FinanzasStageCEngine,cal=e.getWorkCalendar(config,calendarMonth);
  if(!calendarSelected.startsWith(calendarMonth))calendarSelected=calendarMonth+'-01';
  const selected=cal.days.find(d=>d.fecha===calendarSelected);
  const monthTitle=new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric'}).format(new Date(Number(calendarMonth.slice(0,4)),Number(calendarMonth.slice(5,7))-1,1));
  const weekdayHeads=['L','M','X','J','V','S','D'].map(x=>'<span class="calendar-weekday">'+x+'</span>').join('');
  const cells=cal.days.map(day=>{
   if(!day.inMonth)return '<span class="calendar-empty"></span>';
   const kind=day.exception?(day.exception.tipo==='trabajado'?'exception-worked':'exception-off'):(day.working?'workday':'offday');
   const title=day.exception?(day.exception.tipo==='trabajado'?'Trabajado':'No trabajado')+(day.exception.motivo?' · '+day.exception.motivo:''):(day.working?'Día laboral habitual':'Día no laboral habitual');
   return '<button type="button" class="calendar-day '+kind+(day.fecha===calendarSelected?' selected':'')+'" data-calendar-day="'+day.fecha+'" title="'+esc(title)+'" aria-label="'+esc(day.fecha+' · '+title)+'"><span>'+day.dia+'</span>'+(day.exception?'<i></i>':'')+'</button>';
  }).join('');
  let detail='Día laboral habitual';
  if(selected?.exception)detail=(selected.exception.tipo==='trabajado'?'Excepción: trabajado':'Excepción: no trabajado')+(selected.exception.motivo?' · '+esc(selected.exception.motivo):'');
  else if(selected&&!selected.working)detail='Día no laboral habitual';
  const dateLabel=new Intl.DateTimeFormat('es-ES',{weekday:'long',day:'numeric',month:'long'}).format(new Date(Number(calendarSelected.slice(0,4)),Number(calendarSelected.slice(5,7))-1,Number(calendarSelected.slice(8,10))));
  return '<div class="panel"><h3>Calendario laboral</h3><p class="muted">Vista mensual de tus jornadas según los días habituales y las excepciones registradas. Toca un día para ver cómo se interpreta.</p>'+
   '<div class="calendar-toolbar"><button type="button" class="button button-outline" id="calendarPrev" aria-label="Mes anterior">‹</button><strong>'+esc(monthTitle)+'</strong><button type="button" class="button button-outline" id="calendarNext" aria-label="Mes siguiente">›</button></div>'+
   '<div class="calendar-grid">'+weekdayHeads+cells+'</div>'+
   '<div class="calendar-legend"><span><i class="legend-work"></i> Laboral</span><span><i class="legend-off"></i> No laboral</span><span><i class="legend-exception"></i> Excepción</span></div>'+
   '<div class="calendar-summary"><div><strong>'+cal.dias_laborales+'</strong><small>Días trabajados previstos</small></div><div><strong>'+cal.dias_no_laborales+'</strong><small>Días no laborales</small></div></div>'+
   '<div class="calendar-detail"><strong>'+esc(dateLabel)+'</strong><span>'+detail+'</span></div></div>';
 }

 function render(){
  const host=$('stageCApp');if(!host||!data)return;
  const e=window.FinanzasStageCEngine,c=data.config,period=current(),now=today();
  const latestIncome=[...(data.movimientos||[])].filter(m=>m.tipo==='ingreso'&&m.moneda==='CUP'&&m.estado!=='anulado').sort((a,b)=>b.fecha.localeCompare(a.fecha))[0];
  const suggestedDate=latestIncome?.fecha||data.metadatos?.periodo_inicial_pendiente?.fecha_candidata||now;
  const suggestedMonth=e.suggestPayMonth(suggestedDate,period?.mes_cobro);
  const wi=period?e.calculatePayWindow(period,now,c):null;
  const accountOptions=(data.cuentas||[]).filter(a=>a.moneda==='CUP'&&a.estado==='activa').map(a=>'<option value="'+esc(a.id)+'">'+esc(a.nombre)+'</option>').join('');
  const days=e.DAYS.map((day,i)=>'<label class="checkline"><input type="checkbox" name="workday" value="'+(i+1)+'" '+(c.dias_laborales.includes(i+1)?'checked':'')+'> '+day[0].toUpperCase()+day.slice(1)+'</label>').join('');
  const exceptions=(c.excepciones_laborales||[]).map((x,i)=>'<div class="movement"><div class="movement-main"><strong>'+esc(displayDate(x.fecha_inicio))+(x.fecha_fin!==x.fecha_inicio?' → '+esc(displayDate(x.fecha_fin)):'')+'</strong><small>'+(x.tipo==='trabajado'?'Día trabajado':'No trabajado')+(x.motivo?' · '+esc(x.motivo):'')+'</small></div><button class="button button-outline" data-remove-exception="'+i+'">Quitar</button></div>').join('');
  let periodBlock='';
  if(period){
   const livePlan=window.FinanzasStageEEngine?.calculatePlan(data,now);
   const surplus=livePlan?.configurado?Math.max(0,livePlan.dinero_flexible_minor):null;
   periodBlock=(surplus===null?'':'<div class="goal-meta"><span>Sobrante disponible antes del cobro</span><b>'+money(surplus)+'</b></div><p class="muted">No es un ingreso nuevo: ya forma parte de tu dinero operativo.</p>')+'<div class="goal-meta"><span>Inicio del período</span><b>'+esc(displayDate(period.inicio))+'</b></div>'+
    '<div class="goal-meta"><span>Mes del cobro</span><b>'+esc(displayMonth(period.mes_cobro))+'</b></div>'+
    '<div class="goal-meta"><span>Modo de cálculo</span><b>'+(wi.modo==='prudente'?'Prudente':'Normal')+'</b></div>'+
    '<div class="goal-meta"><span>Fecha máxima de cobro</span><b>'+esc(displayDate(wi.fecha_max))+'</b></div>'+
    '<div class="goal-meta"><span>Horizonte actual</span><b>'+esc(displayDate(wi.horizonte))+' · '+wi.dias_restantes+' día(s)</b></div>'+
    (wi.modo==='prudente'?'<p class="error">La fecha máxima pasó sin registrar el cobro. Se aplica el margen prudente y la prórroga móvil; no se recomiendan aportaciones.</p>':'<p class="muted">El próximo cobro se espera entre los días '+c.dias_cobro.min+' y '+c.dias_cobro.max+' del mes siguiente. El dinero no se suma hasta registrarlo.</p>')+
    '<h3 style="margin-top:18px">Registrar nuevo cobro principal</h3>'+
    '<form id="stageCIncomeForm"><label>Importe neto recibido (CUP)<input name="amount" type="text" inputmode="decimal" placeholder="0,00" required></label>'+
    '<div class="form-grid"><label>Fecha en que lo recibiste<input name="date" type="date" value="'+now+'" required></label><label>Mes en que recibiste el cobro<input name="month" type="month" value="'+window.FinanzasStageCEngine.suggestPayMonth(now)+'" required></label></div>'+
    '<label>Cuenta donde entró<select name="account" required>'+accountOptions+'</select></label><label>Descripción<input name="description" maxlength="100" value="Cobro principal"></label>'+
    '<p class="muted">Solo registra dinero que ya recibiste. Al guardar, se cerrará el período anterior y se abrirá el nuevo.</p><button class="button button-primary" type="submit">Registrar cobro y abrir período</button></form>';
  }else{
   periodBlock='<p class="muted">Todavía no hay un período financiero configurado. Confirma la fecha de tu último cobro principal ya registrado. Esta operación solo establece el inicio del período: no crea ingresos ni modifica saldos.</p>'+
    '<form id="stageCInitForm"><div class="form-grid"><label>Fecha del último cobro<input name="date" type="date" value="'+esc(suggestedDate)+'" required></label><label>Mes en que recibiste el último cobro<input name="month" type="month" value="'+esc(suggestedMonth)+'" required></label></div>'+
    '<button class="button button-primary" type="submit">Confirmar período inicial</button></form>';
  }
  const periods=(data.periodos||[]).slice().sort((a,b)=>b.inicio.localeCompare(a.inicio)).map(p=>'<div class="movement"><div class="movement-main"><strong>'+esc(displayDate(p.inicio))+' · '+esc(displayMonth(p.mes_cobro))+'</strong><small>'+(p.cierre?'Cerrado el '+esc(displayDate(p.cierre)):'Período actual abierto')+(p.resumen?' · Gastos '+money(p.resumen.gastos_consumo_minor):'')+'</small></div></div>').join('');
  host.innerHTML='<div class="panel"><h3>Período financiero</h3>'+periodBlock+'</div>'+
   '<div class="panel"><h3>Días laborales habituales</h3><p class="muted">Marca los días en que normalmente trabajas. Las excepciones del calendario pueden modificar días concretos o rangos sin cambiar estos valores habituales.</p><form id="stageCWorkdaysForm"><div class="form-grid">'+days+'</div><button class="button button-primary" type="submit">Guardar días habituales</button></form></div>'+
   renderWorkCalendar(c)+
   '<div class="panel"><h3>Excepciones del calendario</h3><p class="muted">Úsalas para vacaciones, ausencias, feriados o jornadas extraordinarias. Una excepción puede cubrir un solo día o un rango.</p>'+
   '<form id="stageCExceptionForm"><div class="form-grid"><label>Desde<input name="start" type="date" value="'+now+'" required></label><label>Hasta<input name="end" type="date" value="'+now+'" required></label></div>'+
   '<label>Tipo<select name="type"><option value="no_trabajado">No trabajado</option><option value="trabajado">Trabajado</option></select></label><label>Motivo (opcional)<input name="reason" maxlength="100" placeholder="Ej. Vacaciones, feriado..."></label>'+
   '<button class="button button-outline" type="submit">Añadir excepción</button></form><div class="list-card" style="margin-top:12px">'+(exceptions||'<div class="empty">No hay excepciones registradas.</div>')+'</div></div>'+
   '<div class="panel"><h3>Historial de períodos</h3>'+(periods||'<div class="empty">Aún no hay períodos.</div>')+'</div>';
  bind();
 }
 function showOverdueDecision(state,occurrences,onDecision){
  const groups=new Map();
  for(const item of occurrences){
   const key=item.recurrente_id+'|'+item.moneda;
   const group=groups.get(key)||{nombre:item.nombre,moneda:item.moneda,count:0,total:0,first:item.fecha,last:item.fecha};
   group.count++;group.total+=item.importe_minor;group.first=item.fecha<group.first?item.fecha:group.first;group.last=item.fecha>group.last?item.fecha:group.last;groups.set(key,group);
  }
  const formatAmount=(minor,currency)=>new Intl.NumberFormat('es-ES',{style:'currency',currency:currency||'CUP'}).format(minor/100);
  const rows=[...groups.values()].sort((a,b)=>a.first.localeCompare(b.first)).map(group=>'<div class="period-summary-row"><span><strong>'+esc(group.nombre)+'</strong><br>'+group.count+' ocurrencia(s) · '+esc(displayDate(group.first))+(group.last!==group.first?' a '+esc(displayDate(group.last)):'')+'</span><strong>'+formatAmount(group.total,group.moneda)+'</strong></div>').join('');
  let dlg=document.getElementById('overdueOccurrencesDialog');
  if(!dlg){dlg=document.createElement('dialog');dlg.id='overdueOccurrencesDialog';dlg.className='dialog overdue-occurrences-dialog';document.body.appendChild(dlg);}
  dlg.dataset.requiredDecision='true';
  dlg.innerHTML='<div class="overdue-occurrences-content"><div class="dialog-head"><div><div class="eyebrow">REVISIÓN DEL NUEVO PERÍODO</div><h2>Hay ocurrencias vencidas</h2></div></div><p>Estos gastos recurrentes no tienen un pago ni una omisión registrada. Si los mantienes, seguirán contando como comprometidos y reducirán el dinero flexible. Si ya no corresponden, puedes omitirlos; quedarán anotados en el historial y dejarán de reservar presupuesto.</p><article class="period-summary-card"><h3>Ocurrencias pendientes</h3>'+rows+'</article><p class="muted">La decisión se aplica a todas las ocurrencias vencidas de esta lista. No modifica los pagos ya registrados ni elimina los recurrentes.</p><div class="dialog-actions"><button type="button" class="button button-outline" data-overdue-keep>Confirmar y mantener</button><button type="button" class="button button-primary" data-overdue-skip>Omitir vencidas</button></div></div>';
  const finish=action=>{
   if(!dlg.open)return;
   let outcome;
   try{outcome=onDecision(action)}catch(error){console.error('No se pudo resolver las ocurrencias vencidas:',error);toast(error.message||'No se pudo actualizar el nuevo período.');return;}
   dlg.close();dlg.dataset.requiredDecision='false';dlg.remove();
   if(outcome)showPeriodTransition(outcome);
  };
  dlg.querySelector('[data-overdue-keep]').onclick=()=>finish('keep');
  dlg.querySelector('[data-overdue-skip]').onclick=()=>finish('skip');
  dlg.addEventListener('cancel',event=>event.preventDefault(),{once:true});
  dlg.showModal();
 }
 function showPeriodTransition(result){
  const summary=result.closed_period.resumen||{};
  const nextPlan=window.FinanzasStageEEngine?.calculatePlan(result.state,today());
  let dlg=document.getElementById('periodTransitionDialog');
  if(!dlg){
   dlg=document.createElement('dialog');dlg.id='periodTransitionDialog';dlg.className='dialog period-transition-dialog';document.body.appendChild(dlg);
  }
  const rows=[
   ['Ingreso registrado',result.movement?.importe_minor,false],
   ['Sobrante del período anterior',summary.sobrante_minor,false],
   ['Comprometido del nuevo período',nextPlan?.comprometido_minor,true],
   ['Dinero flexible del nuevo período',nextPlan?.dinero_flexible_minor,true]
  ].filter(([,value])=>Number.isSafeInteger(value));
  const details=rows.map(([label,value,estimated],index)=>'<div class="period-summary-row"><span>'+label+(index===1?' · No es un ingreso nuevo':'')+(estimated?' · estimado':'')+'</span><strong>'+(estimated?'~ ':'')+money(value)+'</strong></div>').join('');
  dlg.innerHTML='<div class="period-transition-content"><div class="dialog-head"><div><div class="eyebrow">CAMBIO DE PERÍODO</div><h2>Tu nuevo período ha comenzado</h2></div></div><p>El cobro quedó registrado y el período anterior se cerró.</p><article class="period-summary-card"><h3>Resumen del nuevo período</h3>'+details+'</article><div class="dialog-actions"><button type="button" class="button button-outline" data-period-close>Más tarde</button><button type="button" class="button button-primary" data-period-plan>Ver plan de reparto</button></div></div>';
  dlg.querySelector('[data-period-close]').onclick=()=>dlg.close();
  dlg.querySelector('[data-period-plan]').onclick=()=>{dlg.close();window.goto?.('plan');window.showPlanTab?.('reparto')};
  dlg.showModal();
 }
 function bind(){
  const prev=$('calendarPrev'),next=$('calendarNext');
  if(prev)prev.onclick=()=>{calendarMonth=shiftMonth(calendarMonth,-1);calendarSelected=calendarMonth+'-01';render()};
  if(next)next.onclick=()=>{calendarMonth=shiftMonth(calendarMonth,1);calendarSelected=calendarMonth+'-01';render()};
  $('stageCApp').querySelectorAll('[data-calendar-day]').forEach(button=>button.onclick=()=>{calendarSelected=button.dataset.calendarDay;render()});

  const init=$('stageCInitForm');
  if(init){const date=init.querySelector('input[name="date"]'),month=init.querySelector('input[name="month"]');date.onchange=()=>{try{month.value=window.FinanzasStageCEngine.suggestPayMonth(date.value)}catch(err){}};}
  const incomeForm=$('stageCIncomeForm');
  if(incomeForm){const date=incomeForm.querySelector('input[name="date"]'),month=incomeForm.querySelector('input[name="month"]');date.onchange=()=>{try{month.value=window.FinanzasStageCEngine.suggestPayMonth(date.value)}catch(err){}};}
  const initForm=$('stageCInitForm');if(initForm)initForm.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(init);try{data=window.FinanzasStageCEngine.initializePeriod(data,{inicio:fd.get('date'),mes_cobro:fd.get('month'),hoy:today()});persist();toast('Período inicial confirmado. No se creó ningún ingreso.')}catch(err){toast(err.message)}};
  const income=$('stageCIncomeForm');if(income)income.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(income);try{const amount=parseLocalizedAmount(fd.get('amount'));if(!Number.isFinite(amount)||amount<=0)throw new Error('Introduce el importe neto realmente recibido.');const result=window.FinanzasStageCEngine.registerPrimaryIncome(data,{fecha:fd.get('date'),mes_cobro:fd.get('month'),hoy:today(),importe_minor:Math.round(amount*100),cuenta_id:fd.get('account'),descripcion:fd.get('description')},window.FinanzasEngineV2);data=result.state;persist();if(result.closed_period){const overdue=window.FinanzasStageDEngine?.calculateOccurrences(data,today(),today()).filter(item=>item.vencida&&!item.confirmada)||[];if(overdue.length)showOverdueDecision(data,overdue,action=>{let next=data;for(const item of overdue)next=action==='skip'?window.FinanzasStageDEngine.skipOccurrence(next,item.recurrente_id,today(),item.fecha):window.FinanzasStageDEngine.confirmOccurrence(next,item.recurrente_id,today(),item.fecha);data=next;persist();return {...result,state:data};});else showPeriodTransition(result);}else toast('Cobro registrado y período abierto.');}catch(err){toast(err.message)}};
  const workdays=$('stageCWorkdaysForm');if(workdays)workdays.onsubmit=ev=>{ev.preventDefault();const days=[...workdays.querySelectorAll('input[name="workday"]:checked')].map(x=>Number(x.value));const next={...data.config,dias_laborales:days};try{window.FinanzasStageCEngine.validateConfig(next);data={...data,config:next};persist();toast('Días laborales guardados.')}catch(err){toast(err.message)}};
  const exception=$('stageCExceptionForm');if(exception)exception.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(exception);try{const next=window.FinanzasStageCEngine.addWorkException(data.config,{fecha_inicio:fd.get('start'),fecha_fin:fd.get('end'),tipo:fd.get('type'),motivo:String(fd.get('reason')||'').trim()});data={...data,config:next};persist();toast('Excepción laboral añadida.')}catch(err){toast(err.message)}};
  $('stageCApp').querySelectorAll('[data-remove-exception]').forEach(button=>button.onclick=()=>{try{data={...data,config:window.FinanzasStageCEngine.removeWorkException(data.config,Number(button.dataset.removeException))};persist();toast('Excepción eliminada.')}catch(err){toast(err.message)}});
 }
 window.openPrimaryIncomeForm=function(){window.goto?.('calendario');render();const form=$('stageCIncomeForm');if(!form)return false;form.scrollIntoView({behavior:'smooth',block:'center'});form.querySelector('input[name="amount"]')?.focus();return true};
 window.showPeriodTransition=showPeriodTransition;
 window.initStageC=function(){try{data=window.FinanzasStorageV2.readCurrent();if(data)render()}catch(err){console.error(err);toast('No se pudo cargar Calendario laboral: '+err.message)}};
 window.refreshStageC=function(){try{data=window.FinanzasStorageV2.readCurrent();if(data&&$('view-calendario')&&!$('view-calendario').classList.contains('hidden'))render()}catch(err){console.error(err)}};
})();