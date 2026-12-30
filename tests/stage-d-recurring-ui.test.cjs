const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-d-ui.js','utf8');
test('el formulario recurrente solo muestra los campos propios de la frecuencia elegida',()=>{
 assert.match(ui,/function updateFrequencyFields\(\)/);
 assert.match(ui,/id="stageDOpenCalendar"/);
 assert.match(ui,/window\.goto\?\.\('calendario'\)/);
 assert.match(ui,/stageDNdaysField','cada_n_dias/);
 assert.match(ui,/stageDWeekdayField','semanal/);
 assert.match(ui,/stageDMonthdayField','mensual/);
 assert.match(ui,/elements\.frecuencia\.onchange=updateFrequencyFields/);
});
test('las frecuencias recurrentes se presentan en lenguaje natural',()=>{
 for(const phrase of ['Cada día laborable','Semanal, ','Mensual, día ','Anual, ','Cada '])assert.ok(ui.includes(phrase));
 assert.match(ui,/esc\(frequencyLabel\(r\)\)/);
});
test('las operaciones recurrentes usan identificadores compatibles con Android WebView',()=>{
 assert.match(ui,/const uuid=\(\)=>window\.crypto\?\.randomUUID\?\.\(\)\|\|/);
 assert.doesNotMatch(ui,/crypto\.randomUUID\(\)/);
});

test('la evaluación de sostenibilidad muestra métricas, comprobaciones, simulación y decisiones explícitas',()=>{
 for(const phrase of ['Ingreso conservador estimado','Compromisos mensuales actuales','Margen de seguridad','Capacidad mensual','Coste mensual estimado del candidato','Holgura después del candidato','Puedes pagar el primer período','Fondo de emergencia de al menos un mes','Simulación de retraso del cobro','data-evaluation-action="activate"','data-evaluation-action="planned"','data-evaluation-action="discard"'])assert.ok(ui.includes(phrase),phrase);
 assert.match(ui,/result\.holgura_minor/);
 assert.match(ui,/result\.simulacion_retraso\?\.plan/);
 assert.match(ui,/f\.elements\.estado\.value='activo'/);
 assert.match(ui,/f\.elements\.estado\.value='previsto'/);
});

test('la evaluación rápida ofrece importe y frecuencia sin exigir los datos de un recurrente completo',()=>{assert.match(ui,/id="stageDQuickOpen"/);assert.match(ui,/id="stageDQuickSheet" class="dialog d-quick-sheet"/);assert.match(ui,/id="stageDQuickForm"/);assert.match(ui,/name="importe" type="text" inputmode="decimal"/);assert.match(ui,/name="frecuencia"/);assert.match(ui,/function evaluateQuickForm\(\)/);assert.match(ui,/evaluateRecurringCandidate\(data,candidate,today\(\)\)/)});
test('la evaluación rápida no crea automáticamente el recurrente y permite completar sus datos tras decidir',()=>{assert.match(ui,/const continueToForm=status=>/);assert.match(ui,/open\(null(?:,\{restoreDraft:false\})?\)/);assert.match(ui,/full\.elements\.estado\.value=status/);assert.match(ui,/data-evaluation-action="activate"/);assert.match(ui,/data-evaluation-action="planned"/);assert.match(ui,/data-evaluation-action="discard"/)});

test('la frecuencia Cada N días valida un intervalo de 1 a 365 antes de evaluar',()=>{assert.match(ui,/c\.frecuencia==='cada_n_dias'&&\(!Number\.isSafeInteger\(c\.n_dias\)\|\|c\.n_dias<1\|\|c\.n_dias>365\)/);assert.match(ui,/Indica entre 1 y 365 días/)});

test('los recurrentes previstos ofrecen evaluar directamente desde su fila',()=>{assert.match(ui,/r\.estado==='previsto'\?[\s\S]*data-evaluate=/);assert.match(ui,/querySelectorAll\('\[data-evaluate\]'\)/);assert.match(ui,/open\(data\.recurrentes\.find\(r=>r\.id===b\.dataset\.evaluate\)\);evaluateForm\(\)/)});

test('el módulo de recurrentes mantiene sintaxis JavaScript válida',()=>{const vm=require('node:vm');assert.doesNotThrow(()=>new vm.Script(ui))});


test('el formulario recurrente muestra tres próximas ocurrencias y el compromiso hasta el cobro',()=>{
 assert.match(ui,/id="stageDRecurringPreview"/);
 assert.match(ui,/function renderRecurringPreview\(form\)/);
 assert.match(ui,/E\(\)\.calculateOccurrences\(previewState,start,horizon\)/);
 assert.match(ui,/\.slice\(0,3\)/);
 assert.match(ui,/Compromete '\+money\(until,'CUP'\)\+' hasta el cobro/);
 assert.match(ui,/Configura tu cobro para estimar cuánto compromete este gasto hasta el próximo ingreso/);
 assert.match(ui,/Este recurrente está en '\+currency\+' y no entra en el presupuesto en CUP/);
 assert.match(ui,/renderRecurringPreview\(recurringForm\)/);
 assert.match(ui,/elements\.estado\.onchange=\(\)=>renderRecurringPreview/);
});
