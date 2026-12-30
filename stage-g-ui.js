(function(root){
'use strict';
const $=id=>document.getElementById(id);
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={critica:'Crítica',advertencia:'Advertencia',informativa:'Información'};
const order={critica:0,advertencia:1,informativa:2};
let filter='todas';
function alertKey(alert){return JSON.stringify([alert.codigo||'',alert.id||alert.deuda_id||alert.recurrente_id||alert.cuenta_id||alert.objetivo_id||'global',alert.importe_minor??null]);}
function dismissInformational(alert){
 if(alert.nivel!=='informativa')return;
 const state=root.FinanzasStorageV2.readCurrent();if(!state)return;
 const key=alertKey(alert),previous=Array.isArray(state.metadatos?.alertas_descartadas)?state.metadatos.alertas_descartadas:[];
 if(previous.includes(key))return;
 root.FinanzasStorageV2.saveState({...state,metadatos:{...(state.metadatos||{}),alertas_descartadas:[...previous,key]}});
 render();
}
function alertTitle(alert){
 const titles={copia_desactualizada:'Copia de seguridad pendiente',periodo_no_configurado:'Configura tu período financiero',reservas_descubiertas:'Reservas sin cobertura suficiente',deficit:'Déficit de dinero operativo',modo_prudente:'Cobro retrasado',deuda_vencida:'Deuda vencida',recurrente_vencido:'Pago recurrente pendiente',deuda_proxima:'Próximo vencimiento de deuda',obligacion_otra_moneda:'Saldo insuficiente en '+(alert.moneda||'otra moneda'),gasto_esencial_sin_definir:'Fondo de emergencia sin configurar',datos_insuficientes:'Datos insuficientes para evaluar',capacidad_mensual_negativa:'Capacidad mensual negativa',plan_reparto_disponible:'Propuesta de reparto disponible',fondo_bajo:'Fondo de emergencia por debajo del objetivo'};
 return titles[alert.codigo]||'Revisión necesaria';
}
function actionLabel(alert){return ({deficit:'Ver qué recortar',reservas_descubiertas:'Retirar de una reserva',periodo_no_configurado:'Configurar cobro',deuda_vencida:'Pagar deuda',recurrente_vencido:'Confirmar pago',deuda_proxima:'Ver deuda',obligacion_otra_moneda:'Ver obligación',capacidad_mensual_negativa:'Revisar recurrentes',copia_desactualizada:'Hacer copia',fondo_bajo:'Ver fondo',plan_reparto_disponible:'Ver plan de reparto',datos_insuficientes:'Completar datos',gasto_esencial_sin_definir:'Definir gasto esencial',modo_prudente:'Registrar cobro'})[alert.codigo]||'Ver sección relacionada'};
function destination(alert){
 const code=alert.codigo||'';
 switch(code){
  case 'deuda_vencida':
  case 'deuda_proxima':
   root.goto?.('deudas');break;
  case 'recurrente_vencido':
   root.goto?.('recurrentes');break;
  case 'reservas_descubiertas':
   root.goto?.('cuentas');root.showMoneyTab?.('reservas');break;
  case 'fondo_bajo':
   root.goto?.('cuentas');root.showMoneyTab?.('reservas');break;
  case 'obligacion_otra_moneda':
   root.goto?.('plan');root.showPlanTab?.('presupuesto');break;
  case 'periodo_no_configurado':
   root.goto?.('calendario');break;
  case 'modo_prudente':{
   const state=root.FinanzasStorageV2.readCurrent(),period=root.FinanzasStageCEngine?.currentPeriod(state);
   if(!period){root.goto?.('calendario');break;}
   const account=state?.cuentas?.find(a=>a.estado==='activa'&&a.operativa&&a.moneda==='CUP'),now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
   root.openMovementV2?.(null,{tipo:'ingreso',moneda:'CUP',cuenta_id:account?.id,subtipo:'habitual',es_cobro_principal:true,descripcion:'Cobro principal',mes_cobro:root.FinanzasStageCEngine?.suggestPayMonth(today)});
   break;
  }
  case 'copia_desactualizada':
   root.goto?.('ajustes');break;
  case 'gasto_esencial_sin_definir':
  case 'datos_insuficientes':
   root.goto?.('configuracion');break;
  case 'capacidad_mensual_negativa':
   root.goto?.('plan');root.showPlanTab?.('recurrentes');break;
  case 'plan_reparto_disponible':
   root.goto?.('plan');root.showPlanTab?.('reparto');break;
  case 'deficit':
  default:
   root.goto?.('plan');root.showPlanTab?.('presupuesto');break;
 }
}
function render(){
 const host=$('stageGAlerts');if(!host)return;
 try{
  const state=root.FinanzasStorageV2.readCurrent();
  if(!state){root.updateAlertBadge?.(0);host.innerHTML='<div class="empty">No hay datos financieros disponibles.</div>';return;}
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  const plan=root.FinanzasStageEEngine.calculatePlan(state,today());
  const alerts=(plan.alertas||[]).slice();
  const reminderDays=Number(state.config?.recordatorio_copia_dias??14);
  const backupDate=state.metadatos?.ultima_exportacion;
  if(!backupDate){
   alerts.push({codigo:'copia_desactualizada',nivel:'advertencia',mensaje:'Todavía no has exportado una copia de seguridad. Guarda una copia fuera de este teléfono para proteger tus datos.'});
  }else if(Number.isInteger(reminderDays)&&reminderDays>0){
   const elapsed=Math.floor((Date.now()-new Date(backupDate).getTime())/86400000);
   if(Number.isFinite(elapsed)&&elapsed>=reminderDays)alerts.push({codigo:'copia_desactualizada',nivel:'advertencia',mensaje:'Han pasado '+elapsed+' días desde la última copia exportada. Guarda una copia reciente para proteger tus datos.'});
  }
  alerts.sort((a,b)=>(order[a.nivel]??9)-(order[b.nivel]??9));
  const currentInfoKeys=new Set(alerts.filter(a=>a.nivel==='informativa').map(alertKey));
  const storedDismissed=Array.isArray(state.metadatos?.alertas_descartadas)?state.metadatos.alertas_descartadas:[];
  const activeDismissed=storedDismissed.filter(key=>currentInfoKeys.has(key));
  if(activeDismissed.length!==storedDismissed.length)root.FinanzasStorageV2.saveState({...state,metadatos:{...(state.metadatos||{}),alertas_descartadas:activeDismissed}});
  const activeAlerts=alerts.filter(a=>a.nivel!=='informativa'||!activeDismissed.includes(alertKey(a)));
  alerts.length=0;alerts.push(...activeAlerts);
  const badgeCount=alerts.filter(a=>a.nivel==='critica'||a.nivel==='advertencia').length;
  root.updateAlertBadge?.(badgeCount);
  const counts={critica:0,advertencia:0,informativa:0};
  alerts.forEach(a=>{if(counts[a.nivel]!==undefined)counts[a.nivel]++});
  const visible=alerts.filter(a=>filter==='todas'||a.nivel===filter);
  const tabs=[['todas','Todas ('+alerts.length+')'],['critica','Críticas ('+counts.critica+')'],['advertencia','Advertencias ('+counts.advertencia+')'],['informativa','Informativas ('+counts.informativa+')']];
  let previousLevel=null;
  const cards=visible.map(a=>{
   const heading=filter==='todas'&&previousLevel!==a.nivel?'<h3 class="alert-group-heading">'+escapeHtml(labels[a.nivel]||'Avisos')+'</h3>':'';
   previousLevel=a.nivel;
   const index=alerts.indexOf(a);
   return heading+'<article class="note-card '+(a.nivel==='critica'?'critical':a.nivel==='advertencia'?'warning':'')+'" data-alert-card-index="'+index+'"><div class="section-head"><strong>'+escapeHtml(alertTitle(a))+'</strong><span class="alert-level-label">'+escapeHtml(labels[a.nivel]||'Aviso')+'</span></div><p>'+escapeHtml(a.mensaje)+'</p>'+(a.importe_minor!=null?'<p class="muted">Importe relacionado: '+new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format(a.importe_minor/100)+' CUP</p>':'')+'<div class="v2-actions"><button type="button" class="button button-outline" data-alert-index="'+index+'">'+escapeHtml(actionLabel(a))+'</button>'+(a.nivel==='informativa'?'<button type="button" class="text-button" data-alert-dismiss-index="'+index+'">Descartar</button>':'')+'</div></article>';
  }).join('');
  const emptyMessage=filter==='todas'?'Todo en orden. No hay alertas.':'No hay alertas en esta categoría.';
  host.innerHTML='<div class="stat-grid"><article class="stat"><span>Críticas</span><strong>'+counts.critica+'</strong></article><article class="stat"><span>Advertencias</span><strong>'+counts.advertencia+'</strong></article><article class="stat"><span>Informativas</span><strong>'+counts.informativa+'</strong></article></div><div class="e-tabs">'+tabs.map(([v,l])=>'<button type="button" class="e-tab '+(filter===v?'active':'')+'" data-alert-filter="'+v+'">'+l+'</button>').join('')+'</div>'+(cards||'<div class="panel"><div class="empty">'+emptyMessage+'</div></div>');
  host.querySelectorAll('[data-alert-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.alertFilter;render()});
  host.querySelectorAll('[data-alert-index]').forEach(b=>b.onclick=()=>destination(alerts[Number(b.dataset.alertIndex)]));
  host.querySelectorAll('[data-alert-dismiss-index]').forEach(b=>b.onclick=()=>dismissInformational(alerts[Number(b.dataset.alertDismissIndex)]));
  host.querySelectorAll('[data-alert-card-index]').forEach(card=>{
   let startX=null;card.addEventListener('touchstart',event=>{startX=event.changedTouches?.[0]?.clientX??null},{passive:true});
   card.addEventListener('touchend',event=>{const endX=event.changedTouches?.[0]?.clientX;if(startX!==null&&endX!==undefined&&startX-endX>75){const alert=alerts[Number(card.dataset.alertCardIndex)];dismissInformational(alert);}startX=null;},{passive:true});
  });
 }catch(error){root.updateAlertBadge?.(0);console.error('No se pudo actualizar el centro de alertas:',error);host.innerHTML='<div class="note-card"><strong>No se pudieron calcular las alertas</strong><p>'+escapeHtml(error.message)+'</p></div>';}
}
root.openAlertDestination=destination;
root.alertActionLabel=actionLabel;
root.initStageGAlerts=render;
root.refreshStageGAlerts=render;
})(window);
