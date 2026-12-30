const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
const movement=fs.readFileSync('stage-b-ui.js','utf8');
const recurring=fs.readFileSync('stage-d-ui.js','utf8');
const categories=fs.readFileSync('stage-g-category-ui.js','utf8');
const alerts=fs.readFileSync('stage-g-ui.js','utf8');
const settings=fs.readFileSync('stage-g-settings-ui.js','utf8');
const css=fs.readFileSync('styles.css','utf8');

test('el detalle de movimientos construye metadatos condicionales sin guiones para campos ausentes',()=>{
 assert.match(movement,/const rows=\[\['Tipo'/);
 assert.match(movement,/if\(m\.cuenta_id\)rows\.push/);
 assert.match(movement,/if\(m\.categoria_id\)rows\.push/);
 assert.match(movement,/if\(m\.persona\)rows\.push/);
 assert.match(movement,/if\(m\.deuda_id\)rows\.push/);
 assert.doesNotMatch(movement,/\['Cuenta',m\.cuenta_id\?accountName/);
 assert.match(css,/#v2MovementDetail\{background:#1b2738/);
});

test('las pantallas no repiten sus títulos porque el topbar es el encabezado único',()=>{
 assert.match(html,/id="appScreenTitle"/);
 for(const view of ['movimientos','cuentas','plan','mas','configuracion','asistente','categorias','alertas','acerca','calendario','informes','ajustes']){
  const start=html.indexOf('<section id="view-'+view+'"');
  const end=html.indexOf('</section>',start);
  const first=html.slice(start,end).split('\n').slice(1,3).join('\n');
  assert.doesNotMatch(first,/<h2>/,view+' conserva un título duplicado');
 }
 assert.match(settings,/PASO '\+displayStep/);
 assert.match(html,/view-configuracion[\s\S]*?data-goto="mas">Volver a Más/);
 assert.match(html,/view-calendario[\s\S]*?data-goto="mas">Volver a Más/);
});

test('Movimientos tiene un único acceso para añadir y no duplica el borde de totales',()=>{
 assert.doesNotMatch(html,/id="v2NewMovement"/);
 assert.match(html,/id="quickAdd" class="fab hidden"/);
 assert.doesNotMatch(movement,/data-empty-register/);
 assert.match(css,/\.movement-period-totals\{border:0/);
});

test('las categorías sin historial no muestran una sugerencia vacía',()=>{
 assert.match(categories,/return winner\?\('Más habitual: '\+natureLabels/);
 assert.match(categories,/const nature=suggestedNature\(c\.id\)/);
 assert.doesNotMatch(categories,/Sin historial de naturaleza/);
});

test('el botón destructivo utiliza un rojo oscuro moderado',()=>{
 assert.match(css,/\.button-danger\{background:#71323a;color:#fff/);
});

test('Acerca de limita el registro de cambios a las cinco versiones más recientes',()=>{
 const start=html.indexOf('<ul class="about-changelog">');
 const end=html.indexOf('</ul>',start);
 assert.equal((html.slice(start,end).match(/<li>/g)||[]).length,5);
 for(const v of ['alpha.102','alpha.101','alpha.100','alpha.99','alpha.98'])assert.ok(html.slice(start,end).includes(v));
});

test('cada tarjeta de recurrente ofrece Registrar pago para la ocurrencia pendiente correcta',()=>{
 assert.match(recurring,/function cardPaymentOccurrence\(r\)/);
 assert.match(recurring,/calculateOccurrences\(data,date,horizon\)/);
 assert.match(recurring,/data-card-pay/);
 assert.match(recurring,/openPayment\(r\.id,b\.dataset\.date\)/);
 assert.match(recurring,/function actionForm\(accounts,candidates\)/);
});

test('las alertas muestran títulos específicos en vez de usar solo el nivel',()=>{
 assert.match(alerts,/function alertTitle\(alert\)/);
 assert.match(alerts,/periodo_no_configurado:'Configura tu período financiero'/);
 assert.match(alerts,/reservas_descubiertas:'Reservas sin cobertura suficiente'/);
 assert.match(alerts,/escapeHtml\(alertTitle\(a\)\)/);
 assert.match(alerts,/alert-level-label/);
 assert.match(css,/\.note-card \.v2-actions \.button\{min-height:40px;padding:10px 14px\}/);
});

test('al finalizar el asistente se refresca inmediatamente la tarjeta pendiente',()=>{
 assert.match(settings,/save\(data\);updateAssistantReminder\(\);root\.goto/);
});


test('el formulario de deudas alinea campos y el paso de reservas no ofrece tipos duplicados',()=>{
 assert.match(settings,/form-grid wizard-debt-grid/);
 assert.match(settings,/name="initial_reserve_/);
 assert.match(settings,/Crear un objetivo/);
 assert.doesNotMatch(settings,/class="wizard-reserve-type"/);
 assert.match(css,/\.wizard-debt-grid>label\{display:grid;grid-template-rows:minmax\(2\.6em,auto\) auto/);
});


test('Recurrentes define el formato de fecha usado durante el renderizado',()=>{
 assert.match(recurring,/const displayDate=value=>window\.formatDisplayDate/);
 assert.ok((recurring.match(/displayDate\(/g)||[]).length>=5);
});

test('las superficies claras de Inicio y Movimientos tienen variantes para ambos modos oscuros',()=>{
 for(const selector of ['.e-pay-window','.e-alert','.movement-total-currency','.movement-effect','.e-simulation']) {
  assert.ok(css.includes(':root[data-theme="oscuro"] '+selector),selector+' sin tema oscuro explícito');
  assert.ok(css.includes(':root:not([data-theme="claro"]):not([data-theme="oscuro"]) '+selector),selector+' sin tema oscuro automático');
 }
 assert.match(css,/:root:not\(\[data-theme="claro"\]\):not\(\[data-theme="oscuro"\]\) \.e-budget \{background:#203b30;color:#d9f3e3\}/);
});


test('alpha.100 mantiene legibles todas las ocurrencias y elimina el marco redundante del listado de cuentas',()=>{
 assert.match(css,/\.e-commit-group-items \.e-commit-action:hover[\s\S]*?background:#2b3b52;color:#f0f5fc/);
 assert.match(css,/:root\[data-theme="oscuro"\] \.e-commit-action:hover/);
 assert.match(css,/:root:not\(\[data-theme="claro"\]\):not\(\[data-theme="oscuro"\]\) \.e-commit-action:hover/);
 assert.match(css,/\.account-currency-group \.list-card\{display:flex;flex-direction:column;gap:8px;overflow:visible;border:0;background:transparent\}/);
 assert.match(css,/#v2AccountList\.list-card\{border:0;background:transparent;overflow:visible\}/);
 assert.match(css,/\.account-currency-group \.movement\{border:1px solid var\(--line\);border-radius:12px/);
});

test('el selector Período de Informes usa superficies oscuras explícitas y automáticas',()=>{
 assert.match(css,/:root\[data-theme="oscuro"\] \.report-period-control\{background:#1b2738/);
 assert.match(css,/:root:not\(\[data-theme="claro"\]\):not\(\[data-theme="oscuro"\]\) \.report-period-control\{background:#1b2738/);
});
