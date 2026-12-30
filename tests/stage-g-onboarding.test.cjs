const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const settings = fs.readFileSync(path.join(__dirname, '..', 'stage-g-settings-ui.js'), 'utf8');
const styles = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
const accounts = fs.readFileSync(path.join(__dirname, '..', 'stage-b-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('el asistente vuelve a leer el estado persistido antes de guardar el progreso', () => {
  assert.match(settings, /function setWizard\(stepNo,completed=false,exitPending=false\)\{\s*read\(\);/);
  assert.match(settings, /function advanceWizard\(host\)\{\s*\/\/ Recupera el estado persistido más reciente[\s\S]*?\s*read\(\);/);
});

test('el recurrente creado desde el asistente se vuelve a cargar antes de renderizarlo', () => {
  assert.match(settings, /openStageDRecurringFromAssistant\?\.\(host,\(\)=>\{read\(\);renderWizard\(\)\}\)/);
});

test('el paso de cuentas contempla todas las monedas y permite marcar cualquier cuenta como operativa', () => {
  assert.match(settings, /const accounts=data\.cuentas\.filter\(a=>a\.estado==='activa'\)/);
  assert.match(settings, /const ACCOUNT_TEMPLATES=\[/);
  assert.match(settings, /data-wizard-account-template/);
  assert.match(settings, /function openWizardAccountEditor\(template\)/);
  assert.match(settings, /moneda:currency,tipo:type,operativa:operational/);
  assert.match(settings, /form\.elements\.classification\.value=template\?\.operational\?'operativa':'reserva'/);
  assert.doesNotMatch(settings, /gNewAccountOperational/);
});

test('el tema oscuro conserva el acento azul más profundo', () => {
  assert.match(styles, /:root\[data-theme="oscuro"\]\{[^}]*--blue:#285bd6/);
});

test('Dinero permite crear, editar y archivar cuentas desde la lista de cuentas', () => {
  assert.match(index, /id="v2NewAccount"/);
  assert.match(accounts, /function openAccountEditor\(account=null\)/);
  assert.match(accounts, /moneda:currency,tipo:type,operativa:operational/);
  assert.match(accounts, /data-account-edit/);
  assert.match(accounts, /data-account-archive/);
  assert.match(accounts, /No puedes cambiar la moneda de una cuenta que ya tiene saldo inicial o historial/);
});

test('el asistente exige al menos una cuenta antes de continuar', () => {
  assert.match(settings, /if\(!data\.cuentas\.some\(a=>a\.estado==='activa'\)\)throw new Error\('Añade al menos una cuenta/);
});

test('el asistente incluye las ocho etapas y permite omitir los pasos opcionales', () => {
  assert.match(settings,/PASO '\+displayStep\+' DE '\+totalSteps/);
  assert.match(settings, /if\(step<8\)/);
  assert.match(settings, /step===7/);
  assert.match(settings, /step===8/);
});

test('las siete plantillas genéricas son editables, no llevan importes predefinidos y comienzan sin marcar',()=>{
  for(const name of ['Comida trabajo/escuela','Transporte','Datos/internet','Vivienda/alquiler','Electricidad/agua/gas','Ayuda familiares','Membresía/suscripción'])assert.ok(settings.includes(name),'Falta '+name);
  for(const old of ['Almuerzo en el trabajo','Segundo ticket de almuerzo','Paquete de datos','Gimnasio','Maní'])assert.ok(!settings.includes(old),'No debe quedar la plantilla personalizada '+old);
  assert.match(settings,/name=\"template\" value=\"'\+t\.key\+'\">/);
  assert.match(settings,/name=\"name_'\+t\.key\+'\"/);
  assert.match(settings,/name=\"category_'\+t\.key\+'\"/);
  assert.match(settings,/name=\"nature_'\+t\.key\+'\"/);
  assert.match(settings,/name=\"frequency_'\+t\.key\+'\"/);
  assert.match(settings,/name=\"amount_'\+t\.key\+'\" type=\"text\" inputmode=\"decimal\" placeholder=\"0,00\" required/);
  assert.match(settings,/name=\"date_'\+t\.key\+'\" type=\"date\"/);
  assert.match(settings,/status:'previsto'/);
});

test('el gasto esencial mensual muestra primero su estimación calculada', () => {
  assert.match(settings, /FinanzasStageDEngine\.monthlyEstimate/);
  assert.match(settings, /Gasto esencial mensual calculado a partir de recurrentes esenciales activos/);
});

test('el paso de deudas registra el saldo pendiente actual sin inventar pagos', () => {
  assert.match(settings, /Saldo pendiente declarado durante el asistente; sin pagos históricos/);
  assert.match(settings, /FinanzasStageDDebtEngine\.saveDebt/);
  assert.match(settings, /importe_original_minor:amount/);
});

test('el paso de reservas muestra tres fondos predefinidos y solo permite crear objetivos',()=>{
  assert.match(settings,/initial_reserve_/);
  assert.match(settings,/Fondo de emergencia/);
  assert.match(settings,/Ahorro a largo plazo/);
  assert.match(settings,/Ahorro libre/);
  assert.match(settings,/tipo:'objetivo'/);
  assert.doesNotMatch(settings,/name=\"reserve_type\"/);
  assert.doesNotMatch(settings,/gWizardAddReserve/);
  assert.match(settings,/Saldo inicial declarado durante el asistente/);
});

test('la bienvenida distingue instalación nueva, migración y restablecimiento', () => {
  assert.match(settings, /Bienvenida: migración conservada/);
  assert.match(settings, /Comienzas desde cero/);
  assert.match(settings, /gWizardImportBackup/);
  assert.match(settings, /root\.goto\?\.\('ajustes'\)/);
});

test('el asistente permite registrar varias deudas y declarar importes iniciales para cada fondo predefinido',()=>{
  assert.match(settings,/id="gWizardAddDebt"/);
  assert.match(settings,/Guardar deuda y añadir otra/);
  assert.match(settings,/initial_reserve_/);
  assert.match(settings,/Crear un objetivo/);
});

test('las plantillas que ya se añadieron no vuelven a ofrecerse', () => {
  assert.match(settings, /ACCOUNT_TEMPLATES\.filter\(t=>!\(data\.cuentas\|\|\[\]\)\.some\(a=>a\.estado!=='archivada'&&a\.origen_plantilla_asistente===t\.key\)\)/);
  assert.match(settings, /origen_plantilla_asistente:dlg\.dataset\.templateKey\|\|null/);
  assert.match(settings, /dlg\.dataset\.templateKey=template\?\.key\|\|''/);
});

test('el módulo del asistente mantiene sintaxis JavaScript válida', () => {
  assert.doesNotThrow(() => new vm.Script(settings));
});

test('la versión visible coincide con la versión del paquete y la caché se invalida', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.ok(index.includes('v' + pkg.version));
  assert.match(sw, /finanzas-pwa-v93/);
});

test('alpha102 sincroniza nombre, caché y versionCode Android', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'android-apk.yml'), 'utf8');
  assert.equal(pkg.version, '0.2.0-alpha.102');
  assert.match(sw, /finanzas-pwa-v93/);
  assert.match(workflow, /previous_version_code = 109/);
  assert.match(workflow, /version_code = 110/);
});

test('la barra de progreso alcanza el 100 % en el octavo paso', () => {
  assert.match(settings,/const visibleSteps=migratedWizard\?\[1,2,3,4,5,6,7,8\]:\[1,3,4,5,6,7,8\]/);
  assert.match(settings,/Math\.round\(displayStep\/\(totalSteps\+1\)\*100\)/);
  assert.match(settings,/if\(step===9\)/);
});

test('el saldo inicial vacío no se interpreta silenciosamente como cero', () => {
  assert.ok(settings.includes("const rawAmount=f.elements['opening_'+account.id]?.value"));
  assert.ok(settings.includes("if(rawAmount==null||String(rawAmount).trim()==='')"));
  assert.match(settings, /escribe 0 si no tienes dinero en esa cuenta/);
});

test('la versión de los metadatos coincide con el paquete instalado', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const layer = fs.readFileSync(path.join(__dirname, '..', 'data-layer.js'), 'utf8');
  assert.ok(layer.includes("const APP_VERSION = '" + pkg.version + "';"));
});


test('el paso de reservas solo crea objetivos y mantiene los tres fondos predefinidos',()=>{
  assert.match(settings,/tipo:'objetivo'/);
  assert.match(settings,/initial_reserve_/);
  assert.doesNotMatch(settings,/name="reserve_type"/);
  assert.doesNotMatch(settings,/gWizardAddReserve/);
});

test('crear una cuenta desde el asistente usa un identificador compatible y guarda el estado',()=>{
  assert.match(settings,/const uuid=\(\)=>root\.crypto\?\.randomUUID\?\.\(\)\|\|/);
  assert.match(settings,/id:uuid\(\),nombre:name,moneda:currency,tipo:type,operativa:operational/);
  assert.match(settings,/gWizardAccountForm'\)\.addEventListener\('submit'/);
  assert.match(settings,/save\(\{\.\.\.data,cuentas:\[\.\.\.data\.cuentas,account\]\}\)/);
});

test('las altas del asistente usan el generador UUID compatible con WebView',()=>{
  assert.match(settings,/const uuid=\(\)=>root\.crypto\?\.randomUUID\?\.\(\)\|\|/);
  assert.doesNotMatch(settings,/crypto\.randomUUID\(\)/);
  assert.match(settings,/historial_estado:\[\{id:uuid\(\),tipo:'creado'/);
  assert.match(settings,/id:uuid\(\),tipo:'aportacion'/);
});

test('el asistente guarda borradores locales separados por paso y restaura solo el paso correspondiente',()=>{
  assert.match(settings,/const WIZARD_DRAFT_PREFIX='finanzas\.wizard\.draft\.v1\.step\.'/);
  assert.match(settings,/function saveWizardDraft\(form,stepNo\)/);
  assert.match(settings,/function restoreWizardDraft\(form,stepNo\)/);
  assert.match(settings,/draft\.version!==1\|\|draft\.step!==stepNo/);
  assert.match(settings,/restoreWizardDraft\(wizardForm,step\)/);
  assert.match(settings,/wizardForm\.addEventListener\?\.\('input',persistDraft\)/);
  assert.match(settings,/wizardForm\.addEventListener\?\.\('change',persistDraft\)/);
});

test('los borradores excluyen campos sensibles y se limpian tras guardar o añadir registros',()=>{
  assert.match(settings,/\['password','file','submit','button','reset'\]\.includes\(type\)/);
  assert.match(settings,/clearWizardDraft\(step\)/);
  assert.match(settings,/function clearWizardDraft\(stepNo\)/);
  assert.match(settings,/clearWizardDraft\(step\);renderWizard\(\);toast\('Deuda añadida/);
  assert.match(settings,/clearWizardDraft\(step\)/);
  assert.doesNotMatch(settings,/toast\('Reserva añadida/);
});


test('los borradores del asistente guardan y restauran campos ordinarios y selecciones',()=>{
  const start=settings.indexOf("const WIZARD_DRAFT_PREFIX=");
  const end=settings.indexOf("function validateSettings(",start);
  assert.ok(start>=0&&end>start,'No se encontraron los helpers de borradores');
  const helperSource=settings.slice(start,end)+';globalThis.draftApi={saveWizardDraft,restoreWizardDraft,clearWizardDraft};';
  const values=new Map();
  const storage={setItem:(key,value)=>values.set(key,String(value)),getItem:key=>values.has(key)?values.get(key):null,removeItem:key=>values.delete(key)};
  const context={root:{localStorage:storage}};
  vm.runInNewContext(helperSource,context);
  const controls=[
    {name:'amount',type:'number',value:'125.50'},
    {name:'currency',type:'radio',value:'CUP',checked:false},
    {name:'currency',type:'radio',value:'EUR',checked:true},
    {name:'enabled',type:'checkbox',value:'yes',checked:true},
    {name:'secret',type:'password',value:'not-save'},
    {name:'ignored',type:'text',value:'disabled',disabled:true}
  ];
  context.draftApi.saveWizardDraft({elements:controls},4);
  const restored=[
    {name:'amount',type:'number',value:''},
    {name:'currency',type:'radio',value:'CUP',checked:true},
    {name:'currency',type:'radio',value:'EUR',checked:false},
    {name:'enabled',type:'checkbox',value:'yes',checked:false},
    {name:'secret',type:'password',value:'keep-empty'},
    {name:'ignored',type:'text',value:'keep-disabled',disabled:true}
  ];
  assert.equal(context.draftApi.restoreWizardDraft({elements:restored},4),true);
  assert.equal(restored[0].value,'125.50');
  assert.equal(restored[1].checked,false);
  assert.equal(restored[2].checked,true);
  assert.equal(restored[3].checked,true);
  assert.equal(restored[4].value,'keep-empty');
  assert.equal(restored[5].value,'keep-disabled');
});

test('un borrador no se restaura en otro paso y se elimina al confirmar',()=>{
  const start=settings.indexOf("const WIZARD_DRAFT_PREFIX=");
  const end=settings.indexOf("function validateSettings(",start);
  const source=settings.slice(start,end)+';globalThis.draftApi={saveWizardDraft,restoreWizardDraft,clearWizardDraft};';
  const values=new Map(),storage={setItem:(k,v)=>values.set(k,String(v)),getItem:k=>values.get(k)||null,removeItem:k=>values.delete(k)};
  const context={root:{localStorage:storage}};
  vm.runInNewContext(source,context);
  const form={elements:[{name:'name',type:'text',value:'Prueba'}]};
  context.draftApi.saveWizardDraft(form,7);
  assert.equal(context.draftApi.restoreWizardDraft({elements:[{name:'name',type:'text',value:''}]},6),false);
  assert.equal(context.draftApi.restoreWizardDraft({elements:[{name:'name',type:'text',value:''}]},7),true);
  context.draftApi.clearWizardDraft(7);
  assert.equal(context.draftApi.restoreWizardDraft({elements:[{name:'name',type:'text',value:''}]},7),false);
});

test('la bienvenida contextual y la importación previa solo aparecen al entrar en el paso 1',()=>{
  assert.match(settings,/const welcome=step===1\?\(migrated\?/);
  assert.match(settings,/id="gWizardImportBackup"/);
  assert.match(settings,/\$\('gWizardImportBackup'\)\?\.addEventListener/);
  assert.match(settings,/PASO '\+displayStep\+' DE '\+totalSteps/);
});

test('en instalación nueva los saldos reales se introducen junto a las cuentas y no como un paso de conciliación',()=>{
  assert.match(settings,/const accounts=data\.cuentas\.filter\(a=>a\.estado==='activa'\),fresh=isFreshInstallation\(\)/);
  assert.match(settings,/Saldo real de hoy \('/);
  assert.match(settings,/name="opening_'\+esc\(a\.id\)/);
  assert.match(settings,/if\(fresh\)nextStep=3/);
  assert.match(settings,/fecha_inicio_real:data\.metadatos\?\.fecha_inicio_real\|\|today\(\)/);
  assert.match(settings,/step=nextStep/);
});
test('el paso de conciliación queda reservado para instalaciones migradas',()=>{
  assert.match(settings,/const migratedWizard=Boolean\(data\.metadatos\?\.migrado_desde\|\|data\.metadatos\?\.asistente_primer_uso\?\.conciliacion_requerida/);
  assert.match(settings,/else if\(step===2&&isFreshInstallation\(\)\)/);
  assert.match(settings,/Conciliar cuentas migradas/);
});

test('el paso de conciliación muestra cada cuenta migrada y reutiliza el flujo único de Cuentas',()=>{
  assert.match(settings,/data-wizard-reconcile=/);
  assert.match(settings,/Saldo registrado/);
  assert.match(settings,/root\.openStageBReconciliation\(button\.dataset\.wizardReconcile\)/);
  assert.match(accounts,/window\.openStageBReconciliation=function\(accountId\)\{openReconciliationDialog\(accountId\)\}/);
});

test('los pasos opcionales muestran Omitir y el asistente termina con un resumen explícito',()=>{
  assert.match(settings,/const canSkip=\(step===2&&!isFreshInstallation\(\)\)\|\|\[5,6,7,8\]\.includes\(step\)/);
  assert.match(settings,/id="gWizardSkip">Omitir/);
  assert.match(settings,/Tu punto de partida está listo/);
  assert.match(settings,/Ver mi presupuesto de hoy/);
  assert.match(settings,/resumen_pendiente:true/);
  assert.match(settings,/progress\?\.resumen_pendiente\?9/);
});
