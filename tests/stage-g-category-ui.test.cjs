const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','stage-g-category-ui.js'),'utf8');

test('categorías muestran naturaleza sugerida basada en el historial real',()=>{
 assert.match(source,/natureCounts\[m\.categoria_id\]/);
 assert.match(source,/Más habitual:/);
 assert.doesNotMatch(source,/Sin historial de naturaleza/);
 assert.match(source,/const nature=suggestedNature\(c\.id\)/);
 assert.match(source,/Naturaleza sugerida/);
 assert.match(source,/movimiento\(s\)/);
});

test('la administración conserva archivado y restauración sin borrar movimientos',()=>{
 assert.match(source,/data-category-archive/);
 assert.match(source,/data-category-restore/);
 assert.match(source,/Los movimientos existentes conservarán su vínculo/);
});
