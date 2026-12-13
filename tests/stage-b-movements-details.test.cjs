const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('stage-b-ui.js','utf8');

test('el detalle explica el efecto financiero y muestra relaciones relevantes',()=>{
 assert.match(source,/function movementEffect\(m\)/);
 assert.match(source,/Efecto financiero/);
 assert.match(source,/Recurrente vinculado/);
 assert.match(source,/Deuda vinculada/);
 assert.match(source,/Historial de cambios/);
});

test('el detalle ofrece acciones y la duplicación abre un movimiento nuevo',()=>{
 assert.match(source,/data-detail-edit/);
 assert.match(source,/data-detail-cancel/);
 assert.match(source,/data-detail-reverse/);
 assert.match(source,/data-detail-duplicate/);
 assert.match(source,/function duplicateMovement\(m\)/);
 assert.match(source,/Copia de /);
 assert.match(source,/es_cobro_principal:false/);
});

test('crear o editar movimientos anteriores al período advierte sobre resúmenes cerrados',()=>{
 assert.match(source,/fecha elegida es anterior al inicio del período actual/);
 assert.match(source,/Los resúmenes de períodos ya cerrados no cambiarán/);
});

test('la fila de movimiento muestra vínculos a recurrentes o deudas y anular explica el efecto',()=>{
 assert.match(source,/Pago de: /);
 assert.match(source,/Pago de deuda: /);
 assert.match(source,/movementEffect\(m\)/);
});

test('deslizar un movimiento a la izquierda permite anularlo con explicación de efectos',()=>{
 assert.match(source,/touchstart/);
 assert.match(source,/touchend/);
 assert.match(source,/start\.x-p\.clientX<80\|\|Math\.abs\(p\.clientY-start\.y\)>=35/);
 assert.match(source,/host\.addEventListener\('touchstart'/);
 assert.match(source,/host\.addEventListener\('touchend'/);
 assert.match(source,/movementCancellationEffect\(movement\)/);
});

test('el historial de cambios muestra fecha, campo y valores anteriores y nuevos',()=>{
 assert.match(source,/Fecha no disponible/);
 assert.match(source,/formatDate\(String\(h\.fecha\)\.slice\(0,10\)\)/);
 assert.match(source,/valor_anterior/);
 assert.match(source,/valor_nuevo/);
 assert.match(source,/Importe por recuperar/);
});

test('un movimiento anulado muestra fecha y motivo de anulación',()=>{
 assert.match(source,/Fecha de anulación/);
 assert.match(source,/m\.anulado_en/);
 assert.match(source,/Motivo de anulación/);
});

test('anular un gasto vinculado explica que se restaurará la próxima fecha recurrente',()=>{
 assert.match(source,/function movementCancellationEffect\(m\)/);
 assert.match(source,/restaurará la próxima fecha del recurrente/);
 assert.match(source,/movementCancellationEffect\(movement\)/);
});

test('el encabezado del detalle destaca importe, tipo y estado',()=>{
 assert.match(source,/movement-detail-header/);
 assert.match(source,/detailAmount/);
 assert.match(source,/Vigente/);
});

test('un ingreso general no puede marcarse como cobro principal ni cerrar un período por error',()=>{
 assert.doesNotMatch(source,/<input id="v2Principal" type="checkbox">/);
 assert.match(source,/es_cobro_principal:false/);
 assert.match(source,/data-open-pay-calendar/);
 assert.match(source,/window\.goto\?\.\('calendario'\)/);
});
