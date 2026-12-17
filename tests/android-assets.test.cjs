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
  assert.ok(copiedFiles.has('stage-g-category-engine.js'));
  assert.ok(copiedFiles.has('stage-g-category-ui.js'));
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

test('todos los objetivos muestran historial en su tarjeta y Archivados usa la lista común', () => {
  const html = readFileSync('index.html', 'utf8');
  const ui = readFileSync('stage-b-ui.js', 'utf8');
  assert.match(html, /id="goalList"/);
  assert.doesNotMatch(html, /archivedGoalList|goal-archive-section/);
  assert.match(ui, /goalStatusFilter==='archivados'/);
  assert.match(ui, /m\.asignacion_id===a\.id/);
  assert.match(ui, /<details class="goal-history"/);
  assert.match(ui, /archiveReason/);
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


test('la gestión de categorías está disponible desde Más y se incluye en Android',()=>{
 const html=readFileSync('index.html','utf8'),prepare=readFileSync('scripts/prepare-web.mjs','utf8');
 assert.match(html,/data-goto="categorias"/);assert.match(html,/id="stageGCategories"/);
 assert.match(html,/stage-g-category-engine\.js/);assert.match(html,/stage-g-category-ui\.js/);
 assert.match(prepare,/'stage-g-category-engine\.js'/);assert.match(prepare,/'stage-g-category-ui\.js'/);
});


test('los cambios de categorías refrescan el estado usado por los formularios de movimientos',()=>{
 const categoryUi=readFileSync('stage-g-category-ui.js','utf8');
 const movementUi=readFileSync('stage-b-ui.js','utf8');
 assert.match(categoryUi,/function persist\(\)[\s\S]*?saveState\(state\)[\s\S]*?refreshStageB\?\.\(\)/);
 assert.match(movementUi,/data\.categorias\.filter\(c=>c\.estado==='activa'\)/);
});


test('la configuración centralizada y el asistente se incluyen en la aplicación y Android',()=>{
 const html=readFileSync('index.html','utf8'),prepare=readFileSync('scripts/prepare-web.mjs','utf8'),ui=readFileSync('stage-g-settings-ui.js','utf8'),app=readFileSync('app.js','utf8');
 assert.match(html,/data-goto="configuracion"/);assert.match(html,/id="view-configuracion"/);assert.match(html,/id="view-asistente"/);assert.match(html,/stage-g-settings-ui\.js/);
 assert.match(prepare,/'stage-g-settings-ui\.js'/);assert.match(app,/initStageGSettings/);assert.match(ui,/PASO '\+displayStep\+' DE '\+totalSteps/);assert.match(ui,/validateSettings/);assert.match(ui,/origen_plantilla_asistente/);
});


test('el recordatorio de copias registra exportaciones e informa desde el centro de alertas',()=>{
 const alerts=readFileSync('stage-g-ui.js','utf8'),app=readFileSync('app.js','utf8'),layer=readFileSync('data-layer.js','utf8');
 assert.match(alerts,/copia_desactualizada/);assert.match(alerts,/recordatorio_copia_dias/);
 assert.match(app,/function markBackupExported/);assert.match(app,/ultima_exportacion:new Date\(\)\.toISOString\(\)/);
 assert.match(layer,/ultima_exportacion: validated\.summary\.copia_creada_en/);
});
