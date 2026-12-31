const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const css=fs.readFileSync('styles.css','utf8');

function luminance(hex){
 const value=hex.replace('#','');
 const channels=[0,2,4].map(i=>parseInt(value.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
}
function contrast(fg,bg){
 const a=luminance(fg),b=luminance(bg);
 return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
function cssColor(pattern,label){
 const match=css.match(pattern);
 assert.ok(match,label+' debe tener un color explícito');
 return match[1];
}

test('Los textos secundarios principales del tema claro cumplen WCAG AA',()=>{
 const muted=cssColor(/--muted:(#[0-9a-f]{6})/i,'--muted');
 const privacy=cssColor(/\.privacy\{[^}]*color:(#[0-9a-f]{6})/i,'privacidad');
 const version=cssColor(/\.app-version\{[^}]*color:(#[0-9a-f]{6})/i,'versión');
 assert.ok(contrast(muted,'#ffffff')>=4.5,'texto secundario sobre blanco');
 assert.ok(contrast(privacy,'#ffffff')>=4.5,'texto de privacidad sobre blanco');
 assert.ok(contrast(version,'#ffffff')>=4.5,'versión sobre blanco');
});

test('Los estados informativos pequeños mantienen contraste AA en superficies claras',()=>{
 const offday=cssColor(/\.calendar-day\.offday\{[^}]*color:(#[0-9a-f]{6})/i,'día no laborable');
 const eTab=cssColor(/\.e-tab\{[^}]*color:var\(--muted\)/i,'pestaña de presupuesto')?cssColor(/--muted:(#[0-9a-f]{6})/i,'--muted'):'';
 const warning=cssColor(/\.evaluation-check-warning>strong\{color:(#[0-9a-f]{6})/i,'advertencia de evaluación');
 assert.ok(contrast(offday,'#f1f3f6')>=4.5,'texto de día no laborable');
 assert.ok(contrast(eTab,'#ffffff')>=4.5,'pestañas de presupuesto');
 assert.ok(contrast(warning,'#ffffff')>=4.5,'advertencia de evaluación');
});

test('Los selectores activos no usan superficies claras en tema oscuro',()=>{
 assert.match(css,/:root\[data-theme="oscuro"\] \.tab\.active,\s*:root\[data-theme="oscuro"\] \.e-tab\.active\{background:#263a55;color:#dce8ff/);
 assert.match(css,/:root:not\(\[data-theme="claro"\]\):not\(\[data-theme="oscuro"\]\) \.tab\.active,\s*:root:not\(\[data-theme="claro"\]\):not\(\[data-theme="oscuro"\]\) \.e-tab\.active\{background:#263a55;color:#dce8ff/);
 assert.ok(contrast('#dce8ff','#263a55')>=4.5);
});
