const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const css=fs.readFileSync('styles.css','utf8');

test('Los estados activos de navegación y presupuesto usan una superficie oscura en ambos modos oscuros',()=>{
 const explicit=css.match(/:root\[data-theme="oscuro"\] \.tab\.active,\s*:root\[data-theme="oscuro"\] \.e-tab\.active\{background:(#[0-9a-f]{6});color:(#[0-9a-f]{6})/i);
 const automatic=css.match(/:root:not\(\[data-theme="claro"\]\):not\(\[data-theme="oscuro"\]\) \.tab\.active,\s*:root:not\(\[data-theme="claro"\]\):not\(\[data-theme="oscuro"\]\) \.e-tab\.active\{background:(#[0-9a-f]{6});color:(#[0-9a-f]{6})/i);
 assert.ok(explicit,'tema oscuro explícito');
 assert.ok(automatic,'tema oscuro automático');
 assert.equal(explicit[1],'#263a55');
 assert.equal(automatic[1],'#263a55');
 assert.equal(explicit[2],'#dce8ff');
 assert.equal(automatic[2],'#dce8ff');
});
