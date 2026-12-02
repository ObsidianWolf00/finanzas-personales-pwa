(function(){
'use strict';
const $=id=>document.getElementById(id),E=()=>window.FinanzasStageDDebtEngine;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const money=(n,c)=>new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format((n||0)/100)+' '+c;
let data=null,editing=null,filter='pendientes',expanded=null;
function save(){try{window.FinanzasStorageV2.saveState(data)}catch(e){data=window.FinanzasStorageV2.readCurrent();render();throw e}render();window.refreshStageB?.()}
function horizon(){const p=window.FinanzasStageCEngine?.currentPeriod(data);if(!p)return today();const w=window.FinanzasStageCEngine.calculatePayWindow(p,today(),data.config);return w.horizonte||today()}
function derived(){return (data.deudas||[]).map(d=>E().deriveDebt(data,d,today(),horizon()))}
function open(d){
 editing=d?.id||null;const f=$('stageDDebtForm');f.classList.remove('hidden');
 for(const k of ['acreedor','tipo','moneda','fecha_registro','fecha_limite','prioridad','cuota_frecuencia','cuota_proxima_fecha','cuota_n_dias','notas'])if(f.elements[k])f.elements[k].value=d?.[k]??({tipo:'deuda_real',moneda:'CUP',fecha_registro:today(),prioridad:'media',cuota_frecuencia:'mensual',cuota_n_dias:15}[k]??'');
 f.elements.importe.value=d?(d.importe_original_minor/100):'';
 f.elements.cuota.value=d?.cuota_minor?(d.cuota_minor/100):'';
 $('stageDDebtError').textContent='';$('stageDDebtFormTitle').textContent=d?'Editar deuda u obligación':'Nueva deuda u obligación';
 $('stageDDebtFormTitle').scrollIntoView({behavior:'smooth'});
}
function saveForm(ev){
 ev.preventDefault();const f=ev.currentTarget;
 try{
  const quota=f.elements.cuota.value.trim();
  const d={id:editing||crypto.randomUUID(),acreedor:f.elements.acreedor.value.trim(),tipo:f.elements.tipo.value,moneda:f.elements.moneda.value,importe_original_minor:Math.round(Number(f.elements.importe.value)*100),fecha_registro:f.elements.fecha_registro.value,fecha_limite:f.elements.fecha_limite.value||null,prioridad:f.elements.prioridad.value,cuota_minor:quota?Math.round(Number(quota)*100):null,cuota_frecuencia:quota?f.elements.cuota_frecuencia.value:null,cuota_proxima_fecha:quota?f.elements.cuota_proxima_fecha.value:null,cuota_n_dias:quota&&f.elements.cuota_frecuencia.value==='cada_n_dias'?Number(f.elements.cuota_n_dias.value):null,cuota_dia_mes:quota&&f.elements.cuota_frecuencia.value==='mensual'?(Number(f.elements.cuota_proxima_fecha.value.slice(8,10))):null,notas:f.elements.notas.value.trim()};
  data=E().saveDebt(data,d);editing=null;filter='todas';save();
 }catch(e){$('stageDDebtError').textContent=e.message}
}
function pay(id){
 const d=data.deudas.find(x=>x.id===id),accounts=data.cuentas.filter(a=>a.estado==='activa'&&a.moneda===d.moneda);
 if(!accounts.length){alert('No hay cuentas activas en '+d.moneda+'.');return}
 const amount=prompt('Importe realmente pagado ('+d.moneda+'). Saldo pendiente: '+money(E().deriveDebt(data,d,today(),horizon()).saldo_pendiente_minor,d.moneda),d.cuota_minor?String(Math.min(d.cuota_minor,E().deriveDebt(data,d,today(),horizon()).saldo_pendiente_minor)/100):'');
 if(amount===null)return;const minor=Math.round(Number(amount)*100);if(!Number.isSafeInteger(minor)||minor<=0){alert('Importe no válido.');return}
 const choice=prompt('Cuenta desde la que pagaste:\n'+accounts.map((a,i)=>(i+1)+'. '+a.nombre).join('\n')+'\nEscribe el número:','1');
 if(choice===null)return;const account=accounts[Number(choice)-1];if(!account){alert('Cuenta no válida.');return}
 const date=prompt('Fecha del pago real (AAAA-MM-DD):',today());if(!date)return;
 const details={id:crypto.randomUUID(),fecha:date,hoy:today(),importe_minor:minor,cuenta_id:account.id,descripcion:'Pago a '+d.acreedor};
 try{
  let result=E().registerPayment(data,id,details);
  if(result.requires_installment_confirmation){details.cuenta_como_cuota=confirm('El pago es inferior a la cuota de '+money(d.cuota_minor,d.moneda)+'. ¿Quieres que cuente como cuota pagada y avance la próxima fecha?');result=E().registerPayment(data,id,details)}
  data=result;save();
 }catch(e){alert(e.message)}
}
function cancel(id){
 const reason=prompt('Motivo de la condonación o cancelación. La deuda dejará de contar en tu patrimonio:');
 if(reason===null)return;if(!reason.trim()){alert('Debes indicar un motivo.');return}
 if(!confirm('Confirmar la cancelación por condonación. Se conservarán todos los pagos históricos.'))return;
 try{data=E().cancelDebt(data,id,reason);save()}catch(e){alert(e.message)}
}
function render(){
 const host=$('stageDDebtApp');if(!host||!data)return;
 const items=derived(),balances=window.FinanzasEngineV2.calculateBalances(data),currencies=['CUP','EUR','USD'];
 const sums=currencies.map(c=>({currency:c,total:items.filter(d=>d.moneda===c&&!['cancelada','saldada'].includes(d.estado_derivado)&&!d.informativo).reduce((n,d)=>n+d.saldo_pendiente_minor,0)}));
 const urgent=items.filter(d=>d.urgente&&!d.informativo&&d.saldo_pendiente_minor>0).length;
 const next=items.filter(d=>d.fecha_limite&&d.saldo_pendiente_minor>0&&!d.informativo).sort((a,b)=>a.fecha_limite.localeCompare(b.fecha_limite))[0];
 const visible=items.filter(d=>filter==='todas'||(filter==='pendientes'&&!['saldada','cancelada'].includes(d.estado_derivado))||(filter==='saldadas'&&d.estado_derivado==='saldada'));
 host.innerHTML='<div class="stat-grid">'+sums.map(x=>'<article class="stat"><span>Pendiente · '+x.currency+'</span><strong>'+money(x.total,x.currency)+'</strong><small>Deudas y obligaciones confirmadas</small></article>').join('')+'</div>'+
 '<div class="note-card"><strong>'+urgent+' obligación(es) urgente(s)</strong><p>'+(next?'Próximo vencimiento: '+esc(next.fecha_limite)+' · '+esc(next.acreedor):'No hay vencimientos registrados.')+' El compromiso condicionado es solo informativo y no se suma al presupuesto ni al patrimonio.</p></div>'+
 '<div class="section-head"><h3>Mis deudas y obligaciones</h3><button id="stageDDebtNew" class="button button-primary">+ Nueva</button></div>'+
 '<div class="filter-row recurring-filters">'+[['pendientes','Pendientes'],['saldadas','Saldadas'],['todas','Todas']].map(([v,l])=>'<button type="button" class="button '+(filter===v?'button-primary':'button-outline')+'" data-debt-filter="'+v+'">'+l+'</button>').join('')+'</div>'+
 (visible.map(d=>{
  const badge=d.estado_derivado==='cancelada'?'Cancelada':d.estado_derivado==='saldada'?'Saldada':d.vencida?'Vencida':d.urgente?'Urgente':d.fecha_limite&&d.fecha_limite<=E().addDays(today(),7)?'Próxima':'Al día';
  const payments=(data.movimientos||[]).filter(m=>m.tipo==='pago_deuda'&&m.deuda_id===d.id).sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const details=expanded===d.id?'<div class="panel"><p class="muted">Registrada: '+esc(d.fecha_registro)+' · Prioridad: '+esc(d.prioridad)+'</p>'+(d.fecha_limite?'<p class="muted">Fecha límite: '+esc(d.fecha_limite)+'</p>':'')+(d.cuota_minor?'<p class="muted">Cuota: '+money(d.cuota_minor,d.moneda)+' · '+esc(d.cuota_frecuencia)+' · Próxima: '+esc(d.cuota_proxima_fecha)+'</p>':'')+(d.notas?'<p class="muted">'+esc(d.notas)+'</p>':'')+'<h4>Historial de pagos</h4>'+(payments.map(p=>'<div class="movement"><div class="movement-main"><strong>'+esc(p.fecha)+'</strong><small>'+esc(p.descripcion)+(p.estado==='anulado'?' · Anulado':'')+'</small></div><div class="amount">'+money(p.importe_minor,p.moneda)+'</div></div>').join('')||'<div class="empty">Sin pagos registrados.</div>')+'</div>':'';
  return '<article class="goal-card"><div class="goal-line"><strong>'+esc(d.acreedor)+'</strong><span>'+badge+'</span></div><p class="muted">'+({deuda_real:'Deuda real',obligacion_confirmada:'Obligación confirmada',compromiso_condicionado:'Compromiso condicionado'}[d.tipo])+' · '+d.moneda+' · Prioridad '+esc(d.prioridad)+'</p><p><strong>'+money(d.saldo_pendiente_minor,d.moneda)+'</strong> <span class="muted">pendiente de '+money(d.importe_original_minor,d.moneda)+'</span></p>'+(d.informativo?'<p class="muted">Informativo: no cuenta en tu presupuesto ni en tu patrimonio.</p>':'')+(d.moneda!=='CUP'?'<p class="muted">No se descuenta del presupuesto en CUP. Saldo total en '+d.moneda+': '+money(balances.por_cuenta_y_moneda[d.moneda]||0,d.moneda)+'.</p>':'')+'<div class="v2-actions"><button class="text-button" data-expand="'+d.id+'">'+(expanded===d.id?'Ocultar detalle':'Detalle e historial')+'</button>'+(d.estado_derivado!=='cancelada'&&d.estado_derivado!=='saldada'&&!d.informativo?'<button class="text-button" data-pay-debt="'+d.id+'">Pagar</button><button class="text-button" data-edit-debt="'+d.id+'">Editar</button><button class="text-button" data-cancel-debt="'+d.id+'">Cancelar deuda</button>':'')+'</div>'+details+'</article>';
 }).join('')||'<div class="empty">No hay deudas en este filtro.</div>')+
 '<form id="stageDDebtForm" class="panel hidden"><h3 id="stageDDebtFormTitle">Nueva deuda u obligación</h3><label>Acreedor<input name="acreedor" maxlength="100" required></label><div class="form-grid"><label>Tipo<select name="tipo"><option value="deuda_real">Deuda real</option><option value="obligacion_confirmada">Obligación confirmada</option><option value="compromiso_condicionado">Compromiso condicionado</option></select></label><label>Moneda<select name="moneda"><option>CUP</option><option>EUR</option><option>USD</option></select></label></div><div class="form-grid"><label>Importe original<input name="importe" type="number" min=".01" step=".01" required></label><label>Prioridad<select name="prioridad"><option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option></select></label></div><div class="form-grid"><label>Fecha de registro<input name="fecha_registro" type="date" required></label><label>Fecha límite (opcional)<input name="fecha_limite" type="date"></label></div><h4>Cuota (opcional)</h4><div class="form-grid"><label>Importe de cuota<input name="cuota" type="number" min=".01" step=".01"></label><label>Frecuencia<select name="cuota_frecuencia"><option value="mensual">Mensual</option><option value="cada_n_dias">Cada N días</option></select></label></div><div class="form-grid"><label>Próxima cuota<input name="cuota_proxima_fecha" type="date"></label><label>Cada N días<input name="cuota_n_dias" type="number" min="1" max="365" value="15"></label></div><label>Notas<textarea name="notas" rows="2" maxlength="300"></textarea></label><p id="stageDDebtError" class="error"></p><div class="button-row"><button class="button button-primary" type="submit">Guardar</button><button class="button button-outline" id="stageDDebtCancel" type="button">Cancelar</button></div></form>';
 $('stageDDebtNew').onclick=()=>open();$('stageDDebtForm').onsubmit=saveForm;$('stageDDebtCancel').onclick=()=>{$('stageDDebtForm').classList.add('hidden');editing=null};
 host.querySelectorAll('[data-debt-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.debtFilter;render()});
 host.querySelectorAll('[data-expand]').forEach(b=>b.onclick=()=>{expanded=expanded===b.dataset.expand?null:b.dataset.expand;render()});
 host.querySelectorAll('[data-edit-debt]').forEach(b=>b.onclick=()=>open(data.deudas.find(d=>d.id===b.dataset.editDebt)));
 host.querySelectorAll('[data-pay-debt]').forEach(b=>b.onclick=()=>pay(b.dataset.payDebt));
 host.querySelectorAll('[data-cancel-debt]').forEach(b=>b.onclick=()=>cancel(b.dataset.cancelDebt));
}
window.initStageDDebt=()=>{data=window.FinanzasStorageV2.readCurrent();render()};
window.refreshStageDDebt=()=>{data=window.FinanzasStorageV2.readCurrent();render()};
})();
