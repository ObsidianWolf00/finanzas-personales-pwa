(function(root){
'use strict';
const $=id=>document.getElementById(id),E=()=>root.FinanzasStageGCategoryEngine;
let state=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function notify(message){if(root.showToast)root.showToast(message);else if(root.alert)root.alert(message)}
function persist(){try{root.FinanzasStorageV2.saveState(state)}catch(error){state=root.FinanzasStorageV2.readCurrent();render();throw error}render();root.refreshStageB?.();root.refreshStageGAlerts?.()}
function render(){
 const host=$('stageGCategories');if(!host)return;
 try{
  state=root.FinanzasStorageV2.readCurrent();if(!state){host.innerHTML='<div class="empty">No hay datos financieros disponibles.</div>';return}
  const linked={},natureCounts={};(state.movimientos||[]).forEach(m=>{if(m.categoria_id){linked[m.categoria_id]=(linked[m.categoria_id]||0)+1;if(m.estado!=='anulado'&&['esencial','importante','discrecional','extraordinario'].includes(m.naturaleza)){natureCounts[m.categoria_id]??={};natureCounts[m.categoria_id][m.naturaleza]=(natureCounts[m.categoria_id][m.naturaleza]||0)+1;}}});
  const natureLabels={esencial:'Esencial',importante:'Importante',discrecional:'Discrecional',extraordinario:'Extraordinario'};
  const suggestedNature=id=>{const counts=natureCounts[id]||{},winner=Object.entries(counts).sort((a,b)=>b[1]-a[1]||['esencial','importante','discrecional','extraordinario'].indexOf(a[0])-['esencial','importante','discrecional','extraordinario'].indexOf(b[0]))[0];return winner?('Más habitual: '+natureLabels[winner[0]]):'';};
  const active=state.categorias.filter(c=>c.estado==='activa').sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
  const archived=state.categorias.filter(c=>c.estado!=='activa').sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
  const card=(c,isArchived)=>{const nature=suggestedNature(c.id);return '<article class="goal-card category-card"><div class="goal-line"><strong>'+esc(c.nombre)+'</strong><span>'+(isArchived?'Archivada':'Activa')+'</span></div><div class="goal-meta"><span>'+(c.personalizada?'Personalizada':'Categoría inicial')+'</span><span>'+(linked[c.id]||0)+' movimiento(s)</span></div>'+(nature?'<p class="muted category-nature-suggestion">Naturaleza sugerida · '+esc(nature)+'</p>':'')+'<div class="v2-actions"><button type="button" class="text-button" data-category-rename="'+esc(c.id)+'">Renombrar</button>'+(isArchived?'<button type="button" class="text-button" data-category-restore="'+esc(c.id)+'">Restaurar</button>':'<button type="button" class="text-button" data-category-archive="'+esc(c.id)+'">Archivar</button>')+'</div></article>'};

  host.innerHTML='<div class="panel"><h3>Nueva categoría</h3><p class="muted">Las categorías organizan tus gastos. Puedes renombrarlas o archivarlas; nunca se eliminan permanentemente.</p><form id="stageGCategoryAdd" class="category-add-form"><label for="stageGCategoryName">Nombre<input id="stageGCategoryName" name="name" maxlength="60" required placeholder="Ej. Mascotas"></label><button class="button button-primary" type="submit">Añadir categoría</button></form></div><div class="section-head"><div><h3>Categorías activas</h3><p class="muted">Disponibles al registrar nuevos movimientos.</p></div></div>'+(active.map(c=>card(c,false)).join('')||'<div class="empty">No hay categorías activas.</div>')+'<div class="section-head"><div><h3>Categorías archivadas</h3><p class="muted">No aparecen en nuevos movimientos. Sus movimientos históricos conservan el identificador de categoría.</p></div></div>'+(archived.map(c=>card(c,true)).join('')||'<div class="empty">No hay categorías archivadas.</div>');
  $('stageGCategoryAdd').onsubmit=event=>{event.preventDefault();try{state=E().addCategory(state,$('stageGCategoryName').value).state;persist();notify('Categoría añadida.')}catch(error){notify(error.message)}};
  host.querySelectorAll('[data-category-rename]').forEach(button=>button.onclick=()=>{const c=state.categorias.find(x=>x.id===button.dataset.categoryRename);if(!c)return;const value=root.prompt('Nuevo nombre para «'+c.nombre+'»:',c.nombre);if(value===null)return;try{state=E().renameCategory(state,c.id,value).state;persist();notify('Categoría renombrada.')}catch(error){notify(error.message)}});
  host.querySelectorAll('[data-category-archive]').forEach(button=>button.onclick=()=>{const c=state.categorias.find(x=>x.id===button.dataset.categoryArchive);if(!c)return;if(!root.confirm('Archivar «'+c.nombre+'»? Los movimientos existentes conservarán su vínculo y la categoría podrá restaurarse.'))return;try{state=E().setCategoryStatus(state,c.id,'archivada').state;persist();notify('Categoría archivada.')}catch(error){notify(error.message)}});
  host.querySelectorAll('[data-category-restore]').forEach(button=>button.onclick=()=>{const c=state.categorias.find(x=>x.id===button.dataset.categoryRestore);if(!c)return;try{state=E().setCategoryStatus(state,c.id,'activa').state;persist();notify('Categoría restaurada.')}catch(error){notify(error.message)}});
 }catch(error){console.error('No se pudieron cargar las categorías:',error);host.innerHTML='<div class="note-card"><strong>No se pudieron cargar las categorías</strong><p>'+esc(error.message)+'</p></div>'}
}
root.initStageGCategories=render;root.refreshStageGCategories=render;
})(window);
