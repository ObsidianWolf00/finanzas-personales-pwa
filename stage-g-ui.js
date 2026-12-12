(function(root){
'use strict';
const $=id=>document.getElementById(id);
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={critica:'Crítica',advertencia:'Advertencia',informativa:'Información'};
const order={critica:0,advertencia:1,informativa:2};
let filter='todas';
function actionLabel(alert){return ({deficit:'Ver qué recortar',reservas_descubiertas:'Retirar de una reserva',periodo_no_configurado:'Configurar cobro',deuda_vencida:'Pagar deuda',recurrente_vencido:'Confirmar pago',deuda_proxima:'Ver deuda',obligacion_otra_moneda:'Ver obligación',capacidad_mensual_negativa:'Revisar recurrentes',copia_desactualizada:'Hacer copia',fondo_bajo:'Ver fondo',plan_reparto_disponible:'Ver plan de reparto',datos_insuficientes:'Completar datos',gasto_esencial_sin_definir:'Definir gasto esencial',modo_prudente:'Ver presupuesto prudente'})[alert.codigo]||'Ver sección relacionada'};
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
  case 'modo_prudente':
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
  const backupDate=state.metadatos?.ultima_exportacion||state.metadatos?.creado_en||state.metadatos?.migrado_en;
  if(backupDate&&Number.isInteger(reminderDays)&&reminderDays>0){
   const elapsed=Math.floor((Date.now()-new Date(backupDate).getTime())/86400000);
   if(Number.isFinite(elapsed)&&elapsed>=reminderDays)alerts.push({codigo:'copia_desactualizada',nivel:'informativa',mensaje:'Han pasado '+elapsed+' días desde la última copia registrada. Exporta una copia reciente para proteger tus datos.'});
  }
  alerts.sort((a,b)=>(order[a.nivel]??9)-(order[b.nivel]??9));
  root.updateAlertBadge?.(alerts.length);
  const counts={critica:0,advertencia:0,informativa:0};
  alerts.forEach(a=>{if(counts[a.nivel]!==undefined)counts[a.nivel]++});
  const visible=alerts.filter(a=>filter==='todas'||a.nivel===filter);
  const tabs=[['todas','Todas ('+alerts.length+')'],['critica','Críticas ('+counts.critica+')'],['advertencia','Advertencias ('+counts.advertencia+')'],['informativa','Informativas ('+counts.informativa+')']];
  const cards=visible.map((a,i)=>'<article class="note-card '+(a.nivel==='critica'?'critical':a.nivel==='advertencia'?'warning':'')+'"><div class="section-head"><strong>'+escapeHtml(labels[a.nivel]||'Aviso')+'</strong></div><p>'+escapeHtml(a.mensaje)+'</p>'+(a.importe_minor!=null?'<p class="muted">Importe relacionado: '+(a.importe_minor/100).toFixed(2)+' CUP</p>':'')+'<button type="button" class="button button-outline" data-alert-index="'+alerts.indexOf(a)+'"">'+escapeHtml(actionLabel(a))+'</button></article>').join('');
  host.innerHTML='<div class="stat-grid"><article class="stat"><span>Críticas</span><strong>'+counts.critica+'</strong></article><article class="stat"><span>Advertencias</span><strong>'+counts.advertencia+'</strong></article><article class="stat"><span>Informativas</span><strong>'+counts.informativa+'</strong></article></div><div class="e-tabs">'+tabs.map(([v,l])=>'<button type="button" class="e-tab '+(filter===v?'active':'')+'" data-alert-filter="'+v+'">'+l+'</button>').join('')+'</div>'+(cards||'<div class="panel"><div class="empty">No hay alertas en esta categoría.</div></div>');
  host.querySelectorAll('[data-alert-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.alertFilter;render()});
  host.querySelectorAll('[data-alert-index]').forEach(b=>b.onclick=()=>destination(alerts[Number(b.dataset.alertIndex)]));
 }catch(error){root.updateAlertBadge?.(0);console.error('No se pudo actualizar el centro de alertas:',error);host.innerHTML='<div class="note-card"><strong>No se pudieron calcular las alertas</strong><p>'+escapeHtml(error.message)+'</p></div>';}
}
root.openAlertDestination=destination;
root.alertActionLabel=actionLabel;
root.initStageGAlerts=render;
root.refreshStageGAlerts=render;
})(window);
