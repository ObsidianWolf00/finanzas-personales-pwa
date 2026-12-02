/* Etapa D2 — deudas y obligaciones. Funciones puras y fechas AAAA-MM-DD. */
(function(root){
'use strict';
const TYPES=new Set(['deuda_real','obligacion_confirmada','compromiso_condicionado']);
const CURRENCIES=new Set(['CUP','EUR','USD']);
const PRIORITIES=new Set(['alta','media','baja']);
const FREQUENCIES=new Set(['mensual','cada_n_dias']);
const pad=n=>String(n).padStart(2,'0');
function parseDate(s){
 if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(s||'')))throw new Error('La fecha debe tener formato AAAA-MM-DD.');
 const [y,m,d]=s.split('-').map(Number),x=new Date(Date.UTC(y,m-1,d));
 if(x.getUTCFullYear()!==y||x.getUTCMonth()!==m-1||x.getUTCDate()!==d)throw new Error('La fecha no existe.');
 return x;
}
function formatDate(d){return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())}
function addDays(s,n){const d=parseDate(s);d.setUTCDate(d.getUTCDate()+n);return formatDate(d)}
function addMonths(s,n,anchorDay){const d=parseDate(s),day=anchorDay||d.getUTCDate(),first=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,1)),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();return formatDate(new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),Math.min(day,last))))}
function validateDebt(state,debt){
 if(!debt||typeof debt!=='object')throw new Error('Los datos de la deuda no son válidos.');
 if(!String(debt.acreedor||'').trim())throw new Error('Indica el acreedor.');
 if(!TYPES.has(debt.tipo))throw new Error('Selecciona un tipo de deuda u obligación válido.');
 if(!CURRENCIES.has(debt.moneda))throw new Error('La moneda es obligatoria y debe ser CUP, EUR o USD.');
 if(!Number.isSafeInteger(debt.importe_original_minor)||debt.importe_original_minor<=0)throw new Error('El importe original debe ser positivo.');
 parseDate(debt.fecha_registro);
 if(debt.fecha_limite)parseDate(debt.fecha_limite);
 if(!PRIORITIES.has(debt.prioridad))throw new Error('Selecciona una prioridad válida.');
 if(debt.cuota_minor!=null){
  if(!Number.isSafeInteger(debt.cuota_minor)||debt.cuota_minor<=0)throw new Error('La cuota debe ser un importe positivo.');
  if(!FREQUENCIES.has(debt.cuota_frecuencia))throw new Error('Selecciona la frecuencia de la cuota.');
  parseDate(debt.cuota_proxima_fecha);
  if(debt.cuota_frecuencia==='cada_n_dias'&&(!Number.isInteger(debt.cuota_n_dias)||debt.cuota_n_dias<1||debt.cuota_n_dias>365))throw new Error('El intervalo de la cuota debe estar entre 1 y 365 días.');
  if(debt.cuota_frecuencia==='mensual'&&debt.cuota_dia_mes!=null&&(!Number.isInteger(debt.cuota_dia_mes)||debt.cuota_dia_mes<1||debt.cuota_dia_mes>31))throw new Error('El día mensual de la cuota no es válido.');
 }else if(debt.cuota_frecuencia||debt.cuota_proxima_fecha||debt.cuota_n_dias)throw new Error('Completa el importe de la cuota o elimina sus datos de frecuencia.');
 return true;
}
function saveDebt(state,debt){
 validateDebt(state,debt);
 const list=state.deudas||[],index=list.findIndex(x=>x.id===debt.id);
 if(debt.cuota_minor&&debt.cuota_frecuencia==='mensual'&&!debt.cuota_dia_mes)debt={...debt,cuota_dia_mes:parseDate(debt.cuota_proxima_fecha).getUTCDate()};
 if(index>=0){
  const old=list[index];
  if(old.estado==='cancelada')throw new Error('Una deuda cancelada no se puede editar.');
  const outstanding=root.FinanzasEngineV2.debtOutstanding(state,old.id);
  if(debt.importe_original_minor<old.importe_original_minor-outstanding)throw new Error('El importe original no puede quedar por debajo de los pagos ya realizados.');
  return {...state,deudas:list.map((x,i)=>i===index?{...x,...debt,actualizado_en:new Date().toISOString()}:x)};
 }
 const now=new Date().toISOString();
 return {...state,deudas:[...list,{...debt,estado:'activa',creado_en:debt.creado_en||now,actualizado_en:now}]};
}
function deriveDebt(state,debt,today,horizon){
 parseDate(today);parseDate(horizon);
 const actualOutstanding=root.FinanzasEngineV2.debtOutstanding(state,debt.id);
 const outstanding=debt.estado==='cancelada'?0:actualOutstanding;
 const paid=Math.max(0,debt.importe_original_minor-actualOutstanding);
 const status=debt.estado==='cancelada'?'cancelada':outstanding===0?'saldada':paid>0?'parcial':'pendiente';
 const informational=debt.tipo==='compromiso_condicionado';
 const overdue=!informational&&outstanding>0&&Boolean(debt.fecha_limite)&&debt.fecha_limite<today;
 const urgent=!informational&&outstanding>0&&Boolean(debt.fecha_limite)&&debt.fecha_limite<=horizon;
 const nextInstallments=debt.cuota_minor&&!informational&&!['cancelada','saldada'].includes(status)?installmentDates(debt,today,horizon,outstanding):[];
 return {...debt,saldo_pendiente_minor:outstanding,total_pagado_minor:paid,importe_condonado_minor:debt.estado==='cancelada'?actualOutstanding:0,estado_derivado:status,vencida:overdue,urgente:urgent,informativo:informational,proximas_cuotas:nextInstallments};
}
function installmentDates(debt,today,horizon,outstanding){
 if(!debt.cuota_minor||!debt.cuota_proxima_fecha)return [];
 const out=[];let date=debt.cuota_proxima_fecha,guard=0,remaining=outstanding;
 while(date<=horizon&&guard++<500&&remaining>0){
  if(date>=today){const amount=Math.min(debt.cuota_minor,remaining);out.push({fecha:date,importe_minor:amount});remaining-=amount;}
  date=debt.cuota_frecuencia==='mensual'?addMonths(date,1,debt.cuota_dia_mes):addDays(date,debt.cuota_n_dias);
 }
 return out;
}
function nextInstallmentDate(debt,date){
 return debt.cuota_frecuencia==='mensual'?addMonths(date,1,debt.cuota_dia_mes):addDays(date,debt.cuota_n_dias);
}
function cancelDebt(state,id,reason){
 const debt=(state.deudas||[]).find(x=>x.id===id);
 if(!debt||debt.estado==='cancelada')throw new Error('La deuda no existe o ya está cancelada.');
 if(!String(reason||'').trim())throw new Error('Indica el motivo de la condonación o cancelación.');
 return {...state,deudas:state.deudas.map(x=>x.id===id?{...x,estado:'cancelada',motivo_cancelacion:String(reason).trim(),cancelada_en:new Date().toISOString(),actualizado_en:new Date().toISOString()}:x)};
}
function registerPayment(state,id,details){
 const debt=(state.deudas||[]).find(x=>x.id===id);
 if(!debt||debt.estado==='cancelada'||debt.tipo==='compromiso_condicionado')throw new Error('Esta obligación no admite pagos.');
 const outstanding=root.FinanzasEngineV2.debtOutstanding(state,id);
 if(outstanding<=0)throw new Error('La deuda ya está saldada.');
 if(!Number.isSafeInteger(details.importe_minor)||details.importe_minor<=0)throw new Error('El importe pagado debe ser positivo.');
 if(details.importe_minor>outstanding)throw new Error('El pago supera el saldo pendiente.');
 const account=(state.cuentas||[]).find(x=>x.id===details.cuenta_id&&x.estado==='activa');
 if(!account||account.moneda!==debt.moneda)throw new Error('La cuenta debe estar activa y usar la moneda de la deuda.');
 parseDate(details.fecha);const today=details.hoy||(()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())})();parseDate(today);if(details.fecha>today)throw new Error('No puedes registrar un pago que todavía no has realizado.');
 let advance=false;
 if(debt.cuota_minor){
  if(details.importe_minor>=debt.cuota_minor)advance=true;
  else if(details.cuenta_como_cuota===undefined)return {requires_installment_confirmation:true,deuda_id:id,importe_minor:details.importe_minor,cuota_minor:debt.cuota_minor};
  else advance=Boolean(details.cuenta_como_cuota);
 }
 const movement={id:details.id,tipo:'pago_deuda',fecha:details.fecha,importe_minor:details.importe_minor,moneda:debt.moneda,descripcion:details.descripcion||('Pago a '+debt.acreedor),cuenta_id:account.id,deuda_id:id,estado:'vigente'};
 let next=root.FinanzasEngineV2.appendMovement(state,movement);
 if(advance){
  const previous=debt.cuota_proxima_fecha;
  const following=nextInstallmentDate(debt,previous);
  next={...next,movimientos:next.movimientos.map(m=>m.id===movement.id?{...m,cuota_proxima_fecha_previa:previous,cuota_proxima_fecha_siguiente:following}:m),deudas:next.deudas.map(d=>d.id===id?{...d,cuota_proxima_fecha:following,actualizado_en:new Date().toISOString()}:d)};
 }
 return next;
}
function commitments(state,today,horizon){
 parseDate(today);parseDate(horizon);let total=0;const items=[];
 for(const debt of state.deudas||[]){
  const d=deriveDebt(state,debt,today,horizon);
  if(d.moneda!=='CUP'||d.informativo||!['pendiente','parcial'].includes(d.estado_derivado))continue;
  let amount=0;
  if(d.urgente)amount=d.saldo_pendiente_minor;
  else if(d.cuota_minor)amount=d.proximas_cuotas.reduce((sum,x)=>sum+x.importe_minor,0);
  if(amount>0){total+=amount;items.push({deuda_id:d.id,acreedor:d.acreedor,importe_minor:amount,urgente:d.urgente,prioridad:d.prioridad,fecha_limite:d.fecha_limite||null})}
 }
 return {total_minor:total,items};
}
const api={validateDebt,saveDebt,deriveDebt,installmentDates,nextInstallmentDate,cancelDebt,registerPayment,commitments,addDays,addMonths,TYPES,FREQUENCIES,PRIORITIES};
root.FinanzasStageDDebtEngine=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
