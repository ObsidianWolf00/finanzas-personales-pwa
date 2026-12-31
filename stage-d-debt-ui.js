(function(){
'use strict';
const $=id=>document.getElementById(id),E=()=>window.FinanzasStageDDebtEngine;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const money=(n,c)=>new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format((n||0)/100)+' '+c;
const parseLocalizedAmount=raw=>{let value=String(raw??'').trim().replace(/\s/g,'');if(!value)return NaN;if(value.includes(',')&&value.includes('.'))value=value.replace(/\./g,'').replace(',','.');else if(value.includes(','))value=value.replace(',','.');return Number(value)};
const formatAmountInput=minorValue=>new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format((minorValue||0)/100);
const displayDate=value=>window.formatDisplayDate?.(value)||String(value||'');
const uuid=()=>window.crypto?.randomUUID?.()||'v2-'+Date.now()+'-'+Math.random().toString(36).slice(2);
let data=null,editing=null,filter='pendientes',expanded=null,action=null,notice='';

const DEBT_DRAFT_PREFIX='finanzas.debt.draft.v1.';
function debtDraftStorage(){try{return window.localStorage||null}catch(_){return null}}
function debtDraftKey(id=editing){return DEBT_DRAFT_PREFIX+(id||'new')}
function saveDebtDraft(form,record=null){
 const storage=debtDraftStorage();if(!storage||!form)return;
 const draft={version:1,recordId:record?.id||null,recordSnapshot:record?JSON.stringify(record):null,fields:{}};
 for(const control of Array.from(form.elements||[])){
  const name=control.name,type=String(control.type||'').toLowerCase();
  if(!name||control.disabled||['password','file','submit','button','reset'].includes(type))continue;
  if((type==='checkbox'||type==='radio')&&!control.checked)continue;
  if(!Object.prototype.hasOwnProperty.call(draft.fields,name))draft.fields[name]=[];
  draft.fields[name].push(String(control.value??''));
 }
 try{storage.setItem(debtDraftKey(record?.id||null),JSON.stringify(draft))}catch(_){}
}
function restoreDebtDraft(form,record=null){
 const storage=debtDraftStorage();if(!storage||!form)return false;
 const key=debtDraftKey(record?.id||null);let draft;
 try{draft=JSON.parse(storage.getItem(key)||'null')}catch(_){return false}
 if(!draft||draft.version!==1||draft.recordId!==(record?.id||null)||draft.recordSnapshot!==(record?JSON.stringify(record):null)||!draft.fields||typeof draft.fields!=='object'){
  try{storage.removeItem(key)}catch(_){}
  return false;
 }
 for(const control of Array.from(form.elements||[])){
  const values=draft.fields[control.name];if(!control.name||!Array.isArray(values))continue;
  const type=String(control.type||'').toLowerCase();
  if(type==='checkbox'||type==='radio')control.checked=values.includes(String(control.value??''));
  else if(values.length)control.value=values[0];
 }
 return true;
}
function clearDebtDraft(id=editing){
 const storage=debtDraftStorage();try{storage?.removeItem(debtDraftKey(id||null))}catch(_){}
}
function save(){try{window.FinanzasStorageV2.saveState(data)}catch(e){data=window.FinanzasStorageV2.readCurrent();render();throw e}action=null;render();window.refreshStageB?.();window.refreshStageGAlerts?.()}
function horizon(){const p=window.FinanzasStageCEngine?.currentPeriod(data);if(!p)return today();const w=window.FinanzasStageCEngine.calculatePayWindow(p,today(),data.config);return w.horizonte||today()}
function derived(){return (data.deudas||[]).map(d=>E().deriveDebt(data,d,today(),horizon()))}
function open(d){
 editing=d?.id||null;const f=$('stageDDebtForm');f.classList.remove('hidden');
 for(const k of ['acreedor','tipo','moneda','fecha_registro','fecha_limite','prioridad','cuota_frecuencia','cuota_proxima_fecha','cuota_n_dias','notas'])if(f.elements[k])f.elements[k].value=d?.[k]??({tipo:'deuda_real',moneda:'CUP',fecha_registro:today(),prioridad:'media',cuota_frecuencia:'mensual',cuota_n_dias:15}[k]??'');
 f.elements.importe.value=d?formatAmountInput(d.importe_original_minor):'';f.elements.cuota.value=d?.cuota_minor?formatAmountInput(d.cuota_minor):'';
 restoreDebtDraft(f,d||null);
 $('stageDDebtError').textContent='';$('stageDDebtFormTitle').textContent=d?'Editar deuda u obligación':'Nueva deuda u obligación';$('stageDDebtFormTitle').scrollIntoView({behavior:'smooth'});
}
function saveForm(ev){
 ev.preventDefault();const f=ev.currentTarget,draftId=editing;
 try{
  const quota=f.elements.cuota.value.trim();
  const d={id:editing||uuid(),acreedor:f.elements.acreedor.value.trim(),tipo:f.elements.tipo.value,moneda:f.elements.moneda.value,importe_original_minor:Math.round(parseLocalizedAmount(f.elements.importe.value)*100),fecha_registro:f.elements.fecha_registro.value,fecha_limite:f.elements.fecha_limite.value||null,prioridad:f.elements.prioridad.value,cuota_minor:quota?Math.round(parseLocalizedAmount(quota)*100):null,cuota_frecuencia:quota?f.elements.cuota_frecuencia.value:null,cuota_proxima_fecha:quota?f.elements.cuota_proxima_fecha.value:null,cuota_n_dias:quota&&f.elements.cuota_frecuencia.value==='cada_n_dias'?Number(f.elements.cuota_n_dias.value):null,cuota_dia_mes:quota&&f.elements.cuota_frecuencia.value==='mensual'?(Number(f.elements.cuota_proxima_fecha.value.slice(8,10))):null,notas:f.elements.notas.value.trim()};
  data=E().saveDebt(data,d);editing=null;filter='todas';save();clearDebtDraft(draftId);
 }catch(e){$('stageDDebtError').textContent=e.message}
}
function beginPay(id){notice='';action={type:'pay',id};render()}
function beginCancel(id){notice='';action={type:'cancel',id};render()}
async function submitAction(ev){
 ev.preventDefault();const f=ev.currentTarget,d=data.deudas.find(x=>x.id===action?.id);if(!d)return;
 try{
  if(action.type==='pay'){
   const amount=Math.round(parseLocalizedAmount(f.elements.importe.value)*100),details={id:uuid(),fecha:f.elements.fecha.value,hoy:today(),importe_minor:amount,cuenta_id:f.elements.cuenta_id.value,descripcion:f.elements.descripcion.value.trim()||('Pago a '+d.acreedor)};
   const paymentAccount=data.cuentas.find(a=>a.id===details.cuenta_id);if(!paymentAccount||paymentAccount.estado!=='activa'||paymentAccount.moneda!==d.moneda)throw new Error('Selecciona una cuenta activa en '+d.moneda+'.');if(!paymentAccount.operativa&&!await root.appConfirm?.('Pagar desde una reserva','Esta cuenta es una reserva: el pago reducirá el dinero reservado en '+d.moneda+'. ¿Confirmas que realizaste el pago desde esa reserva?','Confirmar pago'))return;
   if(f.elements.cuenta_como_cuota)details.cuenta_como_cuota=f.elements.cuenta_como_cuota.checked;
   const result=E().registerPayment(data,d.id,details);
   if(result.requires_installment_confirmation)throw new Error('Indica si este pago inferior a la cuota debe contar como cuota pagada.');
   data=result;
   if(action.planId){
    data={...data,planes:(data.planes||[]).map(p=>p.id===action.planId?{...p,pagos_deuda_minor:{...(p.pagos_deuda_minor||{}),[d.id]:(p.pagos_deuda_minor?.[d.id]||0)+amount}}:p)};
   }
   if(d.cuota_minor){const updated=data.deudas.find(x=>x.id===d.id);notice=details.cuenta_como_cuota||amount>=d.cuota_minor?'Pago registrado. La próxima cuota ahora vence el '+displayDate(updated.cuota_proxima_fecha)+'.':'Pago registrado. La próxima cuota se mantiene para el '+displayDate(d.cuota_proxima_fecha)+'.'}else notice='Pago registrado correctamente.';
  }else{
   if(!f.elements.confirmar.checked)throw new Error('Confirma expresamente la cancelación.');
   data=E().cancelDebt(data,d.id,f.elements.motivo.value);notice='Deuda cancelada. El historial de pagos se conserva.';
  }
  if(window.showToast)window.showToast(notice);notice='';
  save();
 }catch(e){$('stageDDebtActionError').textContent=e.message}
}
function actionMarkup(d){
 if(!action||action.id!==d.id)return '';
 if(action.type==='pay'){
  const accounts=data.cuentas.filter(a=>a.estado==='activa'&&a.moneda===d.moneda),derivedDebt=E().deriveDebt(data,d,today(),horizon()),defaultAmount=Number.isSafeInteger(action.suggestedAmount)?Math.min(action.suggestedAmount,derivedDebt.saldo_pendiente_minor):(d.cuota_minor?Math.min(d.cuota_minor,derivedDebt.saldo_pendiente_minor):derivedDebt.saldo_pendiente_minor);
  return '<form id="stageDDebtActionForm" class="panel debt-action-form"><div class="section-head"><h4>Registrar pago · '+esc(d.acreedor)+'</h4><button type="button" class="text-button" data-debt-action-close>Cerrar</button></div><p class="muted">Saldo pendiente: <strong>'+money(derivedDebt.saldo_pendiente_minor,d.moneda)+'</strong>. Solo se registrará el pago cuando confirmes.</p><div class="form-grid"><label>Importe realmente pagado ('+d.moneda+')<input name="importe" type="text" inputmode="decimal" placeholder="0,00" value="'+formatAmountInput(defaultAmount)+'" required></label><label>Cuenta de pago<select name="cuenta_id" required>'+accounts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.nombre)+' · '+(a.operativa?'Operativa':'Reserva')+'</option>').join('')+'</select></label></div>'+(accounts.length?'':'<p class="muted">No tienes una cuenta activa en '+d.moneda+'. Crea o activa una cuenta de esa moneda para registrar el pago.</p>')+'<label>Fecha real del pago<input name="fecha" type="date" value="'+today()+'" max="'+today()+'" required></label><label>Descripción<input name="descripcion" maxlength="160" value="Pago a '+esc(d.acreedor)+'"></label>'+(d.cuota_minor?'<label class="check-row"><input type="checkbox" name="cuenta_como_cuota"> Si el pago es inferior a la cuota, contarlo como cuota pagada y avanzar la próxima fecha.</label>':'')+'<p id="stageDDebtActionError" class="error" role="alert"></p><div class="button-row"><button class="button button-primary" type="submit" '+(accounts.length?'':'disabled')+'>Confirmar pago</button><button class="button button-outline" type="button" data-debt-action-close>Cancelar</button></div></form>';
 }
 return '<form id="stageDDebtActionForm" class="panel debt-action-form"><div class="section-head"><h4>Cancelar deuda · '+esc(d.acreedor)+'</h4><button type="button" class="text-button" data-debt-action-close>Cerrar</button></div><p>Esta acción se utiliza para una condonación o cancelación real, no para registrar un pago. Los pagos históricos se conservarán y el saldo pendiente dejará de contar en el patrimonio.</p><label>Motivo de cancelación<textarea name="motivo" rows="3" maxlength="300" required placeholder="Explica por qué se cancela o condona"></textarea></label><label class="check-row"><input type="checkbox" name="confirmar"> Confirmo que la deuda fue condonada o cancelada.</label><p id="stageDDebtActionError" class="error" role="alert"></p><div class="button-row"><button class="button button-primary" type="submit">Confirmar cancelación</button><button class="button button-outline" type="button" data-debt-action-close>Volver</button></div></form>';
}
function render(){
 const host=$('stageDDebtApp');if(!host||!data)return;
 const items=derived(),balances=window.FinanzasEngineV2.calculateBalances(data),currencies=['CUP','EUR','USD'];
 const sums=currencies.map(c=>({currency:c,total:items.filter(d=>d.moneda===c&&!['cancelada','saldada'].includes(d.estado_derivado)&&!d.informativo).reduce((n,d)=>n+d.saldo_pendiente_minor,0)}));
 const urgent=items.filter(d=>d.urgente&&!d.informativo&&d.saldo_pendiente_minor>0).length,next=items.filter(d=>d.fecha_limite&&d.saldo_pendiente_minor>0&&!d.informativo).sort((a,b)=>a.fecha_limite.localeCompare(b.fecha_limite))[0];
 const visible=items.filter(d=>filter==='todas'||(filter==='pendientes'&&!['saldada','cancelada'].includes(d.estado_derivado))||(filter==='saldadas'&&d.estado_derivado==='saldada')||(filter==='canceladas'&&d.estado_derivado==='cancelada'));
 host.innerHTML='<div class="stat-grid">'+sums.map(x=>'<article class="stat"><span>Pendiente · '+x.currency+'</span><strong>'+money(x.total,x.currency)+'</strong><small>Deudas y obligaciones confirmadas</small></article>').join('')+'</div>'+
 '<div class="note-card"><strong>'+urgent+' obligación(es) urgente(s)</strong><p>'+(next?'Próximo vencimiento: '+esc(displayDate(next.fecha_limite))+' · '+esc(next.acreedor):'No hay vencimientos registrados.')+' El compromiso condicionado es solo informativo y no se suma al presupuesto ni al patrimonio.</p></div>'+
 '<div class="section-head"><h3>Mis deudas y obligaciones</h3><button id="stageDDebtNew" class="button button-primary">+ Nueva</button></div>'+
 '<div class="filter-row recurring-filters">'+[['pendientes','Pendientes'],['saldadas','Saldadas'],['canceladas','Canceladas'],['todas','Todas']].map(([v,l])=>'<button type="button" class="button '+(filter===v?'button-primary':'button-outline')+'" data-debt-filter="'+v+'">'+l+'</button>').join('')+'</div>'+
 (visible.map(d=>{
  const badge=d.estado_derivado==='cancelada'?'Cancelada':d.estado_derivado==='saldada'?'Saldada':d.vencida?'Vencida':d.urgente?'Urgente':d.fecha_limite&&d.fecha_limite<=E().addDays(today(),7)?'Próxima':d.estado_derivado==='parcial'?'Pago parcial':d.fecha_limite?'Al día':'Pendiente';
  const payments=(data.movimientos||[]).filter(m=>m.tipo==='pago_deuda'&&m.deuda_id===d.id).sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const fxFunding=data.asignaciones.find(a=>a.tipo==='financiacion_deuda_divisa'&&a.deuda_divisa_id===d.id&&a.moneda==='CUP'&&!['cancelada','archivada'].includes(a.estado));
  const fxFundingBalance=fxFunding?(balances.asignaciones[fxFunding.id]||0):0;
  const fxFundingHtml=d.moneda!=='CUP'&&fxFunding?'<p class="muted">Reservado en CUP para comprar '+d.moneda+' y pagar esta deuda: <strong>'+money(fxFundingBalance,'CUP')+'</strong>. No representa un pago realizado.</p>':'';
  const progressPct=d.importe_original_minor>0?Math.max(0,Math.min(100,100*d.total_pagado_minor/d.importe_original_minor)):0;
  const history=payments.map(p=>{
   const reversed=data.movimientos.some(m=>m.tipo==='reversion'&&m.estado!=='anulado'&&m.reversa_de===p.id),state=p.estado==='anulado'?'Anulado':reversed?'Revertido':'Vigente';
   return '<div class="debt-history-row"><div><strong>'+esc(displayDate(p.fecha))+'</strong><small>'+esc(p.descripcion||'Pago de deuda')+' · '+state+'</small></div><b>'+money(p.importe_minor,p.moneda)+'</b></div>';
  }).join('')||'<div class="empty">Sin pagos registrados.</div>';
  const details=expanded===d.id?'<div class="panel debt-details"><div class="debt-detail-grid"><div><span>Registrada</span><strong>'+esc(displayDate(d.fecha_registro))+'</strong></div><div><span>Prioridad</span><strong>'+esc(d.prioridad)+'</strong></div>'+(d.fecha_limite?'<div><span>Fecha límite</span><strong>'+esc(displayDate(d.fecha_limite))+'</strong></div>':'')+(d.cuota_minor?'<div><span>Cuota</span><strong>'+money(d.cuota_minor,d.moneda)+'</strong></div><div><span>Frecuencia</span><strong>'+esc(d.cuota_frecuencia)+'</strong></div><div><span>Próxima cuota</span><strong>'+esc(displayDate(d.cuota_proxima_fecha))+'</strong></div>':'')+'</div>'+(d.notas?'<p>'+esc(d.notas)+'</p>':'')+(d.motivo_cancelacion?'<p><strong>Motivo de cancelación:</strong> '+esc(d.motivo_cancelacion)+'</p>':'')+'<h4>Historial de pagos</h4>'+history+'</div>':'';
  return '<article class="goal-card debt-card"><div class="goal-line goal-line-with-ring"><div class="goal-title-block"><strong>'+esc(d.acreedor)+'</strong><span>'+badge+' · '+esc(d.prioridad)+'</span></div><div class="debt-progress-ring" role="img" aria-label="Progreso de la deuda: '+Math.floor(progressPct)+' por ciento pagado" style="--goal-progress:'+progressPct+'%"><span>'+Math.floor(progressPct)+'%</span></div></div><p class="muted"><span class="debt-type-chip">'+({deuda_real:'Deuda real',obligacion_confirmada:'Obligación confirmada',compromiso_condicionado:'Compromiso condicionado'}[d.tipo])+'</span> · '+d.moneda+' · Prioridad '+esc(d.prioridad)+'</p><p class="muted">'+(d.fecha_limite?'Fecha límite: '+esc(displayDate(d.fecha_limite)):'Sin fecha límite')+(d.cuota_minor?' · Cuota: '+money(d.cuota_minor,d.moneda)+(d.cuota_proxima_fecha?' · Próxima: '+esc(displayDate(d.cuota_proxima_fecha)):''):' · Sin cuota programada')+'</p><div class="debt-balance"><div><span>Saldo pendiente</span><strong>'+money(d.saldo_pendiente_minor,d.moneda)+'</strong></div><div><span>Importe original</span><strong>'+money(d.importe_original_minor,d.moneda)+'</strong></div><div><span>Pagado</span><strong>'+money(d.total_pagado_minor,d.moneda)+'</strong></div></div>'+(d.informativo?'<p class="muted">Informativo: no cuenta en tu presupuesto ni en tu patrimonio.</p>':'')+(d.moneda!=='CUP'?'<p class="muted">No se descuenta del presupuesto en CUP. Saldo total en '+d.moneda+': '+money(balances.por_cuenta_y_moneda[d.moneda]||0,d.moneda)+'.</p>':'')+fxFundingHtml+'<div class="v2-actions"><button class="text-button" data-expand="'+d.id+'">'+(expanded===d.id?'Ocultar detalle':'Detalle e historial')+'</button>'+(d.estado_derivado!=='cancelada'&&d.estado_derivado!=='saldada'&&!d.informativo?'<button class="text-button" data-pay-debt="'+d.id+'">Registrar pago</button><button class="text-button" data-edit-debt="'+d.id+'">Editar</button><button class="text-button" data-cancel-debt="'+d.id+'">Cancelar deuda</button>':'')+'</div>'+details+actionMarkup(d)+'</article>';
 }).join('')||'<div class="empty">No hay deudas en este filtro.</div>')+
 '<form id="stageDDebtForm" class="panel hidden"><h3 id="stageDDebtFormTitle">Nueva deuda u obligación</h3><label>Acreedor<input name="acreedor" maxlength="100" required></label><div class="form-grid"><label>Tipo<select name="tipo"><option value="deuda_real">Deuda real</option><option value="obligacion_confirmada">Obligación confirmada</option><option value="compromiso_condicionado">Compromiso condicionado</option></select></label><label>Moneda<select name="moneda"><option>CUP</option><option>EUR</option><option>USD</option></select></label></div><div class="form-grid"><label>Importe original<input name="importe" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Prioridad<select name="prioridad"><option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option></select></label></div><div class="form-grid"><label>Fecha de registro<input name="fecha_registro" type="date" required></label><label>Fecha límite (opcional)<input name="fecha_limite" type="date"></label></div><h4>Cuota (opcional)</h4><div class="form-grid"><label>Importe de cuota<input name="cuota" type="text" inputmode="decimal" placeholder="0,00"></label><label>Frecuencia<select name="cuota_frecuencia"><option value="mensual">Mensual</option><option value="cada_n_dias">Cada N días</option></select></label></div><div class="form-grid"><label>Próxima cuota<input name="cuota_proxima_fecha" type="date"></label><label>Cada N días<input name="cuota_n_dias" type="number" min="1" max="365" value="15"></label></div><label>Notas<textarea name="notas" rows="2" maxlength="300"></textarea></label><p id="stageDDebtError" class="error"></p><div class="button-row"><button class="button button-primary" type="submit">Guardar</button><button class="button button-outline" id="stageDDebtCancel" type="button">Cancelar</button></div></form>';
 $('stageDDebtNew').onclick=()=>open();const debtForm=$('stageDDebtForm');debtForm.addEventListener('input',()=>saveDebtDraft(debtForm,editing?data.deudas.find(d=>d.id===editing)||null:null));debtForm.addEventListener('change',()=>saveDebtDraft(debtForm,editing?data.deudas.find(d=>d.id===editing)||null:null));debtForm.onsubmit=saveForm;$('stageDDebtCancel').onclick=()=>{const draftId=editing;clearDebtDraft(draftId);debtForm.classList.add('hidden');editing=null};
 host.querySelectorAll('[data-debt-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.debtFilter;action=null;render()});
 host.querySelectorAll('[data-expand]').forEach(b=>b.onclick=()=>{expanded=expanded===b.dataset.expand?null:b.dataset.expand;render()});
 host.querySelectorAll('[data-edit-debt]').forEach(b=>b.onclick=()=>open(data.deudas.find(d=>d.id===b.dataset.editDebt)));
 host.querySelectorAll('[data-pay-debt]').forEach(b=>b.onclick=()=>beginPay(b.dataset.payDebt));
 host.querySelectorAll('[data-cancel-debt]').forEach(b=>b.onclick=()=>beginCancel(b.dataset.cancelDebt));
 host.querySelectorAll('[data-debt-action-close]').forEach(b=>b.onclick=()=>{action=null;render()});
 host.querySelectorAll('#stageDDebtActionForm').forEach(f=>f.onsubmit=submitAction);
}
window.showStageDDebtFromPlan=(id,planId=null,suggestedAmount=null)=>{data=window.FinanzasStorageV2.readCurrent();if(!data?.deudas?.some(item=>item.id===id))throw new Error('No se encontró la deuda o compromiso. Actualiza el presupuesto e inténtalo de nuevo.');filter='todas';expanded=id;action=planId?{type:'pay',id,planId,suggestedAmount}:null;window.goto?.('deudas');render();return true;};
window.initStageDDebt=()=>{data=window.FinanzasStorageV2.readCurrent();render()};
window.refreshStageDDebt=()=>{data=window.FinanzasStorageV2.readCurrent();render()};
})();