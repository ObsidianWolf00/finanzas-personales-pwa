const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('ninguna fecha de calendario se obtiene recortando un timestamp UTC', () => {
  const files = [
    'app.js',
    'finance-engine.js',
    'stage-b-ui.js',
    'stage-c-engine.js',
    'stage-c-ui.js',
    'stage-d-engine.js',
    'stage-d-ui.js',
    'stage-d-debt-engine.js',
    'stage-d-debt-ui.js',
    'stage-e-engine.js',
    'stage-e-ui.js',
    'stage-f-engine.js',
    'stage-f-ui.js',
    'stage-g-ui.js',
    'stage-g-category-engine.js',
    'stage-g-category-ui.js',
    'stage-g-settings-ui.js'
  ];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /toISOString\(\)\.slice\(\s*0\s*,\s*10\s*\)/, file + ' no debe derivar fechas de calendario desde UTC');
  }
});

test('los valores por defecto de fechas usan el calendario local del dispositivo', () => {
  const app = readFileSync('app.js', 'utf8');
  const finance = readFileSync('finance-engine.js', 'utf8');
  const movements = readFileSync('stage-b-ui.js', 'utf8');
  const goals = readFileSync('stage-f-engine.js', 'utf8');
  assert.match(app, /const todayLocal\s*=/);
  assert.match(app, /todayLocal\(\)\s*\+\s*['"]\.json['"]/);
  assert.match(finance, /function localDateString\s*\(/);
  assert.match(movements, /const todayLocal\s*=/);
  assert.match(goals, /function localDateString\s*\(/);
});
