const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ui=fs.readFileSync(path.join(__dirname,'..','stage-c-ui.js'),'utf8');
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');

test('el registro de un nuevo cobro detecta ocurrencias vencidas antes del resumen',()=>{
 assert.match(ui,/calculateOccurrences\(data,today\(\),today\(\)\)\.filter\(item=>item\.vencida&&!item\.confirmada\)/);
 assert.match(ui,/if\(overdue\.length\)showOverdueDecision/);
 assert.match(ui,/showOverdueDecision\(data,overdue,action=>\{[\s\S]*?return \{\.\.\.result,state:data\};\}\)/);\n assert.match(ui,/if\(outcome\)showPeriodTransition\(outcome\)/);
});

test('la decisión permite mantener o registrar como omitidas todas las ocurrencias vencidas',()=>{
 assert.match(ui,/Confirmar y mantener/);
 assert.match(ui,/Omitir vencidas/);
 assert.match(ui,/skipOccurrence\(next,item\.recurrente_id,today\(\),item\.fecha\)/);
 assert.match(ui,/confirmOccurrence\(next,item\.recurrente_id,today\(\),item\.fecha\)/);
 assert.match(ui,/item\.vencida&&!item\.confirmada/);
 assert.match(ui,/data=next;persist\(\)/);
});

test('la decisión sobre vencidas no se puede cerrar accidentalmente con Atrás',()=>{
 assert.match(ui,/dlg\.dataset\.requiredDecision='true'/);
 assert.match(ui,/dlg\.addEventListener\('cancel',event=>event\.preventDefault\(\)/);
 assert.match(app,/if\(dialog\.dataset\.requiredDecision==='true'\)return/);
});
