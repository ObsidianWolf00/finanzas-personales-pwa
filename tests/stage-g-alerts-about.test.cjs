const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const alerts = fs.readFileSync(path.join(__dirname, '..', 'stage-g-ui.js'), 'utf8');
const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'android-apk.yml'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

test('cada alerta financiera dirige a la sección que permite resolverla', () => {
  assert.match(alerts, /case 'deuda_vencida':[\s\S]*case 'deuda_proxima':[\s\S]*root\.goto\?\.\('deudas'\)/);
  assert.match(alerts, /case 'recurrente_vencido':[\s\S]*root\.goto\?\.\('recurrentes'\)/);
  assert.match(alerts, /case 'reservas_descubiertas':[\s\S]*root\.showMoneyTab\?\.\('reservas'\)/);
  assert.match(alerts, /case 'obligacion_otra_moneda':[\s\S]*root\.goto\?\.\('plan'\)[\s\S]*root\.showPlanTab\?\.\('presupuesto'\)/);
  assert.match(alerts, /case 'periodo_no_configurado':[\s\S]*root\.goto\?\.\('calendario'\)/);
  assert.match(alerts, /case 'copia_desactualizada':[\s\S]*root\.goto\?\.\('ajustes'\)/);
  assert.match(alerts, /case 'gasto_esencial_sin_definir':[\s\S]*root\.goto\?\.\('configuracion'\)/);
  assert.match(alerts, /case 'capacidad_mensual_negativa':[\s\S]*root\.showPlanTab\?\.\('recurrentes'\)/);
  assert.match(alerts, /case 'plan_reparto_disponible':[\s\S]*root\.showPlanTab\?\.\('reparto'\)/);
  assert.match(alerts, /function actionLabel\(alert\)/);
  assert.match(index, /id="moreAlertBadge"/);
  assert.match(app, /moreBadge\.textContent=label/);
  assert.match(alerts, /reservas_descubiertas:'Retirar de una reserva'/);
  assert.match(alerts, /capacidad_mensual_negativa:'Revisar recurrentes'/);
});

test('Acerca de está disponible desde Más y explica privacidad y planificación', () => {
  assert.match(index, /data-goto="acerca"[^>]*>[\s\S]*?<strong>Acerca de<\/strong>/);
  assert.match(index, /id="view-acerca"/);
  assert.match(index, /Los datos financieros se guardan localmente en este dispositivo/);
  assert.match(index, /Un ingreso previsto no aumenta tus saldos/);
  assert.match(index, /no inventa ni aplica tasas de cambio automáticas/);
  assert.ok(index.includes('v0.2.0-alpha.102'));
  assert.match(index, /Esquema de datos/);
  assert.match(index, /Fecha de compilación/);
  assert.match(index, /Registro de cambios/);
  for(const version of ['alpha.102','alpha.101','alpha.100','alpha.99','alpha.98'])assert.ok(index.includes(version));
});

test('alpha102 incrementa versionCode Android respecto a alpha101', () => {
  assert.ok(workflow.includes('previous_version_code = 109'));
  assert.ok(workflow.includes('version_code = 110'));
  assert.match(alerts, /case 'capacidad_mensual_negativa':[\s\S]*root\.showPlanTab\?\.\('recurrentes'\)/);
  assert.match(alerts, /case 'plan_reparto_disponible':[\s\S]*root\.showPlanTab\?\.\('reparto'\)/);
  assert.match(alerts, /function actionLabel\(alert\)/);
  assert.match(alerts, /reservas_descubiertas:'Retirar de una reserva'/);
  assert.match(alerts, /capacidad_mensual_negativa:'Revisar recurrentes'/);
});
test('las alertas informativas se pueden descartar con gesto y botón',()=>{
 assert.match(alerts,/touchstart/);
 assert.match(alerts,/touchend/);
 assert.match(alerts,/startX-endX>75/);
 assert.match(alerts,/data-alert-dismiss-index/);
 assert.match(alerts,/dismissInformational/);
});
test('el descarte se conserva y se elimina cuando la alerta deja de existir',()=>{
 assert.match(alerts,/alertas_descartadas/);
 assert.match(alerts,/currentInfoKeys\.has\(key\)/);
 assert.match(alerts,/activeDismissed/);
});

test('la lista general agrupa las alertas por nivel',()=>{
 assert.match(alerts,/alert-group-heading/);
 assert.match(alerts,/filter==='todas'&&previousLevel!==a\.nivel/);
});

test('la alerta de modo prudente ofrece registrar cobro y abre el formulario de ingreso principal',()=>{
 assert.match(alerts,/modo_prudente:'Registrar cobro'/);
 assert.match(alerts,/case 'modo_prudente':\{[\s\S]*root\.openMovementV2\?\.\(null,\{tipo:'ingreso',moneda:'CUP'/);
 assert.match(alerts,/es_cobro_principal:true/);
 assert.match(alerts,/if\(!period\)\{root\.goto\?\.\('calendario'\);break;\}/);
});

test('la insignia de alertas solo cuenta críticas y advertencias',()=>{
 assert.match(alerts,/const badgeCount=alerts\.filter\(a=>a\.nivel==='critica'\|\|a\.nivel==='advertencia'\)\.length/);
 assert.match(alerts,/updateAlertBadge\?\.\(badgeCount\)/);
});

test('la clave de descarte informativo permanece estable mientras siga la misma alerta',()=>{
 const vm=require('node:vm');
 const match=alerts.match(/function alertKey\(alert\)\{[^}]+\}/);
 assert.ok(match);
 const key=vm.runInNewContext('('+match[0]+')');
 assert.equal(key({codigo:'fondo_bajo',mensaje:'Fondo al 20 %'}),key({codigo:'fondo_bajo',mensaje:'Fondo al 18 %'}));
 assert.notEqual(key({codigo:'fondo_bajo',id:'a'}),key({codigo:'fondo_bajo',id:'b'}));
});

test('la copia pendiente genera advertencia desde el primer uso y respeta el intervalo configurado',()=>{
 assert.match(alerts,/const backupDate=state\.metadatos\?\.ultima_exportacion/);
 assert.match(alerts,/if\(!backupDate\)\{[\s\S]*codigo:'copia_desactualizada',nivel:'advertencia'/);
 assert.match(alerts,/elapsed>=reminderDays\)alerts\.push\(\{codigo:'copia_desactualizada',nivel:'advertencia'/);
 assert.doesNotMatch(alerts,/ultima_exportacion\|\|state\.metadatos\?\.creado_en/);
});

test('el centro de alertas muestra el estado vacío general y distingue filtros sin resultados',()=>{
 assert.match(alerts,/const emptyMessage=filter==='todas'\?'Todo en orden\. No hay alertas\.'/);
 assert.match(alerts,/No hay alertas en esta categoría\./);
});
