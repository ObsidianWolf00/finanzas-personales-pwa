const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const css=fs.readFileSync('styles.css','utf8');
const html=fs.readFileSync('index.html','utf8');

test('el encabezado se reorganiza sin desbordarse en viewports de 320–420 dp',()=>{
  assert.match(html,/<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">/);
  const block=css.match(/@media\s*\(max-width:\s*420px\)\s*\{([\s\S]*?)\n\}/g)?.at(-1)||'';
  assert.match(block,/\.topbar\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(block,/\.topbar-actions\s*\{[^}]*flex:\s*1 1 100%/s);
  assert.match(block,/\.topbar-actions\s*\{[^}]*min-width:\s*0/s);
});

test('las acciones de diálogos pueden pasar a dos filas en pantallas estrechas',()=>{
  const block=css.match(/@media\s*\(max-width:\s*420px\)\s*\{([\s\S]*?)\n\}/g)?.at(-1)||'';
  assert.match(block,/\.dialog-actions\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(block,/\.dialog-actions\s*>\s*\.button\s*\{[^}]*flex:\s*1 1 120px/s);
  assert.match(block,/\.dialog-actions\s*>\s*\.button\s*\{[^}]*min-width:\s*0/s);
});

test('en 320–360 dp se reducen márgenes sin anular objetivos táctiles',()=>{
  const blocks=[...css.matchAll(/@media\s*\(max-width:\s*360px\)\s*\{([\s\S]*?)\n\}/g)].map(m=>m[1]);
  const narrow=blocks.at(-1)||'';
  assert.match(narrow,/\.topbar\s*\{[^}]*padding-left:\s*12px/s);
  assert.match(narrow,/\.dialog form\s*\{[^}]*padding-left:\s*12px/s);
  assert.match(css,/button,\s*select,\s*textarea,\s*input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)\s*\{[^}]*min-height:\s*48px/s);
  assert.match(css,/\.movement-entry-scroll \.form-grid\s*\{\s*grid-template-columns:\s*1fr/s);
});
