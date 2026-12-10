(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 let data=null,calendarMonth=today().slice(0,7),calendarSelected=today();
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=n=>new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format((n||0)/100)+' CUP';
 const monthOf=d=>d.slice(0,7);
 function toast(message){if(window.showToast)window.showToast(message);else alert(message)}
 function persist(){window.FinanzasStorageV2.saveState(data);if(window.refreshLegacyView)window.refreshLegacyView();if(window.refreshStageB)window.refreshStageB();render()}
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
  const suggestedMonth=e.suggestPayMonth(suggestedDate);
  const wi=period?e.calculatePayWindow(period,now,c):null;
  const accountOptions=(data.cuentas||[]).filter(a=>a.moneda==='CUP'&&a.estado==='activa').map(a=>'<option value="'+esc(a.id)+'">'+esc(a.nombre)+'</option>').join('');
  const days=e.DAYS.map((day,i)=>'<label class="checkline"><input type="checkbox" name="workday" value="'+(i+1)+'" '+(c.dias_laborales.includes(i+1)?'checked':'')+'> '+day[0].toUpperCase()+day.slice(1)+'</label>').join('');
  const exceptions=(c.excepciones_laborales||[]).map((x,i)=>'<div class="movement"><div class="movement-main"><strong>'+esc(x.fecha_inicio)+(x.fecha_fin!==x.fecha_inicio?' → '+esc(x.fecha_fin):'')+'</strong><small>'+(x.tipo==='trabajado'?'Día trabajado':'No trabajado')+(x.motivo?' · '+esc(x.motivo):'')+'</small></div><button class="button button-outline" data-remove-exception="'+i+'">Quitar</button></div>').join('');
  let periodBlock='';
  if(period){
   const livePlan=window.FinanzasStageEEngine?.calculatePlan(data,now);
   const surplus=livePlan?.configurado?Math.max(0,livePlan.dinero_flexible_minor):null;
   periodBlock=(surplus===null?'':'<div class="goal-meta"><span>Sobrante disponible antes del cobro</span><b>'+money(surplus)+'</b></div><p class="muted">No es un ingreso nuevo: ya forma parte de tu dinero operativo.</p>')+'<div class="goal-meta"><span>Inicio del período</span><b>'+esc(period.inicio)+'</b></div>'+
    '<div class="goal-meta"><span>Mes del cobro</span><b>'+esc(period.mes_cobro)+'</b></div>'+
    '<div class="goal-meta"><span>Modo de cálculo</span><b>'+(wi.modo==='prudente'?'Prudente':'Normal')+'</b></div>'+
    '<div class="goal-meta"><span>Fecha máxima de cobro</span><b>'+esc(wi.fecha_max)+'</b></div>'+
    '<div class="goal-meta"><span>Horizonte actual</span><b>'+esc(wi.horizonte)+' · '+wi.dias_restantes+' día(s)</b></div>'+
    (wi.modo==='prudente'?'<p class="error">La fecha máxima pasó sin registrar el cobro. Se aplica el margen prudente y la prórroga móvil; no se recomiendan aportaciones.</p>':'<p class="muted">El próximo cobro se espera entre los días '+c.dias_cobro.min+' y '+c.dias_cobro.max+' del mes siguiente. El dinero no se suma hasta registrarlo.</p>')+
    '<h3 style="margin-top:18px">Registrar nuevo cobro principal</h3>'+
    '<form id="stageCIncomeForm"><label>Importe neto recibido (CUP)<input name="amount" type="number" min="0.01" step="0.01" required></label>'+
    '<div class="form-grid"><label>Fecha en que lo recibiste<input name="date" type="date" value="'+now+'" required></label><label>Mes en que recibiste el cobro<input name="month" type="month" value="'+window.FinanzasStageCEngine.suggestPayMonth(now)+'" required></label></div>'+
    '<label>Cuenta donde entró<select name="account" required>'+accountOptions+'</select></label><label>Descripción<input name="description" maxlength="100" value="Cobro principal"></label>'+
    '<p class="muted">Solo registra dinero que ya recibiste. Al guardar, se cerrará el período anterior y se abrirá el nuevo.</p><button class="button button-primary" type="submit">Registrar cobro y abrir período</button></form>';
  }else{
   periodBlock='<p class="muted">Todavía no hay un período financiero configurado. Confirma la fecha de tu último cobro principal ya registrado. Esta operación solo establece el inicio del período: no crea ingresos ni modifica saldos.</p>'+
    '<form id="stageCInitForm"><div class="form-grid"><label>Fecha del último cobro<input name="date" type="date" value="'+esc(suggestedDate)+'" required></label><label>Mes en que recibiste el último cobro<input name="month" type="month" value="'+esc(suggestedMonth)+'" required></label></div>'+
    '<button class="button button-primary" type="submit">Confirmar período inicial</button></form>';
  }
  const periods=(data.periodos||[]).slice().sort((a,b)=>b.inicio.localeCompare(a.inicio)).map(p=>'<div class="movement"><div class="movement-main"><strong>'+esc(p.inicio)+' · '+esc(p.mes_cobro)+'</strong><small>'+(p.cierre?'Cerrado el '+esc(p.cierre):'Período actual abierto')+(p.resumen?' · Gastos '+money(p.resumen.gastos_consumo_minor):'')+'</small></div></div>').join('');
  host.innerHTML='<div class="panel"><h3>Período financiero</h3>'+periodBlock+'</div>'+
   '<div class="panel"><h3>Configuración de cobro</h3><form id="stageCConfigForm">'+
   '<div class="form-grid"><label>Día mínimo esperado<input name="min" type="number" min="1" max="31" value="'+c.dias_cobro.min+'" required></label><label>Día habitual<input name="usual" type="number" min="1" max="31" value="'+c.dias_cobro.habitual+'" required></label></div>'+
   '<div class="form-grid"><label>Día máximo conservador<input name="max" type="number" min="1" max="31" value="'+c.dias_cobro.max+'" required></label><label>Prórroga prudente (días)<input name="extension" type="number" min="1" max="31" value="'+c.dias_prorroga+'" required></label></div>'+
   '<div class="form-grid"><label>Margen normal (%)<input name="margin" type="number" min="0" max="100" value="'+c.margen_pct+'" required></label><label>Margen prudente (%)<input name="prudent" type="number" min="0" max="100" value="'+c.margen_prudente_pct+'" required></label></div>'+
   '<h3>Días laborales habituales</h3><div class="form-grid">'+days+'</div><button class="button button-primary" type="submit">Guardar configuración</button></form></div>'+
   renderWorkCalendar(c)+
   '<div class="panel"><h3>Excepciones del calendario</h3><p class="muted">Úsalas para vacaciones, ausencias, feriados o jornadas extraordinarias. Una excepción puede cubrir un solo día o un rango.</p>'+
   '<form id="stageCExceptionForm"><div class="form-grid"><label>Desde<input name="start" type="date" value="'+now+'" required></label><label>Hasta<input name="end" type="date" value="'+now+'" required></label></div>'+
   '<label>Tipo<select name="type"><option value="no_trabajado">No trabajado</option><option value="trabajado">Trabajado</option></select></label><label>Motivo (opcional)<input name="reason" maxlength="100" placeholder="Ej. Vacaciones, feriado..."></label>'+
   '<button class="button button-outline" type="submit">Añadir excepción</button></form><div class="list-card" style="margin-top:12px">'+(exceptions||'<div class="empty">No hay excepciones registradas.</div>')+'</div></div>'+
   '<div class="panel"><h3>Historial de períodos</h3>'+(periods||'<div class="empty">Aún no hay períodos.</div>')+'</div>';
  bind();
 }
 function showPeriodTransition(result){
  const previous=result.closed_period,summary=previous.resumen||{},next=result.period;
  let dlg=document.getElementById('periodTransitionDialog');
  if(!dlg){
   dlg=document.createElement('dialog');dlg.id='periodTransitionDialog';dlg.className='dialog period-transition-dialog';document.body.appendChild(dlg);
  }
  const rows=[
   ['Ingresos registrados',summary.ingresos_minor],
   ['Gastos de consumo',summary.gastos_consumo_minor],
   ['Pagos de deudas',summary.pagos_deuda_minor],
   ['Dinero flexible al cierre',summary.sobrante_minor]
  ].filter(([,value])=>Number.isSafeInteger(value));
  const details=rows.map(([label,value])=>'<div class="period-summary-row"><span>'+label+'</span><strong>'+money(value)+'</strong></div>').join('');
  const accepted=summary.plan_aceptado?'<p class="muted">Plan de reparto anterior: '+esc(summary.plan_aceptado.decision)+(summary.plan_aceptado.fecha?' · '+esc(summary.plan_aceptado.fecha):'')+'</p>':'<p class="muted">No consta una decisión de reparto para el período anterior.</p>';
  dlg.innerHTML='<div class="dialog-head"><div><div class="eyebrow">CAMBIO DE PERÍODO</div><h2>Tu nuevo período ha comenzado</h2></div><button type="button" class="close" data-period-close aria-label="Cerrar">×</button></div><p>El cobro quedó registrado y el período anterior se cerró.</p><article class="period-summary-card"><h3>Período anterior</h3><p class="muted">'+esc(previous.inicio)+' — '+esc(previous.cierre)+'</p>'+details+accepted+'</article><article class="period-summary-card"><h3>Nuevo período</h3><p>Inicio: <strong>'+esc(next?.inicio||'—')+'</strong></p><p>Mes de cobro asociado: <strong>'+esc(next?.mes_cobro||'—')+'</strong></p><p class="muted">El saldo disponible ya refleja el cobro real. Las previsiones no se convierten en ingresos automáticamente.</p></article><div class="dialog-actions"><button type="button" class="button button-outline" data-period-close>Ahora no</button><button type="button" class="button button-primary" data-period-plan>Preparar reparto</button></div>';
  dlg.querySelectorAll('[data-period-close]').forEach(button=>button.onclick=()=>dlg.close());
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
  const income=$('stageCIncomeForm');if(income)income.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(income);try{const amount=Number(fd.get('amount'));if(!Number.isFinite(amount)||amount<=0)throw new Error('Introduce el importe neto realmente recibido.');const result=window.FinanzasStageCEngine.registerPrimaryIncome(data,{fecha:fd.get('date'),mes_cobro:fd.get('month'),hoy:today(),importe_minor:Math.round(amount*100),cuenta_id:fd.get('account'),descripcion:fd.get('description')},window.FinanzasEngineV2);data=result.state;persist();if(result.closed_period)showPeriodTransition(result);else toast('Cobro registrado y período abierto.');}catch(err){toast(err.message)}};
  const config=$('stageCConfigForm');if(config)config.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(config);const days=[...config.querySelectorAll('input[name="workday"]:checked')].map(x=>Number(x.value));const next={...data.config,dias_cobro:{min:Number(fd.get('min')),habitual:Number(fd.get('usual')),max:Number(fd.get('max'))},dias_prorroga:Number(fd.get('extension')),margen_pct:Number(fd.get('margin')),margen_prudente_pct:Number(fd.get('prudent')),dias_laborales:days};try{window.FinanzasStageCEngine.validateConfig(next);data={...data,config:next};persist();toast('Configuración guardada.')}catch(err){toast(err.message)}};
  const exception=$('stageCExceptionForm');if(exception)exception.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(exception);try{const next=window.FinanzasStageCEngine.addWorkException(data.config,{fecha_inicio:fd.get('start'),fecha_fin:fd.get('end'),tipo:fd.get('type'),motivo:String(fd.get('reason')||'').trim()});data={...data,config:next};persist();toast('Excepción laboral añadida.')}catch(err){toast(err.message)}};
  $('stageCApp').querySelectorAll('[data-remove-exception]').forEach(button=>button.onclick=()=>{try{data={...data,config:window.FinanzasStageCEngine.removeWorkException(data.config,Number(button.dataset.removeException))};persist();toast('Excepción eliminada.')}catch(err){toast(err.message)}});
 }
 window.initStageC=function(){try{data=window.FinanzasStorageV2.readCurrent();if(data)render()}catch(err){console.error(err);toast('No se pudo cargar Cobro y calendario: '+err.message)}};
 window.refreshStageC=function(){try{data=window.FinanzasStorageV2.readCurrent();if(data&&$('view-calendario')&&!$('view-calendario').classList.contains('hidden'))render()}catch(err){console.error(err)}};
})();