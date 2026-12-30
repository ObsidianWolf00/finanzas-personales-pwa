const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'stage-b-ui.js'), 'utf8');
const styles = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

test('Movimientos ofrece ámbito temporal y rango de fechas', () => {
  assert.match(source, /data-movement-scope/);
  assert.match(source, /value="actual">Período actual/);
  assert.match(source, /value="mes">Mes natural/);
  assert.match(source, /value="rango">Rango de fechas/);
  assert.match(source, /data-movement-range-start/);
  assert.match(source, /data-movement-range-end/);
  assert.match(source, /window\.FinanzasStageCEngine\?\.currentPeriod\(data\)/);
});

test('los totales de movimientos se calculan por moneda y respetan filtros y ámbito', () => {
  assert.match(source, /Totales del ámbito filtrado/);
  assert.match(source, /totals\[c\]\.income/);
  assert.match(source, /totals\[c\]\.expense/);
  assert.match(source, /totals\[c\]\.debt/);
  assert.match(source, /m\.fecha>=scopeStart/);
  assert.match(source, /m\.fecha<=scopeEnd/);
  assert.match(source, /m\.estado!=='anulado'/);
});

test('la lista agrupa movimientos por día e informa el neto diario en CUP', () => {
  assert.match(source, /movement-day-heading/);
  assert.match(source, /Neto CUP:/);
  assert.match(source, /Object\.entries\(grouped\)/);
});

test('Movimientos virtualiza el historial sin paginación y limita las filas insertadas en el DOM',()=>{
 assert.match(source,/function movementVirtualRender\(\)/);
 assert.match(source,/movementVirtualItems\.slice\(first,end\)/);
 assert.match(source,/movementVirtualOffsets/);
 assert.match(source,/movementVirtualHeights/);
 assert.match(source,/offset\+=8/);
 assert.match(source,/window\.addEventListener\('scroll'/);
 assert.doesNotMatch(source,/movementPageSize|data-movement-page|movement-pagination/);
});

test('los filtros permiten varios tipos y mostrar anulados de forma explícita',()=>{
 assert.match(source,/type:\[\]/);
 assert.match(source,/data-movement-type/);
 assert.match(source,/type\.includes\(m\.tipo\)/);
 assert.match(source,/data-movement-show-cancelled/);
 assert.match(source,/movementFilters\.showCancelled\|\|/);
});

test('las filas muestran icono, descripción o categoría y chips de estado',()=>{
 assert.match(source,/movement-type-icon/);
 assert.match(source,/const title=m\.descripcion\|\|categoryName/);
 assert.match(source,/movement-chip/);
 assert.match(source,/movement-voided/);
});

test('el estado vacío de Movimientos remite al único botón flotante para registrar',()=>{
 assert.match(source,/Aún no hay movimientos\. Pulsa \+ para registrar tu primer gasto o ingreso/);
 assert.doesNotMatch(source,/data-empty-register/);
 assert.match(source,/openRegisterSheet/);
});

test('el neto diario excluye transferencias y movimientos anulados y compensa reversiones',()=>{
 assert.match(source,/function movementNetCUP\(m\)/);
 assert.match(source,/m\.tipo==='reversion'/);
 assert.match(source,/m\.estado!=='anulado'/);
 assert.match(source,/from\?\.moneda==='CUP'/);
});

test('si no existe período abierto, el ámbito actual explica que muestra todos los movimientos',()=>{
 assert.match(source,/No hay un período financiero abierto; se muestran todos los movimientos registrados hasta hoy/);
});

test('el rango personalizado propone inicialmente el mes actual hasta hoy',()=>{
 assert.match(source,/movementRangeStart=today\.slice\(0,7\)\+'-01'/);
 assert.match(source,/movementRangeEnd=today/);
});

test('el cálculo del neto diario respeta signos, monedas y tipos no operativos',()=>{
 const vm=require('node:vm');
 const match=source.match(/function movementNetCUP\(m\)\{[\s\S]*?\n  \}/);
 assert.ok(match,'Debe existir el helper de neto diario');
 const net=vm.runInNewContext('('+match[0]+')',{data:{cuentas:[{id:'cup',moneda:'CUP'},{id:'eur',moneda:'EUR'}]}});
 assert.equal(net({tipo:'ingreso',moneda:'CUP',importe_minor:1200}),1200);
 assert.equal(net({tipo:'recuperacion_adelanto',moneda:'CUP',importe_minor:300}),300);
 assert.equal(net({tipo:'gasto',moneda:'CUP',importe_minor:500}),-500);
 assert.equal(net({tipo:'pago_deuda',moneda:'CUP',importe_minor:400}),-400);
 assert.equal(net({tipo:'adelanto',moneda:'CUP',importe_minor:200}),-200);
 assert.equal(net({tipo:'transferencia',moneda:'CUP',importe_minor:900}),0);
 assert.equal(net({tipo:'aportacion',moneda:'CUP',importe_minor:900}),0);
 assert.equal(net({tipo:'gasto',moneda:'EUR',importe_minor:900}),0);
 assert.equal(net({tipo:'cambio_divisa',moneda:'CUP',cuenta_origen_id:'cup',cuenta_destino_id:'eur',importe_entregado_minor:10000,importe_recibido_minor:2500}),-10000);
 assert.equal(net({tipo:'cambio_divisa',moneda:'EUR',cuenta_origen_id:'eur',cuenta_destino_id:'cup',importe_entregado_minor:2500,importe_recibido_minor:10000}),10000);
 const originalFx={tipo:'cambio_divisa',moneda:'CUP',cuenta_origen_id:'cup',cuenta_destino_id:'eur',importe_entregado_minor:10000,importe_recibido_minor:2500};
 assert.equal(-net(originalFx),10000,'la reversión debe compensar el efecto CUP del cambio original');
});


test('la virtualización detecta cambios en las filas aunque se conserve la clave del bloque',()=>{
 const vm=require('node:vm');
 const match=source.match(/function movementVirtualItemsChanged\(previous,next\)\{[\s\S]*?\n  \}/);
 assert.ok(match,'Debe existir el comparador de contenido virtualizado');
 const changed=vm.runInNewContext('('+match[0]+')');
 assert.equal(changed([{key:'2026-12-01:0',html:'fila A'}],[{key:'2026-12-01:0',html:'fila A'}]),false);
 assert.equal(changed([{key:'2026-12-01:0',html:'fila A'}],[{key:'2026-12-01:0',html:'fila B'}]),true);
 assert.equal(changed([{key:'2026-12-01:0',html:'fila A'}],[]),true);
});
test('al cambiar el resultado filtrado, conserva mediciones válidas y no fuerza el scroll al inicio',()=>{
 assert.match(source,/const changed=movementVirtualItemsChanged\(previous,items\)/);
 assert.match(source,/movementVirtualPruneHeights\(previous,items,movementVirtualHeights\)/);
 assert.doesNotMatch(source,/movementVirtualHeights\.clear\(\)/);
 const setter=source.slice(source.indexOf('function setMovementVirtualItems('),source.indexOf("const MOVEMENT_DRAFT_PREFIX"));
 assert.doesNotMatch(setter,/window\.scrollTo\(/);
 assert.match(setter,/movementVirtualRender\(\)/);
});

test('la creación de bloques virtualizados se ejecuta y conserva encabezados y claves',()=>{
 const vm=require('node:vm');
 const match=source.match(/function movementDayChunks\(date,rows,dayNet\)\{[\s\S]*?\n  \}/);
 assert.ok(match,'Debe existir el helper puro de bloques diarios');
 const build=vm.runInNewContext('('+match[0]+')',{formatDate:value=>'FECHA '+value,money:(value,currency)=>value+' '+currency});
 const rows=Array.from({length:17},(_,index)=>'<article>Fila '+index+'</article>');
 const chunks=build('2026-12-13',rows,1250);
 const normalized=JSON.parse(JSON.stringify(chunks));
 assert.equal(normalized.length,3);
 assert.deepEqual(normalized.map(chunk=>chunk.key),['2026-12-13:0','2026-12-13:1','2026-12-13:2']);
 assert.deepEqual(normalized.map(chunk=>(chunk.html.match(/<article>/g)||[]).length),[8,8,1]);
 for(const chunk of normalized){
  assert.match(chunk.html,/FECHA 2026-12-13/);
  assert.match(chunk.html,/Neto CUP: 1250 CUP/);
 }
});


test('el detalle de cada movimiento tiene un control de botón accesible e independiente de sus acciones',()=>{
 assert.match(source,/class="movement-main-trigger" aria-label="'\+detailLabel\+'"/);
 assert.match(source,/const detailLabel=esc\('Ver detalle de '\+title\+'\, '\+formatDate\(m\.fecha\)\+'\, '\+effect/);
 assert.match(source,/class="movement-main"><button type="button" class="movement-main-trigger"/);
 assert.match(source,/event\.target\.closest\('button'\)&&!event\.target\.closest\('\.movement-main-trigger'\)/);
 assert.match(styles,/\.movement-main-trigger\s*\{[^}]*min-height:\s*48px/s);
 assert.match(styles,/\.movement-main-trigger:focus-visible\s*\{[^}]*outline:/s);
});

test('el ingreso habitual dirige al formulario único de cobro principal',()=>{
  assert.doesNotMatch(source,/v2PrimaryIncome|v2PayMonth/);
  assert.match(source,/v2HabitualNote/);
  assert.match(source,/v2OpenPrimaryIncome/);
  const calendar=fs.readFileSync(path.join(__dirname,'..','stage-c-ui.js'),'utf8');
  assert.match(calendar,/openPrimaryIncomeForm/);
  assert.match(calendar,/goto\?\.\('calendario'\)/);
});
test('el formulario de gasto ofrece categorías frecuentes, búsqueda y acceso a crear categoría',()=>{
 assert.match(source,/v2-category-quick/);
 assert.match(source,/data-v2-category/);
 assert.match(source,/id="v2CategorySearch"/);
 assert.match(source,/id="v2NewCategory"/);
 assert.match(source,/window\.goto\?\.\('categorias'\)/);
 assert.match(source,/suggested=Object\.entries\(counts\)/);
 assert.match(styles,/\.v2-category-chip\.active/);
});


test('el formulario de gasto vincula la ocurrencia pendiente más antigua y solo la de hoy para frecuencias diarias o laborales',()=>{
 assert.match(source,/id="v2Recurring"/);
 assert.match(source,/const activeRecurring=\(data\.recurrentes\|\|\[\]\)\.filter/);
 assert.match(source,/const recurringStart=activeRecurring\.reduce/);
 assert.match(source,/calculateOccurrences\(data,recurringStart,todayValue\)/);
 assert.match(source,/const firstDueByRecurring=new Map\(\)/);
 assert.match(source,/\['diaria','laboral'\]\.includes\(recurring\.frecuencia\)&&occurrence\.fecha!==todayValue/);
 assert.match(source,/if\(!firstDueByRecurring\.has\(occurrence\.recurrente_id\)\)firstDueByRecurring\.set/);
 assert.match(source,/data\.recurrentes\|\|\[\]\)\.filter\(r=>r\.estado==='activo'&&\(r\.frecuencia!=='cada_periodo'\|\|firstDueByRecurring\.has\(r\.id\)\)\)/);
 assert.match(source,/recurrent\.cuenta_habitual_id/);
 assert.match(source,/recurrent\.categoria_id/);
 assert.match(source,/recurrent\.naturaleza/);
 assert.match(source,/recurrent\.importe_minor/);
 assert.match(source,/FinanzasStageDEngine\.applyPayment\(data,recurrent\.id/);
 assert.match(source,/ocurrencia_fecha:selectedOccurrence/);
 assert.match(source,/categoria_id:category\.id,naturaleza:\$\('v2Nature'\)\.value/);
 assert.match(source,/precio_original_minor:original,descuento_minor:discount/);
 assert.ok(source.includes('<details class="v2-optional-pricing"><summary>Precio original y descuento (opcional)</summary>'));
});
