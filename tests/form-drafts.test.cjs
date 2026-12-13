const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const movement=fs.readFileSync('stage-b-ui.js','utf8');
const recurring=fs.readFileSync('stage-d-ui.js','utf8');
const debt=fs.readFileSync('stage-d-debt-ui.js','utf8');

function memoryStorage(){
 const values=new Map();
 return {values,setItem:(k,v)=>values.set(k,String(v)),getItem:k=>values.has(k)?values.get(k):null,removeItem:k=>values.delete(k)};
}

test('los borradores de movimientos restauran tipo y campos de una alta nueva',()=>{
 const start=movement.indexOf("  const MOVEMENT_DRAFT_PREFIX=");
 const end=movement.indexOf("  function persist()",start);
 assert.ok(start>=0&&end>start);
 const source=movement.slice(start,end)+';movementDraftActive=true;globalThis.api={saveMovementDraft,readMovementDraft,restoreMovementDraft,clearMovementDraft};';
 const controls={
  v2MovementForm:{querySelectorAll:()=>[controls.v2Type,controls.v2Date,controls.v2Description,controls.v2Amount,controls.v2EditId]},
  v2EditId:{id:'v2EditId',type:'hidden',value:''},
  v2Type:{id:'v2Type',type:'select-one',value:'gasto'},
  v2Date:{id:'v2Date',type:'date',value:'2026-12-13'},
  v2Description:{id:'v2Description',type:'text',value:'Compra pendiente'},
  v2Amount:{id:'v2Amount',type:'number',value:'125.50'}
 };
 const storage=memoryStorage(),context={window:{localStorage:storage},dialog:{close(){}},data:{movimientos:[]},$:id=>controls[id]||null};
 vm.runInNewContext(source,context);
 context.api.saveMovementDraft();
 const draft=context.api.readMovementDraft();
 assert.equal(draft.type,'gasto');
 controls.v2Description.value='';
 controls.v2Amount.value='';
 assert.equal(context.api.restoreMovementDraft(draft),true);
 assert.equal(controls.v2Description.value,'Compra pendiente');
 assert.equal(controls.v2Amount.value,'125.50');
 context.api.clearMovementDraft();
 assert.equal(context.api.readMovementDraft(),null);
 const existing={id:'movement-1',tipo:'gasto',fecha:'2026-12-13',descripcion:'Original'};
 context.data.movimientos.push(existing);
 controls.v2EditId.value=existing.id;
 controls.v2Description.value='Descripción modificada';
 context.api.saveMovementDraft();
 assert.equal(context.api.readMovementDraft(existing).fields.v2Description.value,'Descripción modificada');
 assert.equal(context.api.readMovementDraft({...existing,descripcion:'Actualizada en otro lugar'}),null);
});

test('los borradores recurrentes se restauran solo si el registro base sigue intacto',()=>{
 const start=recurring.indexOf("const RECURRING_DRAFT_PREFIX=");
 const end=recurring.indexOf("function open(r,options={})",start);
 assert.ok(start>=0&&end>start);
 const source='let editing=null;'+recurring.slice(start,end)+';globalThis.api={saveRecurringDraft,restoreRecurringDraft,clearRecurringDraft};';
 const storage=memoryStorage(),context={window:{localStorage:storage}};
 vm.runInNewContext(source,context);
 const record={id:'rec-1',nombre:'Gimnasio',importe_minor:200000};
 const form={elements:[{name:'nombre',type:'text',value:'Gimnasio'},{name:'importe',type:'number',value:'2000'}]};
 context.api.saveRecurringDraft(form,record);
 const restored={elements:[{name:'nombre',type:'text',value:''},{name:'importe',type:'number',value:''}]};
 assert.equal(context.api.restoreRecurringDraft(restored,record),true);
 assert.equal(restored.elements[1].value,'2000');
 assert.equal(context.api.restoreRecurringDraft(restored,{...record,importe_minor:210000}),false);
 assert.equal(storage.values.has('finanzas.recurring.draft.v1.rec-1'),false);
});

test('los borradores de deudas se restauran y se eliminan al cancelar',()=>{
 const start=debt.indexOf("const DEBT_DRAFT_PREFIX=");
 const end=debt.indexOf("function open(d){",start);
 assert.ok(start>=0&&end>start);
 const source='let editing=null;'+debt.slice(start,end)+';globalThis.api={saveDebtDraft,restoreDebtDraft,clearDebtDraft};';
 const storage=memoryStorage(),context={window:{localStorage:storage}};
 vm.runInNewContext(source,context);
 const record={id:'debt-1',acreedor:'Amigo',importe_original_minor:16000};
 const form={elements:[{name:'acreedor',type:'text',value:'Amigo'},{name:'importe',type:'number',value:'160'}]};
 context.api.saveDebtDraft(form,record);
 const restored={elements:[{name:'acreedor',type:'text',value:''},{name:'importe',type:'number',value:''}]};
 assert.equal(context.api.restoreDebtDraft(restored,record),true);
 assert.equal(restored.elements[1].value,'160');
 context.api.clearDebtDraft(record.id);
 assert.equal(storage.values.has('finanzas.debt.draft.v1.debt-1'),false);
});

test('los tres formularios guardan cambios y eliminan el borrador al guardar o cancelar',()=>{
 assert.ok(movement.includes("movementForm.addEventListener('input',saveMovementDraft)"));
 assert.ok(movement.includes("movementForm.addEventListener('change',saveMovementDraft)"));
 assert.ok(movement.includes("if(movementDraftActive)clearMovementDraft(id||null);"));
 assert.ok(movement.includes("function cancelMovementDialog(){"));
 assert.ok(movement.includes("clearMovementDraft($('v2EditId')?.value||null);"));
 assert.ok(recurring.includes("recurringForm.addEventListener('input'"));
 assert.ok(recurring.includes("recurringForm.addEventListener('change'"));
 assert.ok(recurring.includes("clearRecurringDraft(draftId)"));
 assert.ok(debt.includes("debtForm.addEventListener('input'"));
 assert.ok(debt.includes("debtForm.addEventListener('change'"));
 assert.ok(debt.includes("clearDebtDraft(draftId)"));
});

test('los módulos que incorporan borradores mantienen sintaxis JavaScript válida',()=>{
 for(const source of [movement,recurring,debt])assert.doesNotThrow(()=>new vm.Script(source));
});

test('el formulario de movimientos usa pantalla completa con acciones fijas y zona desplazable',()=>{
 assert.ok(movement.includes("dialog.className = 'dialog movement-entry-dialog'"));
 assert.ok(movement.includes('class="movement-entry-scroll"'));
 assert.ok(movement.includes('class="dialog-actions movement-entry-actions"'));
 const styles=fs.readFileSync('styles.css','utf8');
 assert.match(styles,/\.movement-entry-dialog\s*\{[^}]*position:\s*fixed/s);
 assert.match(styles,/\.movement-entry-scroll\s*\{[^}]*overflow-y:\s*auto/s);
 assert.match(styles,/\.movement-entry-actions\s*\{[^}]*flex:\s*0 0 auto/s);
 assert.match(styles,/@media\(max-width:360px\)/);
});

test('el asistente de recurrentes no restaura el borrador de alta normal',()=>{
 assert.ok(recurring.includes("window.openStageDRecurringFromAssistant="));
 assert.match(recurring,/window\.openStageDRecurringFromAssistant=[\s\S]*?open\(null,\{restoreDraft:false\}\)/);
});
