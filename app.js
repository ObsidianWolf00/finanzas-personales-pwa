const OPENING={cash:0,card:0,eur:0};
const money=(n,c='CUP')=>new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(n)||0)+' '+c;
const dateFmt=s=>{const [y,m,d]=s.split('-').map(Number);return new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(y,m-1,d))};
const $=id=>document.getElementById(id);
let state, deferredInstall=null;
let seedTransactions=[];
const typeLabel={income:'Ingreso',expense:'Gasto',transfer:'Transferencia',advance:'Adelanto',recovery:'Recuperación',temporary:'Movimiento temporal',reversal:'Reversión temporal'};
const typeSign={income:1,expense:-1,transfer:0,advance:-1,temporary:-1,recovery:1,reversal:1};
async function loadSeed(){try{const r=await fetch('./seed-data.json');seedTransactions=await r.json()}catch(e){seedTransactions=[]}}
function initialState(){return {version:1,opening:{...OPENING},transactions:seedTransactions.map((t,i)=>({...t,id:'seed-'+i})),goals:[],planInputs:{income:'',obligations:0},createdAt:new Date().toISOString()}}
function loadState(){return window.FinanzasStorageV2.loadLegacyState(initialState())}
function save(){try{window.FinanzasStorageV2.saveLegacyState(state);render()}catch(error){console.error('No se pudieron guardar los datos:',error);try{state=window.FinanzasStorageV2.loadLegacyState(initialState());render()}catch(reloadError){console.error('Tampoco se pudo recargar el último estado válido:',reloadError)}showToast(error.message||'No se pudieron guardar los datos')}}
function balance(account){const currency=account==='eur'?'EUR':'CUP';let n=Number(state.opening[account]||0);for(const t of state.transactions){if(t.currency!==currency)continue;if(t.account===account)n+=typeSign[t.type]*Number(t.amount||0);if(t.type==='transfer'&&t.destination===account)n+=Number(t.amount||0);if(t.type==='transfer'&&t.account===account)n-=Number(t.amount||0)}return n}
function receivables(){let n=0;for(const t of state.transactions){if(t.type==='advance')n+=Number(t.receivableAmount??t.amount);if(t.type==='recovery')n-=Number(t.amount)}return Math.max(0,n)}
function netWorthByCurrency(){return {CUP:balance('cash')+balance('card')+receivables(),EUR:balance('eur')}}
function monthTransactions(){const now=new Date(),ym=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');return state.transactions.filter(t=>t.date.startsWith(ym))}
function signedText(t){if(['expense','advance','temporary'].includes(t.type))return '−'+money(t.amount,t.currency);if(t.type==='income'||t.type==='recovery'||t.type==='reversal')return '+'+money(t.amount,t.currency);return money(t.amount,t.currency)}
function iconFor(t){return ({income:'↗',expense:'↘',transfer:'⇄',advance:'↗',temporary:'↔',recovery:'↙',reversal:'↔'})[t.type]||'•'}
function render(){
 const cash=balance('cash'),card=balance('card'),eur=balance('eur'),rec=receivables();
 $('availableTotal').textContent=money(cash+card);$('cashBalance').textContent=money(cash);$('cardBalance').textContent=money(card);$('eurBalance').textContent=money(eur,'EUR');$('netWorth').textContent=money(cash+card+rec);$('receivables').textContent=money(rec);
 const recent=[...state.transactions].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);$('recentList').innerHTML=recent.length?recent.map(movementHTML).join(''):'<div class="empty">Todavía no hay movimientos.</div>';
 const filtered=state.transactions.filter(t=>{const tf=$('typeFilter')?.value||'all',af=$('accountFilter')?.value||'all';return (tf==='all'||(tf==='income'&&t.type==='income')||(tf==='expense'&&['expense','advance'].includes(t.type))||(tf==='transfer'&&['transfer','temporary','reversal'].includes(t.type))||(tf==='recovery'&&t.type==='recovery'))&&(af==='all'||t.account===af||(t.type==='transfer'&&t.destination===af))}).sort((a,b)=>b.date.localeCompare(a.date));$('movementList').innerHTML=filtered.length?filtered.map(movementHTML).join(''):'<div class="empty">No hay movimientos para este filtro.</div>';
 const mt=monthTransactions().filter(t=>t.currency==='CUP'),exp=mt.filter(t=>t.type==='expense').reduce((a,t)=>a+t.amount,0),inc=mt.filter(t=>t.type==='income').reduce((a,t)=>a+t.amount,0);$('monthExpenses').textContent=money(exp);$('monthIncome').textContent=money(inc);
 renderPlan(inc,exp);renderGoals();$('accountSettings').innerHTML=`<div class="form-grid"><label>Efectivo inicial (CUP)<input id="openingCash" type="number" min="0" step="0.01" value="${Number(state.opening.cash||0)}"></label><label>Tarjeta inicial (CUP)<input id="openingCard" type="number" min="0" step="0.01" value="${Number(state.opening.card||0)}"></label></div><label>Euros inicial (EUR)<input id="openingEur" type="number" min="0" step="0.01" value="${Number(state.opening.eur||0)}"></label><button id="saveOpeningBtn" class="button button-primary" type="button">Guardar saldos iniciales</button><div class="goal-meta" style="margin-top:12px"><span>Saldo actual en efectivo</span><b>${money(cash)}</b></div><div class="goal-meta"><span>Saldo actual en tarjeta</span><b>${money(card)}</b></div><div class="goal-meta"><span>Saldo actual en euros</span><b>${money(eur,'EUR')}</b></div>`;
}
function movementHTML(t){const accountName={cash:'Efectivo',card:'Tarjeta',eur:'Euros'};return `<div class="movement"><div class="movement-icon">${iconFor(t)}</div><div class="movement-main"><strong>${esc(t.concept)}</strong><small>${dateFmt(t.date)} · ${esc(t.category||typeLabel[t.type])} · ${accountName[t.account]||t.account}</small></div><div class="amount ${['income','recovery','reversal'].includes(t.type)?'positive':['expense','advance','temporary'].includes(t.type)?'negative':''}">${signedText(t)}<button class="text-button edit-movement" data-id="${t.id}" style="display:block;margin-left:auto;font-size:10px;padding:4px 0">Editar</button></div></div>`}
function renderPlan(inc,exp){$('allocationPlan').innerHTML='<p class="muted">Ingresos reales registrados este mes: <strong>'+money(inc)+'</strong>. Gastos de consumo registrados en CUP: <strong>'+money(exp)+'</strong>.</p><p class="muted">Los importes previstos del planificador anterior se conservaron únicamente como datos históricos y no se utilizan para calcular dinero disponible. El nuevo cálculo se incorporará en la etapa E.</p>'}
async function applyBackup(content){
 try{
  const candidate=await window.FinanzasStorageV2.validateBackup(content);
  const summary=candidate.summary||{};
  const range=summary.desde&&summary.hasta?summary.desde+' a '+summary.hasta:'sin fechas de movimientos';
  const backupDate=summary.copia_creada_en?new Date(summary.copia_creada_en).toLocaleString('es-ES'):'fecha no disponible';
  const message='La copia contiene '+(summary.movimientos||0)+' movimientos ('+range+').\\nFecha de la copia: '+backupDate+'.\\n¿Quieres reemplazar todos los datos actuales? Se creará primero un snapshot interno.';
  if(!confirm(message))return;
  const imported=await window.FinanzasStorageV2.importBackup(content);
  state=imported.legacy;
  render();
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
function bind(){document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>goto(b.dataset.view)));document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>goto(b.dataset.goto)));$('newMovementBtn').onclick=()=>openMovement();$('quickAdd').onclick=()=>openMovement();$('movementType').onchange=updateMovementFields;$('movementCurrency').onchange=updateMovementFields;$('movementForm').onsubmit=saveMovement;$('typeFilter').onchange=render;$('accountFilter').onchange=render;$('newGoalBtn').onclick=()=>$('goalDialog').showModal();$('goalForm').onsubmit=e=>{e.preventDefault();const target=Number($('goalTarget').value),saved=Number($('goalSaved').value||0);if(target<=0||saved<0)return;state.goals.push({id:'g-'+Date.now(),name:$('goalName').value.trim(),target,saved,currency:$('goalCurrency').value});$('goalDialog').close();save();showToast('Objetivo creado')};$('accountSettings').addEventListener('click',e=>{if(e.target.id!=='saveOpeningBtn')return;const values={cash:Number($('openingCash').value),card:Number($('openingCard').value),eur:Number($('openingEur').value)};if(Object.values(values).some(v=>!Number.isFinite(v)||v<0)){showToast('Introduce saldos válidos, iguales o mayores que cero');return}state.opening=values;save();showToast('Saldos iniciales guardados')});$('exportBtn').onclick=exportData;$('importFile').onclick=e=>{if(window.FinanzasBackup?.isNative?.()){e.preventDefault();importNativeBackup()}};$('importFile').onchange=e=>{if(e.target.files[0])importData(e.target.files[0]);e.target.value=''};$('resetBtn').onclick=()=>{if(confirm('¿Restaurar los datos iniciales? Se perderán los cambios de este dispositivo.')){state=initialState();save();showToast('Datos iniciales restaurados')}};document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());document.addEventListener('click',e=>{const b=e.target.closest('.edit-movement');if(!b)return;const t=state.transactions.find(x=>x.id===b.dataset.id);if(t)openMovement(t)});}
async function boot(){await loadSeed();try{state=loadState()}catch(error){console.error('No se pudo iniciar la aplicación sin poner en riesgo los datos:',error);alert('No se pudieron cargar tus datos. No se ha restablecido ni borrado nada. Realiza una copia si tienes otra disponible y solicita ayuda antes de continuar.\\n\\nDetalle: '+(error.message||'Error de almacenamiento'));return}bind();render();if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('installBtn').classList.remove('hidden')});$('installBtn').onclick=async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('installBtn').classList.add('hidden')};
boot();
