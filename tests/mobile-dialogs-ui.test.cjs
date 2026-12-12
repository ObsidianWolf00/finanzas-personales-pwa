const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const css=fs.readFileSync('styles.css','utf8');
test('los formularios y detalles se presentan como hojas inferiores en móvil',()=>{
 assert.match(css,/@media\(max-width:600px\)/);
 assert.match(css,/\.dialog\{position:fixed;inset:auto 0 0/);
 assert.match(css,/max-height:92dvh/);
 assert.match(css,/env\(safe-area-inset-bottom\)/);
});
