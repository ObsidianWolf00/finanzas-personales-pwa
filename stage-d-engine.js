/* Motor puro de gastos recurrentes v2.0. Las ocurrencias son derivadas. */
(function(root){
'use strict';
const FREQUENCIES=new Set(['diaria','laboral','semanal','mensual','anual','cada_n_dias','cada_periodo']);
const STATES=new Set(['previsto','activo','pausado','finalizado']);
const CURRENCIES=new Set(['CUP','EUR','USD']);
const pad=n=>String(n).padStart(2,'0');
function parseDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||'')))throw new Error('Fecha no válida.');const [y,m,d]=s.split('-').map(Number);const x=new Date(Date.UTC(y,m-1,d));if(x.getUTCFullYear()!==y||x.getUTCMonth()!==m-1||x.getUTCDate()!==d)throw new Error('La fecha no existe.');return x}
function fmt(d){return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())}
function addDays(s,n){const d=parseDate(s);d.setUTCDate(d.getUTCDate()+n);return fmt(d)}
function addMonthsDay(s,months,day){const d=parseDate(s),first=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+months,1)),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();return fmt(new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),Math.min(day,last))))}
function weeklyDateOnOrAfter(r,from){
 const target=Number(r.dia_semana),current=parseDate(from).getUTCDay()||7;
 if(!Number.isInteger(target)||target<1||target>7)throw new Error('El día semanal debe estar entre lunes y domingo.');
 return addDays(from,(target-current+7)%7);
}
function occurrenceDueDate(r){return r.frecuencia==='semanal'?weeklyDateOnOrAfter(r,r.proxima_fecha):r.proxima_fecha}
function nextDate(r,from){
 if(r.frecuencia==='diaria')return addDays(from,1);
 if(r.frecuencia==='laboral'){let d=from;do{d=addDays(d,1)}while(!isWorkDay({config:root.__stageDConfig||{dias_laborales:[1,2,3,4,5]}},d));return d}
 if(r.frecuencia==='semanal')return addDays(weeklyDateOnOrAfter(r,from),7);
 if(r.frecuencia==='mensual')return addMonthsDay(from,1,Number(r.dia_mes||parseDate(from).getUTCDate()));
 if(r.frecuencia==='anual'){const d=parseDate(from),y=d.getUTCFullYear()+1,m=d.getUTCMonth()+1,day=Number(r.dia_mes||d.getUTCDate()),last=new Date(Date.UTC(y,m,0)).getUTCDate();return fmt(new Date(Date.UTC(y,m-1,Math.min(day,last))))}
 if(r.frecuencia==='cada_n_dias')return addDays(from,Number(r.n_dias));
 if(r.frecuencia==='cada_periodo')return addDays(from,1);
 throw new Error('Frecuencia no reconocida.');
}
function isWorkDay(state,date){const ex=(state.config.excepciones_laborales||[]).filter(x=>date>=x.fecha_inicio&&date<=x.fecha_fin);if(ex.length)return ex[ex.length-1].tipo==='trabajado';const day=parseDate(date).getUTCDay()||7;return (state.config.dias_laborales||[1,2,3,4,5]).includes(day)}
function validateRecurring(state,r){
 if(!r||typeof r!=='object')throw new Error('Datos del recurrente no válidos.');
 if(!String(r.nombre||'').trim())throw new Error('Indica un nombre.');
 if(!Number.isSafeInteger(r.importe_minor)||r.importe_minor<=0)throw new Error('El importe debe ser mayor que cero.');
 if(!CURRENCIES.has(r.moneda))throw new Error('Moneda no válida.');
 if(!FREQUENCIES.has(r.frecuencia))throw new Error('Frecuencia no válida.');
 if(!STATES.has(r.estado))throw new Error('Estado no válido.');
 if(!['esencial','importante','discrecional','extraordinario'].includes(r.naturaleza))throw new Error('Naturaleza no válida.');
 if(!state.categorias.some(c=>c.id===r.categoria_id&&c.estado==='activa'))throw new Error('Selecciona una categoría activa.');
 parseDate(r.proxima_fecha);
 if(r.frecuencia==='cada_n_dias'&&(!Number.isInteger(r.n_dias)||r.n_dias<1||r.n_dias>365))throw new Error('El intervalo debe estar entre 1 y 365 días.');
 if(r.frecuencia==='semanal'&&(!Number.isInteger(r.dia_semana)||r.dia_semana<1||r.dia_semana>7))throw new Error('Selecciona un día de la semana.');
 if(['mensual','anual'].includes(r.frecuencia)&&(!Number.isInteger(r.dia_mes)||r.dia_mes<1||r.dia_mes>31))throw new Error('El día del mes debe estar entre 1 y 31.');
 if(!Number.isFinite(Number(r.variabilidad_pct||0))||Number(r.variabilidad_pct||0)<0||Number(r.variabilidad_pct||0)>100)throw new Error('La variabilidad debe estar entre 0 y 100 %.');
 if(r.cuenta_habitual_id){const a=state.cuentas.find(x=>x.id===r.cuenta_habitual_id&&x.estado==='activa');if(!a||a.moneda!==r.moneda)throw new Error('La cuenta habitual debe estar activa y usar la misma moneda.')}
 return true;
}
function saveRecurring(state,r){validateRecurring(state,r);const list=state.recurrentes||[],idx=list.findIndex(x=>x.id===r.id),now=new Date().toISOString();if(idx>=0)return {...state,recurrentes:list.map((x,i)=>i===idx?{...x,...r,actualizado_en:now}:x)};return {...state,recurrentes:[...list,{...r,creado_en:r.creado_en||now,actualizado_en:now}]}}
function setState(state,id,next){if(!STATES.has(next))throw new Error('Estado no válido.');if(!(state.recurrentes||[]).some(x=>x.id===id))throw new Error('Recurrente no encontrado.');return {...state,recurrentes:state.recurrentes.map(x=>x.id===id?{...x,estado:next,actualizado_en:new Date().toISOString()}:x)}}
function hasPayment(state,r,date){return (state.movimientos||[]).some(m=>m.estado!=='anulado'&&m.tipo==='gasto'&&m.recurrente_id===r.id&&(m.proxima_fecha_cubierta||m.fecha)===date)}
function hasSkipped(state,r,date){return (state.historial_recurrentes||[]).some(x=>x.recurrente_id===r.id&&x.fecha===date&&x.estado==='omitida')}
function hasConfirmed(state,r,date){return (state.ocurrencias_confirmadas||[]).some(x=>x.recurrente_id===r.id&&x.fecha===date)}
function occurrence(r,date,overdue,confirmed=false){return {recurrente_id:r.id,nombre:r.nombre,fecha:date,importe_minor:Math.round(r.importe_minor*(1+Number(r.variabilidad_pct||0)/100)),importe_base_minor:r.importe_minor,moneda:r.moneda,estado:r.estado,naturaleza:r.naturaleza,categoria_id:r.categoria_id,vencida:Boolean(overdue),confirmada:Boolean(confirmed)}}
function calculateOccurrences(state,today,horizon){
 parseDate(today);parseDate(horizon);if(horizon<today)throw new Error('El horizonte no puede ser anterior a hoy.');const out=[];
 for(const r of state.recurrentes||[]){if(r.estado!=='activo')continue;
  if(r.frecuencia==='cada_periodo'){
   const periods=(state.periodos||[]).filter(p=>p.inicio>=r.proxima_fecha&&p.inicio<=horizon).sort((a,b)=>a.inicio.localeCompare(b.inicio));
   for(const period of periods){const date=period.inicio;if(!hasPayment(state,r,date)&&!hasSkipped(state,r,date))out.push(occurrence(r,date,date<today,hasConfirmed(state,r,date)));}
   continue;
  }
  if(r.frecuencia==='diaria'||r.frecuencia==='laboral'){const start=r.proxima_fecha>addDays(today,-365)?r.proxima_fecha:addDays(today,-365);for(let d=start;d<=horizon;d=addDays(d,1)){if(r.frecuencia==='laboral'&&!isWorkDay(state,d))continue;if(d<today&&!hasPayment(state,r,d)&&!hasSkipped(state,r,d))out.push(occurrence(r,d,true,hasConfirmed(state,r,d)));else if(d>=today&&d<=horizon&&!hasPayment(state,r,d)&&!hasSkipped(state,r,d))out.push(occurrence(r,d,false))}}
  else{let due=occurrenceDueDate(r),guard=0;if(due<today){if(!hasPayment(state,r,due)&&!hasSkipped(state,r,due))out.push(occurrence(r,due,true,hasConfirmed(state,r,due)));continue}while(due<=horizon&&guard++<500){if(!hasPayment(state,r,due))out.push(occurrence(r,due,false,hasConfirmed(state,r,due)));due=nextDate(r,due)}}
 }
 return out.sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.nombre.localeCompare(b.nombre));
}
function monthlyEstimate(r,config){const weeks=(config.dias_laborales||[1,2,3,4,5]).length,base=r.importe_minor*(1+Number(r.variabilidad_pct||0)/100),factors={diaria:30,laboral:weeks*52/12,semanal:52/12,mensual:1,anual:1/12,cada_n_dias:30/Number(r.n_dias),cada_periodo:1};return Math.round(base*factors[r.frecuencia])}
function confirmOccurrence(state,id,today,occurrenceDate){const r=(state.recurrentes||[]).find(x=>x.id===id);if(!r||r.estado!=='activo')throw new Error('El recurrente no está activo.');const date=occurrenceDate||r.proxima_fecha;parseDate(date);if(date>=today)throw new Error('Solo puedes confirmar una ocurrencia vencida.');if(hasPayment(state,r,date)||hasSkipped(state,r,date))throw new Error('La ocurrencia ya está resuelta.');if(hasConfirmed(state,r,date))return state;const item={recurrente_id:id,fecha:date,nombre:r.nombre,importe_minor:r.importe_minor,moneda:r.moneda,confirmada_en:new Date().toISOString()};return {...state,ocurrencias_confirmadas:[...(state.ocurrencias_confirmadas||[]),item]}}
function skipOccurrence(state,id,today,occurrenceDate){const r=(state.recurrentes||[]).find(x=>x.id===id);if(!r||r.estado!=='activo')throw new Error('El recurrente no está activo.');const periodDates=r.frecuencia==='cada_periodo'?(state.periodos||[]).filter(p=>p.inicio>=r.proxima_fecha).map(p=>p.inicio).sort():[];const date=occurrenceDate||(r.frecuencia==='cada_periodo'?periodDates[0]:r.proxima_fecha);if(!date)throw new Error('No hay una ocurrencia de período pendiente.');parseDate(date);if(date>=today)throw new Error('Solo puedes omitir una ocurrencia vencida.');if(hasPayment(state,r,date)||hasSkipped(state,r,date))throw new Error('La ocurrencia ya está resuelta.');const item={id:'skip-'+Date.now()+'-'+Math.random().toString(16).slice(2),recurrente_id:id,fecha:date,importe_minor:r.importe_minor,moneda:r.moneda,nombre:r.nombre,estado:'omitida',creado_en:new Date().toISOString()};let next={...state,historial_recurrentes:[...(state.historial_recurrentes||[]),item]};if(r.frecuencia==='cada_periodo'&&date===periodDates[0])next={...next,recurrentes:next.recurrentes.map(x=>x.id===id?{...x,proxima_fecha:addDays(date,1),actualizado_en:new Date().toISOString()}:x)};else if(!['diaria','laboral','cada_periodo'].includes(r.frecuencia)&&date===occurrenceDueDate(r))next={...next,recurrentes:next.recurrentes.map(x=>x.id===id?{...x,proxima_fecha:nextDate(x,date),actualizado_en:new Date().toISOString()}:x)};return next}
function applyPayment(state,id,details){
 const r=(state.recurrentes||[]).find(x=>x.id===id);
 if(!r||r.estado!=='activo')throw new Error('El recurrente no está activo.');
 const a=(state.cuentas||[]).find(x=>x.id===details.cuenta_id&&x.estado==='activa');
 if(!a||a.moneda!==r.moneda)throw new Error('La cuenta debe estar activa y usar la moneda del recurrente.');
 if(!Number.isSafeInteger(details.importe_minor)||details.importe_minor<=0)throw new Error('El importe pagado debe ser positivo.');
 parseDate(details.fecha);const today=details.hoy||(()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())})();parseDate(today);if(details.fecha>today)throw new Error('No puedes registrar un pago que todavía no has realizado.');
 const daily=['diaria','laboral'].includes(r.frecuencia),periodBased=r.frecuencia==='cada_periodo';
 const periodDates=periodBased?(state.periodos||[]).filter(p=>p.inicio>=r.proxima_fecha).map(p=>p.inicio).sort():[];
 const due=periodBased?periodDates[0]:(daily?today:occurrenceDueDate(r));
 if(!due)throw new Error('No hay un nuevo período de cobro pendiente para este recurrente.');
 const covered=details.ocurrencia_fecha||due;
 parseDate(covered);
 if(daily){if(covered<r.proxima_fecha)throw new Error('Selecciona una ocurrencia igual o posterior al inicio del recurrente.');if(r.frecuencia==='laboral'&&!isWorkDay(state,covered))throw new Error('La fecha seleccionada no es un día laboral programado.')}
 else if(periodBased){if(!periodDates.includes(covered))throw new Error('Selecciona una fecha de inicio de período de cobro pendiente.')}
 else if(covered<due)throw new Error('La ocurrencia seleccionada ya no está pendiente.');
 if(!daily&&!periodBased){
  let candidate=due,guard=0,found=false;
  while(candidate<=covered&&guard++<500){if(candidate===covered){found=true;break;}candidate=nextDate(r,candidate);}
  if(!found)throw new Error('La fecha seleccionada no corresponde a una ocurrencia futura de este recurrente.');
 }
 if(hasPayment(state,r,covered))throw new Error('Esa ocurrencia ya tiene un pago vinculado.');
 const m={id:details.id,tipo:'gasto',fecha:details.fecha,importe_minor:details.importe_minor,moneda:r.moneda,descripcion:details.descripcion||r.nombre,cuenta_id:a.id,categoria_id:r.categoria_id,naturaleza:r.naturaleza,estado:'vigente',recurrente_id:r.id,proxima_fecha_cubierta:covered};
 if(!daily)m.proxima_fecha_previa=r.proxima_fecha;
 let next=root.FinanzasEngineV2.appendMovement(state,m);
 if(!daily&&covered===due)next={...next,recurrentes:next.recurrentes.map(x=>x.id===id?{...x,proxima_fecha:periodBased?addDays(covered,1):nextDate(x,covered),actualizado_en:new Date().toISOString()}:x)};
 return next;
}
function linkExistingPayment(state,id,movementId,todayValue,occurrenceDate){
 const r=(state.recurrentes||[]).find(x=>x.id===id);
 if(!r||r.estado!=='activo')throw new Error('El recurrente no está activo.');
 const m=(state.movimientos||[]).find(x=>x.id===movementId);
 if(!m||m.estado==='anulado'||m.tipo!=='gasto')throw new Error('Selecciona un gasto vigente.');
 if(m.recurrente_id)throw new Error('Este gasto ya está vinculado a un recurrente.');
 if(m.moneda!==r.moneda)throw new Error('La moneda del gasto no coincide con la del recurrente.');
 const today=todayValue||(()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())})();parseDate(today);
 if(m.fecha>today)throw new Error('No puedes vincular un gasto con fecha futura.');
 const daily=['diaria','laboral'].includes(r.frecuencia),periodBased=r.frecuencia==='cada_periodo';
 const periodDates=periodBased?(state.periodos||[]).filter(p=>p.inicio>=r.proxima_fecha).map(p=>p.inicio).sort():[];
 const due=periodBased?periodDates[0]:(daily?today:occurrenceDueDate(r));
 if(!due)throw new Error('No hay un nuevo período de cobro pendiente para este recurrente.');
 const covered=occurrenceDate||due;
 parseDate(covered);
 if(daily){if(covered<r.proxima_fecha)throw new Error('Selecciona una ocurrencia igual o posterior al inicio del recurrente.');if(r.frecuencia==='laboral'&&!isWorkDay(state,covered))throw new Error('La fecha seleccionada no es un día laboral programado.')}
 else if(periodBased){if(!periodDates.includes(covered))throw new Error('Selecciona una fecha de inicio de período de cobro pendiente.')}
 else if(covered<due)throw new Error('La ocurrencia seleccionada ya no está pendiente.');
 if(!daily&&!periodBased){
  let candidate=due,guard=0,found=false;
  while(candidate<=covered&&guard++<500){if(candidate===covered){found=true;break;}candidate=nextDate(r,candidate);}
  if(!found)throw new Error('La fecha seleccionada no corresponde a una ocurrencia futura de este recurrente.');
  if(covered===due&&m.fecha<due)throw new Error('El gasto debe haberse realizado en la fecha de la ocurrencia o después.');
 }
 if(hasPayment(state,r,covered))throw new Error('Esa ocurrencia ya tiene un pago vinculado.');
 let updated={...m,recurrente_id:r.id,proxima_fecha_cubierta:covered};
 let next={...state,movimientos:state.movimientos.map(x=>x.id===m.id?updated:x)};
 if(!daily){
  updated={...updated,proxima_fecha_previa:r.proxima_fecha,proxima_fecha_cubierta:covered};
  next={...next,movimientos:next.movimientos.map(x=>x.id===m.id?updated:x)};
  if(covered===due)next={...next,recurrentes:next.recurrentes.map(x=>x.id===r.id?{...x,proxima_fecha:periodBased?addDays(covered,1):nextDate(x,covered),actualizado_en:new Date().toISOString()}:x)};
 }
 return next;
}
const api={validateRecurring,saveRecurring,setState,calculateOccurrences,monthlyEstimate,skipOccurrence,confirmOccurrence,applyPayment,linkExistingPayment,addDays,nextDate,weeklyDateOnOrAfter,isWorkDay,FREQUENCIES,STATES};
root.FinanzasStageDEngine=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
