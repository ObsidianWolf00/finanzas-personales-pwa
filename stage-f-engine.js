/* Etapa F — ciclo de vida de objetivos y reservas.
 * Motor puro: no accede al DOM ni al almacenamiento.
 */
(function(root){
'use strict';
function assertState(state){
 if(!state||!Array.isArray(state.asignaciones)||!Array.isArray(state.movimientos))throw new Error('El estado financiero no contiene asignaciones y movimientos válidos.');
 if(!root.FinanzasEngineV2)throw new Error('No está disponible el motor financiero v2.0.');
}
function findGoal(state,id){
 const goal=state.asignaciones.find(x=>x.id===id&&x.tipo==='objetivo');
 if(!goal)throw new Error('No se encontró el objetivo indicado.');
 if(['cancelada','archivada'].includes(goal.estado))throw new Error('El objetivo ya está cancelado o archivado.');
 return goal;
}
function balanceOf(state,id){
 return root.FinanzasEngineV2.calculateBalances(state).asignaciones[id]||0;
}
function stamp(){return new Date().toISOString()}\nfunction localDateString(date=new Date()){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')}
function recordGoalEvent(goal,type,details={}){
 const event={id:uuid(),tipo:type,fecha:details.fecha||localDateString(),...details};
 return [...(goal.historial_estado||[]),event];
}
function uuid(){
 return root.crypto?.randomUUID?root.crypto.randomUUID():'stage-f-'+Date.now()+'-'+Math.random().toString(36).slice(2);
}
function setGoalStatus(state,id,status){
 assertState(state);
 const goal=findGoal(state,id),allowed=['activa','pausada','cumplida'];
 if(!allowed.includes(status))throw new Error('Estado de objetivo no admitido.');
 if(status==='pausada'&&goal.estado!=='activa')throw new Error('Solo se puede pausar un objetivo activo.');
 if(status==='activa'&&goal.estado!=='pausada')throw new Error('Solo se puede reanudar un objetivo pausado.');
 if(status==='cumplida'){
  const balance=balanceOf(state,id);
  if(!goal.meta_minor||balance<goal.meta_minor)throw new Error('El objetivo todavía no alcanza su meta.');
 }
 return {...state,asignaciones:state.asignaciones.map(x=>x.id===id?{...x,estado:status,historial_estado:recordGoalEvent(x,status==='pausada'?'pausado':status==='cumplida'?'cumplido':'reanudad'),actualizado_en:stamp()}:x)};
}
function updateGoal(state,id,changes){
 assertState(state);
 const goal=findGoal(state,id);
 if(!['activa','pausada'].includes(goal.estado))throw new Error('Solo se pueden editar objetivos activos o pausados.');
 const next={};
 if(changes.nombre!==undefined){
  const name=String(changes.nombre).trim();
  if(!name||name.length>80)throw new Error('El nombre debe contener entre 1 y 80 caracteres.');
  next.nombre=name;
 }
 if(changes.meta_minor!==undefined){
  if(!Number.isSafeInteger(changes.meta_minor)||changes.meta_minor<0)throw new Error('La meta debe ser un importe no negativo en unidades menores.');
  next.meta_minor=changes.meta_minor;
  if(next.meta_minor>0&&balanceOf(state,id)>=next.meta_minor)next.estado='cumplida';
  else if(goal.estado==='cumplida')next.estado='activa';
 }
 if(changes.prioridad!==undefined){
  if(!['alta','media','baja'].includes(changes.prioridad))throw new Error('Prioridad no válida.');
  next.prioridad=changes.prioridad;
 }
 if(changes.fecha_objetivo!==undefined){
  if(changes.fecha_objetivo!==null){if(root.FinanzasStageCEngine?.parseDate)root.FinanzasStageCEngine.parseDate(changes.fecha_objetivo);else if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(changes.fecha_objetivo))throw new Error('La fecha objetivo debe tener formato AAAA-MM-DD.');}
  next.fecha_objetivo=changes.fecha_objetivo;
 }
 return {...state,asignaciones:state.asignaciones.map(x=>x.id===id?{...x,...next,historial_estado:recordGoalEvent(x,'editado'),actualizado_en:stamp()}:x)};
}
function appendAllocationMovement(state,type,goal,amount,description,date,id){
 return root.FinanzasEngineV2.appendMovement(state,{id:id||uuid(),tipo:type,fecha:date||localDateString(),importe_minor:amount,moneda:goal.moneda,descripcion:description,asignacion_id:goal.id,estado:'vigente'});
}
function cancelGoal(state,id,destination,details={}){
 assertState(state);
 const goal=findGoal(state,id),balance=balanceOf(state,id);
 const allowed=['ahorro_libre','ahorro_largo_plazo','fondo_emergencia','liberar','objetivo'];
 if(!allowed.includes(destination))throw new Error('Debes elegir un destino válido para el dinero del objetivo.');
 let target=null;
 if(destination==='objetivo'){
  target=state.asignaciones.find(x=>x.id===details.target_id&&x.tipo==='objetivo'&&x.estado==='activa');
  if(!target||target.id===goal.id)throw new Error('Selecciona otro objetivo activo como destino.');
 }else if(destination!=='liberar'){
  target=state.asignaciones.find(x=>x.tipo===destination&&x.moneda===goal.moneda&&!['cancelada','archivada'].includes(x.estado));
  if(!target)throw new Error('No existe una asignación activa para el destino elegido.');
 }
 if(target&&target.moneda!==goal.moneda)throw new Error('No se puede reasignar dinero entre monedas distintas.');
 let next=state;
 if(balance>0){
  next=appendAllocationMovement(next,'retirada',goal,balance,'Cancelación de objetivo: '+goal.nombre,details.fecha,details.withdrawal_id);
  if(target)next=appendAllocationMovement(next,'aportacion',target,balance,'Reasignación desde objetivo: '+goal.nombre,details.fecha,details.contribution_id);
 }
 next={...next,asignaciones:next.asignaciones.map(x=>x.id===id?{...x,estado:'cancelada',cancelacion:{fecha:details.fecha||localDateString(),destino:destination,importe_minor:balance,destino_asignacion_id:target?.id||null},historial_estado:recordGoalEvent(x,'cancelado',{fecha:details.fecha||localDateString(),destino:destination,importe_minor:balance,destino_asignacion_id:target?.id||null}),actualizado_en:stamp()}:x)};
 return {state:next,importe_minor:balance,destino:destination,destino_asignacion_id:target?.id||null};
}
function useGoalForPurpose(state,id,details={}){
 assertState(state);
 const goal=findGoal(state,id),balance=balanceOf(state,id);
 const amount=details.importe_minor??balance;
 if(!Number.isSafeInteger(amount)||amount<=0||amount>balance)throw new Error('El importe a utilizar debe ser positivo y no superar el saldo reservado.');
 if(goal.meta_minor>0&&balance<goal.meta_minor&&goal.estado!=='cumplida')throw new Error('El objetivo aún no ha alcanzado su meta.');
 let next=appendAllocationMovement(state,'retirada',goal,amount,'Uso del objetivo: '+goal.nombre,details.fecha,details.withdrawal_id);
 const remains=balance-amount;
 next={...next,asignaciones:next.asignaciones.map(x=>x.id===id?{...x,estado:goal.meta_minor>0&&balance>=goal.meta_minor?'cumplida':x.estado,ultimo_uso:{fecha:details.fecha||localDateString(),importe_minor:amount},historial_estado:recordGoalEvent(x,'uso',{fecha:details.fecha||localDateString(),importe_minor:amount}),actualizado_en:stamp()}:x)};
 return {state:next,importe_minor:amount,moneda:goal.moneda,nombre:goal.nombre,saldo_restante_minor:remains};
}
function archiveGoal(state,id){
 assertState(state);
 const goal=state.asignaciones.find(x=>x.id===id&&x.tipo==='objetivo');
 if(!goal||goal.estado==='archivada')throw new Error('No se encontró el objetivo indicado.');
 const balance=balanceOf(state,id);
 if(balance!==0)throw new Error('No se puede archivar un objetivo con dinero reservado. Cancélalo y elige el destino del saldo.');
 if(!['cancelada','cumplida'].includes(goal.estado))throw new Error('Primero completa o cancela el objetivo.');
 if(goal.estado==='cumplida'&&!goal.ultimo_uso)throw new Error('Para archivar un objetivo cumplido, primero utiliza su reserva mediante «Usar para el fin».');
 const archiveReason=goal.estado==='cancelada'?'cancelled':'completed_used',archivedAt=stamp();
 return {...state,asignaciones:state.asignaciones.map(x=>x.id===id?{...x,estado:'archivada',archive_reason:archiveReason,archived_from_status:goal.estado,archived_at:archivedAt,historial_estado:recordGoalEvent(x,'archivado',{fecha:archivedAt.slice(0,10),motivo:archiveReason}),actualizado_en:archivedAt}:x)};
}
function syncGoalCompletion(state){
 assertState(state);
 const balances=root.FinanzasEngineV2.calculateBalances(state).asignaciones;
 let changed=false;
 const allocations=state.asignaciones.map(x=>{
  if(x.tipo!=='objetivo'||x.estado!=='activa'||!x.meta_minor||(balances[x.id]||0)<x.meta_minor)return x;
  changed=true;return {...x,estado:'cumplida',historial_estado:recordGoalEvent(x,'cumplido'),actualizado_en:stamp()};
 });
 return changed?{...state,asignaciones:allocations}:state;
}
const api={balanceOf,setGoalStatus,updateGoal,cancelGoal,useGoalForPurpose,archiveGoal,syncGoalCompletion};
root.FinanzasStageFEngine=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
