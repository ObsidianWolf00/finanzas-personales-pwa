(function(root){
'use strict';
const $=id=>document.getElementById(id);
const money=(n,c='CUP')=>new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format((n||0)/100)+' '+c;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const displayDate=value=>root.formatDisplayDate?.(value)||String(value||'');
let periodMode='actual';
function breakdown(map,currency){
 const rows=Object.entries(map||{}).filter(([,value])=>value>0).sort((a,b)=>b[1]-a[1]),total=rows.reduce((n,[,value])=>n+value,0);
 return rows.length?rows.map(([name,value])=>{const pct=total>0?100*value/total:0;return '<div class="report-breakdown-row"><div class="goal-meta"><span>'+esc(name)+'</span><b>'+money(value,currency)+' · '+new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:1,maximumFractionDigits:1}).format(pct)+' %</b></div><div class="report-bar"><span style="width:'+pct.toFixed(2)+'%"></span></div></div>'}).join(''):'<p class="muted">Sin movimientos en esta categoría.</p>';
}
function natureChart(map,currency){
 const order=[['esencial','Esencial'],['importante','Importante'],['discrecional','Discrecional'],['extraordinario','Extraordinario']];
 const rows=order.map(([key,label])=>({key,label,value:Number(map?.[label]??map?.[key]??0)})),total=rows.reduce((n,x)=>n+x.value,0);
 if(!total)return '<p class="muted">Sin gastos clasificados por naturaleza.</p>';
 const stack=rows.filter(x=>x.value>0).map(x=>'<span class="report-segment segment-'+x.key+'" style="width:'+(100*x.value/total).toFixed(2)+'%" title="'+x.label+'"></span>').join('');
 const legend=rows.filter(x=>x.value>0).map(x=>'<div class="goal-meta"><span>'+x.label+'</span><b>'+money(x.value,currency)+' · '+new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:1,maximumFractionDigits:1}).format(100*x.value/total)+' %</b></div>').join('');
 return '<div class="report-nature-stack" role="img" aria-label="Distribución de gastos por naturaleza">'+stack+'</div>'+legend;
}
function summaryCard(period,summary,current,title=''){
 const currencyRows=['CUP','EUR','USD'].map(c=>{
  const income=summary.ingresos_por_moneda_minor?.[c]??(c==='CUP'?summary.ingresos_minor||0:0);
  const expenses=summary.gastos_consumo_por_moneda_minor?.[c]??(c==='CUP'?summary.gastos_consumo_minor||0:0);
  const debt=summary.pagos_deuda_por_moneda_minor?.[c]??(c==='CUP'?summary.pagos_deuda_minor||0:0);
  const adjustments=summary.ajustes_por_moneda_minor?.[c]??(c==='CUP'?summary.ajustes_minor||0:0);
  if(!income&&!expenses&&!debt&&!adjustments)return '';
  return '<div class="panel"><h4>'+c+'</h4><div class="goal-meta"><span>Ingresos recibidos</span><b>'+money(income,c)+'</b></div><div class="goal-meta"><span>Gastos de consumo</span><b>'+money(expenses,c)+'</b></div><div class="goal-meta"><span>Pagos de deuda</span><b>'+money(debt,c)+'</b></div><div class="goal-meta"><span>Ajustes de conciliación</span><b>'+money(adjustments,c)+'</b></div>'+(c==='CUP'&&Number.isSafeInteger(summary.sobrante_minor)?'<div class="goal-meta"><span>Sobrante al cierre</span><b>'+money(summary.sobrante_minor,c)+'</b></div>':'')+'</div>';
 }).join('');
 const categories=summary.gastos_por_categoria_y_moneda_minor||{CUP:summary.gastos_por_categoria_minor||{}};
 const natures=summary.gastos_por_naturaleza_y_moneda_minor||{CUP:summary.gastos_por_naturaleza_minor||{}};
 const categoryHtml=Object.entries(categories).map(([c,map])=>'<h4>Gastos por categoría · '+c+'</h4>'+breakdown(map,c)).join('');
 const natureHtml=Object.entries(natures).map(([c,map])=>'<h4>Gastos por naturaleza · '+c+'</h4>'+natureChart(map,c)).join('');
 const periodDays=summary.desde&&summary.hasta_exclusiva?Math.max(1,Math.round((Date.parse(summary.hasta_exclusiva+'T00:00:00Z')-Date.parse(summary.desde+'T00:00:00Z'))/86400000)):30;
 const recurringRows=(summary.recurrentes_previsto_vs_real||[]).map(r=>{
  const expected=r.previsto_mensual_minor===null?null:Math.round(r.previsto_mensual_minor*periodDays/30.4375);
  const actual=Number(r.pagado_en_periodo_minor)||0;
  const difference=expected===null?null:actual-expected;
  const differenceText=difference===null?'—':(difference>0?'+':'')+money(difference,r.moneda);
  return '<tr><td>'+esc(r.nombre)+'<small>'+esc(r.estado)+' · '+r.moneda+'</small></td><td>'+(expected===null?'Sin previsión':'~'+money(expected,r.moneda))+'</td><td>'+money(actual,r.moneda)+'</td><td class="'+(difference===null?'':difference>0?'negative':difference<0?'positive':'')+'">'+differenceText+'</td></tr>';
 }).join('');
 const recurringHtml=recurringRows?'<h4>Previsto frente a real · Recurrentes</h4><div class="report-table-scroll"><table class="report-recurring-table"><thead><tr><th>Recurrente</th><th>Previsto*</th><th>Real</th><th>Diferencia</th></tr></thead><tbody>'+recurringRows+'</tbody></table></div><p class="muted">* El previsto es la estimación mensual prorrateada por la duración de este período ('+periodDays+' días). Es una referencia orientativa, no una predicción exacta de cada vencimiento. El real suma los pagos vinculados registrados en el período.</p>':'';
 return '<article class="e-card"><div class="section-head"><div><h3>'+(title|| (current?'Período actual':'Período cerrado'))+'</h3><p class="muted">'+esc(displayDate(period.inicio))+' → '+(period.cierre?esc(displayDate(period.cierre)):'hoy')+'</p></div><span class="e-mode">'+(current?'En curso':'Cerrado')+'</span></div>'+currencyRows+(categoryHtml||'')+(natureHtml||'')+(summary.plan_aceptado?'<p class="muted">Decisión de reparto: '+esc(summary.plan_aceptado.decision||'sin decisión')+'</p>':'')+'</article>';
}
function render(){
 const host=$('stageFReports');if(!host)return;
 const data=root.FinanzasStorageV2.readCurrent();if(!data)return;
 const periods=[...(data.periodos||[])].sort((a,b)=>b.inicio.localeCompare(a.inicio));
 const open=root.FinanzasStageCEngine.currentPeriod(data),now=today();
 let currentHtml='';
 if(open){
  const summary=root.FinanzasStageCEngine.summarizePeriod(data,open.inicio,root.FinanzasStageCEngine.addDays(now,1));
  currentHtml=summaryCard(open,summary,true);
 }else currentHtml='<article class="e-card"><h3>Sin período financiero abierto</h3><p class="muted">Configura el período en «Cobro y calendario» para consultar el resumen actual.</p></article>';
 const closed=periods.filter(p=>p.cierre).map(p=>summaryCard(p,p.resumen||{},false)).join('');
 const monthFirst=now.slice(0,7)+'-01',realStart=data.metadatos?.fecha_inicio_real||'';
 const monthStart=realStart&&realStart>monthFirst?realStart:monthFirst;
 const monthSummary=root.FinanzasStageCEngine.summarizePeriod(data,monthStart,root.FinanzasStageCEngine.addDays(now,1));
 const monthHtml=summaryCard({inicio:monthStart,cierre:now},monthSummary,true,'Mes natural');
 const balances=root.FinanzasEngineV2.calculateBalances(data);
 const net=['CUP','EUR','USD'].map(c=>'<div class="stat"><span>Patrimonio neto · '+c+'</span><strong>'+money(balances.patrimonio_neto[c]||0,c)+'</strong></div>').join('');
 const selected=periodMode==='cerrados'?(closed||'<p class="muted">Todavía no hay períodos cerrados.</p>'):periodMode==='mes'?monthHtml:currentHtml;
 host.innerHTML='<article class="e-card"><h3>Patrimonio neto por moneda</h3><div class="stat-grid">'+net+'</div><p class="muted">Las monedas se muestran por separado; no se suman ni convierten entre sí.</p></article><label class="report-period-control">Período<select id="reportPeriodFilter"><option value="actual">Período actual</option><option value="cerrados">Períodos cerrados</option><option value="mes">Mes natural</option></select></label>'+selected;
 const selector=$('reportPeriodFilter');selector.value=periodMode;selector.onchange=()=>{periodMode=selector.value;render()};
}
root.initStageFReports=render;
root.refreshStageFReports=render;
})(typeof window!=='undefined'?window:globalThis);
