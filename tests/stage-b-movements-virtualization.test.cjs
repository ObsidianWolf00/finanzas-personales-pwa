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
  assert.match(source, /movementVirtualRebuildOffsets\(\);movementVirtualRender\(\)/);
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
  const helper = source.match(/function movementVirtualPruneHeights\\(previous,next,heights\\)\\{[\\s\\S]*?\\n  \\}/)?.[0];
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
