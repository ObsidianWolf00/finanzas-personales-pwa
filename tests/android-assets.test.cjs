const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('el empaquetado Android incluye todos los scripts locales declarados en index.html', () => {
  const html = readFileSync('index.html', 'utf8');
  const prepare = readFileSync('scripts/prepare-web.mjs', 'utf8');
  const fileList = prepare.match(/const files = \[([\s\S]*?)\];/);
  assert.ok(fileList, 'No se encontró la lista de recursos del empaquetado');

  const copiedFiles = new Set([...fileList[1].matchAll(/'([^']+)'/g)].map(match => match[1]));
  const scriptFiles = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+\.js)["'][^>]*>/g)]
    .map(match => match[1])
    .filter(file => file !== 'capacitor-bridge.js');

  for (const file of scriptFiles) {
    assert.ok(copiedFiles.has(file), `El APK no copiaría el script declarado: ${file}`);
  }
  assert.ok(copiedFiles.has('stage-f-engine.js'));
  assert.ok(copiedFiles.has('stage-f-ui.js'));
});


test('el formulario de objetivos permite crear y editar con prioridad seleccionable', () => {
  const html = readFileSync('index.html', 'utf8');
  const ui = readFileSync('stage-b-ui.js', 'utf8');
  assert.match(html, /id="goalDialog"/);
  assert.match(html, /id="goalPriority"/);
  assert.match(html, /option value="alta"/);
  assert.match(html, /option value="media"/);
  assert.match(html, /option value="baja"/);
  assert.match(ui, /\$\('goalForm'\)\.onsubmit=submitGoalForm/);
  assert.match(ui, /prioridad:priority/);
  assert.doesNotMatch(ui, /prompt\('Nombre del objetivo:'/);
});

test('los objetivos archivados siguen siendo consultables desde la pantalla de objetivos', () => {
  const html = readFileSync('index.html', 'utf8');
  const ui = readFileSync('stage-b-ui.js', 'utf8');
  assert.match(html, /id="archivedGoalList"/);
  assert.match(ui, /estado==='archivada'/);
  assert.match(ui, /m\.asignacion_id===a\.id/);
});

test('objetivos pausados bloquean aportaciones en el motor financiero',()=>{
 const engine=readFileSync('finance-engine.js','utf8');
 assert.match(engine,/allocation\.tipo === 'objetivo' && allocation\.estado === 'pausada'/);
});
test('formularios de usar y cancelar objetivo sustituyen los prompts',()=>{
 const ui=readFileSync('stage-b-ui.js','utf8'),html=readFileSync('index.html','utf8');
 assert.match(ui,/openGoalUseDialog\(goal,balance\)/);assert.match(ui,/openGoalCancelDialog\(goal,balance\)/);
 assert.match(html,/id="goalUseForm"/);assert.match(html,/id="goalCancelForm"/);
 assert.doesNotMatch(ui,/prompt\('Importe que vas a utilizar/);assert.doesNotMatch(ui,/prompt\('El objetivo tiene/);
});
