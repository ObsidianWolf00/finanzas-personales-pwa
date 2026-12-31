const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const home = fs.readFileSync(path.join(root, 'stage-e-ui.js'), 'utf8');
const recurring = fs.readFileSync(path.join(root, 'stage-d-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('Recurrentes tiene un único contenedor dentro de Plan y no conserva la vista antigua', () => {
  assert.equal((index.match(/id="stageDRecurringApp"/g) || []).length, 1);
  assert.doesNotMatch(index, /id="view-recurrentes"/);
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /if\(view==='recurrentes'\)\{view='plan';window\.showPlanTab\?\.\('recurrentes'\)\}/);
});

test('el botón flotante Registrar aparece solo en las vistas que admiten movimientos', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /\$\('quickAdd'\)\.classList\.toggle\('hidden',view!=='movimientos'\)/);
  assert.match(app, /fab-hidden/);
  assert.match(app, /delta>8\)fab\.classList\.add\('fab-hidden'\)/);
  assert.match(app, /\$\('quickAdd'\)\.onclick=\(\)=>\{if\(window\.openRegisterSheet\)window\.openRegisterSheet\(\);else openMovement\(\);\}/);
  assert.match(index, /id="quickAdd" class="fab hidden" aria-label="Añadir movimiento"/);
});

test('Inicio presenta el resumen CUP y separa las divisas', () => {
  assert.match(home, /Tu dinero en CUP/);
  assert.match(home, /Operativo/);
  assert.match(home, /Reservado/);
  assert.match(home, /por_cuenta_y_moneda\?\.EUR/);
  assert.match(home, /por_cuenta_y_moneda\?\.USD/);
});

test('Inicio conserva el presupuesto, compromisos, cobro y alertas', () => {
  assert.match(home, /PUEDES GASTAR HOY/);
  assert.match(home, /Próximos 7 días/);
  assert.match(home, /Comprometido hasta el cobro/);
  assert.match(home, /Fecha máxima de cobro/);
  assert.match(home, /Alertas/);
});

test('Inicio no conserva los bloques antiguos de movimientos y patrimonio', () => {
  const start = index.indexOf('<section id="view-inicio"');
  const end = index.indexOf('</section>', start);
  const markup = index.slice(start, end);
  assert.doesNotMatch(markup, /Últimos movimientos|hero-card|Patrimonio neto|Por cobrar · CUP/);
  assert.match(markup, /legacy-home-data hidden/);
});

test('las alertas de reservas descubiertas se muestran como estado contextual', () => {
  assert.match(home, /reservas_descubiertas/);
  assert.match(home, /root\.alertActionLabel\?\./);
  assert.match(home, /data-e-goto-reserves/);
});


test('los accesos rápidos de Inicio usan el formulario financiero v2 y Ver cuentas abre Cuentas', () => {
  assert.match(home, /root\.openMovementV2\?\.\(null,\{tipo:'gasto'/);
  assert.match(home, /root\.openMovementV2\?\.\(null,\{tipo:'ingreso'/);
  assert.match(home, /root\.showMoneyTab\?\.\('cuentas'\)/);
});

test('Inicio muestra un bloque Cobro independiente con ventana y calendario laboral', () => {
  assert.match(home, /function payHomeMarkup\(\)/);
  assert.match(home, /Próximo ingreso principal/);
  assert.match(home, /Esperado entre/);
  assert.match(home, /Calendario laboral asociado/);
  assert.match(home, /isWorkingDay\(cfg,date\)/);
  assert.match(home, /data-e-goto-pay/);
});

test('la hoja Registrar centraliza acciones y mantiene las opciones avanzadas separadas', () => {
  const stageB = fs.readFileSync(path.join(root, 'stage-b-ui.js'), 'utf8');
  assert.match(stageB, /function openRegisterSheet\(\)/);
  for (const type of ['gasto','ingreso','transferencia','aportacion','retirada','adelanto','cambio_divisa','pago_deuda','recuperacion_adelanto','ajuste_conciliacion']) {
    assert.match(stageB, new RegExp("\\['"+type+"'"));
  }
  assert.match(stageB, /\$\('quickAdd'\)\.onclick=openRegisterSheet/);
  assert.match(stageB, /\$\('v2NewMovement'\)\?\.addEventListener\('click',openRegisterSheet\)/);
});
test('la campana refleja críticas y advertencias y abre el centro de alertas', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const alerts = fs.readFileSync(path.join(root, 'stage-g-ui.js'), 'utf8');
  assert.match(index, /id="alertBell"/);
  assert.match(app, /\$\('alertBell'\)\.onclick=\(\)=>goto\('alertas'\)/);
  assert.match(alerts, /const badgeCount=alerts\.filter\(a=>a\.nivel==='critica'\|\|a\.nivel==='advertencia'\)\.length/ );
  assert.match(alerts, /updateAlertBadge\?\.\(badgeCount\)/);
});
test('el registro de cobro muestra el resumen de transición de períodos', () => {
  const stageC = fs.readFileSync(path.join(root, 'stage-c-ui.js'), 'utf8');
  assert.match(stageC, /function showPeriodTransition\(result\)/);
  assert.match(stageC, /Tu nuevo período ha comenzado/);
  assert.match(stageC, /Resumen del nuevo período/);
  assert.match(stageC, /Ingreso registrado/);
  assert.match(stageC, /Sobrante del período anterior/);
  assert.match(stageC, /Comprometido del nuevo período/);
  assert.match(stageC, /Dinero flexible del nuevo período/);
  assert.match(stageC, /data-period-plan/);
});
test('la navegación conserva el historial y permite volver con Atrás', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /history\.pushState\(\{appView:view\}/);
  assert.match(app, /addEventListener\('popstate'/);
});

test('el botón Atrás de Android cierra primero diálogos, retrocede entre vistas y sale solo desde Inicio', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const bridge = fs.readFileSync(path.join(root, 'capacitor-bridge.js'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(app.includes('function handleAndroidBackButton()'));
  assert.ok(app.includes("document.querySelector('dialog[open]')"));
  assert.ok(app.includes("if(currentView!=='inicio')"));
  assert.ok(app.includes('history.back()'));
  assert.ok(app.includes('window.FinanzasNativeApp?.exitApp?.()'));
  assert.ok(bridge.includes("import { App } from '@capacitor/app'"));
  assert.ok(bridge.includes("App.addListener('backButton'"));
  assert.ok(bridge.includes('App.exitApp()'));
  assert.equal(pkg.dependencies['@capacitor/app'], '^7.0.1');
});

test('Inicio separa saldo operativo, reservado y total para EUR y USD',()=>{
  assert.match(home,/eurOperational=balances\.dinero_operativo_por_moneda\?\.EUR/);
  assert.match(home,/usdOperational=balances\.dinero_operativo_por_moneda\?\.USD/);
  assert.match(home,/eurReserved=balances\.reservado_por_moneda\?\.EUR/);
  assert.match(home,/usdReserved=balances\.reservado_por_moneda\?\.USD/);
  assert.match(home,/EUR · Operativo/);
  assert.match(home,/USD · Operativo/);
  assert.match(home,/money\(eurReserved,'EUR'\)/);
  assert.match(home,/money\(usdReserved,'USD'\)/);
});

test('los accesos rápidos eligen una cuenta operativa activa y no una cuenta fija',()=>{
  assert.match(home,/const defaultOperationalAccount=\(currency='CUP'\)=>data\?\.cuentas\?\.find\(a=>a\.estado==='activa'&&a\.operativa&&a\.moneda===currency\)\?\.id\|\|null/);
  assert.match(home,/cuenta_id:defaultOperationalAccount\('CUP'\)/);
  assert.doesNotMatch(home,/cuenta_id:'account-cash'/);
});


test('las alertas de Inicio ofrecen resolver cada aviso y abrir el centro completo',()=>{
  const alerts = fs.readFileSync(path.join(root, 'stage-g-ui.js'), 'utf8');
  assert.match(home, /data-e-alert-index/);
  assert.match(home, /data-e-all-alerts/);
  assert.match(home, /root\.alertActionLabel\?\./);
  assert.match(home, /data-e-goto-reserves/);
  assert.match(home, /root\.openAlertDestination\?\./);
  assert.match(home, /Ver todas/);
  assert.match(alerts, /root\.openAlertDestination=destination/);
});


test('Más respeta el orden de secciones definido en diseño v1.1',()=>{
  const menu=index.match(/<div class="more-grid">([\s\S]*?)<\/div>/)?.[1]||'';
  const positions=['alertas','informes','calendario','categorias','ajustes','configuracion','acerca'].map(x=>menu.indexOf('data-goto="'+x+'"'));
  assert.ok(positions.every(x=>x>=0));
  assert.deepEqual(positions,[...positions].sort((a,b)=>a-b));
});

test('Inicio ofrece el acceso Registrar cobro durante el modo normal y prudente',()=>{
 assert.ok((home.match(/data-e-goto-pay/g)||[]).length>=2);
 assert.equal((home.match(/'Registrar cobro'/g)||[]).length,1);
 assert.doesNotMatch(home,/'Calendario'|'Ver cobro y calendario'/);
});

test('la pantalla de déficit permite pausar o editar directamente cada recurrente recortable',()=>{
 assert.match(home,/data-e-cut-pause/);
 assert.match(home,/data-e-cut-edit/);
 assert.match(home,/manageStageDRecurringFromPlan\?\.\(b\.dataset\.eCutId,'pause'\)/);
 assert.match(home,/manageStageDRecurringFromPlan\?\.\(b\.dataset\.eCutId,'edit'\)/);
 assert.match(recurring,/data=E\(\)\.setState\(data,id,'pausado'\)/);
 assert.match(recurring,/open\(recurring\)/);
});

test('la simulación de retraso se presenta en una hoja inferior y compara el plan actual con el retrasado',()=>{
 assert.match(home,/id="eDelaySheet" class="dialog e-delay-sheet"/);
 assert.match(home,/id="eOpenDelay"/);
 assert.match(home,/id="eDelayClose"/);
 assert.match(home,/Plan actual/);
 assert.match(home,/Con retraso/);
 assert.match(home,/Diferencia/);
 assert.match(home,/rows\.map\(row=>/);
 assert.match(home,/E\(\)\.simulateDelay\(data,today\(\),Number\(\$\('eDelayDays'\)\.value\)\)/);
});

test('Registrar cobro abre el formulario de ingreso principal cuando ya existe un período',()=>{
 assert.match(home,/root\.openMovementV2\?\.\(null,\{tipo:'ingreso',moneda:'CUP'/);
 assert.match(home,/es_cobro_principal:true/);
 assert.match(home,/if\(!period\)\{root\.goto\?\.\('calendario'\);return;\}/);
});

test('Inicio identifica el retraso del cobro con días transcurridos y banner de aviso',()=>{
 assert.match(home,/Cobro retrasado: día/);
 assert.match(home,/e-banner warning/);
 assert.match(home,/daysBetweenInclusive\(max,today\(\)\)/);
 assert.match(home,/presupuesto se calcula a 7 días/);
});

test('el aviso de modo prudente enlaza las partidas excluidas cuando existen',()=>{
 assert.match(home,/const excludedCount=\(plan\.recurrentes\?\.excluded\?\.length\|\|0\)\+\(plan\.deudas\?\.excluded\?\.length\|\|0\)/);
 assert.ok(home.includes("excludedCount?'<button class=\"text-button\" data-e-goto-plan>Ver qué se dejó fuera</button>'"));
 assert.match(home,/el\.querySelectorAll\('\[data-e-goto-plan\]'\)/);
});

test('el presupuesto explica cuándo vuelven a contarse las partidas excluidas y marca las discrecionales recortables',()=>{
 assert.match(home,/No se reserva mientras el cobro esté retrasado; volverá a contarse cuando registres el cobro/);
 assert.match(home,/x\.tipo==='Recurrente'&&x\.naturaleza==='discrecional'\?' · Se puede recortar'/);
});

test('la explicación del presupuesto muestra los supuestos de fecha, modo y partidas excluidas',()=>{
 assert.match(home,/Qué se asumió/);
 assert.match(home,/Fecha máxima de cobro:/);
 assert.match(home,/Partidas excluidas:/);
 assert.match(home,/excluded\.map\(x=>esc\(x\.nombre\|\|x\.acreedor\)\)/);
});

test('el presupuesto permite abrir el detalle de cada compromiso y explicar cada tramo de la barra',()=>{
 const debtUi=fs.readFileSync(path.join(root,'stage-d-debt-ui.js'),'utf8');
 const styles=fs.readFileSync(path.join(root,'styles.css'),'utf8');
 assert.match(home,/data-e-open-recurring=/);
 assert.match(home,/data-e-open-debt=/);
 assert.match(home,/e-nature-chip/);
 assert.match(home,/e-overdue-chip/);
 assert.match(home,/manageStageDRecurringFromPlan\?\.\(b\.dataset\.eOpenRecurring,'edit'\)/);
 assert.match(home,/showStageDDebtFromPlan\?\.\(b\.dataset\.eOpenDebt\)/);
 assert.match(debtUi,/window\.showStageDDebtFromPlan=\(id,planId=null,suggestedAmount=null\)=>/);
 assert.match(home,/data-e-segment="committed"/);
 assert.match(home,/data-e-segment="margin"/);
 assert.match(home,/data-e-segment="flexible"/);
 assert.match(home,/segmentDetails=\{committed:/);
 assert.match(home,/Sin obligaciones previstas en EUR o USD dentro de este horizonte/);
 assert.match(styles,/\.e-commit-action:focus-visible/);
});


test('Inicio coloca Puedes gastar hoy antes del resumen Tu dinero en CUP y evita CUP duplicado',()=>{
 const budget=home.indexOf('PUEDES GASTAR HOY');
 const money=home.indexOf('moneySummary+',budget);
 assert.ok(budget>=0&&money>budget);
 assert.match(home,/Límite diario orientativo · '\+whole\(plan\.limite_diario_minor\)/);
 assert.doesNotMatch(home,/whole\(plan\.limite_diario_minor\)\+' CUP'/);
});

test('La tarjeta Cobro tiene una sola acción y fechas legibles con separación vertical',()=>{
 assert.equal((home.match(/'Registrar cobro'/g)||[]).length,1);
 assert.match(home,/displayDate\(min\)/);
 assert.match(home,/e-pay-window/);
 assert.match(fs.readFileSync(path.join(root,'styles.css'),'utf8'),/\.e-pay-window\{display:flex;flex-direction:column;gap:7px/);
});

test('El asistente permite fecha límite y cuota opcionales para cada deuda',()=>{
 const wizard=fs.readFileSync(path.join(root,'stage-g-settings-ui.js'),'utf8');
 assert.match(wizard,/name=\"debt_due_date\"/);
 assert.match(wizard,/name=\"debt_installment_amount\"/);
 assert.match(wizard,/name=\"debt_installment_frequency\"/);
 assert.match(wizard,/name=\"debt_installment_date\"/);
 assert.match(wizard,/Sin fecha límite ni cuota programada/);
 assert.match(wizard,/wizardDebtFromForm\(f\)/);
});

test('La aplicación ofrece formato de fecha legible y lo usa en Inicio, Plan, Recurrentes, Informes y Calendario',()=>{
 const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
 const stageC=fs.readFileSync(path.join(root,'stage-c-ui.js'),'utf8');
 const stageD=fs.readFileSync(path.join(root,'stage-d-ui.js'),'utf8');
 const stageF=fs.readFileSync(path.join(root,'stage-f-ui.js'),'utf8');
 const stageG=fs.readFileSync(path.join(root,'stage-g-settings-ui.js'),'utf8');
 assert.match(app,/window\.formatDisplayDate=formatDisplayDate/);
 assert.match(home,/displayDate\(x\.fecha\)/);
 assert.match(stageC,/displayDate\(period\.inicio\)/);
 assert.match(stageD,/displayDate\(r\.proxima_fecha\)/);
 assert.match(stageF,/displayDate\(period\.inicio\)/);
 assert.match(stageG,/displayMonth\(current\.mes_cobro\)/);
});


test('Plan agrupa las ocurrencias de un mismo recurrente y permite desplegarlas',()=>{
 assert.match(home,/const grouped=new Map\(\),displayGroups=\[\]/);
 assert.match(home,/e-commit-group/);
 assert.match(home,/group\.items\.length/);
 assert.match(fs.readFileSync(path.join(root,'styles.css'),'utf8'),/\.e-commit-group>summary/);
});

test('La explicación diaria expresa el resultado por día y elimina las letras F y D',()=>{
 assert.match(home,/por día \('/);
 assert.match(home,/plan\.dinero_flexible_minor\+plan\.gastos_hoy_minor/);
 assert.doesNotMatch(home,/F = D − compromisos/);
});

test('el botón flotante inicia oculto para que Inicio no lo muestre antes de navegar',()=>{
 const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
 assert.match(index,/id="quickAdd" class="fab hidden"/);
 assert.match(app,/\$\('quickAdd'\)\.classList\.toggle\('hidden',view!=='movimientos'\)/);
});

test('M22: Inicio no duplica avisos cuando falta el período y conserva una sola tarjeta Período y calendario',()=>{
 const settings=fs.readFileSync(path.join(root,'stage-g-settings-ui.js'),'utf8');
 assert.match(home,/if\(!plan\.configurado\)\{\s*el\.innerHTML=moneySummary\+reserveBanner;/);
 assert.doesNotMatch(home,/el\.innerHTML=moneySummary\+reserveBanner\+payHomeMarkup/);
 assert.match(index,/<strong>Período y calendario<\/strong>/);
 assert.doesNotMatch(index,/Completa tu configuración|Continuar configuración/);
 assert.match(settings,/!progress\.salida_pendiente/);
 assert.match(settings,/button\.textContent='Período y calendario'/);
 assert.match(settings,/save\(\{\.\.\.data,metadatos:meta\}\);\s*updateAssistantReminder\(\);/);
});
