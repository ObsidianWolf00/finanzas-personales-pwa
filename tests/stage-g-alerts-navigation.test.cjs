const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('stage-g-ui.js','utf8');
const index=fs.readFileSync('index.html','utf8');
test('las obligaciones en otras monedas llevan al Plan, donde se evalúan sus compromisos',()=>{
 assert.match(ui,/case 'obligacion_otra_moneda':\s*root\.goto\?\.\('plan'\);root\.showPlanTab\?\.\('presupuesto'\);break;/);
 assert.match(ui,/case 'fondo_bajo':\s*root\.goto\?\.\('cuentas'\);root\.showMoneyTab\?\.\('reservas'\);break;/);
});
test('la versión se muestra en Acerca de y no se duplica en Copias de seguridad',()=>{
 const backup=index.match(/<section id="view-ajustes"[\s\S]*?<\/section>/)?.[0]||'';
 const about=index.match(/<section id="view-acerca"[\s\S]*?<\/section>/)?.[0]||'';
 assert.doesNotMatch(backup,/app-version|Versión instalada|v0\.2\.0-alpha/);
 assert.match(about,/Versión instalada/);
 assert.ok(about.includes('v0.2.0-alpha.101'));
});