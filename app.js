const OPENING={cash:0,card:0,eur:0,usd:0};
const money=(n,c='CUP')=>new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(n)||0)+' '+c;
const formatDisplayDate=value=>{if(!value)return '';const raw=String(value).slice(0,10);const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);if(!match)return String(value);const [,y,m,d]=match;return new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'short',year:'numeric'}).format(new Date(Number(y),Number(m)-1,Number(d)))};
const formatDisplayMonth=value=>{if(!value)return '';const match=/^(\d{4})-(\d{2})$/.exec(String(value));if(!match)return String(value);return new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric'}).format(new Date(Number(match[1]),Number(match[2])-1,1))};
const dateFmt=formatDisplayDate;
if(typeof window!=='undefined'){window.formatDisplayDate=formatDisplayDate;window.formatDisplayMonth=formatDisplayMonth;}
const $=id=>document.getElementById(id);
const todayLocal=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
let state, deferredInstall=null;
let currentView='inicio',navigationReady=false;
let seedTransactions=[];
const typeLabel={income:'Ingreso',expense:'Gasto',transfer:'Transferencia',advance:'Adelanto',recovery:'Recuperación',temporary:'Movimiento temporal',reversal:'Reversión temporal'};
const typeSign={income:1,expense:-1,transfer:0,advance:-1,temporary:-1,recovery:1,reversal:1};
async function loadSeed(){try{const r=await fetch('./seed-data.json');seedTransactions=await r.json()}catch(e){seedTransactions=[]}}
function initialState(){return {version:1,opening:{...OPENING},transactions:seedTransactions.map((t,i)=>({...t,id:'seed-'+i})),goals:[],planInputs:{income:'',obligations:0},createdAt:new Date().toISOString()}}
function loadState(){return window.FinanzasStorageV2.loadLegacyState(initialState())}
function save(){try{window.FinanzasStorageV2.saveLegacyState(state);render();if(window.refreshStageB)window.refreshStageB();window.refreshStageE?.()}catch(error){console.error('No se pudieron guardar los datos:',error);try{state=window.FinanzasStorageV2.loadLegacyState(initialState());render()}catch(reloadError){console.error('Tampoco se pudo recargar el último estado válido:',reloadError)}showToast(error.message||'No se pudieron guardar los datos')}}
function balance(account){const currency=account==='eur'?'EUR':account==='usd'?'USD':'CUP';let n=Number(state.opening[account]||0);for(const t of state.transactions){if(t.currency!==currency)continue;if(t.account===account)n+=typeSign[t.type]*Number(t.amount||0);if(t.type==='transfer'&&t.destination===account)n+=Number(t.amount||0);if(t.type==='transfer'&&t.account===account)n-=Number(t.amount||0)}return n}
function receivables(){let n=0;for(const t of state.transactions){if(t.type==='advance')n+=Number(t.receivableAmount??t.amount);if(t.type==='recovery')n-=Number(t.amount)}return Math.max(0,n)}
function netWorthByCurrency(){return {CUP:balance('cash')+balance('card')+receivables(),EUR:balance('eur')}}
function monthTransactions(){const now=new Date(),ym=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');return state.transactions.filter(t=>t.date.startsWith(ym))}
function signedText(t){if(['expense','advance','temporary'].includes(t.type))return '−'+money(t.amount,t.currency);if(t.type==='income'||t.type==='recovery'||t.type==='reversal')return '+'+money(t.amount,t.currency);return money(t.amount,t.currency)}
function iconFor(t){return ({income:'↗',expense:'↘',transfer:'⇄',advance:'↗',temporary:'↔',recovery:'↙',reversal:'↔'})[t.type]||'•'}
function render(){
 const cash=balance('cash'),card=balance('card'),eur=balance('eur'),usd=balance('usd'),rec=receivables();
 $('availableTotal').textContent=money(cash+card);$('cashBalance').textContent=money(cash);$('cardBalance').textContent=money(card);$('eurBalance').textContent=money(eur,'EUR');$('netWorth').textContent=money(cash+card+rec);$('receivables').textContent=money(rec);
 const recent=[...state.transactions].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);$('recentList').innerHTML=recent.length?recent.map(movementHTML).join(''):'<div class="empty">Todavía no hay movimientos.</div>';
 const filtered=state.transactions.filter(t=>{const tf=$('typeFilter')?.value||'all',af=$('accountFilter')?.value||'all';return (tf==='all'||(tf==='income'&&t.type==='income')||(tf==='expense'&&['expense','advance'].includes(t.type))||(tf==='transfer'&&['transfer','temporary','reversal'].includes(t.type))||(tf==='recovery'&&t.type==='recovery'))&&(af==='all'||t.account===af||(t.type==='transfer'&&t.destination===af))}).sort((a,b)=>b.date.localeCompare(a.date));$('movementList').innerHTML=filtered.length?filtered.map(movementHTML).join(''):'<div class="empty">No hay movimientos para este filtro.</div>';
 const mt=monthTransactions().filter(t=>t.currency==='CUP'),exp=mt.filter(t=>t.type==='expense').reduce((a,t)=>a+t.amount,0),inc=mt.filter(t=>t.type==='income').reduce((a,t)=>a+t.amount,0);$('monthExpenses').textContent=money(exp);$('monthIncome').textContent=money(inc);
 renderPlan(inc,exp);const hasActivity=(window.FinanzasStorageV2.readCurrent()?.movimientos||[]).length>0;const locked=hasActivity?' disabled':'';$('accountSettings').innerHTML=`<p class="muted">Los saldos iniciales solo se pueden modificar antes de registrar el primer movimiento. Después, utiliza la conciliación para corregir diferencias sin alterar el historial.</p><div class="form-grid"><label>Efectivo inicial (CUP)<input id="openingCash" type="text" inputmode="decimal" placeholder="0,00" value="${new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(state.opening.cash||0))}"${locked}></label><label>Tarjeta inicial (CUP)<input id="openingCard" type="text" inputmode="decimal" placeholder="0,00" value="${new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(state.opening.card||0))}"${locked}></label></div><div class="form-grid"><label>Euros inicial (EUR)<input id="openingEur" type="text" inputmode="decimal" placeholder="0,00" value="${new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(state.opening.eur||0))}"${locked}></label><label>Dólares inicial (USD)<input id="openingUsd" type="text" inputmode="decimal" placeholder="0,00" value="${new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(state.opening.usd||0))}"${locked}></label></div><button id="saveOpeningBtn" class="button button-primary" type="button">Guardar saldos iniciales</button><div class="goal-meta" style="margin-top:12px"><span>Saldo actual en efectivo</span><b id="currentCashBalance">${money(cash)}</b></div><div class="goal-meta"><span>Saldo actual en tarjeta</span><b id="currentCardBalance">${money(card)}</b></div><div class="goal-meta"><span>Saldo actual en euros</span><b id="currentEurBalance">${money(eur,'EUR')}</b></div><div class="goal-meta"><span>Saldo actual en dólares</span><b id="currentUsdBalance">${money(usd,'USD')}</b></div>`;
}
function movementHTML(t){const accountName={cash:'Efectivo',card:'Tarjeta',eur:'Euros',usd:'Dólares'};return `<div class="movement"><div class="movement-icon">${iconFor(t)}</div><div class="movement-main"><strong>${esc(t.concept)}</strong><small>${dateFmt(t.date)} · ${esc(t.category||typeLabel[t.type])} · ${accountName[t.account]||t.account}</small></div><div class="amount ${['income','recovery','reversal'].includes(t.type)?'positive':['expense','advance','temporary'].includes(t.type)?'negative':''}">${signedText(t)}<button class="text-button edit-movement" data-id="${t.id}" style="display:block;margin-left:auto;font-size:10px;padding:4px 0">Editar</button></div></div>`}
function renderPlan(inc,exp){$('allocationPlan').innerHTML='<p class="muted">Ingresos reales registrados este mes: <strong>'+money(inc)+'</strong>. Gastos de consumo registrados en CUP: <strong>'+money(exp)+'</strong>.</p><p class="muted">Los importes previstos del planificador anterior se conservaron únicamente como datos históricos y no se utilizan para calcular dinero disponible. El nuevo cálculo se incorporará en la etapa E.</p>'}
function renderGoals(){const el=$('goalList');el.innerHTML=state.goals.length?state.goals.map(g=>{const pct=Math.min(100,100*g.saved/g.target);return `<article class="goal-card"><div class="goal-line"><strong>${esc(g.name)}</strong><span>${Math.round(pct)}%</span></div><div class="progress"><span style="width:${pct}%"></span></div><div class="goal-meta"><span>${money(g.saved,g.currency)} ahorrados</span><span>Meta ${money(g.target,g.currency)}</span></div></article>`}).join(''):'<div class="empty">Aún no has creado objetivos personales.</div>'}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function showToast(s){const t=$('toast');t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300)}
function appDialog({title,message,confirmLabel='Aceptar',cancelLabel='Cancelar',inputLabel=null,requiredText=null,placeholder='',inputValue='',inputMaxLength=null,checkboxLabel=null}){return new Promise(resolve=>{const dialog=document.createElement('dialog');dialog.className='dialog app-confirm-dialog';const form=document.createElement('form');form.className='app-dialog-form';form.method='dialog';const head=document.createElement('div');head.className='dialog-head';const heading=document.createElement('h2');heading.textContent=title;head.append(heading);const body=document.createElement('p');body.className='app-dialog-message';body.textContent=message;form.append(head,body);let field=null,checkbox=null,error=null;if(inputLabel){const label=document.createElement('label');label.textContent=inputLabel;field=document.createElement('input');field.type='text';field.autocomplete='off';field.placeholder=placeholder;field.value=inputValue;if(inputMaxLength)field.maxLength=inputMaxLength;label.append(field);form.append(label)}if(checkboxLabel){const label=document.createElement('label');label.className='app-dialog-checkbox';checkbox=document.createElement('input');checkbox.type='checkbox';label.append(checkbox,document.createTextNode(' '+checkboxLabel));form.append(label)}if(inputLabel||checkboxLabel){error=document.createElement('p');error.className='error';error.setAttribute('role','alert');form.append(error)}const actions=document.createElement('div');actions.className='dialog-actions';const cancel=document.createElement('button');cancel.type='button';cancel.className='button button-outline';cancel.textContent=cancelLabel;const accept=document.createElement('button');accept.type='submit';accept.className='button button-primary';accept.textContent=confirmLabel;cancel.hidden=!cancelLabel;actions.append(cancel,accept);form.append(actions);dialog.append(form);let settled=false;const finish=value=>{if(settled)return;settled=true;if(dialog.open)dialog.close();dialog.remove();resolve(value)};cancel.addEventListener('click',()=>finish(inputLabel?null:false));dialog.addEventListener('cancel',event=>{event.preventDefault();finish(inputLabel?null:false)});form.addEventListener('submit',event=>{event.preventDefault();const value=field?field.value.trim():true;if(requiredText&&value!==requiredText){error.textContent='Escribe exactamente '+requiredText+' para continuar.';field.focus();return}if(checkbox&&!checkbox.checked){error.textContent='Confirma que ya guardaste una copia externa antes de continuar.';checkbox.focus();return}finish(value)});document.body.append(dialog);dialog.showModal();if(field)field.focus()})}
function appConfirm(title,message,confirmLabel='Aceptar'){return appDialog({title,message,confirmLabel,cancelLabel:'Cancelar'})}
function appPrompt(title,message,requiredText,confirmLabel='Continuar'){return appDialog({title,message,inputLabel:'Confirmación',requiredText,placeholder:requiredText,confirmLabel,cancelLabel:'Cancelar'})}
function appAlert(title,message){return appDialog({title,message,confirmLabel:'Entendido',cancelLabel:''})}
window.appDialog=appDialog;window.appConfirm=appConfirm;window.appPrompt=appPrompt;window.appAlert=appAlert;
function goto(view,options={}){if(view==='recurrentes'){view='plan';window.showPlanTab?.('recurrentes')}else if(view==='deudas'){view='cuentas';window.showMoneyTab?.('deudas')}else if(view==='objetivos'){view='cuentas';window.showMoneyTab?.('reservas')}else if(view==='plan'){window.showPlanTab?.('presupuesto')}const primary=['inicio','movimientos','plan','cuentas','mas'];const activeTab=primary.includes(view)?view:'mas';if(!options.fromPop&&navigationReady&&view!==currentView){history.pushState({appView:view},'','#'+view)}currentView=view;const screenTitles={inicio:'Inicio',movimientos:'Movimientos',plan:'Plan',cuentas:'Dinero',mas:'Más',configuracion:'Configuración',asistente:'Asistente de primer uso',categorias:'Categorías',alertas:'Alertas',acerca:'Acerca de',calendario:'Período y calendario',informes:'Informes',ajustes:'Copias de seguridad'};const screenTitle=$('appScreenTitle');if(screenTitle)screenTitle.textContent=screenTitles[view]||'Finanzas personales';$('alertBell')?.classList.toggle('hidden',!['inicio','plan'].includes(view));document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.view===activeTab));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('hidden',v.id!=='view-'+view));document.querySelector('.bottom-nav')?.classList.toggle('hidden',view==='asistente');$('quickAdd').classList.toggle('hidden',view!=='movimientos');if(view==='movimientos')$('quickAdd').classList.remove('fab-hidden');if(view==='calendario'&&window.refreshStageC)window.refreshStageC();if(view==='plan'&&window.refreshStageD)window.refreshStageD();if(view==='cuentas'&&window.refreshStageDDebt)window.refreshStageDDebt();if(view==='informes'&&window.refreshStageFReports)window.refreshStageFReports();if(view==='alertas'&&window.refreshStageGAlerts)window.refreshStageGAlerts();if(view==='categorias'&&window.refreshStageGCategories)window.refreshStageGCategories();if(view==='configuracion'&&window.refreshStageGSettings)window.refreshStageGSettings();if(view==='asistente'&&window.refreshStageGSettings)window.refreshStageGSettings();window.scrollTo(0,0)}
function openMovement(t=null){$('movementForm').reset();$('movementId').value=t?.id||'';$('movementDialogTitle').textContent=t?'Editar movimiento':'Nuevo movimiento';$('movementType').value=t?.type||'expense';$('movementConcept').value=t?.concept||'';$('movementAmount').value=t?.amount??'';$('movementCurrency').value=t?.currency||'CUP';$('movementAccount').value=t?.account||'cash';$('movementDestination').value=t?.destination||'card';$('movementCategory').value=t?.category||'';$('movementDate').value=t?.date||todayLocal();$('movementNotes').value=t?.notes||'';$('movementPerson').value=t?.person||'';$('movementReceivable').value=t?.receivableAmount??t?.amount??'';$('movementError').textContent='';updateMovementFields();$('movementDialog').showModal()}
function updateMovementFields(){const type=$('movementType').value;$('destinationWrap').classList.toggle('hidden',type!=='transfer');$('receivableWrap').classList.toggle('hidden',type!=='advance');$('movementAccount').value=$('movementCurrency').value==='EUR'?'eur':$('movementAccount').value;if($('movementCurrency').value!=='EUR'&&$('movementAccount').value==='eur')$('movementAccount').value='cash'}
function saveMovement(e){e.preventDefault();const id=$('movementId').value,type=$('movementType').value,amount=Number($('movementAmount').value),currency=$('movementCurrency').value,account=$('movementAccount').value,destination=$('movementDestination').value;if(!Number.isFinite(amount)||amount<=0)return;$('movementError').textContent='';if(currency==='EUR'&&account!=='eur'||currency!=='EUR'&&account==='eur'){ $('movementError').textContent='La moneda y la cuenta no coinciden.';return}if(type==='transfer'&&account===destination){$('movementError').textContent='Elige una cuenta de destino diferente.';return}if(type==='transfer'&&((currency==='EUR'&&destination!=='eur')||(currency==='CUP'&&destination==='eur'))){$('movementError').textContent='La cuenta de origen y destino deben usar la misma moneda.';return}const t={id:id||'m-'+Date.now(),date:$('movementDate').value,concept:$('movementConcept').value.trim(),type,amount,currency,account,destination:type==='transfer'?destination:undefined,category:$('movementCategory').value.trim(),person:$('movementPerson').value.trim(),notes:$('movementNotes').value.trim()};if(type==='advance'){t.receivableAmount=Number($('movementReceivable').value||amount);if(t.receivableAmount<=0){$('movementError').textContent='Indica cuánto te deben recuperar.';return}}if(id){const i=state.transactions.findIndex(x=>x.id===id);if(i>=0)state.transactions[i]=t}else state.transactions.push(t);$('movementDialog').close();save();showToast('Movimiento guardado')}
let externalBackupConfirmedThisSession=false;
function renderBackupStatus(){
 const host=$('backupStatus');if(!host)return;
 try{
  const current=window.FinanzasStorageV2.readCurrent(),exported=current?.metadatos?.ultima_exportacion||null;
  const snapshots=window.FinanzasStorageV2.listSnapshots(),latest=snapshots.reduce((best,item)=>!best||String(item.creado_en||'')>String(best.creado_en||'')?item:best,null);
  const label=value=>value?new Date(value).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'}):'Nunca';
  host.innerHTML='<div class="goal-meta"><span>Última copia exportada</span><strong>'+label(exported)+'</strong></div><div class="goal-meta"><span>Última copia interna</span><strong>'+label(latest?.creado_en)+'</strong></div>';
 }catch(error){host.innerHTML='<p class="muted">No se pudo consultar el estado de las copias.</p>';}
}
function markBackupExported(){
 externalBackupConfirmedThisSession=true;
 const current=window.FinanzasStorageV2.readCurrent();if(!current)return;
 window.FinanzasStorageV2.saveState({...current,metadatos:{...(current.metadatos||{}),ultima_exportacion:new Date().toISOString()}});
 renderBackupStatus();window.refreshStageGAlerts?.();
}

function refreshAfterDataReplacement(){
 window.refreshStageB?.();window.refreshStageC?.();window.refreshStageD?.();window.refreshStageDDebt?.();
 window.refreshStageE?.();window.refreshStageFReports?.();window.refreshStageGAlerts?.();window.refreshStageGCategories?.();window.refreshStageGSettings?.();
}
function renderSnapshots(){
 const host=$('snapshotList');if(!host)return;
 try{
  const items=window.FinanzasStorageV2.listSnapshots();
  host.innerHTML=items.length?items.map(item=>'<article class="goal-card"><div class="goal-line"><strong>'+esc(item.motivo)+'</strong><span>'+item.movimientos+' movimientos</span></div><small class="muted">'+(item.creado_en?new Date(item.creado_en).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'}):'Fecha no disponible')+' · esquema '+item.schema_version+'</small><button type="button" class="button button-outline" data-restore-snapshot="'+item.indice+'">Recuperar esta copia</button></article>').join(''):'<p class="empty">Todavía no hay copias internas de recuperación.</p>';
  renderBackupStatus();
  host.querySelectorAll('[data-restore-snapshot]').forEach(button=>button.addEventListener('click',async()=>{
   const index=Number(button.dataset.restoreSnapshot),item=items[index];
   if(!item||!await appConfirm('Recuperar copia interna','Se reemplazarán los datos actuales por la copia interna «'+item.motivo+'». Antes se guardará el estado actual como otra copia de recuperación. ¿Continuar?','Recuperar copia'))return;
   try{
    const restored=window.FinanzasStorageV2.restoreSnapshot(index);
    state=window.FinanzasStorageV2.legacyView(restored);render();refreshAfterDataReplacement();renderSnapshots();
    showToast('Copia interna recuperada correctamente.');
   }catch(error){console.error('No se pudo recuperar la copia interna:',error);showToast(error.message||'No se pudo recuperar la copia.');}
  }));
 }catch(error){host.innerHTML='<p class="error">No se pudo leer el historial de recuperación: '+esc(error.message)+'</p>';}
}

async function exportData(){
 const filename='mis-finanzas-respaldo-'+todayLocal()+'.json';
 try{
  const json=await window.FinanzasStorageV2.exportBackup();
  if(window.FinanzasBackup?.isNative?.()){
   const result=await window.FinanzasBackup.export(filename,json);
   const saved=Boolean(result&&result.cancelled===false);
   if(saved)markBackupExported();
   showToast(result?.cancelled?'Exportación cancelada':saved?'Copia de seguridad guardada correctamente':'No se pudo confirmar que la copia se guardara');
   return;
  }
  const blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),60000);
  const saved=await appConfirm('Confirmar copia externa','El navegador inició la descarga de la copia JSON. Comprueba que el archivo se haya descargado y esté guardado fuera de la aplicación. ¿Confirmas que ya tienes la copia externa?');
  if(saved)markBackupExported();
  showToast(saved?'Copia de seguridad guardada correctamente':'Descarga iniciada, pero la copia externa no fue confirmada');
 }catch(error){
  console.error('Error al exportar la copia de seguridad:',error);
  showToast(error.message||'No se pudo exportar la copia');
 }
}
async function applyBackup(content){
 try{
  const candidate=await window.FinanzasStorageV2.validateBackup(content);
  const summary=candidate.summary||{};
  const range=summary.desde&&summary.hasta?formatDisplayDate(summary.desde)+' a '+formatDisplayDate(summary.hasta):'sin fechas de movimientos';
  const backupDate=summary.copia_creada_en?new Date(summary.copia_creada_en).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'}):'fecha no disponible';
  const startDate=summary.fecha_inicio_real?'Fecha de inicio real: '+formatDisplayDate(summary.fecha_inicio_real)+'.':'Sin fecha de inicio real.';
  const schema='Esquema de datos: '+(summary.schema_version??'no disponible')+'.';
  const realWarning=summary.fecha_inicio_real?'AVISO: Ya usas datos reales. No importes una copia de prueba sobre estos datos.':'';
  const message=[
   'Copia validada correctamente (estructura y checksum SHA-256).',
   schema,
   'Movimientos: '+(summary.movimientos||0)+' ('+range+').',
   'Fecha de la copia: '+backupDate+'.',
   startDate,
   realWarning,
   '',
   'Esto reemplaza todos los datos actuales. Se creará primero una copia interna de recuperación. ¿Continuar?'
  ].filter((line,index)=>line!==''||index===6).join('\n');
  if(!await appConfirm('Importar copia de seguridad',message,'Reemplazar datos'))return;
  const imported=await window.FinanzasStorageV2.importBackup(content);
  state=imported.legacy;
  render();
  refreshAfterDataReplacement();renderSnapshots();
  showToast('Copia importada correctamente');
 }catch(error){
  console.error('Error al importar la copia de seguridad:',error);
  showToast(error.message||'El archivo no es válido; los datos actuales se conservaron');
 }
}
async function importNativeBackup(){
 try{
  const result=await window.FinanzasBackup.import();
  if(result?.cancelled)return;
  applyBackup(result?.content);
 }catch(error){
  console.error('Error al importar desde el selector Android:',error);
  showToast('No se pudo leer el archivo seleccionado');
 }
}
function importData(file){
 const r=new FileReader();
 r.onload=()=>applyBackup(r.result);
 r.onerror=()=>{
  console.error('No se pudo leer el archivo de copia de seguridad:',r.error);
  showToast('No se pudo leer el archivo');
 };
 r.readAsText(file,'UTF-8');
}
function bind(){
 let lastScrollY=window.scrollY||0;let scrollFrame=false;
 window.addEventListener('scroll',()=>{if(scrollFrame)return;scrollFrame=true;window.requestAnimationFrame(()=>{scrollFrame=false;const fab=$('quickAdd');if(!fab||currentView!=='movimientos')return;const y=window.scrollY||0,delta=y-lastScrollY;if(y<48||delta< -8)fab.classList.remove('fab-hidden');else if(delta>8)fab.classList.add('fab-hidden');lastScrollY=y})},{passive:true});
 document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>goto(b.dataset.view)));document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>goto(b.dataset.goto)));$('newMovementBtn').onclick=()=>openMovement();$('quickAdd').onclick=()=>{if(window.openRegisterSheet)window.openRegisterSheet();else openMovement();};$('alertBell').onclick=()=>goto('alertas');$('movementType').onchange=updateMovementFields;$('movementCurrency').onchange=updateMovementFields;$('movementForm').onsubmit=saveMovement;$('typeFilter').onchange=render;$('accountFilter').onchange=render;$('goalForm').onsubmit=e=>{e.preventDefault();const target=Number($('goalTarget').value),saved=Number($('goalSaved').value||0);if(target<=0||saved<0)return;state.goals.push({id:'g-'+Date.now(),name:$('goalName').value.trim(),target,saved,currency:$('goalCurrency').value});$('goalDialog').close();save();showToast('Objetivo creado')};$('accountSettings').addEventListener('click',e=>{if(e.target.id!=='saveOpeningBtn')return;const parseLocalized=raw=>{let value=String(raw??'').trim().replace(/\s/g,'');if(value.includes(',')&&value.includes('.'))value=value.replace(/\./g,'').replace(',','.');else if(value.includes(','))value=value.replace(',','.');return Number(value)};const values={cash:parseLocalized($('openingCash').value),card:parseLocalized($('openingCard').value),eur:parseLocalized($('openingEur').value),usd:parseLocalized($('openingUsd').value)};if(Object.values(values).some(v=>!Number.isFinite(v)||v<0)){showToast('Introduce saldos válidos, iguales o mayores que cero');return}state.opening=values;save();showToast('Saldos iniciales guardados')});$('exportBtn').onclick=exportData;$('importFile').onclick=e=>{if(window.FinanzasBackup?.isNative?.()){e.preventDefault();importNativeBackup()}};$('importFile').onchange=e=>{if(e.target.files[0])importData(e.target.files[0]);e.target.value=''};$('resetBtn').onclick=async()=>{
 const warning='Vas a borrar todas las cuentas, saldos iniciales, movimientos, deudas, gastos recurrentes, reservas, objetivos, períodos, planes y configuraciones financieras de este teléfono. La aplicación volverá al estado de instalación nueva. Antes se creará una copia interna automática, pero esa copia permanece en este dispositivo y no sustituye una copia externa.\n\n¿Deseas continuar con el proceso?';
 if(!await appConfirm('Restablecer datos',warning,'Continuar'))return;
 if(!externalBackupConfirmedThisSession){
  const alreadySaved=await appDialog({title:'Copia de seguridad externa',message:'Antes de borrar los datos, exporta una copia JSON y guárdala fuera de este teléfono. Si ya tienes una copia externa reciente, puedes confirmarlo aquí.',checkboxLabel:'Ya tengo una copia guardada fuera de este dispositivo',confirmLabel:'Continuar'});
  if(!alreadySaved){showToast('Restablecimiento cancelado. Exporta una copia externa o confirma que ya la tienes.');return;}
  externalBackupConfirmedThisSession=true;
 }
 const confirmation=await appPrompt('Confirmación final','Escribe exactamente RESTABLECER para borrar los datos financieros de este teléfono.','RESTABLECER','Restablecer');
 if(confirmation!=='RESTABLECER'){showToast('Restablecimiento cancelado. Tus datos siguen intactos.');return;}
 try{
  const fresh=window.FinanzasStorageV2.resetToInitial();
  state=window.FinanzasStorageV2.legacyView(fresh);
  render();
  refreshAfterDataReplacement();renderSnapshots();
  window.startStageGAssistant?.();
  externalBackupConfirmedThisSession=false;
  showToast('Datos restablecidos. Comienza la configuración inicial.');
 }catch(error){console.error('No se pudieron restablecer los datos:',error);showToast(error.message||'No se pudieron restablecer los datos');}
};document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());document.addEventListener('click',e=>{const b=e.target.closest('.edit-movement');if(!b)return;const t=state.transactions.find(x=>x.id===b.dataset.id);if(t)openMovement(t)});}
window.updateAlertBadge=function(count){const button=$('alertBell'),badge=$('alertBellCount'),moreBadge=$('moreAlertBadge');const value=Math.max(0,Number(count)||0),label=value>99?'99+':String(value);if(badge){badge.textContent=label;badge.classList.toggle('hidden',value===0)}if(moreBadge){moreBadge.textContent=label;moreBadge.classList.toggle('hidden',value===0)}if(button)button.setAttribute('aria-label',value+' alertas pendientes');};
function handleAndroidBackButton(){
 const dialog=document.querySelector('dialog[open]');
 if(dialog){if(dialog.dataset.requiredDecision==='true')return;dialog.close();return}
 if(currentView!=='inicio'){
  if(history.state?.appView)history.back();
  else goto('inicio');
  return;
 }
 window.FinanzasNativeApp?.exitApp?.();
}
window.handleAndroidBackButton=handleAndroidBackButton;
window.goto=goto;window.openMovement=openMovement;
window.refreshLegacyView=function(){try{state=loadState();render();if(window.refreshStageB)window.refreshStageB()}catch(error){console.error('No se pudo actualizar la vista heredada:',error)}};
async function boot(){const nativeCleanup=window.__FINANZAS_NATIVE_CACHE_CLEANUP__;if(nativeCleanup&&!(await nativeCleanup))return;await loadSeed();try{state=loadState()}catch(error){console.error('No se pudo iniciar la aplicación sin poner en riesgo los datos:',error);await appAlert('No se pudieron cargar los datos','No se ha restablecido ni borrado nada. Realiza una copia si tienes otra disponible y solicita ayuda antes de continuar.\\n\\nDetalle: '+(error.message||'Error de almacenamiento'));return}bind();navigationReady=true;history.replaceState({appView:'inicio'},'','#inicio');window.addEventListener('popstate',event=>{const target=event.state?.appView||location.hash.slice(1)||'inicio';goto(target,{fromPop:true});});render();renderSnapshots();if(window.initStageB)window.initStageB();if(window.initStageC)window.initStageC();if(window.initStageD)window.initStageD();if(window.initStageDDebt)window.initStageDDebt();if(window.initStageE)window.initStageE();if(window.initStageFReports)window.initStageFReports();if(window.initStageGAlerts)window.initStageGAlerts();if(window.initStageGCategories)window.initStageGCategories();if(window.initStageGSettings)window.initStageGSettings();}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('installBtn').classList.remove('hidden')});$('installBtn').onclick=async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('installBtn').classList.add('hidden')};
function syncDialogNavigation(){
 document.body.classList.toggle('dialog-open',Boolean(document.querySelector('dialog[open]')));
}
if(typeof MutationObserver!=='undefined'&&document.body){
 const dialogObserver=new MutationObserver(syncDialogNavigation);
 dialogObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
 syncDialogNavigation();
}
boot();
