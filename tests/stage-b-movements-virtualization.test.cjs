const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('stage-b-ui.js', 'utf8');

test('los movimientos se agrupan en bloques virtuales de ocho por día', () => {
  assert.match(source, /function movementDayChunks\(date,rows,dayNet\)/);
  assert.match(source, /for\(let offset=0;offset<rows\.length;offset\+=8\)/);
  assert.match(source, /key:date\+':'\+index/);
  assert.match(source, /rows\.slice\(offset,offset\+8\)/);
});

test('la lista calcula el tramo visible mediante offsets y renderiza solo una ventana', () => {
  assert.match(source, /function movementVirtualRender\(\)/);
  assert.match(source, /const viewStart=Math\.max\(0,window\.scrollY-contentTop-720\)/);
  assert.match(source, /const viewEnd=window\.scrollY-contentTop\+\(window\.innerHeight\|\|700\)\+720/);
  assert.match(source, /while\(lo<hi\)[\s\S]*movementVirtualOffsets\[mid\+1\]<viewStart/);
  assert.match(source, /movementVirtualItems\.slice\(first,end\)/);
  assert.match(source, /movementVirtualOffsets\[movementVirtualItems\.length\]/);
});

test('la virtualización mide alturas reales y recalcula offsets', () => {
  assert.match(source, /movementVirtualHeights=new Map\(\)/);
  assert.match(source, /node\.getBoundingClientRect\(\)\.height/);
  assert.match(source, /if\(changed\)movementVirtualRebuildOffsets\(\)/);\n  assert.match(source, /if\(changed\)movementVirtualRender\(\)/);
  assert.match(source, /movementVirtualOffsets\.push\(movementVirtualOffsets\[movementVirtualOffsets\.length-1\]\+\(movementVirtualHeights\.get\(item\.key\)\|\|720\)\)/);
});

test('el desplazamiento y el cambio de tamaño actualizan la ventana sin renderizar toda la lista', () => {
  assert.match(source, /window\.addEventListener\('scroll',schedule,\{passive:true\}\)/);
  assert.match(source, /window\.addEventListener\('resize',schedule,\{passive:true\}\)/);
  assert.match(source, /requestAnimationFrame\(\(\)=>\{movementVirtualFrame=0;movementVirtualRender\(\);\}\)/);
  assert.match(source, /movementVirtualItems\.slice\(first,end\)/);
});

test('la lista usa virtualización y no paginación manual', () => {
  assert.match(source, /setMovementVirtualItems\(dayHtml\)/);
  assert.doesNotMatch(source, /movementPage|movementPagination|data-movement-page/);
});

test('actualizar movimientos no fuerza el desplazamiento al inicio de la lista', () => {
  const setter = source.slice(source.indexOf('function setMovementVirtualItems('), source.indexOf("const MOVEMENT_DRAFT_PREFIX"));
  assert.ok(setter.includes('movementVirtualItems=items'));
  assert.doesNotMatch(setter, /window\.scrollTo\(/);
});

test('los cambios conservan alturas medidas de bloques intactos e invalidan solo los afectados', () => {
  const helper = source.match(/function movementVirtualPruneHeights\(previous,next,heights\)\{[\s\S]*?\n  \}/)?.[0];
  assert.ok(helper, 'debe existir el helper de conservación selectiva');
  const prune = new Function('return (' + helper.replace(/^function movementVirtualPruneHeights/, 'function') + ')')();
  const heights = new Map([['2026-12-01:0', 640], ['2026-12-01:1', 810], ['2026-12-02:0', 500]]);
  const previous = [
    { key: '2026-12-01:0', html: 'bloque-a' },
    { key: '2026-12-01:1', html: 'bloque-b' },
    { key: '2026-12-02:0', html: 'bloque-c' }
  ];
  const next = [
    { key: '2026-12-01:0', html: 'bloque-a' },
    { key: '2026-12-01:1', html: 'bloque-b-editado' },
    { key: '2026-12-03:0', html: 'bloque-d' }
  ];
  prune(previous, next, heights);
  assert.equal(heights.get('2026-12-01:0'), 640, 'el bloque intacto conserva su altura');
  assert.equal(heights.has('2026-12-01:1'), false, 'el bloque editado pierde su medición');
  assert.equal(heights.has('2026-12-02:0'), false, 'el bloque eliminado pierde su medición');
});


test('la virtualización conserva el bloque visible en la misma posición al cambiar alturas anteriores',()=>{
 const vm=require('node:vm');
 const capture=source.match(/function movementVirtualCaptureAnchor\(items,offsets,scrollY,contentTop\)\{[\s\S]*?\n  \}/)?.[0];
 const delta=source.match(/function movementVirtualAnchorDelta\(anchor,items,offsets,contentTop,scrollY\)\{[\s\S]*?\n  \}/)?.[0];
 assert.ok(capture,'debe existir captura del ancla visible');
 assert.ok(delta,'debe existir cálculo de restauración del ancla');
 const helpers=vm.runInNewContext('('+capture+') ; ('+delta+')');
 const captureAnchor=vm.runInNewContext('('+capture+')');
 const restoreDelta=vm.runInNewContext('('+delta+')');
 const previous=[{key:'day:0'},{key:'day:1'},{key:'day:2'}];
 const anchor=captureAnchor(previous,[0,500,1100,1700],750,100);
 assert.equal(anchor.key,'day:1');
 assert.equal(anchor.within,150);
 const next=[{key:'day:0'},{key:'day:1'},{key:'day:2'}];
 assert.equal(restoreDelta(anchor,next,[0,650,1250,1850],100,750),300);
 assert.equal(restoreDelta(anchor,[{key:'other'}],[0,600],100,750),0);
});

test('los cambios de movimientos restauran el ancla tras medir alturas y no reinician el scroll',()=>{
 assert.match(source,/movementVirtualPendingAnchor=content\?movementVirtualCaptureAnchor/);
 assert.match(source,/movementVirtualAnchorDelta\(movementVirtualPendingAnchor/);
 assert.match(source,/window\.scrollBy\(0,delta\)/);
 assert.doesNotMatch(source,/window\.scrollTo\(/);
});
