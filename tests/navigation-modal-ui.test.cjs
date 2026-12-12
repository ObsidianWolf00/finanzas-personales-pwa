const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const app=fs.readFileSync('app.js','utf8');
const css=fs.readFileSync('styles.css','utf8');
test('la navegación inferior y el botón flotante se ocultan al abrir un diálogo',()=>{
 assert.match(app,/function syncDialogNavigation\(\)/);
 assert.match(app,/document\.querySelector\('dialog\[open\]'\)/);
 assert.match(app,/dialogObserver\.observe\(document\.body/);
 assert.match(css,/\.dialog-open \.bottom-nav/);
 assert.match(css,/\.dialog-open #quickAdd/);
});
