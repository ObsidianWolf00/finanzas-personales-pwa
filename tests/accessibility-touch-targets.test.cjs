const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const css=fs.readFileSync('styles.css','utf8');
const touchCss=css.split('/* Objetivos táctiles mínimos de 48 dp')[1]||'';

test('Los controles principales alcanzan al menos 48 dp de altura táctil',()=>{
  assert.match(css,/button,\s*select,\s*textarea,\s*input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)\s*\{[^}]*min-height:\s*48px/s);
  for(const selector of ['.text-button','.movement-filter-open','.movement-detail-actions .button','.movement-pagination .button','.movement-type-option','.movement-cancelled-toggle']) {
    const escaped=selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const rule=new RegExp(escaped+'[^{}]*\\{[^}]*min-height:\\s*48px','s');
    assert.match(touchCss,rule,selector+' debe conservar un área táctil de 48 dp');
  }
  assert.match(css,/\.close\s*\{[^}]*width:\s*48px[^}]*height:\s*48px/s);
  assert.match(css,/\.alert-bell\s*\{[^}]*width:\s*48px[^}]*height:\s*48px/s,'la campana debe tener un objetivo táctil de 48 × 48 dp');
});

test('Los campos de texto no reducen el área táctil y las casillas conservan su tamaño visual',()=>{
  assert.match(css,/input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)/);
  assert.match(css,/\.movement-type-option input,.movement-cancelled-toggle input\s*\{[^}]*width:\s*18px/s);
});

test('Los controles del calendario y el desplegable del historial tienen objetivos táctiles de 48 dp',()=>{
  assert.match(css,/\.calendar-toolbar \.button\s*\{[^}]*min-width:\s*48px[^}]*min-height:\s*48px/s);
  assert.match(css,/\.goal-history>summary\s*\{[^}]*min-height:\s*48px[^}]*display:\s*flex/s);
});
