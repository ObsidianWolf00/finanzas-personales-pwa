/* Etapa G — Configuración centralizada y asistente de primer uso.
 * La persistencia y los cálculos siguen delegados a los motores existentes.
 */
(function(root){
'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const uuid=()=>root.crypto?.randomUUID?.()||'v2-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const money=(n,c='CUP')=>new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format((n||0)/100)+' '+c;
const displayDate=value=>root.formatDisplayDate?.(value)||String(value||'');
const displayMonth=value=>root.formatDisplayMonth?.(value)||String(value||'');
const DEFAULTS={dias_cobro:{min:4,habitual:8,max:10},margen_pct:10,margen_prudente_pct:20,dias_prorroga:7,pesos_reparto:{flexible:50,fondo:20,deudas:10,objetivos:10,largo_plazo:10,libre:0},flexible_minimo_pct:40,gasto_esencial_mensual_manual_minor:null,ingreso_conservador_manual_minor:null,recordatorio_copia_dias:14,tema:'sistema'};
const WEIGHTS=[['flexible','Flexible'],['fondo','Fondo de emergencia'],['deudas','Deudas'],['objetivos','Objetivos'],['largo_plazo','Ahorro a largo plazo'],['libre','Ahorro libre']];
const WEIGHT_HINTS={flexible:'Dinero para los gastos flexibles del período.',fondo:'Prioridad asignada al fondo de emergencia.',deudas:'Prioridad para reducir deudas pendientes.',objetivos:'Ahorro destinado a objetivos concretos.',largo_plazo:'Ahorro para metas de largo plazo.',libre:'Ahorro sin un objetivo específico.'};
const ACCOUNT_TEMPLATES=[
  {key:'cash',name:'Efectivo',currency:'CUP',type:'efectivo',operational:true},
  {key:'card',name:'Tarjeta',currency:'CUP',type:'tarjeta',operational:true},
  {key:'eur',name:'Reserva EUR',currency:'EUR',type:'divisas',operational:false},
  {key:'usd',name:'Reserva USD',currency:'USD',type:'divisas',operational:false}
 ];
const TEMPLATES=[
 {key:'work-school',name:'Comida trabajo/escuela',frequency:'laboral',nature:'esencial',status:'previsto',category:'Alimentación'},
 {key:'transport',name:'Transporte',frequency:'laboral',nature:'esencial',status:'previsto',category:'Transporte'},
 {key:'data-internet',name:'Datos/internet',frequency:'mensual',nature:'importante',status:'previsto',category:'Comunicaciones',nDays:30},
 {key:'housing',name:'Vivienda/alquiler',frequency:'mensual',nature:'esencial',status:'previsto',category:'Vivienda'},
 {key:'utilities',name:'Electricidad/agua/gas',frequency:'mensual',nature:'esencial',status:'previsto',category:'Hogar y vida cotidiana'},
 {key:'family-help',name:'Ayuda familiares',frequency:'mensual',nature:'importante',status:'previsto',category:'Familia y relaciones'},
 {key:'subscription',name:'Membresía/suscripción',frequency:'mensual',nature:'discrecional',status:'previsto',category:'Ocio y entretenimiento'}
];
let data=null,step=1,returnTo='configuracion';
function toast(s){if(root.showToast)root.showToast(s);else console.info(s)}
function read(){data=root.FinanzasStorageV2.readCurrent();return data}
function wizardMinorAmount(raw,label,{allowZero=false}={}){
 const rawText=String(raw??'').trim().replace(/\s/g,'');
 const normalized=rawText.includes(',')?rawText.replace(/\./g,'').replace(',','.'):rawText;
 const amount=Number(normalized);
 const requirement=allowZero?'debe ser un importe válido igual o mayor que cero.':'debe ser mayor que cero.';
 if(!Number.isFinite(amount)||amount<0||(amount===0&&!allowZero))throw new Error(label+' '+requirement);
 const minor=Math.round((amount+Number.EPSILON)*100);
 if(!Number.isSafeInteger(minor))throw new Error(label+' supera el importe máximo admitido.');
 return minor;
}
function wizardDebtFromForm(form){
 const name=String(form.elements.debt_name.value||'').trim();
 const amountText=String(form.elements.debt_amount.value||'').trim();
 const dueDate=String(form.elements.debt_due_date?.value||'').trim()||null;
 const quotaText=String(form.elements.debt_installment_amount?.value||'').trim();
 if(!name&&!amountText&&!dueDate&&!quotaText)return null;
 if(!name)throw new Error('Indica el acreedor o concepto de la deuda.');
 const amount=wizardMinorAmount(amountText,'El saldo pendiente de la deuda');
 const quota=quotaText?wizardMinorAmount(quotaText,'El importe de la cuota'):null;
 const frequency=quota?form.elements.debt_installment_frequency.value:null;
 const nextDate=quota?String(form.elements.debt_installment_date.value||'').trim():null;
 if(quota&&!nextDate)throw new Error('Indica la fecha de la próxima cuota.');
 const interval=quota&&frequency==='cada_n_dias'?Number(form.elements.debt_installment_days.value):null;
 const debt={id:uuid(),acreedor:name,tipo:form.elements.debt_type.value,moneda:form.elements.debt_currency.value,importe_original_minor:amount,fecha_registro:today(),fecha_limite:dueDate,prioridad:form.elements.debt_priority.value,cuota_minor:quota,cuota_frecuencia:frequency,cuota_proxima_fecha:nextDate,cuota_n_dias:interval,cuota_dia_mes:quota&&frequency==='mensual'?Number(nextDate.slice(8,10)):null,notas:'Saldo pendiente declarado durante el asistente; sin pagos históricos.'};
 return root.FinanzasStageDDebtEngine.saveDebt(data,debt);
}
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
const WIZARD_DRAFT_PREFIX='finanzas.wizard.draft.v1.step.';
function wizardDraftStorage(){try{return root.localStorage||null}catch(_){return null}}
function saveWizardDraft(form,stepNo){
 const storage=wizardDraftStorage();if(!storage||!form)return;
 const draft={version:1,step:stepNo,fields:{}};
 for(const control of Array.from(form.elements||[])){
  const name=control.name,type=String(control.type||'').toLowerCase();
  if(!name||control.disabled||['password','file','submit','button','reset'].includes(type))continue;
  if((type==='checkbox'||type==='radio')&&!control.checked)continue;
  if(!Object.prototype.hasOwnProperty.call(draft.fields,name))draft.fields[name]=[];
  draft.fields[name].push(String(control.value??''));
 }
 try{storage.setItem(WIZARD_DRAFT_PREFIX+stepNo,JSON.stringify(draft))}catch(_){}
}
function restoreWizardDraft(form,stepNo){
 const storage=wizardDraftStorage();if(!storage||!form)return false;
 let draft;try{draft=JSON.parse(storage.getItem(WIZARD_DRAFT_PREFIX+stepNo)||'null')}catch(_){return false}
 if(!draft||draft.version!==1||draft.step!==stepNo||!draft.fields||typeof draft.fields!=='object')return false;
 for(const control of Array.from(form.elements||[])){
  const values=draft.fields[control.name];if(!control.name||!Array.isArray(values))continue;
  const type=String(control.type||'').toLowerCase();
  if(type==='checkbox'||type==='radio')control.checked=values.includes(String(control.value??''));
  else if(values.length)control.value=values[0];
 }
 return true;
}
function clearWizardDraft(stepNo){
 const storage=wizardDraftStorage();try{storage?.removeItem(WIZARD_DRAFT_PREFIX+stepNo)}catch(_){}
}
function validateSettings(config){
 root.FinanzasStageCEngine.validateConfig(config);
 const household=config.reparto?.hogar||{activo:false,importe_fijo_minor:null,tope_minor:null};
 for(const [key,value] of [['importe_fijo_minor',household.importe_fijo_minor],['tope_minor',household.tope_minor]]){
  if(value!==null&&value!==undefined&&(!Number.isSafeInteger(value)||value<0))throw new Error('El '+(key==='importe_fijo_minor'?'aporte fijo':'tope del hogar')+' debe ser un importe CUP válido.');
 }
 const advanced={gasto_protegido_min_pct:40,gasto_protegido_max_pct:80,fondo_tasa_bajo_pct:40,fondo_tasa_alto_pct:25,hogar_extra_pct:50,deuda_pct:35,objetivos_pct:35,largo_plazo_pct:30,...(config.reparto?.avanzado||{})};
 for(const [key,value] of Object.entries(advanced)){
  if(!Number.isInteger(value)||value<0||value>100)throw new Error('Los ajustes avanzados del reparto deben ser enteros entre 0 y 100 %.');
 }
 if(advanced.gasto_protegido_min_pct>advanced.gasto_protegido_max_pct)throw new Error('El mínimo protegido no puede superar el máximo.');
 if(advanced.deuda_pct+advanced.objetivos_pct+advanced.largo_plazo_pct!==100)throw new Error('Los porcentajes de deuda, objetivos y largo plazo deben sumar 100 %.');
 for(const key of ['gasto_esencial_mensual_manual_minor','ingreso_conservador_manual_minor']){
  const v=config[key];if(v!==null&&(!Number.isSafeInteger(v)||v<0))throw new Error('Los datos manuales deben ser importes CUP válidos o quedar vacíos.');
 }
 if(!Number.isInteger(config.recordatorio_copia_dias)||config.recordatorio_copia_dias<1||config.recordatorio_copia_dias>365)throw new Error('El recordatorio de copia debe estar entre 1 y 365 días.');
 if(!['sistema','claro','oscuro'].includes(config.tema))throw new Error('Selecciona un tema válido.');
 return true;
}
function defaults(){return {...data.config,...DEFAULTS,dias_cobro:{...DEFAULTS.dias_cobro},pesos_reparto:{...DEFAULTS.pesos_reparto},reparto:{hogar:{activo:false,importe_fijo_minor:null,tope_minor:null},avanzado:{gasto_protegido_min_pct:40,gasto_protegido_max_pct:80,fondo_tasa_bajo_pct:40,fondo_tasa_alto_pct:25,hogar_extra_pct:50,deuda_pct:35,objetivos_pct:35,largo_plazo_pct:30}},dias_laborales:[...(data.config.dias_laborales||[1,2,3,4,5])],excepciones_laborales:[...(data.config.excepciones_laborales||[])]}}
function renderSettings(){
 const host=$('stageGSettings');if(!host||!data)return;
 const c=data.config,household=c.reparto?.hogar||{activo:false,importe_fijo_minor:null,tope_minor:null},advanced={gasto_protegido_min_pct:40,gasto_protegido_max_pct:80,fondo_tasa_bajo_pct:40,fondo_tasa_alto_pct:25,hogar_extra_pct:50,deuda_pct:35,objetivos_pct:35,largo_plazo_pct:30,...(c.reparto?.avanzado||{})};
 host.innerHTML=
 '<form id="gSettingsForm">'+
 '<article class="panel"><h3>Cobro</h3><p class="muted">Define el intervalo habitual. El ingreso solo se suma al saldo cuando registras el importe realmente recibido.</p><div class="form-grid">'+
 '<label>Día mínimo esperado<input name="payMin" type="number" min="1" max="31" value="'+c.dias_cobro.min+'" required><small class="muted">Primer día en que puede llegar el cobro.</small></label>'+
 '<label>Día habitual<input name="payUsual" type="number" min="1" max="31" value="'+c.dias_cobro.habitual+'" required><small class="muted">Fecha más frecuente de recepción.</small></label>'+
 '<label>Día máximo conservador<input name="payMax" type="number" min="1" max="31" value="'+c.dias_cobro.max+'" required><small class="muted">Límite usado para calcular el presupuesto con prudencia.</small></label>'+
 '<div class="settings-static-field"><span>Mes del período actual</span><strong>'+esc(displayMonth(root.FinanzasStageCEngine.currentPeriod(data)?.mes_cobro)||'Sin período')+'</strong><small class="muted">Para cambiarlo, registra el cobro.</small></div></div></article>'+
 '<article class="panel"><h3>Planificador</h3><p class="muted">El margen normal y el prudente se aplican al dinero comprometido. La prórroga se usa si se supera la fecha máxima sin registrar el cobro.</p><div class="form-grid">'+
 '<label>Margen normal (%)<input name="margin" type="number" min="0" max="100" value="'+c.margen_pct+'" required><small class="muted">Porcentaje reservado sobre los compromisos.</small></label>'+
 '<label>Margen prudente (%)<input name="prudent" type="number" min="0" max="100" value="'+c.margen_prudente_pct+'" required><small class="muted">Margen ampliado cuando el cobro se retrasa.</small></label>'+
 '<label>Días de prórroga<input name="extension" type="number" min="1" max="31" value="'+c.dias_prorroga+'" required><small class="muted">Días adicionales del horizonte prudente.</small></label>'+
 '<label>Gasto esencial mensual manual (CUP)<input name="essential" type="number" min="0" step="0.01" value="'+(c.gasto_esencial_mensual_manual_minor==null?'':(c.gasto_esencial_mensual_manual_minor/100).toFixed(2))+'" placeholder="Calcular desde recurrentes"><small class="muted">Vacío: se calcula desde los recurrentes esenciales activos.</small></label>'+
 '<label>Ingreso conservador manual (CUP)<input name="income" type="number" min="0" step="0.01" value="'+(c.ingreso_conservador_manual_minor==null?'':(c.ingreso_conservador_manual_minor/100).toFixed(2))+'" placeholder="Automático"><small class="muted">Vacío: se estima a partir de los cobros principales habituales.</small></label></div></article>'+
 '<article class="panel"><h3>Reparto</h3><p class="muted">La propuesta distribuye automáticamente el dinero flexible entre gasto protegido, fondo de emergencia, hogar, deudas, objetivos y ahorro a largo plazo. Nada se ejecuta sin tu confirmación.</p><label class="toggle-row"><input name="householdActive" type="checkbox" '+(household.activo?'checked':'')+'> Quiero aportar al hogar</label><div class="form-grid"><label>Aporte fijo por período (CUP, opcional)<input name="householdFixed" type="number" min="0" step="0.01" value="'+(household.importe_fijo_minor==null?'':(household.importe_fijo_minor/100).toFixed(2))+'" placeholder="Sugerencia automática"></label><label>Tope máximo por período (CUP, opcional)<input name="householdCap" type="number" min="0" step="0.01" value="'+(household.tope_minor==null?'':(household.tope_minor/100).toFixed(2))+'" placeholder="Sin tope"></label></div><details class="settings-advanced"><summary>Configuración avanzada</summary><div class="form-grid"><label>Gasto protegido mínimo (%)<input name="protectedMin" type="number" min="0" max="100" value="'+advanced.gasto_protegido_min_pct+'"></label><label>Gasto protegido máximo (%)<input name="protectedMax" type="number" min="0" max="100" value="'+advanced.gasto_protegido_max_pct+'"></label><label>Aporte al fondo bajo el 50 % del hito (%)<input name="fundRateLow" type="number" min="0" max="100" value="'+advanced.fondo_tasa_bajo_pct+'"></label><label>Aporte al fondo desde el 50 % del hito (%)<input name="fundRateHigh" type="number" min="0" max="100" value="'+advanced.fondo_tasa_alto_pct+'"></label><label>Extra hogar sobre la base (%)<input name="householdExtra" type="number" min="0" max="100" value="'+advanced.hogar_extra_pct+'"></label><label>Deudas (%)<input name="debtWeight" type="number" min="0" max="100" value="'+advanced.deuda_pct+'"></label><label>Objetivos (%)<input name="goalWeight" type="number" min="0" max="100" value="'+advanced.objetivos_pct+'"></label><label>Ahorro a largo plazo (%)<input name="longWeight" type="number" min="0" max="100" value="'+advanced.largo_plazo_pct+'"></label></div><p class="muted">Los tres destinos finales deben sumar 100 %. Valores iniciales: 35 / 35 / 30.</p><button class="button button-outline" id="gResetAdvanced" type="button">Restablecer ajustes avanzados</button></details></article>'+
 '<article class="panel"><h3>Apariencia</h3><label>Tema<select name="theme"><option value="sistema" '+((c.tema||'sistema')==='sistema'?'selected':'')+'>Sistema</option><option value="claro" '+(c.tema==='claro'?'selected':'')+'>Claro</option><option value="oscuro" '+(c.tema==='oscuro'?'selected':'')+'>Oscuro</option></select></label><p class="muted">El tema Sistema sigue la apariencia del dispositivo. También puedes cambiarlo desde el acceso rápido superior.</p></article>'+
 '<article class="panel"><h3>Recordatorios</h3><label>Avisar para hacer copia cada<input name="backupDays" type="number" min="1" max="365" value="'+Number(c.recordatorio_copia_dias??14)+'" required> días</label><p class="muted">El recordatorio es local y no envía datos a ningún servicio.</p></article>'+
 '<p id="gSettingsError" class="error" role="alert"></p><div class="button-row"><button class="button button-primary" type="submit">Guardar configuración</button><button class="button button-outline" type="button" id="gResetSettings">Restablecer valores iniciales</button></div></form>'+
 '<article class="panel"><h3>Cuentas</h3><p class="muted">Las cuentas se administran desde Dinero. La configuración no modifica saldos ni crea cuentas.</p><button class="button button-outline" id="gOpenAccounts" type="button">Ir a Dinero → Cuentas</button></article>'+
 (data.metadatos?.asistente_primer_uso&&!data.metadatos.asistente_primer_uso.completado?'<article class="panel"><h3>Configuración inicial pendiente</h3><p class="muted">Puedes continuar donde lo dejaste. Tus datos y avances se conservan.</p><button class="button button-primary" id="gContinueAssistant" type="button">Continuar asistente · paso '+Number(data.metadatos.asistente_primer_uso.paso||1)+'</button></article>':'');
 const form=$('gSettingsForm');
 form.onsubmit=ev=>{ev.preventDefault();const f=form.elements;try{
  const minor=v=>String(v).trim()===''?null:Math.round(Number(v)*100);
  const config={...data.config,dias_cobro:{min:Number(f.payMin.value),habitual:Number(f.payUsual.value),max:Number(f.payMax.value)},margen_pct:Number(f.margin.value),margen_prudente_pct:Number(f.prudent.value),dias_prorroga:Number(f.extension.value),gasto_esencial_mensual_manual_minor:minor(f.essential.value),ingreso_conservador_manual_minor:minor(f.income.value),reparto:{hogar:{activo:f.householdActive.checked,importe_fijo_minor:minor(f.householdFixed.value),tope_minor:minor(f.householdCap.value)},avanzado:{gasto_protegido_min_pct:Number(f.protectedMin.value),gasto_protegido_max_pct:Number(f.protectedMax.value),fondo_tasa_bajo_pct:Number(f.fundRateLow.value),fondo_tasa_alto_pct:Number(f.fundRateHigh.value),hogar_extra_pct:Number(f.householdExtra.value),deuda_pct:Number(f.debtWeight.value),objetivos_pct:Number(f.goalWeight.value),largo_plazo_pct:Number(f.longWeight.value)}},recordatorio_copia_dias:Number(f.backupDays.value),tema:f.theme.value};
  validateSettings(config);save({...data,config});renderSettings();toast('Configuración guardada.');
 }catch(error){$('gSettingsError').textContent=error.message}};
 $('gResetAdvanced').onclick=()=>{const defaults={protectedMin:40,protectedMax:80,fundRateLow:40,fundRateHigh:25,householdExtra:50,debtWeight:35,goalWeight:35,longWeight:30};for(const [key,value] of Object.entries(defaults))form.elements[key].value=value};
 $('gResetSettings').onclick=()=>{if(!root.confirm('Se restablecerán las preferencias de cobro, planificador, reparto, recordatorios y apariencia. No se modificarán cuentas, movimientos, deudas ni reservas.'))return;try{const config=defaults();validateSettings(config);save({...data,config});renderSettings();toast('Preferencias restablecidas.')}catch(e){$('gSettingsError').textContent=e.message}};
 $('gOpenAccounts').onclick=()=>{root.goto?.('cuentas');root.showMoneyTab?.('cuentas')};
 $('gContinueAssistant')?.addEventListener('click',()=>startAssistant());
}
function setWizard(stepNo,completed=false){
 read();
 const previous=data.metadatos?.asistente_primer_uso||{};
 const meta={...(data.metadatos||{}),asistente_primer_uso:{...previous,paso:stepNo===9?8:stepNo,completado:completed,iniciado:true,resumen_pendiente:stepNo===9,actualizado_en:new Date().toISOString()}};
 save({...data,metadatos:meta});
}
function startAssistant(){
 read();if(!data)return;
 const progress=data.metadatos?.asistente_primer_uso;
 if(progress?.completado)return;
 step=progress?.resumen_pendiente?9:Math.max(1,Math.min(8,Number(progress?.paso||1)));
 if(!progress?.iniciado){
  data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{...progress,paso:step,completado:false,iniciado:true,actualizado_en:new Date().toISOString()}}};
  save(data);
 }
 root.goto?.('asistente');renderWizard();updateAssistantReminder();
}
function isFreshInstallation(){
 return !data.metadatos?.migrado_desde&&!data.metadatos?.fecha_inicio_real&&(data.movimientos||[]).length===0&&(data.periodos||[]).length===0&&(data.cuentas||[]).every(account=>Number(account.saldo_inicial_minor||0)===0);
}
function updateAssistantReminder(){
 const card=$('assistantPendingCard');
 if(!card)return;
 const progress=data?.metadatos?.asistente_primer_uso;
 card.classList.toggle('hidden',!progress||progress.completado);
 const button=$('assistantPendingButton');
 if(button)button.textContent=progress?.resumen_pendiente?'Ver resumen de configuración':'Continuar configuración · paso '+Number(progress?.paso||1);
}
function categoryId(name){
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
 return data.categorias.find(c=>c.estado==='activa'&&normalize(c.nombre)===normalize(name))?.id;
}
function renderWizard(){
 const host=$('stageGOnboarding');if(!host||!data)return;
 const current=root.FinanzasStageCEngine.currentPeriod(data);
 if(step===9){
  const balances=root.FinanzasEngineV2.calculateBalances(data),accounts=data.cuentas.filter(a=>a.estado==='activa'),currencySummary=['CUP','EUR','USD'].map(currency=>money(balances.por_cuenta_y_moneda?.[currency]||0,currency)).join(' · ');
  const recurringCount=(data.recurrentes||[]).filter(r=>r.estado==='activo').length,debtCount=(data.deudas||[]).filter(d=>d.estado!=='cancelada'&&d.estado!=='saldada').length,reserveCount=(data.asignaciones||[]).filter(a=>a.estado==='activa').length;
  host.innerHTML='<article class="panel"><div class="eyebrow">ASISTENTE DE PRIMER USO · RESUMEN FINAL</div><h2>Tu punto de partida está listo</h2><div class="progress"><span style="width:100%"></span></div><p>Revisa el resumen de la información configurada. Podrás modificar cada dato después desde su propia pantalla.</p><div class="goal-meta"><span>Cuentas activas</span><strong>'+accounts.length+'</strong></div><div class="goal-meta"><span>Dinero registrado</span><strong>'+currencySummary+'</strong></div><div class="goal-meta"><span>Período financiero</span><strong>'+(current?esc(displayDate(current.inicio))+' · '+esc(displayMonth(current.mes_cobro)):'Sin configurar')+'</strong></div><div class="goal-meta"><span>Días laborales</span><strong>'+data.config.dias_laborales.length+' de 7</strong></div><div class="goal-meta"><span>Gastos recurrentes activos</span><strong>'+recurringCount+'</strong></div><div class="goal-meta"><span>Deudas pendientes</span><strong>'+debtCount+'</strong></div><div class="goal-meta"><span>Reservas y objetivos activos</span><strong>'+reserveCount+'</strong></div><button type="button" class="button button-primary" id="gWizardFinish">Ver mi presupuesto de hoy</button></article>';
  $('gWizardFinish').onclick=()=>{read();const previous=data.metadatos?.asistente_primer_uso||{};data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{...previous,paso:8,completado:true,iniciado:true,resumen_pendiente:false,actualizado_en:new Date().toISOString()},asistente_completado:true,fecha_inicio_real:data.metadatos?.fecha_inicio_real||today()}};save(data);updateAssistantReminder();root.goto?.('inicio');toast('Configuración inicial completada.')};
  return;
 }
 const migratedWizard=Boolean(data.metadatos?.migrado_desde||data.metadatos?.asistente_primer_uso?.conciliacion_requerida||(step===2&&!isFreshInstallation()));
 const visibleSteps=migratedWizard?[1,2,3,4,5,6,7,8]:[1,3,4,5,6,7,8];
 const displayStep=visibleSteps.indexOf(step)+1,totalSteps=visibleSteps.length;
 const progress=Math.round(displayStep/(totalSteps+1)*100);
 let body='';
 if(step===1){
  const accounts=data.cuentas.filter(a=>a.estado==='activa'),fresh=isFreshInstallation();
  body='<p>Registra tus cuentas y decide cuáles utilizarás como operativas. Puedes marcar como operativa una cuenta de cualquier moneda; cada saldo se mantiene en su moneda.</p>'+
   '<h3>Cuentas registradas ('+accounts.length+')</h3>'+
   (accounts.map(a=>'<div class="goal-card"><label class="checkline"><input type="checkbox" name="operational" value="'+esc(a.id)+'" '+(a.operativa?'checked':'')+'> <strong>'+esc(a.nombre)+'</strong> · '+esc(a.moneda)+' <small>'+(a.operativa?'Operativa':'Reserva')+'</small></label>'+(fresh?'<label>Saldo real de hoy ('+esc(a.moneda)+')<input name="opening_'+esc(a.id)+'" type="text" inputmode="decimal" placeholder="0,00" value="'+(Number(a.saldo_inicial_minor||0)/100).toFixed(2).replace('.',',')+'" required></label>':'')+'</div>').join('')||'<p class="empty">Todavía no hay cuentas registradas. Puedes elegir una plantilla o crear una cuenta desde cero.</p>')+
   (fresh?'<p class="muted">Escribe lo que tienes ahora mismo. Estos importes serán saldos iniciales, no ingresos.</p>':'')+
   '<h3>Plantillas disponibles</h3><p class="muted">Puedes añadir cualquiera, personalizar sus campos antes de guardarla o no utilizarla.</p>'+
   ACCOUNT_TEMPLATES.filter(t=>!(data.cuentas||[]).some(a=>a.estado!=='archivada'&&a.origen_plantilla_asistente===t.key)).map(t=>'<article class="goal-card"><div class="goal-line"><strong>'+esc(t.name)+'</strong><span>'+esc(t.currency)+' · '+(t.operational?'Operativa':'Reserva')+'</span></div><button type="button" class="button button-outline" data-wizard-account-template="'+esc(t.key)+'">Personalizar y añadir</button></article>').join('')+
   '<button type="button" class="button button-primary" id="gWizardCreateAccount">+ Crear cuenta desde cero</button>';
 }else if(step===2){
  if(isFreshInstallation()){
   body='<p>Introduce cuánto dinero tienes actualmente en cada cuenta. Como todavía no hay movimientos registrados, estos importes se guardarán como saldos iniciales, no como ingresos ni ajustes de conciliación.</p>'+
    data.cuentas.filter(a=>a.estado==='activa').map(a=>'<label>'+esc(a.nombre)+' ('+a.moneda+')<input name="opening_'+esc(a.id)+'" type="text" inputmode="decimal" placeholder="0,00" value="'+(Number(a.saldo_inicial_minor||0)/100).toFixed(2).replace('.',',')+'" required></label>').join('')+
    '<p class="muted">Puedes dejar una cuenta en cero. CUP, EUR y USD se mantienen independientes.</p>';
  }else{
   const balances=root.FinanzasEngineV2.calculateBalances(data),accounts=data.cuentas.filter(a=>a.estado==='activa');
   body='<p>Revisa cada cuenta migrada y registra su saldo real desde el flujo único de conciliación. Se mostrará la diferencia y podrás elegir cómo registrarla; los saldos iniciales y el historial se conservarán.</p>'+
    (accounts.map(a=>'<article class="goal-card"><div class="goal-line"><strong>'+esc(a.nombre)+'</strong><span>'+esc(a.moneda)+' · '+(a.operativa?'Operativa':'Reserva')+'</span></div><div class="goal-meta"><span>Saldo registrado</span><strong>'+money(balances.cuentas[a.id]||0,a.moneda)+'</strong></div><button type="button" class="button button-outline" data-wizard-reconcile="'+esc(a.id)+'">Conciliar cuenta</button></article>').join('')||'<p class="empty">No hay cuentas activas que conciliar.</p>')+
    '<p class="muted">Este paso es opcional y puedes continuar después. También podrás conciliar cualquier cuenta desde Dinero.</p>';
  }
 }else if(step===3){
  const latest=[...(data.movimientos||[])].filter(m=>m.tipo==='ingreso'&&m.es_cobro_principal&&m.moneda==='CUP'&&m.estado!=='anulado').sort((a,b)=>b.fecha.localeCompare(a.fecha))[0];
  const suggested=latest?.fecha||data.metadatos?.periodo_inicial_pendiente?.fecha_candidata||'';
  body=(current?'<p>Ya existe un período abierto desde <strong>'+esc(displayDate(current.inicio))+'</strong>, correspondiente al mes <strong>'+esc(displayMonth(current.mes_cobro))+'</strong>. No se creará otro período.</p>':'<p>Indica cuándo recibiste el último cobro principal. Confirmar este período no registra un ingreso ni modifica tus saldos.</p>'+
   '<div class="form-grid"><label>Fecha del último cobro<input name="payDate" type="date" value="'+esc(suggested)+'" required></label><label>Mes al que corresponde<input name="payMonth" type="month" value="'+esc(suggested?root.FinanzasStageCEngine.suggestPayMonth(suggested,current?.mes_cobro):'')+'" required></label></div>')+
   '<div class="form-grid"><label>Día mínimo<input name="payMin" type="number" min="1" max="31" value="'+data.config.dias_cobro.min+'" required></label><label>Día habitual<input name="payUsual" type="number" min="1" max="31" value="'+data.config.dias_cobro.habitual+'" required></label><label>Día máximo<input name="payMax" type="number" min="1" max="31" value="'+data.config.dias_cobro.max+'" required></label></div>';
 }else if(step===4){
  const names=root.FinanzasStageCEngine.DAYS;
  body='<p>Selecciona los días que normalmente trabajas. Podrás añadir vacaciones, feriados y excepciones después en Calendario laboral.</p><div class="form-grid">'+names.map((name,i)=>'<label class="checkline"><input type="checkbox" name="workday" value="'+(i+1)+'" '+(data.config.dias_laborales.includes(i+1)?'checked':'')+'> '+name[0].toUpperCase()+name.slice(1)+'</label>').join('')+'</div>';
 }else if(step===5){
  body='<p>Plantillas genéricas y opcionales. Todas aparecen sin marcar. Puedes editar nombre, categoría, naturaleza y frecuencia. Para activar un recurrente tendrás que introducir su importe y próxima fecha.</p>'+
   TEMPLATES.map(t=>'<article class="goal-card"><label class="checkline"><input type="checkbox" name="template" value="'+t.key+'"> <strong>'+esc(t.name)+'</strong></label><div class="form-grid"><label>Nombre<input name="name_'+t.key+'" value="'+esc(t.name)+'" maxlength="100" required></label><label>Importe (CUP)<input name="amount_'+t.key+'" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Categoría<select name="category_'+t.key+'">'+data.categorias.filter(x=>x.estado==='activa').map(x=>'<option value="'+esc(x.id)+'" '+(x.nombre===t.category?'selected':'')+'>'+esc(x.nombre)+'</option>').join('')+'</select></label><label>Naturaleza<select name="nature_'+t.key+'">'+[['esencial','Esencial'],['importante','Importante'],['discrecional','Discrecional']].map(([v,l])=>'<option value="'+v+'" '+(t.nature===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label>Frecuencia<select name="frequency_'+t.key+'">'+[['diaria','Diaria'],['laboral','Cada laborable'],['semanal','Semanal'],['mensual','Mensual'],['anual','Anual'],['cada_n_dias','Cada N días']].map(([v,l])=>'<option value="'+v+'" '+(t.frequency===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label>Estado<select name="status_'+t.key+'"><option value="previsto" selected>Previsto</option><option value="activo">Activo</option></select></label><label>Próxima fecha<input name="date_'+t.key+'" type="date" value="'+today()+'" required></label><label>Cada N días (si aplica)<input name="ndays_'+t.key+'" type="number" min="1" max="365" value="'+(t.nDays||30)+'"></label></div></article>').join('')+
   '<button type="button" class="button button-outline" id="gWizardAddRecurring">+ Añadir mi propio recurrente</button>';
 }else if(step===6){
  const value=data.config.gasto_esencial_mensual_manual_minor;
  const calculated=(data.recurrentes||[]).filter(r=>r.estado==='activo'&&r.naturaleza==='esencial'&&r.moneda==='CUP').reduce((sum,r)=>sum+root.FinanzasStageDEngine.monthlyEstimate(r,data.config),0);
  const calculatedRounded=calculated>0?Math.ceil(calculated/500)*5:0;
  body='<p>El fondo de emergencia usa este importe para calcular los hitos de 1, 3 y 6 meses.</p><p>Gasto esencial mensual calculado a partir de recurrentes esenciales activos: <strong>'+new Intl.NumberFormat('es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format(calculatedRounded)+' CUP</strong>.</p><label>Gasto esencial mensual manual (CUP)<input name="essential" type="text" inputmode="decimal" placeholder="Automático desde los recurrentes" value="'+(value==null?'':(value/100).toFixed(2).replace('.',','))+'"></label><p class="muted">Déjalo vacío para seguir automáticamente los recurrentes esenciales. Solo se guarda como manual si escribes un importe.</p>';
 }else if(step===7){
  body='<p>Registra el saldo pendiente que debes actualmente, no el importe histórico original si ya realizaste pagos antes de empezar a usar la aplicación. Puedes omitir este paso si no tienes deudas u obligaciones.</p><h3>Deudas y obligaciones existentes</h3>'+((data.deudas||[]).map(d=>'<div class="goal-meta"><span>'+esc(d.acreedor)+' · '+esc(d.moneda)+' · '+esc(d.tipo)+'</span><b>'+money(root.FinanzasEngineV2.debtOutstanding(data,d.id),d.moneda)+'</b></div>').join('')||'<p class="muted">No hay deudas registradas.</p>')+'<h3>Añadir deuda u obligación actual</h3><label>Acreedor o concepto<input name="debt_name" maxlength="100"></label><div class="form-grid wizard-debt-grid"><label>Tipo<select name="debt_type"><option value="deuda_real">Deuda real</option><option value="obligacion_confirmada">Obligación confirmada</option><option value="compromiso_condicionado">Compromiso condicionado</option></select></label><label>Moneda<select name="debt_currency"><option>CUP</option><option>EUR</option><option>USD</option></select></label><label>Saldo pendiente actual<input name="debt_amount" type="text" inputmode="decimal" placeholder="0,00"></label><label>Prioridad<select name="debt_priority"><option value="alta">Alta</option><option value="media" selected>Media</option><option value="baja">Baja</option></select></label><label>Fecha límite (opcional)<input name="debt_due_date" type="date"></label><label>Importe de cuota (opcional)<input name="debt_installment_amount" type="text" inputmode="decimal" placeholder="0,00"></label><label>Frecuencia de cuota<select name="debt_installment_frequency"><option value="mensual">Mensual</option><option value="cada_n_dias">Cada N días</option></select></label><label>Próxima cuota<input name="debt_installment_date" type="date"></label><label>Cada N días<input name="debt_installment_days" type="number" min="1" max="365" value="15"></label></div><p class="muted">Sin fecha límite ni cuota programada, la deuda no se descuenta de «Comprometido hasta el cobro». Si registras una cuota, indica también su frecuencia y próxima fecha. No se crean pagos históricos ni movimientos por el saldo que declares.</p><button type="button" class="button button-outline" id="gWizardAddDebt">Guardar deuda y añadir otra</button>';

 }else{
  const balance=root.FinanzasEngineV2.calculateBalances(data),active=data.asignaciones.filter(a=>!['cancelada','archivada'].includes(a.estado));
  const predefined=[['fondo_emergencia','Fondo de emergencia'],['ahorro_largo_plazo','Ahorro a largo plazo'],['ahorro_libre','Ahorro libre']];
  const reserveFields=predefined.map(([type,label])=>{const a=active.find(x=>x.tipo===type&&x.moneda==='CUP');return a?'<article class="goal-card"><strong>'+label+'</strong><p class="muted">Saldo ya registrado: '+money(balance.asignaciones[a.id]||0,'CUP')+'</p><label>Ya tengo reservado (CUP)<input name="initial_reserve_'+esc(a.id)+'" type="text" inputmode="decimal" placeholder="0,00"></label></article>':''}).join('');
  body='<p>Las tres reservas principales ya existen y no necesitas crearlas. Indica cuánto tienes reservado fuera de la app para registrar las aportaciones iniciales. No repitas importes que ya aparecen en el saldo registrado.</p><h3>Reservas predefinidas</h3>'+reserveFields+'<h3>Crear un objetivo</h3><label>Nombre del objetivo<input name="reserve_name" maxlength="80"></label><div class="form-grid"><label>Moneda<select name="reserve_currency"><option>CUP</option><option>EUR</option><option>USD</option></select></label><label>Ya tengo reservado<input name="reserve_amount" type="text" inputmode="decimal" placeholder="0,00"></label><label>Meta del objetivo<input name="reserve_target" type="text" inputmode="decimal" placeholder="0,00"></label></div><p class="muted">Las aportaciones iniciales son movimientos neutrales: no son ingresos ni gastos y se descuentan del dinero operativo en la misma moneda. No se realizan conversiones entre monedas.</p>';
 }
 const migrated=Boolean(data.metadatos?.migrado_desde),reset=Boolean(data.metadatos?.restablecido_en),balances=root.FinanzasEngineV2.calculateBalances(data);
 const fmt=(n,c)=>new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format((n||0)/100)+' '+c;
 const welcome=step===1?(migrated?'<article class="note-card"><strong>Bienvenida: migración conservada</strong><p>Se conservaron '+(data.cuentas||[]).length+' cuentas, '+(data.movimientos||[]).length+' movimientos y '+(data.asignaciones||[]).filter(a=>a.tipo==='objetivo').length+' objetivos. Patrimonio por moneda: '+fmt(balances.patrimonio_neto.CUP,'CUP')+' · '+fmt(balances.patrimonio_neto.EUR,'EUR')+' · '+fmt(balances.patrimonio_neto.USD,'USD')+'. Revisa y concilia los saldos antes de continuar.</p></article>':reset?'<article class="note-card"><strong>Comienzas desde cero</strong><p>Los datos financieros anteriores fueron restablecidos. Añade tus cuentas y saldos actuales; no se registrarán como ingresos.</p></article>':'<article class="note-card"><strong>Bienvenido a Finanzas personales</strong><p>Los datos se guardan localmente en este dispositivo. Si tienes una copia de seguridad anterior, puedes importarla desde Más → Copias de seguridad antes de continuar. No se envía información financiera a servicios externos.</p><button type="button" class="button button-outline" id="gWizardImportBackup">Importar copia de seguridad</button></article>') : '';
 const canSkip=(step===2&&!isFreshInstallation())||[5,6,7,8].includes(step);
 host.innerHTML=welcome+'<div class="panel"><div class="eyebrow">PASO '+displayStep+' DE '+totalSteps+'</div><h2>'+['','Cuentas',isFreshInstallation()?'Saldos iniciales':'Conciliar cuentas migradas','Último cobro y período','Días laborales','Gastos recurrentes esenciales','Gasto esencial mensual','Deudas actuales','Reservas actuales'][step]+'</h2><div class="progress"><span style="width:'+progress+'%"></span></div><form id="gWizardForm">'+body+'</form><p id="gWizardError" class="error" role="alert"></p><div class="button-row"><button type="button" class="button button-outline" id="gWizardExit">Salir y continuar después</button>'+(canSkip?'<button type="button" class="button button-outline" id="gWizardSkip">Omitir</button>':'')+'<button type="button" class="button button-primary" id="gWizardNext">'+(step===8?'Ver resumen':'Continuar')+'</button></div></div>';
 const wizardForm=$('gWizardForm');
  restoreWizardDraft(wizardForm,step);
  const persistDraft=()=>saveWizardDraft(wizardForm,step);
  wizardForm.addEventListener?.('input',persistDraft);
  wizardForm.addEventListener?.('change',persistDraft);
  $('gWizardImportBackup')?.addEventListener('click',()=>{persistDraft();setWizard(step);root.goto?.('ajustes')});
 $('gWizardExit').onclick=()=>{persistDraft();setWizard(step);root.goto?.('configuracion')};
 host.querySelectorAll('[data-wizard-reconcile]').forEach(button=>button.addEventListener('click',()=>{if(root.openStageBReconciliation)root.openStageBReconciliation(button.dataset.wizardReconcile);else{setWizard(step);root.goto?.('cuentas');root.showMoneyTab?.('cuentas')}}));
 $('gWizardAccounts')?.addEventListener('click',()=>{setWizard(step);root.goto?.('cuentas');root.showMoneyTab?.('cuentas')});
 $('gWizardCreateAccount')?.addEventListener('click',()=>openWizardAccountEditor(null));
 host.querySelectorAll('[data-wizard-account-template]').forEach(button=>button.addEventListener('click',()=>{
  const template=ACCOUNT_TEMPLATES.find(t=>t.key===button.dataset.wizardAccountTemplate);
  if(template)openWizardAccountEditor(template);
 }));
 $('gWizardAddRecurring')?.addEventListener('click',()=>{persistDraft();root.openStageDRecurringFromAssistant?.(host,()=>{read();renderWizard()})});
 $('gWizardAddDebt')?.addEventListener('click',()=>{
  const form=$('gWizardForm');
  try{read();const next=wizardDebtFromForm(form);if(!next)throw new Error('Completa los datos de la deuda antes de guardarla.');data=next;save(data);clearWizardDraft(step);renderWizard();toast('Deuda añadida. Puedes registrar otra.')}catch(e){$('gWizardError').textContent=e.message}
 });
 $('gWizardAddReserve')?.addEventListener('click',()=>{
  const form=$('gWizardForm'),name=String(form.elements.reserve_name.value||'').trim(),amountText=String(form.elements.reserve_amount.value||'').trim(),type=form.elements.reserve_type.value,currency=form.elements.reserve_currency.value,targetText=String(form.elements.reserve_target.value||'').trim();
  let amount,target=0;try{amount=amountText===''?0:wizardMinorAmount(amountText,'El saldo reservado',{allowZero:true});if(type==='objetivo'&&targetText!=='')target=wizardMinorAmount(targetText,'La meta del objetivo',{allowZero:true})}catch(e){$('gWizardError').textContent=e.message;return}
  if(!name){$('gWizardError').textContent='Completa el nombre y un saldo reservado válido.';return}
  try{read();const balances=root.FinanzasEngineV2.calculateBalances(data),available=currency==='CUP'?balances.dinero_operativo_CUP:(balances.dinero_operativo_por_moneda?.[currency]||0);if(amount>available)throw new Error('La aportación supera el dinero operativo '+currency+' disponible ('+(available/100).toFixed(2)+').');const now=new Date().toISOString(),id=uuid(),allocation={id,nombre:name,moneda:currency,tipo:type,estado:'activa',meta_minor:type==='objetivo'?target:0,fecha_objetivo:null,prioridad:'media',notas:'Saldo reservado declarado durante el asistente.',creado_en:now,actualizado_en:now,historial_estado:[{id:uuid(),tipo:'creado',fecha:today()}]};data={...data,asignaciones:[...data.asignaciones,allocation]};if(amount>0)data=root.FinanzasEngineV2.appendMovement(data,{id:uuid(),tipo:'aportacion',fecha:today(),importe_minor:amount,moneda:currency,descripcion:'Aportación inicial declarada durante el asistente',estado:'vigente',asignacion_id:id});save(data);clearWizardDraft(step);renderWizard();toast('Reserva añadida. Puedes registrar otra.')}catch(e){$('gWizardError').textContent=e.message}
 });

 $('gWizardSkip')?.addEventListener('click',()=>{persistDraft();skipWizardStep()});
 $('gWizardNext').onclick=()=>{persistDraft();advanceWizard(host)};
}
function skipWizardStep(){
 read();const skipped=step;clearWizardDraft(skipped);
 if(skipped===8){
  const previous=data.metadatos?.asistente_primer_uso||{};
  data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{...previous,paso:8,completado:false,iniciado:true,resumen_pendiente:true,actualizado_en:new Date().toISOString()}}};
  save(data);step=9;renderWizard();return;
 }
 const next=skipped===2?3:skipped+1,previous=data.metadatos?.asistente_primer_uso||{};
 data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{...previous,paso:next,completado:false,iniciado:true,resumen_pendiente:false,actualizado_en:new Date().toISOString()}}};
 save(data);step=next;renderWizard();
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
    const account={id:uuid(),nombre:name,moneda:currency,tipo:type,operativa:operational,origen_plantilla_asistente:dlg.dataset.templateKey||null,saldo_inicial_minor:0,fecha_saldo_inicial:today(),estado:'activa',creado_en:now,actualizado_en:now};
    try{save({...data,cuentas:[...data.cuentas,account]});dlg.close();renderWizard();toast('Cuenta añadida. Aparece en la lista; indica su saldo real aquí mismo.')}
    catch(e){error.textContent=e.message}
   });
  }
  const form=$('gWizardAccountForm');
  dlg.dataset.templateKey=template?.key||'';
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
  let nextStep=step+1;
  if(step===1){
   if(!data.cuentas.some(a=>a.estado==='activa'))throw new Error('Añade al menos una cuenta para poder registrar tus ingresos y gastos.');
   const fresh=isFreshInstallation(),selected=[...host.querySelectorAll('input[name="operational"]:checked')].map(x=>x.value),updates={};
   if(fresh)for(const account of data.cuentas.filter(a=>a.estado==='activa')){
    const rawAmount=f.elements['opening_'+account.id]?.value;
    if(rawAmount==null||String(rawAmount).trim()==='')throw new Error('Introduce el saldo real de «'+account.nombre+'» o escribe 0 si no tienes dinero en esa cuenta.');
    updates[account.id]=wizardMinorAmount(rawAmount,'El saldo real de «'+account.nombre+'»',{allowZero:true});
   }
   data={...data,cuentas:data.cuentas.map(a=>a.estado==='activa'?{...a,operativa:selected.includes(a.id),...(Object.prototype.hasOwnProperty.call(updates,a.id)?{saldo_inicial_minor:updates[a.id],fecha_saldo_inicial:today()}:{})}:a),metadatos:{...(data.metadatos||{}),asistente_primer_uso:{...(data.metadatos?.asistente_primer_uso||{}),conciliacion_requerida:!fresh}}};
   if(fresh)nextStep=3;
  }else if(step===2&&isFreshInstallation()){
   const updates={};
   for(const account of data.cuentas.filter(a=>a.estado==='activa')){
    const rawAmount=f.elements['opening_'+account.id]?.value;
    if(rawAmount==null||String(rawAmount).trim()==='')throw new Error('Introduce el saldo inicial de «'+account.nombre+'» o escribe 0 si no tienes dinero en esa cuenta.');
    updates[account.id]=wizardMinorAmount(rawAmount,'El saldo inicial de «'+account.nombre+'»',{allowZero:true});
   }
   data={...data,cuentas:data.cuentas.map(a=>Object.prototype.hasOwnProperty.call(updates,a.id)?{...a,saldo_inicial_minor:updates[a.id],fecha_saldo_inicial:today()}:a),metadatos:(data.metadatos||{})};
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
    const t=TEMPLATES.find(x=>x.key===key);
    if(next.recurrentes.some(x=>x.origen_plantilla_asistente===t.key))continue;
    const name=String(f.elements['name_'+key].value||'').trim(),category=f.elements['category_'+key].value;
    const amountMinor=wizardMinorAmount(f.elements['amount_'+key].value,'El importe de «'+name+'»');
    const status=f.elements['status_'+key].value,nature=f.elements['nature_'+key].value,frequency=f.elements['frequency_'+key].value;
    const nextDate=String(f.elements['date_'+key].value||'').trim();
    if(!name||!category||!nextDate)throw new Error('Completa nombre, categoría y próxima fecha para «'+t.name+'».');
    const nDays=frequency==='cada_n_dias'?Number(f.elements['ndays_'+key].value):null;
    const recurring={id:uuid(),origen_plantilla_asistente:t.key,nombre:name,importe_minor:amountMinor,moneda:'CUP',categoria_id:category,naturaleza:nature,frecuencia:frequency,proxima_fecha:nextDate,n_dias:nDays,dia_semana:1,dia_mes:Number(nextDate.slice(8,10)),variabilidad_pct:0,cuenta_habitual_id:null,estado:status,notas:'Plantilla genérica editable del asistente.'};
    next=root.FinanzasStageDEngine.saveRecurring(next,recurring);
   }
   data=next;
  }else if(step===6){
   const raw=host.querySelector('[name="essential"]').value.trim(),amount=raw===''?null:wizardMinorAmount(raw,'El gasto esencial mensual',{allowZero:true});
   data={...data,config:{...data.config,gasto_esencial_mensual_manual_minor:amount}};
  }else if(step===7){
   const debtFields=['debt_name','debt_amount','debt_due_date','debt_installment_amount','debt_installment_date'];
   if(debtFields.some(name=>String(f.elements[name]?.value||'').trim()))data=wizardDebtFromForm(f)||data;
  }else if(step===8){
   const predefined=['fondo_emergencia','ahorro_largo_plazo','ahorro_libre'];
   for(const type of predefined){
    const allocation=data.asignaciones.find(a=>a.tipo===type&&a.moneda==='CUP'&&a.estado==='activa');
    if(!allocation)continue;
    const raw=String(f.elements['initial_reserve_'+allocation.id]?.value||'').trim();
    if(!raw)continue;
    const amount=wizardMinorAmount(raw,'El importe reservado para '+allocation.nombre,{allowZero:true});
    const balances=root.FinanzasEngineV2.calculateBalances(data),available=balances.dinero_operativo_por_moneda?.CUP??balances.dinero_operativo_CUP;
    if(amount>available)throw new Error('La aportación a '+allocation.nombre+' supera el dinero operativo CUP disponible.');
    if(amount>0)data=root.FinanzasEngineV2.appendMovement(data,{id:uuid(),tipo:'aportacion',fecha:today(),importe_minor:amount,moneda:'CUP',descripcion:'Saldo inicial declarado durante el asistente',estado:'vigente',asignacion_id:allocation.id});
   }
   const name=String(f.elements.reserve_name.value||'').trim(),amountText=String(f.elements.reserve_amount.value||'').trim(),targetText=String(f.elements.reserve_target.value||'').trim(),currency=f.elements.reserve_currency.value;
   if(name||amountText||targetText){
    if(!name||!targetText)throw new Error('Completa el nombre y la meta del objetivo.');
    const amount=amountText===''?0:wizardMinorAmount(amountText,'El saldo reservado del objetivo',{allowZero:true});
    const target=wizardMinorAmount(targetText,'La meta del objetivo');
    const balances=root.FinanzasEngineV2.calculateBalances(data),available=balances.dinero_operativo_por_moneda?.[currency]??(currency==='CUP'?balances.dinero_operativo_CUP:0);
    if(amount>available)throw new Error('La aportación supera el dinero operativo '+currency+' disponible ('+(available/100).toFixed(2)+').');
    const now=new Date().toISOString(),id=uuid(),allocation={id,nombre,moneda:currency,tipo:'objetivo',estado:'activa',meta_minor:target,fecha_objetivo:null,prioridad:'media',notas:'Objetivo creado durante el asistente.',creado_en:now,actualizado_en:now,historial_estado:[{id:uuid(),tipo:'creado',fecha:today()}]};
    data={...data,asignaciones:[...data.asignaciones,allocation]};
    if(amount>0)data=root.FinanzasEngineV2.appendMovement(data,{id:uuid(),tipo:'aportacion',fecha:today(),importe_minor:amount,moneda:currency,descripcion:'Aportación inicial al objetivo',estado:'vigente',asignacion_id:id});
   }
  }
  clearWizardDraft(step);
  if(step===8){
   const previous=data.metadatos?.asistente_primer_uso||{};
   data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{...previous,paso:8,completado:false,iniciado:true,resumen_pendiente:true,actualizado_en:new Date().toISOString()}}};
   save(data);step=9;renderWizard();
  }else if(step<8){
   step=nextStep;data={...data,metadatos:{...(data.metadatos||{}),asistente_primer_uso:{...(data.metadatos?.asistente_primer_uso||{}),paso:step,completado:false,resumen_pendiente:false,actualizado_en:new Date().toISOString()}}};save(data);renderWizard();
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
 if($('view-asistente')&&!$('view-asistente').classList.contains('hidden')){
  const progress=data.metadatos?.asistente_primer_uso;
  if(progress?.completado){root.goto?.('inicio');return}
  step=progress?.resumen_pendiente?9:Math.max(1,Math.min(8,Number(progress?.paso||1)));
  renderWizard();
 }
}
root.initStageGSettings=init;root.refreshStageGSettings=refresh;root.startStageGAssistant=startAssistant;
})(typeof window!=='undefined'?window:globalThis);
