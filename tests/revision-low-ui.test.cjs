const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const app=fs.readFileSync('app.js','utf8');
const settings=fs.readFileSync('stage-g-settings-ui.js','utf8');
const decisions=fs.readFileSync('DECISIONES.md','utf8');

test('la navegación inferior se oculta durante el asistente y se restaura al salir',()=>{
 assert.match(app,/bottom-nav'\)\?\.classList\.toggle\('hidden',view==='asistente'\)/);
});

test('los importes del asistente usan teclado decimal y aceptan coma española',()=>{
 assert.match(settings,/inputmode="decimal"/);
 assert.match(settings,/rawText\.includes\(','\)/);
 assert.ok(settings.includes("rawText.includes(',')?rawText.replace(/\\./g,'').replace(',','.')"));
 assert.match(settings,/name="opening_'.*type="text" inputmode="decimal"/);
 assert.match(settings,/name="debt_amount" type="text" inputmode="decimal"/);
 assert.match(settings,/name="reserve_amount" type="text" inputmode="decimal"/);
});

test('la fecha del último cobro queda vacía si no existe un dato anterior y sigue siendo obligatoria',()=>{
 assert.match(settings,/const suggested=latest\?\.fecha\|\|data\.metadatos\?\.periodo_inicial_pendiente\?\.fecha_candidata\|\|''/);
 assert.match(settings,/name="payDate" type="date" value="'\+esc\(suggested\)\+'" required/);
 assert.match(settings,/suggested\?root\.FinanzasStageCEngine\.suggestPayMonth\(suggested,current\?\.mes_cobro\):''/);
});

test('fecha_inicio_real se fija al terminar el asistente, no al guardar el primer paso',()=>{
 assert.match(settings,/fecha_inicio_real:data\.metadatos\?\.fecha_inicio_real\|\|today\(\)/);
 assert.doesNotMatch(settings,/conciliacion_requerida:!fresh\},\s*\{fecha_inicio_real/);
 assert.doesNotMatch(settings,/metadatos:isFreshInstallation\(\)\?\{[^}]*fecha_inicio_real/);
});

test('DECISIONES documenta los extras funcionales y la política de días laborables',()=>{
 for(const phrase of ['objetivos y las deudas denominados en EUR/USD','snapshot interno recuperable','Las conciliaciones conservan un historial','`fecha_inicio_real` se fija al completar','No se presume ningún feriado nacional o local','separador decimal español (coma)'])assert.ok(decisions.includes(phrase),phrase);
});
