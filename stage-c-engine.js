/* Etapa C — cobro, período financiero y calendario laboral.
 * Funciones puras: fechas locales AAAA-MM-DD, importes en unidades menores.
 */
(function(root){
  'use strict';
  const DAYS=['lunes','martes','miércoles','jueves','viernes','sábado','domingo'];
  const pad=n=>String(n).padStart(2,'0');
  function parseDate(value){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value||''))) throw new Error('La fecha debe tener formato AAAA-MM-DD.');
    const [y,m,d]=value.split('-').map(Number);
    const dt=new Date(y,m-1,d);
    if(dt.getFullYear()!==y||dt.getMonth()!==m-1||dt.getDate()!==d) throw new Error('La fecha indicada no existe en el calendario.');
    return {y,m,d,dt};
  }
  function dateString(dt){return dt.getFullYear()+'-'+pad(dt.getMonth()+1)+'-'+pad(dt.getDate());}
  function addDays(value,count){const {dt}=parseDate(value);dt.setDate(dt.getDate()+count);return dateString(dt);}
  function daysBetweenInclusive(start,end){
    const a=parseDate(start).dt,b=parseDate(end).dt;
    return Math.max(1,Math.floor((Date.UTC(b.getFullYear(),b.getMonth(),b.getDate())-Date.UTC(a.getFullYear(),a.getMonth(),a.getDate()))/86400000)+1);
  }
  function monthAdd(ym,n){
    if(!/^\d{4}-\d{2}$/.test(String(ym||''))) throw new Error('El mes de cobro debe tener formato AAAA-MM.');
    const [y,m]=ym.split('-').map(Number);if(m<1||m>12)throw new Error('El mes de cobro no es válido.');
    const dt=new Date(y,m-1+n,1);return dt.getFullYear()+'-'+pad(dt.getMonth()+1);
  }
  function clampDay(year,month,day){return Math.min(day,new Date(year,month,0).getDate());}
  function monthDate(ym,day){
    const [y,m]=ym.split('-').map(Number);return y+'-'+pad(m)+'-'+pad(clampDay(y,m,day));
  }
  function validateConfig(config){
    const c=config||{},p=c.dias_cobro||{};
    for(const [key,label] of [['min','mínimo'],['habitual','habitual'],['max','máximo']]){
      if(!Number.isInteger(p[key])||p[key]<1||p[key]>31)throw new Error('El día '+label+' de cobro debe estar entre 1 y 31.');
    }
    if(!(p.min<=p.habitual&&p.habitual<=p.max))throw new Error('Los días de cobro deben cumplir: mínimo ≤ habitual ≤ máximo.');
    for(const key of ['margen_pct','margen_prudente_pct']){
      if(!Number.isInteger(c[key])||c[key]<0||c[key]>100)throw new Error('Los márgenes deben ser porcentajes enteros entre 0 y 100.');
    }
    if(!Number.isInteger(c.dias_prorroga)||c.dias_prorroga<1||c.dias_prorroga>31)throw new Error('La prórroga debe estar entre 1 y 31 días.');
    const work=c.dias_laborales;
    if(!Array.isArray(work)||work.some(d=>!Number.isInteger(d)||d<1||d>7)||new Set(work).size!==work.length)throw new Error('Selecciona días laborales válidos, sin repetir.');
    const exceptions=c.excepciones_laborales||[];
    for(const ex of exceptions){
      parseDate(ex.fecha_inicio);parseDate(ex.fecha_fin);
      if(ex.fecha_fin<ex.fecha_inicio)throw new Error('El fin de una excepción no puede ser anterior al inicio.');
      if(!['trabajado','no_trabajado'].includes(ex.tipo))throw new Error('Tipo de excepción laboral no válido.');
    }
    return true;
  }
  function weekday(value){const {dt}=parseDate(value);return dt.getDay()||7;}
  function isWorkingDay(config,value){
    parseDate(value);const matches=(config.excepciones_laborales||[]).filter(ex=>value>=ex.fecha_inicio&&value<=ex.fecha_fin);
    if(matches.length)return matches[matches.length-1].tipo==='trabajado';
    return (config.dias_laborales||[1,2,3,4,5]).includes(weekday(value));
  }
  function getWorkCalendar(config,month){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month||'')))throw new Error('El mes del calendario no es válido.');
    validateConfig(config);
    const [year,monthNumber]=month.split('-').map(Number);
    const first=new Date(year,monthNumber-1,1);
    const offset=(first.getDay()||7)-1;
    const daysInMonth=new Date(year,monthNumber,0).getDate();
    const cells=[];
    let workingDays=0,workingExceptions=0,nonWorkingExceptions=0;
    for(let index=0;index<42;index++){
      const date=new Date(year,monthNumber-1,1-offset+index);
      const value=dateString(date),inMonth=date.getMonth()===monthNumber-1;
      const matches=(config.excepciones_laborales||[]).filter(ex=>value>=ex.fecha_inicio&&value<=ex.fecha_fin);
      const exception=matches.length?matches[matches.length-1]:null;
      const working=isWorkingDay(config,value);
      if(inMonth&&working)workingDays++;
      if(inMonth&&exception&&exception.tipo==='trabajado')workingExceptions++;
      if(inMonth&&exception&&exception.tipo==='no_trabajado')nonWorkingExceptions++;
      cells.push({fecha:value,dia:date.getDate(),inMonth,working,exception:exception?{tipo:exception.tipo,motivo:exception.motivo||''}:null});
    }
    return {mes:month,dias_laborales:workingDays,dias_no_laborales:daysInMonth-workingDays,excepciones_trabajadas:workingExceptions,excepciones_no_trabajadas:nonWorkingExceptions,days:cells};
  }
  function suggestPayMonth(date,currentPeriodMonth=null){
    const {y,m,d}=parseDate(date);const ym=y+'-'+pad(m);
    if(currentPeriodMonth&&currentPeriodMonth>=ym)return monthAdd(currentPeriodMonth,1);
    return d>=20?monthAdd(ym,1):ym;
  }
  function calculatePayWindow(period,today,config){
    validateConfig(config);parseDate(today);
    if(!period||!period.mes_cobro) return {estado:'sin_periodo',modo:'sin_configurar',fecha_max:null,horizonte:null,dias_restantes:null,mes_objetivo:null};
    const target=monthAdd(period.mes_cobro,1),maxDay=config.dias_cobro.max;
    const fechaMax=monthDate(target,maxDay);
    const prudent=today>fechaMax;
    const horizon=prudent?addDays(today,config.dias_prorroga-1):fechaMax;
    return {modo:prudent?'prudente':'normal',mes_objetivo:target,fecha_max:fechaMax,horizonte:horizon,dias_restantes:daysBetweenInclusive(today,horizon),margen_pct:prudent?config.margen_prudente_pct:config.margen_pct,fecha_max_superada:prudent};
  }
  function currentPeriod(state){
    return [...(state.periodos||[])].filter(p=>!p.cierre).sort((a,b)=>b.inicio.localeCompare(a.inicio))[0]||null;
  }
  function summarizePeriod(state,periodStart,periodEnd){
    const movements=(state.movimientos||[]).filter(m=>m.estado!=='anulado'&&m.fecha>=periodStart&&m.fecha<periodEnd);
    const incomeByCurrency={},expensesByCurrency={},debtByCurrency={},adjustmentsByCurrency={};
    const categoriesByCurrency={},naturesByCurrency={};
    for(const m of movements){
      const currency=m.moneda||'CUP',amount=m.importe_minor||0;
      if(m.tipo==='ingreso')incomeByCurrency[currency]=(incomeByCurrency[currency]||0)+amount;
      if(m.tipo==='gasto'){
        expensesByCurrency[currency]=(expensesByCurrency[currency]||0)+amount;
        const cat=(state.categorias||[]).find(c=>c.id===m.categoria_id)?.nombre||'Sin categoría';
        const nature=m.naturaleza||'Sin naturaleza';
        categoriesByCurrency[currency]??={};naturesByCurrency[currency]??={};
        categoriesByCurrency[currency][cat]=(categoriesByCurrency[currency][cat]||0)+amount;
        naturesByCurrency[currency][nature]=(naturesByCurrency[currency][nature]||0)+amount;
      }
      if(m.tipo==='pago_deuda')debtByCurrency[currency]=(debtByCurrency[currency]||0)+amount;
      if(m.tipo==='ajuste_conciliacion')adjustmentsByCurrency[currency]=(adjustmentsByCurrency[currency]||0)+(m.diferencia_minor||0);
    }
    return {
      desde:periodStart,hasta_exclusiva:periodEnd,
      ingresos_minor:incomeByCurrency.CUP||0,
      gastos_consumo_minor:expensesByCurrency.CUP||0,
      gastos_por_categoria_minor:categoriesByCurrency.CUP||{},
      gastos_por_naturaleza_minor:naturesByCurrency.CUP||{},
      pagos_deuda_minor:debtByCurrency.CUP||0,
      ajustes_minor:adjustmentsByCurrency.CUP||0,
      ingresos_por_moneda_minor:incomeByCurrency,
      gastos_consumo_por_moneda_minor:expensesByCurrency,
      pagos_deuda_por_moneda_minor:debtByCurrency,
      ajustes_por_moneda_minor:adjustmentsByCurrency,
      gastos_por_categoria_y_moneda_minor:categoriesByCurrency,
      gastos_por_naturaleza_y_moneda_minor:naturesByCurrency,
      sobrante_minor:null,plan_aceptado:null,
      recurrentes_previsto_vs_real:(state.recurrentes||[]).map(r=>{
        const paid=movements.filter(m=>m.tipo==='gasto'&&m.recurrente_id===r.id);
        const estimate=root.FinanzasStageDEngine&&r.estado==='activo'?root.FinanzasStageDEngine.monthlyEstimate(r,state.config||{}):null;
        return {recurrente_id:r.id,nombre:r.nombre,moneda:r.moneda,estado:r.estado,previsto_mensual_minor:estimate,pagado_en_periodo_minor:paid.reduce((n,m)=>n+(m.importe_minor||0),0),cantidad_pagos:paid.length};
      }).filter(r=>r.previsto_mensual_minor!==null||r.pagado_en_periodo_minor>0)
    };
  }
  function registerPrimaryIncome(state,details,engine){
    if(!engine||typeof engine.appendMovement!=='function')throw new Error('No está disponible el motor de movimientos.');
    const date=details.fecha;parseDate(date);
    if(details.hoy&&date>details.hoy)throw new Error('No puedes registrar un cobro que todavía no has recibido.');
    const month=details.mes_cobro;
    if(!Number.isSafeInteger(details.importe_minor)||details.importe_minor<=0)throw new Error('El cobro debe ser un importe positivo en unidades menores.');
    const account=(state.cuentas||[]).find(a=>a.id===details.cuenta_id&&a.estado!=='archivada');
    if(!account||account.estado==='archivada'||account.moneda!=='CUP')throw new Error('El cobro principal debe registrarse en una cuenta activa en CUP.');
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month||'')))throw new Error('Confirma el mes al que corresponde este cobro.');
    if((state.movimientos||[]).some(m=>m.tipo==='ingreso'&&m.es_cobro_principal&&m.estado!=='anulado'&&m.fecha===date))throw new Error('Ya existe un cobro principal vigente en esa fecha.');
    const current=currentPeriod(state);
    if(current&&date<=current.inicio)throw new Error('La fecha del nuevo cobro debe ser posterior al inicio del período actual.');
    let next={...state,periodos:[...(state.periodos||[])]};
    if(current){
      const summary=summarizePeriod(state,current.inicio,date);
      if(root.FinanzasStageEEngine){
        const previousPlan=root.FinanzasStageEEngine.calculatePlan(state,date);
        if(previousPlan.configurado)summary.sobrante_minor=Math.max(0,previousPlan.dinero_flexible_minor);
      }else if(Number.isSafeInteger(details.sobrante_minor))summary.sobrante_minor=Math.max(0,details.sobrante_minor);
      const periodMovements=(state.movimientos||[]).filter(m=>m.estado!=='anulado'&&m.fecha>=current.inicio&&m.fecha<date);
      const nonModeled=periodMovements.filter(m=>m.tipo==='gasto'&&m.moneda==='CUP'&&!m.recurrente_id&&!m.deuda_id).reduce((n,m)=>n+(m.importe_minor||0),0);
      const voluntary=periodMovements.filter(m=>m.tipo==='aportacion'&&m.moneda==='CUP').reduce((n,m)=>n+(m.importe_minor||0),0);
      const household=periodMovements.filter(m=>m.tipo==='gasto'&&m.moneda==='CUP'&&m.origen_reparto==='hogar').reduce((n,m)=>n+(m.importe_minor||0),0);
      const overInstallment=periodMovements.filter(m=>m.tipo==='pago_deuda'&&m.moneda==='CUP').reduce((n,m)=>{
        const debt=(state.deudas||[]).find(d=>d.id===m.deuda_id);
        return n+(debt?.cuota_minor?Math.max(0,(m.importe_minor||0)-debt.cuota_minor):0);
      },0);
      summary.dias=Math.max(1,daysBetweenInclusive(current.inicio,addDays(date,-1)));
      summary.gasto_no_modelado_minor=nonModeled;
      summary.capacidad_real_minor=Math.max(0,summary.sobrante_minor||0)+voluntary+household+overInstallment;
      const accepted=(state.planes||[]).filter(p=>p.tipo==='reparto'&&p.periodo_id===current.id).at(-1);
      summary.plan_aceptado=accepted?{decision:accepted.decision,fecha:accepted.fecha||null}:null;
      const closed={...current,cierre:date,resumen:summary,actualizado_en:new Date().toISOString()};
      next.periodos=next.periodos.map(p=>p.id===current.id?closed:p);
    }
    const movement={
      id:details.id||(root.crypto?.randomUUID?root.crypto.randomUUID():'income-'+Date.now()),
      tipo:'ingreso',fecha:date,importe_minor:details.importe_minor,moneda:'CUP',
      descripcion:String(details.descripcion||'Cobro principal').trim(),
      estado:'vigente',cuenta_id:account.id,subtipo:'habitual',
      es_cobro_principal:true,mes_cobro:month
    };
    next=engine.appendMovement(next,movement);
    next.periodos=[...next.periodos,{id:details.periodo_id||(root.crypto?.randomUUID?root.crypto.randomUUID():'period-'+Date.now()),inicio:date,mes_cobro:month,cierre:null,resumen:null,creado_en:new Date().toISOString(),actualizado_en:new Date().toISOString()}];
    return {state:next,movement,closed_period:current?next.periodos.find(p=>p.id===current.id):null,period:currentPeriod(next)};
  }
  function initializePeriod(state,details){
    if(currentPeriod(state))throw new Error('Ya existe un período financiero abierto.');
    const inicio=details.inicio;parseDate(inicio);
    if(details.hoy&&inicio>details.hoy)throw new Error('La fecha del último cobro no puede estar en el futuro.');
    const month=details.mes_cobro;
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month||'')))throw new Error('Confirma el mes al que corresponde el último cobro.');
    const id=details.id||(root.crypto?.randomUUID?root.crypto.randomUUID():'period-'+Date.now());
    const period={id,inicio,mes_cobro:month,cierre:null,resumen:null,origen:'inicio_confirmado',creado_en:new Date().toISOString(),actualizado_en:new Date().toISOString()};
    return {...state,periodos:[...(state.periodos||[]),period],metadatos:{...(state.metadatos||{}),periodo_inicial_pendiente:null}};
  }
  function addWorkException(config,exception){
    const next={...config,excepciones_laborales:[...(config.excepciones_laborales||[]),{...exception}]};
    validateConfig(next);return next;
  }
  function removeWorkException(config,index){
    const list=[...(config.excepciones_laborales||[])];if(!Number.isInteger(index)||index<0||index>=list.length)throw new Error('La excepción seleccionada ya no existe.');
    list.splice(index,1);return {...config,excepciones_laborales:list};
  }
  root.FinanzasStageCEngine={parseDate,addDays,daysBetweenInclusive,monthAdd,monthDate,validateConfig,weekday,isWorkingDay,suggestPayMonth,calculatePayWindow,currentPeriod,summarizePeriod,registerPrimaryIncome,initializePeriod,addWorkException,removeWorkException,getWorkCalendar,DAYS};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.FinanzasStageCEngine;
})(typeof window!=='undefined'?window:globalThis);
