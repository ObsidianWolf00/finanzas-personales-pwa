const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const css=fs.readFileSync('styles.css','utf8');

test('Los controles interactivos muestran foco visible al navegar con teclado',()=>{
  assert.match(css,/:where\(a,button,input,select,textarea,summary,\[tabindex\]:not\(\[tabindex="-1"\]\)\):focus-visible\s*\{/);
  assert.match(css,/outline:\s*2px solid/);
  assert.match(css,/outline-offset:\s*3px/);
});

test('El foco visible mantiene contraste reforzado en el tema oscuro',()=>{
  assert.match(css,/:root\[data-theme="oscuro"\].*:focus-visible/);
  assert.match(css,/outline-color:\s*#(?:[89a-f][0-9a-f]{5}|[0-9a-f]{6})/i);
});
