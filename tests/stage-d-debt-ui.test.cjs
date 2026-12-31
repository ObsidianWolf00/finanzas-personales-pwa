const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-d-debt-ui.js','utf8');
test('el flujo de pago usa formulario en pantalla y solo confirma explícitamente el uso de reservas',()=>{
 assert.match(ui,/function beginPay\(id\)/);
 assert.match(ui,/Registrar pago/);
 assert.match(ui,/name="cuenta_id"/);
 assert.match(ui,/name="fecha"/);
 assert.match(ui,/cuenta_como_cuota/);
 assert.doesNotMatch(ui,/\bprompt\s*\(|\balert\s*\(/);
 assert.match(ui,/if\(!paymentAccount\.operativa&&!await root\.appConfirm/);
});
test('la cancelación exige motivo y confirmación explícita',()=>{
 assert.match(ui,/name="motivo"/);
 assert.match(ui,/name="confirmar"/);
 assert.match(ui,/Confirmo que la deuda fue condonada o cancelada/);
});
test('el detalle distingue pagos vigentes, anulados y revertidos',()=>{
 assert.match(ui,/Revertido/);
 assert.match(ui,/Anulado/);
 assert.match(ui,/Historial de pagos/);
});
test('la ficha separa saldo pendiente, original y pagado',()=>{
 assert.match(ui,/Saldo pendiente/);
 assert.match(ui,/Importe original/);
 assert.match(ui,/Pagado/);
});

test('el formulario comunica si la próxima cuota avanzó o se mantuvo',()=>{
 assert.match(ui,/La próxima cuota ahora vence el/);
 assert.match(ui,/La próxima cuota se mantiene para el/);
 assert.match(ui,/cuenta_como_cuota\|\|amount>=d\.cuota_minor/);
});
test('la lista distingue deudas pendientes, parciales y canceladas',()=>{
 assert.match(ui,/\['canceladas','Canceladas'\]/);
 assert.match(ui,/filter==='canceladas'&&d\.estado_derivado==='cancelada'/);
 assert.match(ui,/'Pago parcial':d\.fecha_limite\?'Al día':'Pendiente'/);
});

test('la confirmación de deuda usa toast y no queda fija en la pantalla',()=>{
 assert.match(ui,/window\.showToast\(notice\);notice='';/);
 assert.doesNotMatch(ui,/debt-feedback/);
});
test('guardar una deuda refresca el contador de alertas sin abrir el centro',()=>{
 assert.match(ui,/window\.refreshStageGAlerts\?\.\(\)/);
});

test('las deudas extranjeras muestran la reserva CUP vinculada sin presentarla como pago',()=>{
 assert.match(ui,/tipo==='financiacion_deuda_divisa'/);
 assert.match(ui,/a\.deuda_divisa_id===d\.id/);
 assert.match(ui,/Reservado en CUP para comprar/);
 assert.match(ui,/No representa un pago realizado/);
});

test('las operaciones de deuda generan identificadores compatibles con Android WebView',()=>{
 assert.match(ui,/const uuid=\(\)=>window\.crypto\?\.randomUUID\?\.\(\)\|\|/);
 assert.doesNotMatch(ui,/crypto\.randomUUID\(\)/);
});
test('los pagos manuales muestran cuentas activas de la moneda de la deuda y su clasificación',()=>{
 assert.match(ui,/data\.cuentas\.filter\(a=>a\.estado==='activa'&&a\.moneda===d\.moneda\)/);
 assert.match(ui,/a\.operativa\?'Operativa':'Reserva'/);
 assert.match(ui,/No tienes una cuenta activa en/);
 assert.match(ui,/accounts\.length\?'':'disabled'/);
});

test('la ficha de deuda incluye progreso visual del importe pagado',()=>{
 assert.match(ui,/progressPct=d\.importe_original_minor>0/);
 assert.match(ui,/class="debt-progress-ring"/);
 assert.match(ui,/aria-label="Progreso de la deuda/);
 assert.match(ui,/Math\.floor\(progressPct\)/);
});

test('las filas de deuda muestran fecha límite, cuota y tipo como chip',()=>{
 assert.match(ui,/debt-type-chip/);
 assert.match(ui,/Fecha límite:/);
 assert.match(ui,/Cuota: /);
 assert.match(ui,/Próxima: /);
});

test('las deudas con fecha futura fuera de la ventana próxima muestran el estado Al día',()=>{
 assert.match(ui,/d\.fecha_limite\?'Al día':'Pendiente'/);
});

test('abrir una deuda desde el presupuesto selecciona la pestaña Deudas y expande su detalle',()=>{
 assert.match(ui,/filter='todas';expanded=id;action=planId\?\{type:'pay',id,planId,suggestedAmount\}:null;window\.goto\?\.\('deudas'\);render\(\)/);
});
