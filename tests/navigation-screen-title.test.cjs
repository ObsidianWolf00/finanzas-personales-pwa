const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const app=fs.readFileSync('app.js','utf8');
const html=fs.readFileSync('index.html','utf8');
test('la cabecera refleja el destino o pantalla activa',()=>{
 assert.match(html,/<h1 id="appScreenTitle">Inicio<\\/h1>/);
 assert.match(app,/const screenTitles=\\{inicio:'Inicio',movimientos:'Movimientos',plan:'Plan',cuentas:'Dinero',mas:'Más'/);
 assert.match(app,/if\\(screenTitle\\)screenTitle\\.textContent=screenTitles\\[view\\]\\|\\|'Finanzas personales'/);
});
