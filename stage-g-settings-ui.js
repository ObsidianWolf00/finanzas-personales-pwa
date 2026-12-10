/* Etapa G — Configuración centralizada y asistente de primer uso.
 * La persistencia y los cálculos siguen delegados a los motores existentes.
 */
(function(root){
'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const money=n=>new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format((n||0)/100)+' CUP';
const DEFAULTS={dias_cobro:{min:4,habitual:8,max:10},margen_pct:10,margen_prudente_pct:20,dias_prorroga:7,pesos_reparto:{flexible:50,fondo:20,deudas:10,objetivos:10,largo_plazo:10,libre:0},flexible_minimo_pct:40,gasto_esencial_mensual_manual_minor:null,ingreso_conservador_manual_minor:null,recordatorio_copia_dias:14,tema:'sistema'};
const WEIGHTS=[['flexible','Flexible'],['fondo','Fondo de emergencia'],['deudas','Deudas'],['objetivos','Objetivos'],['largo_plazo','Ahorro a largo plazo'],['libre','Ahorro libre']];
const ACCOUNT_TEMPLATES=[
  {key:'cash',name:'Efectivo',currency:'CUP',type:'efectivo',operational:true},
  {key:'card',name:'Tarjeta',currency:'CUP',type:'tarjeta',operational:true},
  {key:'eur',name:'Reserva EUR',currency:'EUR',type:'divisas',operational:false},
  {key:'usd',name:'Reserva USD',currency:'USD',type:'divisas',operational:false}
 ];
const TEMPLATES=[
 {key:'housing',name:'Vivienda',frequency:'mensual',nature:'esencial',status:'previsto',category:'Vivienda',notes:'Ejemplo genérico de gasto periódico'},
 {key:'home-services',name:'Servicios del hogar',frequency:'mensual',nature:'esencial',status:'previsto',category:'Hogar y vida cotidiana',notes:'Ejemplo genérico; importe editable'},
 {key:'communications',name:'Telefonía o Internet',frequency:'mensual',nature:'importante',status:'previsto',category:'Comunicaciones',notes:'Ejemplo genérico; importe editable'}
];
let data=null,step=1,returnTo='configuracion';
function toast(s){if(root.showToast)root.showToast(s);else console.info(s)}
function read(){data=root.FinanzasStorageV2.readCurrent();return data}
function save(next=data){
 root.FinanzasStorageV2.saveState(next);data=root.FinanzasStorageV2.readCurrent();
 root.refreshStageB?.();root.refreshStageC?.();root.refreshStageD?.();root.refreshStageE?.();root.refreshStageDDebt?.();root.refreshStageFReports?.();root.refreshStageGAlerts?.();root.refreshStageGCategories?.();
 applyTheme();return data;
}
function applyTheme(){
 const theme=data?.config?.tema||'sistema';
 const rootEl=document.documentElement;
 const resolved=theme==='sistema'?(root.matchMedia?.('(prefers-color-scheme: dark)').matches?'oscuro':'claro'):theme;
 rootEl.dataset.theme=resolved;
 const selector=$('themeQuickSelect');if(selector&&selector.value!==theme)selector.value=theme;
}
function bindSystemTheme(){
 if(root.__finanzasThemeMediaBound)return;
 const media=root.matchMedia?.('(prefers-color-scheme: dark)');if(!media)return;
 const update=()=>{if((data?.config?.tema||'sistema')==='sistema')applyTheme()};
 media.addEventListener?.('change',update);root.__finanzasThemeMediaBound=true;
}
function setQuickTheme(theme){
 if(!['sistema','claro','oscuro'].includes(theme))return;
 read();if(!data)return;
 const config={...data.config,tema:theme};
 try{validateSettings(config);save({...data,config});toast('Tema actualizado.')}
 catch(error){toast(error.message);applyTheme()}
}
function validateSettings(config){
 root.FinanzasStageCEngine.validateConfig(config);
 const weights=config.pesos_reparto||{};
 const values=WEIGHTS.map(([key])=>weights[key]);
 if(values.some(v=>!Number.isSafeInteger(v)||v<0||v>100))throw new Error('Cada peso del reparto debe ser un entero entre 0 y 100.');
 if(values.reduce((a,b)=>a+b,0)!==100)throw new Error('Los seis pesos del reparto deben sumar exactamente 100 %.');
 if(!Number.isInteger(config.flexible_minimo_pct)||config.flexible_minimo_pct<0||config.flexible_minimo_pct>100)throw new Error('El mínimo flexible debe estar entre 0 y 100 %.');
 for(const key of ['gasto_esencial_mensual_manual_minor','ingreso_conservador_manual_minor']){
  const v=config[key];if(v!==null&&(!Number.isSafeInteger(v)||v<0))throw new Error('Los datos manuales deben ser importes CUP válidos o quedar vacíos.');
 }
 if(!Number.isInteger(config.recordatorio_copia_dias)||config.recordatorio_copia_dias<1||config.recordatorio_copia_dias>365)throw new Error('El recordatorio de copia debe estar entre 1 y 365 días.');
 if(!['sistema','claro','oscuro'].includes(config.tema))throw new Error('Selecciona un tema válido.');
 return true;
}
function defaults(){return {...data.config,...DEFAULTS,dias_cobro:{...DEFAULTS.dias_cobro},pesos_reparto:{...DEFAULTS.pesos_reparto},dias_laborales:[...(data.config.dias_laborales||[1,2,3,4,5])],excepciones_laborales:[...(data.config.excepciones_laborales||[])]}}
function renderSettings(){
 const host=$('stageGSettings');if(!host||!data)return;
 const c=data.config,w=c.pesos_reparto||DEFAULTS.pesos_reparto;
 host.innerHTML=
 '<form id="gSettingsForm">'+
 '<article class="panel"><h3>Cobro</h3><p class="muted">Define el intervalo habitual. El ingreso solo se suma al saldo cuando registras el importe realmente recibido.</p><div class="form-grid">'+
 '<label>Día mínimo esperado<input name="payMin" type="number" min="1" max="31" value="'+c.dias_cobro.min+'" required></label>'+
 '<label>Día habitual<input name="payUsual" type="number" min="1" max="31" value="'+c.dias_cobro.habitual+'" required></label>'+
 '<label>Día máximo conservador<input name="payMax" type="number" min="1" max="31" value="'+c.dias_cobro.max+'" required></label>'+
 '<label>Mes del período actual<input value="'+esc(root.FinanzasStageCEngine.currentPeriod(data)?.mes_cobro||'Sin período')+'" disabled></label></div></article>'+
 '<article class="panel"><h3>Planificador</h3><p class="muted">El margen normal y el prudente se aplican al dinero comprometido. La prórroga se usa si se supera la fecha máxima sin registrar el cobro.</p><div class="form-grid">'+
 '<label>Margen normal (%)<input name="margin" type="number" min="0" max="100" value="'+c.margen_pct+'" required></label>'+
 '<label>Margen prudente (%)<input name="prudent" type="number" min="0" max="100" value="'+c.margen_prudente_pct+'" required></label>'+
 '<label>Días de prórroga<input name="extension" type="number" min="1" max="31" value="'+c.dias_prorroga+'" required></label>'+
 '<label>Gasto esencial mensual manual (CUP)<input name="essential" type="number" min="0" step="0.01" value="'+(c.gasto_esencial_mensual_manual_minor==null?'':(c.gasto_esencial_mensual_manual_minor/100).toFixed(2))+'" placeholder="Calcular desde recurrentes"></label>'+
 '<label>Ingreso conservador manual (CUP)<input name="income" type="number" min="0" step="0.01" value="'+(c.ingreso_conservador_manual_minor==null?'':(c.ingreso_conservador_manual_minor/100).toFixed(2))+'" placeholder="Calcular desde cobros"></label></div></article>'+
 '<article class="panel"><h3>Reparto</h3><p class="muted">Los pesos son preferencias para distribuir el remanente. El total debe sumar 100 %. No modifican dinero ni generan movimientos por sí solos.</p><div class="form-grid">'+
 WEIGHTS.map(([key,label])=>'<label>'+label+' (%)<input name="weight_'+key+'" type="range" min="0" max="100" value="'+Number(w[key]??0)+'" required><output data-weight-value="'+key+'">'+Number(w[key]??0)+' %</output></label>').join('')+
 '<label>Mínimo flexible (%)<input name="flexibleMin" type="number" min="0" max="100" value="'+Number(c.flexible_minimo_pct??40)+'" required></label></div><p id="gWeightTotal" class="muted" aria-live="polite">Total de pesos: '+WEIGHTS.reduce((s,[k])=>s+Number(w[k]||0),0)+' %</p></article>'+
 '<article class="panel"><h3>Recordatorios</h3><label>Avisar para hacer copia cada<input name="backupDays" type="number" min="1" max="365" value="'+Number(c.recordatorio_copia_dias??14)+'" required> días</label><p class="muted">El recordatorio es local y no envía datos a ningún servicio.</p></article>'+
 '<p id="gSettingsError" class="error" role="alert"></p><div class="button-row"><button class="button button-primary" type="submit">Guardar configuración</button><button class="button button-outline" type="button" id="gResetSettings">Restablecer valores iniciales</button></div></form>'+
 '<article class="panel"><h3>Cuentas</h3><p class="muted">Las cuentas se administran desde Dinero. La configuración no modifica saldos ni crea cuentas.</p><button class="button button-outline" id="gOpenAccounts" type="button">Ir a Dinero → Cuentas</button></article>'+
 (data.metadatos?.asistente_primer_uso&&!data.metadatos.asistente_primer_uso.completado?'<article class="panel"><h3>Configuración inicial pendiente</h3><p class="muted">Puedes continuar donde lo dejaste. Tus datos y avances se conservan.</p><button class="button button-primary" id="gContinueAssistant" type="button">Continuar asistente · paso '+Number(data.metadatos.asistente_primer_uso.paso||1)+'</button></article>':'');
 const form=$('gSettingsForm');
 const total=()=>{const n=WEIGHTS.reduce((s,[k])=>s+Number(form.elements['weight_'+k].value||0),0);$('gWeightTotal').textContent='Total de pesos: '+n+' %'+(n===100?' · Correcto':' · Debe sumar 100 %');$('gWeightTotal').classList.toggle('error',n!==100);WEIGHTS.forEach(([k])=>{const out=form.querySelector('[data-weight-value="'+k+'"]');if(out)out.textContent=form.elements['weight_'+k].value+' %'})};
 WEIGHTS.forEach(([k])=>form.elements['weight_'+k].addEventListener('input',total));
 form.onsubmit=ev=>{ev.preventDefault();const f=form.elements;try{
  const minor=v=>String(v).trim()===''?null:Math.round(Number(v)*100);
  const config={...data.config,dias_cobro:{min:Number(f.payMin.value),habitual:Number(f.payUsual.value),max:Number(f.payMax.value)},margen_pct:Number(f.margin.value),margen_prudente_pct:Number(f.prudent.value),dias_prorroga:Number(f.extension.value),gasto_esencial_mensual_manual_minor:minor(f.essential.value),ingreso_conservador_manual_minor:minor(f.income.value),pesos_reparto:Object.fromEntries(WEIGHTS.map(([k])=>[k,Number(f['weight_'+k].value)])),flexible_minimo_pct:Number(f.flexibleMin.value),recordatorio_copia_dias:Number(f.backupDays.value)};
  validateSettings(config);save({...data,config});renderSettings();toast('Configuración guardada.');
 }catch(error){$('gSettingsError').textContent=error.message}};
 $('gResetSettings').onclick=()=>{if(!root.confirm('Se restablecerán las preferencias de cobro, planificador, reparto, recordatorios y apariencia. No se modificarán cuentas, movimientos, deudas ni reservas.'))return;try{const config=defaults();validateSettings(config);save({...data,config});renderSettings();toast('Preferencias restablecidas.')}catch(e){$('gSettingsError').textContent=e.message}};
 $('gOpenAccounts').onclick=()=>{root.goto?.('cuentas');root.showMoneyTab?.('cuentas')};
 $('gContinueAssistant')?.addEventListener('click',()=>startAssistant());
}
function setWizard(stepNo,completed=false){
 read();
 const previous=data.metadatos?.asistente_primer_uso||{};
 const meta={...(data.metadatos||{}),asistente_primer_uso:{...previous,paso:stepNo,completado:completed,iniciado:true,actualizado_en:new Date().toISOString()}};
 save({...data,metadatos:meta});
}
function startAssistant(){
 read();if(!data)return;
 const progress=data.metadatos?.asistente_primer_uso;
 if(progress?.completado)return;
 step=Math.max(1,Math.min(6,Number(progress?.paso||1)));
 if(!progress?.iniciado){
  data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{...progress,paso:step,completado:false,iniciado:true,actualizado_en:new Date().toISOString()}}};
  save(data);
 }
 root.goto?.('asistente');renderWizard();updateAssistantReminder();
}
function isFreshInstallation(){
 return !data.metadatos?.migrado_desde&&(data.movimientos||[]).length===0&&(data.periodos||[]).length===0;
}
function updateAssistantReminder(){
 const card=$('assistantPendingCard');
 if(!card)return;
 const progress=data?.metadatos?.asistente_primer_uso;
 card.classList.toggle('hidden',!progress||progress.completado);
 const button=$('assistantPendingButton');
 if(button)button.textContent='Continuar configuración · paso '+Number(progress?.paso||1);
}
function categoryId(name){
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
 return data.categorias.find(c=>c.estado==='activa'&&normalize(c.nombre)===normalize(name))?.id;
}
function renderWizard(){
 const host=$('stageGOnboarding');if(!host||!data)return;
 const current=root.FinanzasStageCEngine.currentPeriod(data);
 const progress=Math.round((step-1)/6*100);
 let body='';
 if(step===1){
  const accounts=data.cuentas.filter(a=>a.estado==='activa');
  body='<p>Las cuentas operativas son las que utilizas habitualmente para tus gastos y movimientos frecuentes. Las cuentas clasificadas como reserva se mantienen separadas y no forman parte del dinero operativo.</p>'+
   '<h3>Cuentas registradas ('+accounts.length+')</h3>'+
   (accounts.map(a=>'<label class="checkline"><input type="checkbox" name="operational" value="'+esc(a.id)+'" '+(a.operativa?'checked':'')+'> <strong>'+esc(a.nombre)+'</strong> · '+esc(a.moneda)+' <small>'+(a.operativa?'Operativa':'Reserva')+'</small></label>').join('')||'<p class="empty">Todavía no hay cuentas registradas. Puedes elegir una plantilla o crear una cuenta desde cero.</p>')+
   '<h3>Plantillas disponibles</h3><p class="muted">Puedes añadir cualquiera, personalizar sus campos antes de guardarla o no utilizarla.</p>'+
   ACCOUNT_TEMPLATES.map(t=>'<article class="goal-card"><div class="goal-line"><strong>'+esc(t.name)+'</strong><span>'+esc(t.currency)+' · '+(t.operational?'Operativa':'Reserva')+'</span></div><button type="button" class="button button-outline" data-wizard-account-template="'+esc(t.key)+'">Personalizar y añadir</button></article>').join('')+
   '<button type="button" class="button button-primary" id="gWizardCreateAccount">+ Crear cuenta desde cero</button>';
 }else if(step===2){
  if(isFreshInstallation()){
   body='<p>Introduce cuánto dinero tienes actualmente en cada cuenta. Como todavía no hay movimientos registrados, estos importes se guardarán como saldos iniciales, no como ingresos ni ajustes de conciliación.</p>'+
    data.cuentas.filter(a=>a.estado==='activa').map(a=>'<label>'+esc(a.nombre)+' ('+a.moneda+')<input name="opening_'+esc(a.id)+'" type="number" min="0" step="0.01" value="'+(Number(a.saldo_inicial_minor||0)/100).toFixed(2)+'" required></label>').join('')+
    '<p class="muted">Puedes dejar una cuenta en cero. CUP, EUR y USD se mantienen independientes.</p>';
  }else{
   body='<p>La aplicación ya contiene movimientos. Para mantener la trazabilidad, las diferencias deben registrarse mediante una conciliación, no cambiando los saldos iniciales.</p>'+
    '<button type="button" class="button button-outline" id="gWizardAccounts">Ir a Dinero → Cuentas</button><p class="muted">Desde Cuentas podrás revisar el saldo y registrar un ajuste de conciliación. Este paso es opcional.</p>';
  }
 }else if(step===3){
  const latest=[...(data.movimientos||[])].filter(m=>m.tipo==='ingreso'&&m.es_cobro_principal&&m.moneda==='CUP'&&m.estado!=='anulado').sort((a,b)=>b.fecha.localeCompare(a.fecha))[0];
  const suggested=latest?.fecha||data.metadatos?.periodo_inicial_pendiente?.fecha_candidata||today();
  body=(current?'<p>Ya existe un período abierto desde <strong>'+esc(current.inicio)+'</strong>, correspondiente al mes <strong>'+esc(current.mes_cobro)+'</strong>. No se creará otro período.</p>':'<p>Indica cuándo recibiste el último cobro principal. Confirmar este período no registra un ingreso ni modifica tus saldos.</p>'+
   '<div class="form-grid"><label>Fecha del último cobro<input name="payDate" type="date" value="'+esc(suggested)+'" required></label><label>Mes al que corresponde<input name="payMonth" type="month" value="'+esc(root.FinanzasStageCEngine.suggestPayMonth(suggested))+'" required></label></div>')+
   '<div class="form-grid"><label>Día mínimo<input name="payMin" type="number" min="1" max="31" value="'+data.config.dias_cobro.min+'" required></label><label>Día habitual<input name="payUsual" type="number" min="1" max="31" value="'+data.config.dias_cobro.habitual+'" required></label><label>Día máximo<input name="payMax" type="number" min="1" max="31" value="'+data.config.dias_cobro.max+'" required></label></div>';
 }else if(step===4){
  const names=root.FinanzasStageCEngine.DAYS;
  body='<p>Selecciona los días que normalmente trabajas. Podrás añadir vacaciones, feriados y excepciones después en Calendario laboral.</p><div class="form-grid">'+names.map((name,i)=>'<label class="checkline"><input type="checkbox" name="workday" value="'+(i+1)+'" '+(data.config.dias_laborales.includes(i+1)?'checked':'')+'> '+name[0].toUpperCase()+name.slice(1)+'</label>').join('')+'</div>';
 }else if(step===5){
  body='<p>Estas plantillas son ejemplos genéricos y opcionales. Completa el importe y elige si quieres incorporarlas como previsiones. También puedes crear un recurrente propio con el formulario habitual.</p>'+
   TEMPLATES.map(t=>'<article class="goal-card"><label class="checkline"><input type="checkbox" name="template" value="'+t.key+'"> <strong>'+esc(t.name)+'</strong></label><div class="form-grid"><label>Importe (CUP)<input name="amount_'+t.key+'" type="number" min="0.01" step="0.01" placeholder="Importe"></label><label>Estado<select name="status_'+t.key+'"><option value="previsto" selected>Previsto</option><option value="activo">Activo</option></select></label></div><small class="muted">Mensual · '+esc(t.nature)+' · '+esc(t.notes)+'</small></article>').join('')+
   '<button type="button" class="button button-outline" id="gWizardAddRecurring">+ Añadir mi propio recurrente</button>';
 }else{
  const value=data.config.gasto_esencial_mensual_manual_minor;
  body='<p>El fondo de emergencia usa el gasto esencial mensual para calcular sus hitos de 1, 3 y 6 meses. Si no introduces un valor, se calculará a partir de los recurrentes esenciales activos.</p><label>Gasto esencial mensual manual (CUP)<input name="essential" type="number" min="0" step="0.01" value="'+(value==null?'':(value/100).toFixed(2))+'" placeholder="Dejar vacío para calcularlo"></label>';
 }
 host.innerHTML='<div class="panel"><div class="eyebrow">ASISTENTE DE PRIMER USO · PASO '+step+' DE 6</div><h2>'+['','Cuentas operativas',isFreshInstallation()?'Saldos iniciales':'Saldos conservados','Último cobro y período','Días laborales','Gastos recurrentes esenciales','Gasto esencial mensual'][step]+'</h2><div class="progress"><span style="width:'+progress+'%"></span></div><form id="gWizardForm">'+body+'</form><p id="gWizardError" class="error" role="alert"></p><div class="button-row"><button type="button" class="button button-outline" id="gWizardExit">Salir y continuar después</button><button type="button" class="button button-primary" id="gWizardNext">'+(step===6?'Finalizar':'Continuar')+'</button></div></div>';
 $('gWizardExit').onclick=()=>{setWizard(step);root.goto?.('configuracion')};
 $('gWizardAccounts')?.addEventListener('click',()=>{setWizard(step);root.goto?.('cuentas');root.showMoneyTab?.('cuentas')});
 $('gWizardCreateAccount')?.addEventListener('click',()=>openWizardAccountEditor(null));
 host.querySelectorAll('[data-wizard-account-template]').forEach(button=>button.addEventListener('click',()=>{
  const template=ACCOUNT_TEMPLATES.find(t=>t.key===button.dataset.wizardAccountTemplate);
  if(template)openWizardAccountEditor(template);
 }));
 $('gWizardAddRecurring')?.addEventListener('click',()=>root.openStageDRecurringFromAssistant?.(host,()=>{read();renderWizard()}));
 $('gWizardNext').onclick=()=>advanceWizard(host);
}
function openWizardAccountEditor(template){
  let dlg=$('gWizardAccountDialog');
  if(!dlg){
   dlg=document.createElement('dialog');dlg.id='gWizardAccountDialog';dlg.className='dialog';
   dlg.innerHTML='<div class="dialog-head"><h2 id="gWizardAccountTitle">Nueva cuenta</h2><button type="button" class="close" data-account-editor-close>×</button></div><form id="gWizardAccountForm"><label>Nombre<input name="name" maxlength="60" required></label><div class="form-grid"><label>Moneda<select name="currency"><option value="CUP">CUP</option><option value="EUR">EUR</option><option value="USD">USD</option></select></label><label>Tipo<select name="type"><option value="efectivo">Efectivo</option><option value="tarjeta">Tarjeta</option><option value="banco">Cuenta bancaria</option><option value="billetera">Billetera digital</option><option value="divisas">Cuenta de divisas</option><option value="otra">Otra</option></select></label></div><label>Clasificación<select name="classification"><option value="operativa">Operativa</option><option value="reserva">Reserva</option></select></label><p class="muted">Operativa: se utiliza habitualmente para gastos y movimientos. Reserva: se mantiene separada del dinero operativo.</p><p id="gWizardAccountError" class="error" role="alert"></p><div class="dialog-actions"><button type="button" class="button button-outline" data-account-editor-close>Cancelar</button><button type="submit" class="button button-primary">Añadir cuenta</button></div></form>';
   document.body.appendChild(dlg);
   dlg.querySelectorAll('[data-account-editor-close]').forEach(x=>x.addEventListener('click',()=>dlg.close()));
   $('gWizardAccountForm').addEventListener('submit',event=>{
    event.preventDefault();read();
    const form=event.currentTarget,fd=new FormData(form),name=String(fd.get('name')||'').trim(),currency=String(fd.get('currency')),type=String(fd.get('type')),operational=fd.get('classification')==='operativa';
    const error=$('gWizardAccountError');error.textContent='';
    if(!name||name.length>60){error.textContent='El nombre debe tener entre 1 y 60 caracteres.';return}
    if(!['CUP','EUR','USD'].includes(currency)){error.textContent='Selecciona una moneda válida.';return}
    if(data.cuentas.some(a=>a.estado!=='archivada'&&a.nombre.trim().toLocaleLowerCase('es')===name.toLocaleLowerCase('es'))){error.textContent='Ya existe una cuenta con ese nombre.';return}
    const now=new Date().toISOString();
    const account={id:crypto.randomUUID(),nombre:name,moneda:currency,tipo:type,operativa:operational,saldo_inicial_minor:0,fecha_saldo_inicial:today(),estado:'activa',creado_en:now,actualizado_en:now};
    try{save({...data,cuentas:[...data.cuentas,account]});dlg.close();renderWizard();toast('Cuenta añadida. Aparece en la lista y podrás indicar su saldo inicial en el siguiente paso.')}
    catch(e){error.textContent=e.message}
   });
  }
  const form=$('gWizardAccountForm');
  form.elements.name.value=template?.name||'';
  form.elements.currency.value=template?.currency||'CUP';
  form.elements.type.value=template?.type||'otra';
  form.elements.classification.value=template?.operational?'operativa':'reserva';
  $('gWizardAccountTitle').textContent=template?'Personalizar plantilla':'Crear cuenta desde cero';
  dlg.showModal();
 }
function advanceWizard(host){
 // Recupera el estado persistido más reciente para no sobrescribir cambios
 // realizados desde otro módulo (por ejemplo, el formulario recurrente).
 read();
 const f=host.querySelector('form')||host,err=$('gWizardError');
 try{
  if(step===1){
   if(!data.cuentas.some(a=>a.estado==='activa'))throw new Error('Añade al menos una cuenta para poder registrar tus ingresos y gastos.');
   const selected=[...host.querySelectorAll('input[name="operational"]:checked')].map(x=>x.value);
   data={...data,cuentas:data.cuentas.map(a=>a.estado==='activa'?{...a,operativa:selected.includes(a.id)}:a)};
  }else if(step===2&&isFreshInstallation()){
   const updates={};
   for(const account of data.cuentas.filter(a=>a.estado==='activa')){
    const amount=Number(f.elements['opening_'+account.id]?.value);
    if(!Number.isFinite(amount)||amount<0)throw new Error('Introduce un saldo inicial válido para «'+account.nombre+'».');
    updates[account.id]=Math.round(amount*100);
   }
   data={...data,cuentas:data.cuentas.map(a=>Object.prototype.hasOwnProperty.call(updates,a.id)?{...a,saldo_inicial_minor:updates[a.id],fecha_saldo_inicial:today()}:a)};
  }else if(step===3){
   const fd=new FormData(f),config={...data.config,dias_cobro:{min:Number(fd.get('payMin')),habitual:Number(fd.get('payUsual')),max:Number(fd.get('payMax'))}};
   root.FinanzasStageCEngine.validateConfig(config);
   let next={...data,config};
   if(!root.FinanzasStageCEngine.currentPeriod(next)){
    const date=fd.get('payDate'),month=fd.get('payMonth');
    next=root.FinanzasStageCEngine.initializePeriod(next,{inicio:date,mes_cobro:month,hoy:today()});
   }
   data=next;
  }else if(step===4){
   const days=[...host.querySelectorAll('input[name="workday"]:checked')].map(x=>Number(x.value));
   if(!days.length)throw new Error('Selecciona al menos un día laboral.');
   const config={...data.config,dias_laborales:days};root.FinanzasStageCEngine.validateConfig(config);data={...data,config};
  }else if(step===5){
   const selected=[...host.querySelectorAll('input[name="template"]:checked')].map(x=>x.value);
   let next=data;
   for(const key of selected){
    const t=TEMPLATES.find(x=>x.key===key),category=categoryId(t.category);
    if(!category)throw new Error('No se encontró la categoría activa «'+t.category+'».');
    const amount=Number(host.querySelector('[name="amount_'+key+'"]').value);
    if(!Number.isFinite(amount)||amount<=0)throw new Error('El importe de «'+t.name+'» debe ser mayor que cero.');
    const status=host.querySelector('[name="status_'+key+'"]').value;
    if(next.recurrentes.some(x=>x.origen_plantilla_asistente===t.key))continue;
    const recurring={id:crypto.randomUUID(),origen_plantilla_asistente:t.key,nombre:t.name,importe_minor:Math.round(amount*100),moneda:'CUP',categoria_id:category,naturaleza:t.nature,frecuencia:t.frequency,proxima_fecha:today(),n_dias:15,dia_semana:1,dia_mes:Number(today().slice(8,10)),variabilidad_pct:0,cuenta_habitual_id:null,estado:status,notas:t.notes};
    next=root.FinanzasStageDEngine.saveRecurring(next,recurring);
   }
   data=next;
  }else if(step===6){
   const raw=host.querySelector('[name="essential"]').value.trim();
   const amount=raw===''?null:Number(raw);
   if(amount!==null&&(!Number.isFinite(amount)||amount<0))throw new Error('Introduce un importe CUP válido o deja el campo vacío.');
   data={...data,config:{...data.config,gasto_esencial_mensual_manual_minor:amount===null?null:Math.round(amount*100)}};
  }
  if(step<6){step++;data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{paso:step,completado:false,actualizado_en:new Date().toISOString()}}};save(data);renderWizard()}else{
   data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{paso:6,completado:true,actualizado_en:new Date().toISOString()}}};
   save(data);root.goto?.('inicio');toast('Configuración inicial completada.');
  }

 }catch(error){err.textContent=error.message}
}
function init(){
 read();if(!data)return;bindSystemTheme();applyTheme();
 let progress=data.metadatos?.asistente_primer_uso;
 const pendingByOrigin=!progress&&(isFreshInstallation()||Boolean(data.metadatos?.migrado_desde));
 if(pendingByOrigin){
  data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{paso:1,completado:false,iniciado:false,actualizado_en:new Date().toISOString()}}};
  save(data);progress=data.metadatos.asistente_primer_uso;
 }
 renderSettings();updateAssistantReminder();
 $('themeQuickSelect')?.addEventListener('change',ev=>setQuickTheme(ev.target.value));
 $('assistantPendingButton')?.addEventListener('click',startAssistant);
 if(progress&&!progress.completado&&!progress.iniciado)startAssistant();
}
function refresh(){
 read();if(!data)return;bindSystemTheme();applyTheme();updateAssistantReminder();
 if($('view-configuracion')&&!$('view-configuracion').classList.contains('hidden'))renderSettings();
 if($('view-asistente')&&!$('view-asistente').classList.contains('hidden'))renderWizard();
}
root.initStageGSettings=init;root.refreshStageGSettings=refresh;root.startStageGAssistant=startAssistant;
})(typeof window!=='undefined'?window:globalThis);
