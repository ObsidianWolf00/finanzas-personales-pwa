(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let data = null;
  let goalStatusFilter = 'activos';
  const movementFilters = { search:'', type:[], currency:'all', account:'all', category:'all', nature:'all', showCancelled:false };
  let movementScope='actual', movementRangeStart='', movementRangeEnd='';
  let movementVirtualItems=[], movementVirtualOffsets=[0], movementVirtualHeights=new Map(), movementVirtualBound=false, movementVirtualFrame=0, movementVirtualEmptyHtml='', movementVirtualPendingAnchor=null;
  let dialog = null;
  const currencyNames = { CUP: 'CUP', EUR: 'EUR', USD: 'USD' };
  const typeNames = {
    gasto: 'Gasto', ingreso: 'Ingreso', transferencia: 'Transferencia',
    cambio_divisa: 'Cambio de divisa', aportacion: 'Aportación a reserva',
    retirada: 'Retirada de reserva', pago_deuda: 'Pago de deuda',
    adelanto: 'Adelanto', recuperacion_adelanto: 'Recuperación de adelanto',
    ajuste_conciliacion: 'Ajuste de conciliación', reversion: 'Reversión',
    ajuste_legacy: 'Registro heredado'
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = (minor, currency) => new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format((minor || 0)/100) + ' ' + currency;
  const uuid = () => window.crypto?.randomUUID?.() || 'v2-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  const todayLocal = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
  const accountName = id => data.cuentas.find(x => x.id === id)?.nombre || 'Cuenta';
  const allocationName = id => data.asignaciones.find(x => x.id === id)?.nombre || 'Reserva';
  const activeAccounts = () => data.cuentas.filter(x => x.estado === 'activa');
  const archivedAccounts = () => data.cuentas.filter(x => x.estado === 'archivada');
  const activeAllocations = () => data.asignaciones.filter(x => !['cancelada','archivada'].includes(x.estado));
  const daysUntil = value => { const [y,m,d]=value.split('-').map(Number),now=new Date();return Math.round((Date.UTC(y,m-1,d)-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000); };
  const formatDate = value => {
    const [y,m,d] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(y,m-1,d));
  };
  function movementVirtualItemsChanged(previous,next){
    return previous.length!==next.length||next.some((item,index)=>item.key!==previous[index]?.key||item.html!==previous[index]?.html);
  }
  function movementVirtualPruneHeights(previous,next,heights){
    const nextHtml=new Map(next.map(item=>[item.key,item.html]));
    for(const item of previous){
      if(!nextHtml.has(item.key)||nextHtml.get(item.key)!==item.html)heights.delete(item.key);
    }
    for(const key of heights.keys())if(!nextHtml.has(key))heights.delete(key);
  }
  function movementVirtualCaptureAnchor(items,offsets,scrollY,contentTop){
    if(!items.length)return null;
    const relative=Math.max(0,scrollY-contentTop);
    let lo=0,hi=items.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(offsets[mid+1]<=relative)lo=mid+1;else hi=mid;}
    const index=Math.min(items.length-1,lo);
    return {key:items[index].key,within:Math.max(0,relative-offsets[index]),viewportTop:contentTop+offsets[index]-scrollY};
  }
  function movementVirtualAnchorDelta(anchor,items,offsets,contentTop,scrollY){
    if(!anchor)return 0;
    const index=items.findIndex(item=>item.key===anchor.key);
    if(index<0)return 0;
    const height=Math.max(0,offsets[index+1]-offsets[index]);
    const within=Math.min(anchor.within,Math.max(0,height-1));
    const target=contentTop+offsets[index]+within-anchor.viewportTop;
    return target-scrollY;
  }
  function movementDayChunks(date,rows,dayNet){
    const chunks=[];
    for(let offset=0;offset<rows.length;offset+=8){
      const index=Math.floor(offset/8);
      const heading='<div class="movement-day-heading"><strong>'+formatDate(date)+'</strong><span>Neto CUP: '+money(dayNet,'CUP')+'</span></div>';
      chunks.push({key:date+':'+index,html:'<section class="movement-day">'+heading+rows.slice(offset,offset+8).join('')+'</section>'});
    }
    return chunks;
  }
  function movementVirtualRebuildOffsets(){
    movementVirtualOffsets=[0];
    movementVirtualItems.forEach(item=>movementVirtualOffsets.push(movementVirtualOffsets[movementVirtualOffsets.length-1]+(movementVirtualHeights.get(item.key)||720)));
  }
  function movementVirtualRender(){
    const host=$('v2MovementList');if(!host)return;
    const content=host.querySelector('.movement-virtual-content');if(!content)return;
    if(!movementVirtualItems.length){content.innerHTML=movementVirtualEmptyHtml;return;}
    if(!movementVirtualBound){
      movementVirtualBound=true;
      const schedule=()=>{if(movementVirtualFrame)return;movementVirtualFrame=requestAnimationFrame(()=>{movementVirtualFrame=0;movementVirtualRender();});};
      window.addEventListener('scroll',schedule,{passive:true});
      window.addEventListener('resize',schedule,{passive:true});
      host.addEventListener('touchstart',event=>{const row=event.target.closest('[data-v2-detail]');if(!row||(event.target.closest('button')&&!event.target.closest('.movement-main-trigger'))){host._movementTouch=null;return;}const p=event.changedTouches?.[0];host._movementTouch=p?{id:row.dataset.v2Detail,x:p.clientX,y:p.clientY}:null;},{passive:true});
      host.addEventListener('touchend',event=>{
        const start=host._movementTouch,p=event.changedTouches?.[0];host._movementTouch=null;if(!start||!p)return;
        if(start.x-p.clientX<80||Math.abs(p.clientY-start.y)>=35)return;
        const movement=data?.movimientos?.find(m=>m.id===start.id);
        const reversed=movement&&data.movimientos.some(m=>m.tipo==='reversion'&&m.estado!=='anulado'&&m.reversa_de===movement.id);
        if(!movement||movement.estado==='anulado'||reversed)return;
        openCancelMovementDialog(movement,movementCancellationEffect(movement));
      },{passive:true});
    }
    const contentTop=content.getBoundingClientRect().top+window.scrollY;
    const viewStart=Math.max(0,window.scrollY-contentTop-720);
    const viewEnd=window.scrollY-contentTop+(window.innerHeight||700)+720;
    let lo=0,hi=movementVirtualItems.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(movementVirtualOffsets[mid+1]<viewStart)lo=mid+1;else hi=mid;}
    const start=Math.max(0,lo),first=start;
    lo=start;hi=movementVirtualItems.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(movementVirtualOffsets[mid]<viewEnd)lo=mid+1;else hi=mid;}
    const end=Math.min(movementVirtualItems.length,Math.max(first+1,lo));
    const top=movementVirtualOffsets[first]||0,bottom=Math.max(0,movementVirtualOffsets[movementVirtualItems.length]-(movementVirtualOffsets[end]||0));
    content.innerHTML='<div class="movement-virtual-spacer" aria-hidden="true" style="height:'+top+'px"></div>'+movementVirtualItems.slice(first,end).map(item=>'<div class="movement-virtual-item" data-v2-virtual-item="'+esc(item.key)+'">'+item.html+'</div>').join('')+'<div class="movement-virtual-spacer" aria-hidden="true" style="height:'+bottom+'px"></div>';
    requestAnimationFrame(()=>{
      let changed=false;
      content.querySelectorAll('[data-v2-virtual-item]').forEach(node=>{const h=node.getBoundingClientRect().height,key=node.dataset.v2VirtualItem,old=movementVirtualHeights.get(key)||720;if(h>0&&Math.abs(h-old)>1){movementVirtualHeights.set(key,h);changed=true;}});
      if(changed)movementVirtualRebuildOffsets();
      if(movementVirtualPendingAnchor){
        const currentTop=content.getBoundingClientRect().top+window.scrollY;
        const delta=movementVirtualAnchorDelta(movementVirtualPendingAnchor,movementVirtualItems,movementVirtualOffsets,currentTop,window.scrollY);
        movementVirtualPendingAnchor=null;
        if(Math.abs(delta)>1)window.scrollBy(0,delta);
      }
      if(changed)movementVirtualRender();
    });
  }
  function setMovementVirtualItems(items){
    const previous=movementVirtualItems;
    const changed=movementVirtualItemsChanged(previous,items);
    if(changed){
      // Conserva el bloque visible en la misma posición si sigue existiendo tras editar o filtrar.
      const host=$('v2MovementList'),content=host?.querySelector('.movement-virtual-content');
      movementVirtualPendingAnchor=content?movementVirtualCaptureAnchor(previous,movementVirtualOffsets,window.scrollY,content.getBoundingClientRect().top+window.scrollY):null;
      // Conserva alturas de bloques intactos e invalida solo los modificados o eliminados.
      movementVirtualPruneHeights(previous,items,movementVirtualHeights);
    }
    movementVirtualItems=items;
    movementVirtualRebuildOffsets();
    if(!items.length)movementVirtualPendingAnchor=null;
    movementVirtualRender();
  }

  const MOVEMENT_DRAFT_PREFIX='finanzas.movement.draft.v1.';
  let movementDraftActive=false;
  function movementDraftStorage(){try{return window.localStorage||null}catch(_){return null}}
  function movementDraftKey(id=null){return MOVEMENT_DRAFT_PREFIX+(id||'new')}
  function readMovementDraft(existing=null){
    const storage=movementDraftStorage();if(!storage)return null;
    const id=existing?.id||null,key=movementDraftKey(id);let draft;
    try{draft=JSON.parse(storage.getItem(key)||'null')}catch(_){return null}
    if(!draft||draft.version!==1||draft.recordId!==id||draft.recordSnapshot!==(existing?JSON.stringify(existing):null)||typeof draft.type!=='string'||!draft.fields||typeof draft.fields!=='object'){
      try{storage.removeItem(key)}catch(_){}
      return null;
    }
    return draft;
  }
  function clearMovementDraft(id=null){const storage=movementDraftStorage();try{storage?.removeItem(movementDraftKey(id))}catch(_){}}
  function saveMovementDraft(){
    const form=$('v2MovementForm');if(!movementDraftActive||!form||$('v2Type').value==='ajuste_conciliacion')return;
    const id=$('v2EditId').value||null,record=id?data.movimientos.find(m=>m.id===id):null;if(id&&!record)return;
    const draft={version:1,recordId:id,recordSnapshot:record?JSON.stringify(record):null,type:$('v2Type').value,fields:{}};
    for(const control of Array.from(form.querySelectorAll('input,select,textarea'))){
      const id=control.id,type=String(control.type||'').toLowerCase();
      if(!id||id==='v2EditId'||control.disabled||['password','file','submit','button','reset'].includes(type))continue;
      if((type==='checkbox'||type==='radio')&&!control.checked)continue;
      draft.fields[id]={value:String(control.value??''),checked:Boolean(control.checked)};
    }
    const storage=movementDraftStorage();try{storage?.setItem(movementDraftKey(id),JSON.stringify(draft))}catch(_){}
  }
  function restoreMovementDraft(draft){
    const form=$('v2MovementForm');if(!form||!draft||draft.version!==1||draft.type!==$('v2Type').value||!draft.fields)return false;
    const apply=id=>{const control=$(id),saved=draft.fields[id];if(!control||!saved)return;const type=String(control.type||'').toLowerCase();if(type==='checkbox'||type==='radio')control.checked=Boolean(saved.checked);else control.value=saved.value};
    Object.keys(draft.fields).forEach(apply);
    if($('v2Currency')?.onchange)$('v2Currency').onchange();
    if($('v2From')?.onchange)$('v2From').onchange();
    if($('v2Debt')?.onchange)$('v2Debt').onchange();
    if($('v2Advance')?.onchange)$('v2Advance').onchange();
    Object.keys(draft.fields).forEach(apply);
    return true;
  }
  function cancelMovementDialog(){
    if(movementDraftActive)clearMovementDraft($('v2EditId')?.value||null);
    movementDraftActive=false;
    dialog?.close();
  }
  function persist() {
    try {
      window.FinanzasStorageV2.saveState(data);
    } catch (error) {
      data=window.FinanzasStorageV2.readCurrent();
      render();
      throw error;
    }
    render();
    if (window.refreshLegacyView) window.refreshLegacyView();
    window.refreshStageGAlerts?.();
  }
  function render() {
    if (!data) return;
    const b = window.FinanzasEngineV2.calculateBalances(data);
    $('availableTotal').textContent=money(b.dinero_operativo_CUP,'CUP');
    $('cashBalance').textContent=money(b.cuentas['account-cash']||0,'CUP');
    $('cardBalance').textContent=money(b.cuentas['account-card']||0,'CUP');
    $('eurBalance').textContent=money(b.cuentas['account-eur']||0,'EUR');
    $('usdBalance').textContent=money(b.cuentas['account-usd']||0,'USD');
    $('reservedCUP').textContent=money(b.reservado_por_moneda.CUP,'CUP');
    $('totalCUP').textContent=money(b.por_cuenta_y_moneda.CUP,'CUP');
    $('netWorth').textContent=money(b.patrimonio_neto.CUP,'CUP');
    $('receivables').textContent=money(b.por_cobrar.CUP,'CUP');
    const uncoveredCurrencies=['CUP','EUR','USD'].filter(currency=>(b.dinero_operativo_por_moneda?.[currency]??(currency==='CUP'?b.dinero_operativo_CUP:0))<0);
    $('financialAlerts').innerHTML=uncoveredCurrencies.length?'<div class="note-card"><strong>Alerta crítica: Reservas descubiertas</strong><p>Las asignaciones protegidas superan el saldo de las cuentas operativas en '+uncoveredCurrencies.join(', ')+'. Revisa las asignaciones antes de utilizar ese dinero.</p></div>':'';
    if ($('currentCashBalance')) $('currentCashBalance').textContent=money(b.cuentas['account-cash']||0,'CUP');
    if ($('currentCardBalance')) $('currentCardBalance').textContent=money(b.cuentas['account-card']||0,'CUP');
    if ($('currentEurBalance')) $('currentEurBalance').textContent=money(b.cuentas['account-eur']||0,'EUR');
    if ($('currentUsdBalance')) $('currentUsdBalance').textContent=money(b.cuentas['account-usd']||0,'USD');
    $('v2BalanceSummary').innerHTML = ['CUP','EUR','USD'].map(currency=>{
      const accounts=b.por_cuenta_y_moneda[currency]||0,receivable=b.por_cobrar[currency]||0,debt=b.deudas_pendientes[currency]||0;
      return '<article class="stat net-worth-card"><span>Patrimonio neto · '+currency+'</span><strong>'+money(b.patrimonio_neto[currency],currency)+'</strong><small>Cuentas '+money(accounts,currency)+' + Por cobrar '+money(receivable,currency)+' − Deudas '+money(debt,currency)+'</small></article>';
    }).join('');
    $('v2AccountList').innerHTML = ['CUP','EUR','USD'].map(currency=>{
      const accounts=activeAccounts().filter(a=>a.moneda===currency);
      if(!accounts.length)return '';
      return '<section class="account-currency-group"><h4>'+currency+'</h4><div class="list-card">'+accounts.map(a=>{
        const last=a.ultima_conciliacion?.fecha?formatDate(a.ultima_conciliacion.fecha):'Nunca conciliada';
        return '<div class="movement"><div class="movement-main"><strong>'+esc(a.nombre)+'</strong><small>'+a.moneda+' · '+(a.operativa?'Operativa':'Reserva')+' · '+esc(a.tipo||'otra')+' · Última conciliación: '+last+'</small><div class="v2-actions"><button type="button" class="text-button" data-account-detail="'+esc(a.id)+'">Ver detalle</button><button type="button" class="text-button" data-account-edit="'+esc(a.id)+'">Editar</button><button type="button" class="text-button" data-account-archive="'+esc(a.id)+'" '+((b.cuentas[a.id]||0)!==0?'disabled':'')+'>Archivar</button></div></div><div class="amount">'+money(b.cuentas[a.id] || 0,a.moneda)+'</div></div>';
      }).join('')+'</div></section>';
    }).join('') || '<div class="empty">No hay cuentas activas.</div>';
    const archived=archivedAccounts();
    $('v2ArchivedAccountPanel')?.classList.toggle('hidden',archived.length===0);
    if($('v2ArchivedAccountList')) $('v2ArchivedAccountList').innerHTML=archived.map(a=>
      '<div class="movement"><div class="movement-main"><strong>'+esc(a.nombre)+'</strong><small>'+a.moneda+' · '+(a.operativa?'Operativa':'Reserva')+' · Archivada · historial conservado</small><div class="v2-actions"><button type="button" class="text-button" data-account-detail="'+esc(a.id)+'">Ver detalle</button><button type="button" class="text-button" data-account-edit="'+esc(a.id)+'">Editar</button><button type="button" class="text-button" data-account-restore="'+esc(a.id)+'">Restaurar</button></div></div><div class="amount">'+money(b.cuentas[a.id]||0,a.moneda)+'</div></div>'
    ).join('') || '<div class="empty">No hay cuentas archivadas.</div>';
    $('v2AllocationList').innerHTML = activeAllocations().filter(a=>a.tipo!=='objetivo'&&a.tipo!=='financiacion_objetivo_divisa').map(a => {
      const balance = b.asignaciones[a.id] || 0;
      const goal = a.meta_minor ? ' · Meta '+money(a.meta_minor,a.moneda) : '';
      const pct=a.meta_minor?Math.min(100,100*balance/a.meta_minor):0,remaining=a.meta_minor>0?Math.max(0,a.meta_minor-balance):0,targetDays=a.fecha_objetivo?daysUntil(a.fecha_objetivo):null;
      const progress=a.tipo==='objetivo'&&a.meta_minor>0?'<div class="progress"><span style="width:'+pct+'%"></span></div><small class="muted">'+Math.floor(pct)+' % · '+money(balance,a.moneda)+' / '+money(a.meta_minor,a.moneda)+'</small>':'';
      const typeLabels={fondo_emergencia:'Fondo de emergencia',ahorro_largo_plazo:'Ahorro a largo plazo',ahorro_libre:'Ahorro libre',objetivo:'Objetivo'};
      let emergencyProgress='';
      if(a.tipo==='fondo_emergencia'&&a.moneda==='CUP'&&window.FinanzasStageEEngine){
        const fund=window.FinanzasStageEEngine.emergencyFund(data,b);
        if(fund.datos_insuficientes){
          emergencyProgress='<p class="muted">Define el gasto esencial mensual para calcular los hitos de 1, 3 y 6 meses.</p><button type="button" class="text-button" data-open-essential-settings>Definir gasto esencial</button>';
        }else if(fund.completo){
          emergencyProgress='<div class="emergency-milestones"><small class="muted">Fondo completo · 6 meses de gasto esencial</small><button type="button" class="text-button" data-open-essential-settings>Editar gasto esencial</button><div class="goal-meta"><span>Meta final alcanzada</span><b>'+money(balance,'CUP')+'</b></div><div class="progress"><span style="width:100%"></span></div><p class="muted">No se recomiendan más aportaciones al fondo de emergencia.</p></div>';
        }else{
          const target=fund.hito_vigente_minor,months=fund.hito_meses,finalTarget=fund.hitos_minor[2],pctTotal=finalTarget>0?Math.min(100,100*balance/finalTarget):0;
          emergencyProgress='<div class="emergency-milestones"><small class="muted">Gasto esencial mensual utilizado: '+money(fund.gasto_esencial_mensual_minor,'CUP')+'</small><button type="button" class="text-button" data-open-essential-settings>Editar gasto esencial</button><div class="emergency-next-milestone"><span>Siguiente hito</span><strong>'+months+' '+(months===1?'mes':'meses')+'</strong></div><div class="goal-meta"><span>Progreso hacia el hito</span><b>'+money(Math.min(balance,target),'CUP')+' / '+money(target,'CUP')+'</b></div><div class="progress emergency-progress-track"><span style="width:'+pctTotal+'%"></span><i style="left:16.666%" aria-hidden="true"></i><i style="left:50%" aria-hidden="true"></i><i style="left:calc(100% - 2px)" aria-hidden="true"></i></div><div class="emergency-milestone-labels"><span>1 mes</span><span>3 meses</span><span>6 meses</span></div><p class="muted">Faltan '+money(fund.necesidad_minor,'CUP')+' para alcanzar el hito de '+months+' '+(months===1?'mes':'meses')+'.</p></div>';
        }
      }
      return '<div class="movement allocation-item"><div class="movement-main"><strong>'+esc(a.nombre)+'</strong><small>'+esc(typeLabels[a.tipo]||a.tipo.replaceAll('_',' '))+' · '+a.moneda+goal+'</small>'+progress+emergencyProgress+'<div class="v2-actions"><button type="button" class="text-button" data-reserve-action="aportacion" data-allocation-id="'+esc(a.id)+'">Aportar</button><button type="button" class="text-button" data-reserve-action="retirada" data-allocation-id="'+esc(a.id)+'"'+(balance<=0?' disabled':'')+'>Retirar</button></div></div><div class="amount">'+money(balance,a.moneda)+'</div></div>';
    }).join('') || '<div class="empty">No hay fondos o ahorros configurados.</div>';
    $('v2ReserveSummary').innerHTML=[['Reservado en CUP',money(b.reservado_por_moneda.CUP,'CUP')],['Dinero operativo CUP',money(b.dinero_operativo_CUP,'CUP')],['Reservado en EUR',money(b.reservado_por_moneda.EUR,'EUR')],['Dinero operativo EUR',money(b.dinero_operativo_por_moneda.EUR,'EUR')],['Reservado en USD',money(b.reservado_por_moneda.USD,'USD')],['Dinero operativo USD',money(b.dinero_operativo_por_moneda.USD,'USD')]].map(([label,value])=>'<article class="stat"><span>'+label+'</span><strong>'+value+'</strong></article>').join('');
    const foreignAccounts=activeAccounts().filter(a=>!a.operativa&&['EUR','USD'].includes(a.moneda));
    const foreignGroups=['EUR','USD'].map(currency=>{
      const accounts=foreignAccounts.filter(a=>a.moneda===currency),goals=data.asignaciones.filter(x=>x.tipo==='objetivo'&&x.moneda===currency&&!['cancelada','archivada'].includes(x.estado));
      if(!accounts.length&&!goals.length)return '';
      const accountRows=accounts.map(a=>'<div class="movement"><div class="movement-main"><strong>'+esc(a.nombre)+'</strong><small>'+currency+' · Cuenta no operativa</small></div><div class="amount">'+money(b.cuentas[a.id]||0,currency)+'</div></div>').join('');
      const goalRows=goals.map(goal=>{const amount=b.asignaciones[goal.id]||0,pct=goal.meta_minor>0?Math.min(100,100*amount/goal.meta_minor):0;return '<div class="movement foreign-goal-row"><div class="movement-main goal-line-with-ring"><div class="goal-title-block"><strong>'+esc(goal.nombre)+'</strong><small>Objetivo · '+esc(goal.estado)+' · '+money(amount,currency)+(goal.meta_minor?' / '+money(goal.meta_minor,currency):'')+'</small></div>'+(goal.meta_minor?'<div class="goal-progress-ring" role="img" aria-label="Progreso del objetivo: '+Math.floor(pct)+' por ciento" style="--goal-progress:'+pct+'%"><span>'+Math.floor(pct)+'%</span></div>':'')+'</div></div>';}).join('');
      return '<section class="foreign-reserve-currency"><h4>'+currency+'</h4>'+accountRows+(goalRows?'<h5>Objetivos en '+currency+'</h5>'+goalRows:'')+'</section>';
    }).join('');
    $('v2ForeignReserves').innerHTML=foreignGroups||'<div class="empty">No hay cuentas de reserva ni objetivos en divisas.</div>';
    renderReceivables();
    const objectives=data.asignaciones.filter(a=>a.tipo==='objetivo');
    const renderGoalCard=a=>{
      const balance=b.asignaciones[a.id]||0,pending=(a.legacy_saved_pending_minor||0)>0&&!a.legacy_saved_confirmed,reached=a.meta_minor>0&&balance>=a.meta_minor,remaining=a.meta_minor>0?Math.max(0,a.meta_minor-balance):0,targetDays=a.fecha_objetivo?daysUntil(a.fecha_objetivo):null;
      const fxFunding=data.asignaciones.find(x=>x.tipo==='financiacion_objetivo_divisa'&&x.objetivo_divisa_id===a.id&&x.moneda==='CUP'&&!['cancelada','archivada'].includes(x.estado));
      const fxFundingBalance=fxFunding?(b.asignaciones[fxFunding.id]||0):0;
      const archiveReason=a.archive_reason||(a.cancelacion?'cancelled':a.ultimo_uso?'completed_used':null);
      const status=a.estado==='archivada'?(archiveReason==='cancelled'?'Cancelado':archiveReason==='completed_used'?'Cumplido y utilizado':'Archivado · origen no registrado'):(reached&&a.estado==='activa'?'Meta alcanzada':({activa:'Activo',pausada:'Pausado',cumplida:'Cumplido',cancelada:'Cancelado'}[a.estado]||a.estado));
      const pct=a.meta_minor?Math.min(100,100*balance/a.meta_minor):0;
      let actions='';
      if(a.estado==='cancelada')actions='<div class="v2-actions"><button type="button" class="text-button" data-goal-action="archive" data-goal-id="'+esc(a.id)+'">Archivar</button></div>';
      else if(a.estado!=='archivada')actions='<div class="v2-actions">'+(a.estado==='activa'?'<button type="button" class="text-button" data-goal-action="contribute" data-goal-id="'+esc(a.id)+'">Aportar</button><button type="button" class="text-button" data-goal-action="withdraw" data-goal-id="'+esc(a.id)+'">Retirar</button><button type="button" class="text-button" data-goal-action="pause" data-goal-id="'+esc(a.id)+'">Pausar</button>':'')+(a.estado==='pausada'?'<button type="button" class="text-button" data-goal-action="withdraw" data-goal-id="'+esc(a.id)+'">Retirar</button><button type="button" class="text-button" data-goal-action="resume" data-goal-id="'+esc(a.id)+'">Reanudar</button>':'')+(['activa','pausada'].includes(a.estado)?'<button type="button" class="text-button" data-goal-action="edit" data-goal-id="'+esc(a.id)+'">Editar</button><button type="button" class="text-button" data-goal-action="cancel" data-goal-id="'+esc(a.id)+'">Cancelar</button>':'')+(a.estado==='cumplida'&&balance>0?'<button type="button" class="text-button" data-goal-action="cancel" data-goal-id="'+esc(a.id)+'">Cancelar</button>':'')+((reached||a.estado==='cumplida')&&balance>0?'<button type="button" class="text-button" data-goal-action="use" data-goal-id="'+esc(a.id)+'">Usar para el fin</button>':'')+(a.estado==='cumplida'&&balance===0&&a.ultimo_uso?'<button type="button" class="text-button" data-goal-action="archive" data-goal-id="'+esc(a.id)+'">Archivar</button>':'')+'</div>';
      const linked=data.movimientos.filter(m=>m.asignacion_id===a.id||(fxFunding&&m.asignacion_id===fxFunding.id)).sort((x,y)=>y.fecha.localeCompare(x.fecha));
      const movementHistory=linked.length?linked.map(m=>{
        let sign=m.tipo==='aportacion'?'+':m.tipo==='retirada'?'−':'';
        if(m.tipo==='reversion'){const original=data.movimientos.find(x=>x.id===m.reversa_de);sign=original?.tipo==='aportacion'?'−':original?.tipo==='retirada'?'+':'';}
        const stateLabel=m.estado==='anulado'?'Anulado':(m.estado||'Vigente');
        return '<div class="goal-history-row"><div><strong>'+esc(typeNames[m.tipo]||m.tipo)+'</strong><small>'+formatDate(m.fecha)+' · '+esc(m.descripcion||'Sin descripción')+' · '+stateLabel+'</small></div><b class="'+(sign==='+'?'positive':sign==='−'?'negative':'')+'">'+sign+money(m.importe_minor||0,m.moneda||a.moneda)+'</b></div>';
      }).join(''):'<p class="muted">Este objetivo todavía no tiene movimientos vinculados.</p>';
      let events=[...(a.historial_estado||[])];
      if(a.cancelacion&&!events.some(e=>e.tipo==='cancelado'))events.push({tipo:'cancelado',fecha:a.cancelacion.fecha,...a.cancelacion});
      const eventNames={creado:'Objetivo creado',pausado:'Objetivo pausado',reanudad:'Objetivo reanudado',cumplido:'Objetivo cumplido',editado:'Objetivo editado',cancelado:'Objetivo cancelado',archivado:'Objetivo archivado',uso:'Reserva utilizada para el fin'};
      const eventHistory=events.length?events.sort((x,y)=>(y.fecha||'').localeCompare(x.fecha||'')).map(e=>{
        const detail=e.tipo==='cancelado'&&e.importe_minor>0?' · '+money(e.importe_minor,a.moneda)+' · destino: '+(e.destino||'no especificado'):e.tipo==='uso'?' · '+money(e.importe_minor||0,a.moneda):'';
        return '<div class="goal-history-row"><div><strong>'+esc(eventNames[e.tipo]||'Cambio de estado')+'</strong><small>'+(e.fecha?formatDate(String(e.fecha).slice(0,10)):'Fecha no disponible')+detail+'</small></div></div>';
      }).join(''):'<p class="muted">No hay cambios de estado registrados.</p>';
      const provenance=a.estado==='archivada'?(archiveReason==='cancelled'?'Se archivó después de cancelar el objetivo y resolver su saldo.':archiveReason==='completed_used'?'Se archivó después de cumplir la meta y utilizar la reserva.':'El registro no conserva información suficiente para identificar cómo se archivó.'):'';
      const fxFundingInfo=['EUR','USD'].includes(a.moneda)?'<div class="goal-meta"><span>Apartado para comprar '+a.moneda+'</span><strong>'+money(fxFundingBalance,'CUP')+'</strong></div><p class="muted">'+'Este apartado es dinero reservado en CUP; no aumenta el saldo del objetivo en '+a.moneda+'. El planificador propondrá nuevas partidas según la prioridad y la fecha objetivo. Tras una compra real, registra el cambio de divisa y aporta al objetivo solo la divisa recibida.'+'</p>'+(fxFunding&&fxFundingBalance>0?'<div class="v2-actions"><button type="button" class="text-button" data-goal-action="release-fx-funding" data-goal-id="'+esc(a.id)+'">Liberar CUP para comprar divisa</button></div>':''):'';
      return '<article class="goal-card"><div class="goal-line goal-line-with-ring"><div class="goal-title-block"><strong>'+esc(a.nombre)+'</strong><span>'+status+' · Prioridad '+esc(a.prioridad||'media')+'</span></div>'+(a.meta_minor?'<div class="goal-progress-ring" role="img" aria-label="Progreso del objetivo: '+Math.floor(pct)+' por ciento" style="--goal-progress:'+pct+'%"><span>'+Math.floor(pct)+'%</span></div>':'')+'</div>'+(a.fecha_objetivo?'<p class="muted">Fecha objetivo: '+formatDate(a.fecha_objetivo)+' · '+(targetDays>=0?targetDays+' días restantes':'vencida hace '+Math.abs(targetDays)+' días')+'</p>':'')+'<div class="goal-meta"><span>'+money(balance,a.moneda)+' reservados</span>'+(a.meta_minor?'<span>'+Math.floor(pct)+' % · Meta '+money(a.meta_minor,a.moneda)+'</span>':'')+'</div>'+(a.meta_minor?'<p class="muted">'+(remaining>0?'Faltan '+money(remaining,a.moneda)+' para alcanzar la meta.':'Meta alcanzada.')+'</p>':'')+fxFundingInfo+(provenance?'<p class="muted">'+provenance+'</p>':'')+(pending?'<p class="muted">Saldo anterior pendiente de confirmar: '+money(a.legacy_saved_pending_minor,a.moneda)+'. No se ha contado como dinero reservado.</p><button type="button" class="button button-outline" data-v2-confirm-saved="'+esc(a.id)+'">Confirmar saldo anterior</button>':'')+actions+'<details class="goal-history"><summary>Ver historial · '+linked.length+' movimientos · '+events.length+' acontecimientos</summary><div class="goal-history-body"><h4>Movimientos financieros</h4>'+movementHistory+'<h4>Actividad del objetivo</h4>'+eventHistory+'</div></details></article>';
    };
    const visibleObjectives=objectives.filter(a=>{
      const balance=b.asignaciones[a.id]||0,reached=a.meta_minor>0&&balance>=a.meta_minor;
      if(goalStatusFilter==='pausados')return a.estado==='pausada';
      if(goalStatusFilter==='cumplidos')return a.estado==='cumplida'||(reached&&a.estado==='activa');
      if(goalStatusFilter==='cancelados')return a.estado==='cancelada';
      if(goalStatusFilter==='archivados')return a.estado==='archivada';
      return a.estado==='activa'&&!reached;
    });
    $('goalList').innerHTML=visibleObjectives.length?visibleObjectives.map(renderGoalCard).join(''):'<div class="empty">No hay objetivos en este filtro.</div>';
    renderMovementFilters();
    const today=new Date(),todayKey=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
    let scopeStart='',scopeEnd=todayKey;
    if(movementScope==='actual'){
      const period=window.FinanzasStageCEngine?.currentPeriod(data);
      scopeStart=period?.inicio||'';
    }else if(movementScope==='mes'){
      scopeStart=todayKey.slice(0,7)+'-01';
    }else{
      scopeStart=movementRangeStart;scopeEnd=movementRangeEnd||todayKey;
    }
    const movements=data.movimientos.map((m,index)=>({...m,_displayOrder:index})).sort((a,z)=>z.fecha.localeCompare(a.fecha)||z._displayOrder-a._displayOrder);
    const movementById=new Map(data.movimientos.map(m=>[m.id,m]));
    const reversedMovementIds=new Set(data.movimientos.filter(x=>x.tipo==='reversion'&&x.estado!=='anulado').map(x=>x.reversa_de));
    const visibleMovements=movements.filter(m=>{
      const accountIds=[m.cuenta_id,m.cuenta_origen_id,m.cuenta_destino_id].filter(Boolean);
      const category=data.categorias.find(c=>c.id===m.categoria_id)?.nombre||'';
      const searchable=[m.descripcion,typeNames[m.tipo]||m.tipo,m.persona,category,m.naturaleza,m.motivo,m.motivo_anulacion,accountIds.map(accountName).join(' ')].join(' ').toLocaleLowerCase('es');
      return (!movementFilters.search||searchable.includes(movementFilters.search.toLocaleLowerCase('es')))&&
        (!movementFilters.type.length||movementFilters.type.includes(m.tipo))&&
        (movementFilters.currency==='all'||m.moneda===movementFilters.currency)&&
        (movementFilters.account==='all'||accountIds.includes(movementFilters.account))&&
        (movementFilters.category==='all'||m.categoria_id===movementFilters.category)&&
        (movementFilters.nature==='all'||m.naturaleza===movementFilters.nature)&&
        (movementFilters.showCancelled||(m.estado||'vigente')!=='anulado')&&
        (!scopeStart||m.fecha>=scopeStart)&&(!scopeEnd||m.fecha<=scopeEnd);
    });
    const totals={};
    visibleMovements.filter(m=>m.estado!=='anulado').forEach(m=>{
      const c=m.moneda||'CUP';totals[c]??={income:0,expense:0,debt:0};
      if(m.tipo==='ingreso')totals[c].income+=m.importe_minor||0;
      if(m.tipo==='gasto')totals[c].expense+=m.importe_minor||0;
      if(m.tipo==='pago_deuda')totals[c].debt+=m.importe_minor||0;
    });
    const totalHtml=['CUP','EUR','USD'].map(c=>{const t=totals[c]||{income:0,expense:0,debt:0};return '<div class="movement-total-currency"><strong>'+c+'</strong><span>Ingresos '+money(t.income,c)+'</span><span>Gasto '+money(t.expense,c)+'</span><span>Deuda '+money(t.debt,c)+'</span></div>';}).join('');
    const pageMovements=visibleMovements;
    const grouped={};pageMovements.forEach(m=>(grouped[m.fecha]??=[]).push(m));
    const dayHtml=Object.entries(grouped).map(([date,items])=>{
      const dayNet=items.filter(m=>m.estado!=='anulado').reduce((total,m)=>{
        if(m.tipo==='ajuste_conciliacion')return total+(m.moneda==='CUP'?(m.diferencia_minor||0):0);
        if(m.tipo==='reversion'){const original=movementById.get(m.reversa_de);return total-(original?movementNetCUP(original):0);}
        return total+movementNetCUP(m);
      },0);
      const rows=items.map(m=>{
        const effect=esc(typeNames[m.tipo]||m.tipo);
        const categoryName=m.categoria_id?(data.categorias.find(c=>c.id===m.categoria_id)?.nombre||'Categoría archivada'):'';
        const title=m.descripcion||categoryName||typeNames[m.tipo]||'Movimiento';
        const typeIcons={gasto:'↘',ingreso:'↗',transferencia:'⇄',cambio_divisa:'⇄',aportacion:'＋',retirada:'−',pago_deuda:'▤',adelanto:'↗',recuperacion_adelanto:'↙',ajuste_conciliacion:'±',reversion:'↶'};
        const target=m.cuenta_id?accountName(m.cuenta_id):m.asignacion_id?allocationName(m.asignacion_id):m.cuenta_origen_id?accountName(m.cuenta_origen_id)+' → '+accountName(m.cuenta_destino_id):'';const linkedLabel=m.recurrente_id?' · Pago de: '+(data.recurrentes.find(r=>r.id===m.recurrente_id)?.nombre||'Recurrente'):m.deuda_id?' · Pago de deuda: '+(data.deudas.find(d=>d.id===m.deuda_id)?.acreedor||'Deuda'):'';
        const chips=(m.estado==='anulado'?'<span class="movement-chip">Anulado</span>':'')+(m.tipo==='ajuste_conciliacion'?'<span class="movement-chip">Ajuste</span>':'')+(m.tipo==='reversion'?'<span class="movement-chip">Reversión</span>':'')+(m.legacy_type||m.efecto_legacy!==undefined?'<span class="movement-chip">Migrado</span>':'');
        const alreadyReversed=reversedMovementIds.has(m.id);
        const debtPaymentLocked=m.tipo==='pago_deuda'&&Boolean(m.cuota_proxima_fecha_previa);
        const allocationAdjustmentLocked=['aportacion','retirada','ajuste_conciliacion','ajuste_legacy'].includes(m.tipo);const actions=m.estado==='anulado'?'':'<div class="v2-actions">'+(!alreadyReversed&&!debtPaymentLocked&&!allocationAdjustmentLocked?'<button class="text-button" data-v2-edit="'+esc(m.id)+'">Editar</button>':'')+(!alreadyReversed?'<button class="text-button" data-v2-cancel="'+esc(m.id)+'">Anular</button>':'')+(m.tipo!=='reversion'&&!alreadyReversed&&!debtPaymentLocked&&!allocationAdjustmentLocked?'<button class="text-button" data-v2-reverse="'+esc(m.id)+'">Revertir</button>':'')+'</div>';
        const destinationCurrency=m.tipo==='cambio_divisa'?(data.cuentas.find(a=>a.id===m.cuenta_destino_id)?.moneda||''):'';
        const exchangeRate=m.tipo==='cambio_divisa'&&m.importe_entregado_minor>(m.comision_minor||0)?' · Tasa 1 '+m.moneda+' = '+new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:4,maximumFractionDigits:4}).format(m.importe_recibido_minor/(m.importe_entregado_minor-(m.comision_minor||0)))+' '+destinationCurrency:'';
        const amountLabel=m.tipo==='cambio_divisa'?money(m.importe_entregado_minor,m.moneda)+' → '+money(m.importe_recibido_minor,destinationCurrency):money(m.importe_minor,m.moneda);
        const signedTypes={ingreso:1,recuperacion_adelanto:1,gasto:-1,pago_deuda:-1,adelanto:-1};
        let sign=signedTypes[m.tipo]||0;if(m.tipo==='reversion'){const original=movementById.get(m.reversa_de);sign=-(signedTypes[original?.tipo]||0);}
        const signedLabel=sign===0||m.tipo==='cambio_divisa'||m.tipo==='transferencia'?'':(sign>0?'+':'−');
        const amountClass=sign>0?'positive':sign<0?'negative':'';
        const detailLabel=esc('Ver detalle de '+title+', '+formatDate(m.fecha)+', '+effect+(target?' · '+target:''));
        return '<div class="movement '+(m.estado==='anulado'?'movement-voided':'')+'" data-v2-detail="'+esc(m.id)+'"><div class="movement-type-icon" aria-hidden="true">'+(typeIcons[m.tipo]||'•')+'</div><div class="movement-main"><button type="button" class="movement-main-trigger" aria-label="'+detailLabel+'"><strong>'+esc(title)+'</strong><small>'+formatDate(m.fecha)+' · '+effect+' · '+esc(target)+esc(linkedLabel)+exchangeRate+'</small>'+(chips?'<div class="movement-chips">'+chips+'</div>':'')+'</button>'+actions+'</div><div class="amount '+amountClass+'">'+signedLabel+amountLabel+'</div></div>';
      });
      return movementDayChunks(date,rows,dayNet);
    }).flat();
    const scopeNote=movementScope==='actual'&&!scopeStart?'<p class="muted">No hay un período financiero abierto; se muestran todos los movimientos registrados hasta hoy.</p>':'';
    const emptyHtml=movements.length?'<div class="empty">No hay movimientos que coincidan con el ámbito y los filtros.</div>':'<div class="empty">Aún no hay movimientos. Pulsa + para registrar tu primer gasto o ingreso.</div>';
    $('v2MovementList').innerHTML='<div class="movement-period-totals"><h3>Totales del ámbito filtrado</h3>'+scopeNote+'<div class="movement-period-total-grid">'+totalHtml+'</div></div><div class="movement-virtual-content"></div>';
    movementVirtualEmptyHtml=emptyHtml;setMovementVirtualItems(dayHtml);


  }
  let receivableFilter = 'pendientes';
  function renderReceivables() {
    const host=$('v2ReceivableList');
    if(!host)return;
    const advances=data.movimientos.filter(m=>m.tipo==='adelanto').slice().sort((a,b)=>b.fecha.localeCompare(a.fecha));
    const records=advances.map(advance=>{
      const original=advance.importe_por_cobrar_minor??advance.importe_minor;
      const remaining=advance.estado==='anulado'?0:window.FinanzasEngineV2.advanceOutstanding(data,advance.id);
      const recovered=advance.estado==='anulado'?0:Math.max(0,original-remaining);
      const recoveries=data.movimientos.filter(m=>m.tipo==='recuperacion_adelanto'&&m.adelanto_id===advance.id).sort((a,b)=>b.fecha.localeCompare(a.fecha));
      return {advance,original,remaining,recovered,recoveries};
    });
    const pendingByCurrency={CUP:0,EUR:0,USD:0};
    records.forEach(x=>{if(x.advance.estado!=='anulado'&&x.remaining>0)pendingByCurrency[x.advance.moneda]=(pendingByCurrency[x.advance.moneda]||0)+x.remaining;});
    const summary=Object.entries(pendingByCurrency).filter(([,amount])=>amount>0).map(([currency,amount])=>'<article class="stat"><span>Pendiente en '+currency+'</span><strong>'+money(amount,currency)+'</strong></article>').join('');
    $('v2ReceivableSummary').innerHTML=summary||'<p class="muted">No tienes importes pendientes de recuperar.</p>';
    const visible=records.filter(x=>{
      if(receivableFilter==='pendientes')return x.advance.estado!=='anulado'&&x.remaining>0;
      if(receivableFilter==='recuperados')return x.advance.estado!=='anulado'&&x.remaining===0;
      if(receivableFilter==='anulados')return x.advance.estado==='anulado';
      return true;
    });
    host.innerHTML=visible.length?visible.map(x=>{
      const a=x.advance;
      const status=a.estado==='anulado'?'Anulado':x.remaining>0?'Pendiente':'Recuperado';
      const pct=x.original>0?Math.min(100,100*x.recovered/x.original):0;
      const history=x.recoveries.length?x.recoveries.map(r=>{
        const reversal=data.movimientos.find(m=>m.tipo==='reversion'&&m.estado!=='anulado'&&m.reversa_de===r.id);
        const label=r.estado==='anulado'?'Anulada':reversal?'Revertida':'Vigente';
        return '<div class="goal-history-row"><div><strong>'+formatDate(r.fecha)+' · '+esc(accountName(r.cuenta_id))+'</strong><small>'+esc(r.descripcion||'Recuperación de adelanto')+' · '+label+'</small></div><b class="'+(label==='Vigente'?'positive':'')+'">'+money(r.importe_minor,r.moneda)+'</b></div>';
      }).join(''):'<p class="muted">Todavía no hay recuperaciones registradas.</p>';
      const account=data.cuentas.find(account=>account.id===a.cuenta_id);
      const accountLabel=account?account.nombre:'Cuenta no disponible';
      return '<article class="goal-card receivable-card"><div class="goal-line"><strong>'+esc(a.persona||a.descripcion||'Adelanto')+'</strong><span>'+status+'</span></div><p class="muted">Entregado '+formatDate(a.fecha)+' · Desde '+esc(accountLabel)+'</p><div class="goal-meta"><span>Por recuperar: '+money(x.original,a.moneda)+'</span><span>Recuperado: '+money(x.recovered,a.moneda)+'</span></div><div class="goal-meta"><strong>Pendiente</strong><strong>'+money(x.remaining,a.moneda)+'</strong></div>'+(x.remaining>0&&a.estado!=='anulado'?'<div class="v2-actions"><button type="button" class="button button-primary" data-receivable-recover="'+esc(a.id)+'">Registrar recuperación</button></div>':'')+'<details class="goal-history"><summary>Historial · '+x.recoveries.length+' recuperación(es)</summary><div class="goal-history-body">'+history+'</div></details></article>';
    }).join(''):'<div class="empty">'+(receivableFilter==='pendientes'?'No hay adelantos pendientes por recuperar.':'No hay adelantos en este filtro.')+'</div>';
  }
  function renderMovementFilters() {
    const host=$('v2MovementFilters');if(!host)return;
    const select=(key,items)=>'<label class="movement-filter-field">'+esc(({currency:'Moneda',account:'Cuenta',category:'Categoría',nature:'Naturaleza'})[key]||key)+'<select data-movement-filter-draft="'+key+'">'+items.map(([value,label])=>'<option value="'+esc(value)+'"'+(movementFilters[key]===value?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>';
    const definitions=[
      ['currency','Moneda',['CUP','EUR','USD'].map(x=>[x,x])],
      ['account','Cuenta',data.cuentas.map(a=>[a.id,a.nombre+' ('+a.moneda+')'])],
      ['category','Categoría',data.categorias.map(c=>[c.id,c.nombre])],
      ['nature','Naturaleza',['esencial','importante','discrecional','extraordinario'].map(x=>[x,x.charAt(0).toUpperCase()+x.slice(1)])]
    ];
    const active=definitions.filter(([key])=>movementFilters[key]!=='all');
    const chips=active.map(([key,label,items])=>{const selected=items.find(([value])=>value===movementFilters[key]);return '<button type="button" class="movement-filter-chip" data-clear-movement-filter="'+key+'">'+esc(label)+': '+esc(selected?.[1]||'Seleccionado')+' <span aria-hidden="true">×</span></button>';}).join('')+
      (movementFilters.type.length?'<button type="button" class="movement-filter-chip" data-clear-movement-filter="type">Tipo: '+movementFilters.type.length+' <span aria-hidden="true">×</span></button>':'')+
      (movementFilters.showCancelled?'<button type="button" class="movement-filter-chip" data-clear-movement-filter="showCancelled">Incluye anulados <span aria-hidden="true">×</span></button>':'');
    host.innerHTML='<div class="movement-scope-row"><label>Ámbito<select data-movement-scope><option value="actual">Período actual</option><option value="mes">Mes natural</option><option value="rango">Rango de fechas</option></select></label>'+(movementScope==='rango'?'<label>Desde<input type="date" data-movement-range-start value="'+esc(movementRangeStart)+'"></label><label>Hasta<input type="date" data-movement-range-end value="'+esc(movementRangeEnd)+'"></label>':'')+'</div><div class="movement-filter-toolbar"><div class="movement-filter-search"><input type="search" data-movement-filter="search" value="'+esc(movementFilters.search)+'" placeholder="Buscar por descripción, categoría o persona..." aria-label="Buscar movimientos"></div><button type="button" class="button button-outline movement-filter-open" data-open-movement-filters><span aria-hidden="true">☷</span> Filtros'+(active.length||movementFilters.type.length||movementFilters.showCancelled?' ('+(active.length+movementFilters.type.length+(movementFilters.showCancelled?1:0))+')':'')+'</button></div>'+(active.length||movementFilters.type.length||movementFilters.showCancelled?'<div class="movement-filter-active">'+chips+'<button type="button" class="movement-filter-clear" data-clear-all-movement-filters>Limpiar todo</button></div>':'');
    const scopeSelect=host.querySelector('[data-movement-scope]');if(scopeSelect){scopeSelect.value=movementScope;scopeSelect.onchange=()=>{movementScope=scopeSelect.value;if(movementScope==='rango'&&!movementRangeStart){const now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');movementRangeStart=today.slice(0,7)+'-01';movementRangeEnd=today;}render();};}
    host.querySelector('[data-movement-range-start]')?.addEventListener('change',event=>{movementRangeStart=event.target.value;render();});
    host.querySelector('[data-movement-range-end]')?.addEventListener('change',event=>{movementRangeEnd=event.target.value;render();});
    const dialog=$('v2MovementFilterDialog');
    if(dialog){
      const body=$('v2MovementFilterDialogBody');
      const typeChecks=Object.entries(typeNames).map(([value,label])=>'<label class="movement-type-option"><input type="checkbox" data-movement-type="'+esc(value)+'" '+(movementFilters.type.includes(value)?'checked':'')+'><span>'+esc(label)+'</span></label>').join('');
      body.innerHTML='<fieldset class="movement-type-filter"><legend>Tipo (puedes elegir varios)</legend>'+typeChecks+'</fieldset><label class="movement-cancelled-toggle"><input type="checkbox" data-movement-show-cancelled '+(movementFilters.showCancelled?'checked':'')+'> Mostrar anulados</label><div class="movement-filter-dialog-grid">'+definitions.map(([key,,items])=>select(key,[['all',({currency:'Todas las monedas',account:'Todas las cuentas',category:'Todas las categorías',nature:'Todas las naturalezas'})[key]],...items])).join('')+'</div>';
    }
  }
  function options(items, value, label) {
    return items.map(x => '<option value="'+esc(value(x))+'">'+esc(label(x))+'</option>').join('');
  }
  function accountOptions(currency) {
    return options(activeAccounts().filter(a=>!currency || a.moneda===currency),a=>a.id,a=>a.nombre+' ('+a.moneda+' · '+(a.operativa?'Operativa':'Reserva')+')');
  }
  function allocationOptions(type) {
    const choices=activeAllocations().filter(a=>type!=='aportacion'||!(a.tipo==='objetivo'&&a.estado==='pausada'));
    return options(choices,a=>a.id,a=>a.nombre+' ('+a.moneda+')');
  }
  function debtOptions() {
    return options(data.deudas.filter(d=>['deuda_real','obligacion_confirmada'].includes(d.tipo)&&!['saldada','cancelada'].includes(d.estado)),d=>d.id,d=>d.acreedor+' ('+d.moneda+')');
  }
  function advanceOptions() {
    return options(data.movimientos.filter(m=>m.tipo==='adelanto'&&m.estado!=='anulado'&&window.FinanzasEngineV2.advanceOutstanding(data,m.id)>0),m=>m.id,m=>m.persona+' · pendiente '+money(window.FinanzasEngineV2.advanceOutstanding(data,m.id),m.moneda));
  }
  function field(label, control, id) {
    return '<label>'+label+'<'+(control||'input')+' id="'+id+'"></'+(control||'input')+'</label>';
  }
  function createDialog() {
    if (dialog) return;
    dialog = document.createElement('dialog');
    dialog.id = 'v2MovementDialog';
    dialog.className = 'dialog movement-entry-dialog';
    dialog.innerHTML = '<form id="v2MovementForm"><div class="dialog-head movement-entry-header"><h2 id="v2DialogTitle">Nuevo movimiento</h2><button type="button" class="close" id="v2Close" aria-label="Cerrar formulario">×</button></div><div class="movement-entry-scroll"><input id="v2EditId" type="hidden"><input id="v2Type" type="hidden" value="gasto"><input id="v2OriginReparto" type="hidden"><div id="v2DynamicFields"></div><label>Fecha<input id="v2Date" type="date" required></label><label>Descripción<input id="v2Description" maxlength="160" required></label><p id="v2Error" class="error"></p></div><div class="dialog-actions movement-entry-actions"><button type="button" class="button button-outline" id="v2Cancel">Cancelar</button><button type="submit" class="button button-primary">Guardar movimiento</button></div></form>';
    document.body.appendChild(dialog);
    $('v2Close').onclick = $('v2Cancel').onclick = cancelMovementDialog;
    const movementForm=$('v2MovementForm');movementForm.addEventListener('input',saveMovementDraft);movementForm.addEventListener('change',saveMovementDraft);
    dialog.addEventListener('cancel',()=>{if(movementDraftActive)clearMovementDraft($('v2EditId')?.value||null);movementDraftActive=false});
    $('v2MovementForm').onsubmit = submitMovement;
  }
  function renderFields(existing) {
    const type = $('v2Type').value;
    const editing = Boolean($('v2EditId').value);
    let html = '';
    if(editing&&!['cambio_divisa','adelanto'].includes(type)){$('v2DynamicFields').innerHTML='<p class="muted">En esta versión solo puedes modificar la fecha y la descripción. Para cambiar otros datos, anula el movimiento y registra uno nuevo.</p>';return;}
    if (type === 'gasto') {
      html += '<label>Importe realmente pagado<input id="v2Amount" type="text" inputmode="decimal" placeholder="0,00" required></label>';
      html += '<label>Moneda<select id="v2Currency"><option>CUP</option><option>EUR</option><option>USD</option></select></label>';
      html += '<label>Cuenta<select id="v2Account">'+accountOptions("CUP")+'</select></label>';
      const activeCategories=data.categorias.filter(c=>c.estado==='activa');
      const categoryUse={};(data.movimientos||[]).filter(m=>m.tipo==='gasto'&&m.estado!=='anulado'&&m.categoria_id).forEach(m=>categoryUse[m.categoria_id]=(categoryUse[m.categoria_id]||0)+1);
      const frequentCategories=activeCategories.slice().sort((a,b)=>(categoryUse[b.id]||0)-(categoryUse[a.id]||0)||a.nombre.localeCompare(b.nombre,'es')).slice(0,5);
      html += '<div class="v2-category-quick" aria-label="Categorías frecuentes">'+frequentCategories.map(c=>'<button type="button" class="v2-category-chip" data-v2-category="'+esc(c.id)+'">'+esc(c.nombre)+'</button>').join('')+'</div>';
      html += '<label>Buscar categoría<input id="v2CategorySearch" type="search" placeholder="Escribe para filtrar"></label>';
      html += '<label>Categoría<select id="v2Category" required><option value="" selected>Selecciona una categoría</option>'+options(activeCategories,c=>c.id,c=>c.nombre)+'</select></label>';
      html += '<button type="button" class="text-button v2-new-category" id="v2NewCategory">Nueva categoría</button>';
      const todayValue=(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})();
      const activeRecurring=(data.recurrentes||[]).filter(r=>r.estado==='activo'&&r.proxima_fecha<=todayValue);
      const recurringStart=activeRecurring.reduce((start,r)=>r.proxima_fecha<start?r.proxima_fecha:start,todayValue);
      const dueOccurrences=window.FinanzasStageDEngine?.calculateOccurrences(data,recurringStart,todayValue)||[];
      const firstDueByRecurring=new Map();
      for(const occurrence of dueOccurrences){
        const recurring=(data.recurrentes||[]).find(r=>r.id===occurrence.recurrente_id);
        if(recurring&&['diaria','laboral'].includes(recurring.frecuencia)&&occurrence.fecha!==todayValue)continue;
        if(!firstDueByRecurring.has(occurrence.recurrente_id))firstDueByRecurring.set(occurrence.recurrente_id,occurrence);
      }
      const recurringOptions=(data.recurrentes||[]).filter(r=>r.estado==='activo'&&(r.frecuencia!=='cada_periodo'||firstDueByRecurring.has(r.id))).map(r=>{const occurrence=firstDueByRecurring.get(r.id),date=occurrence?.fecha||r.proxima_fecha,amount=occurrence?.importe_minor??r.importe_minor;return {r,date,amount}}).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))).map(({r,date,amount})=>'<option value="'+esc(r.id+'|'+date)+'">'+esc(r.nombre)+' · '+esc(r.frecuencia)+' · '+formatDate(date)+' · '+money(amount,r.moneda)+'</option>').join('');
      html += '<label>¿Pago de un recurrente?<select id="v2Recurring"><option value="">No es un pago recurrente</option>'+recurringOptions+'</select></label>';
      html += '<details class="v2-optional-pricing"><summary>Precio original y descuento (opcional)</summary><div class="form-grid"><label>Precio original<input id="v2OriginalPrice" type="text" inputmode="decimal" placeholder="0,00"></label><label>Descuento<input id="v2Discount" type="text" inputmode="decimal" placeholder="0,00"></label></div></details>';
      html += '<label>Naturaleza<select id="v2Nature" required disabled><option value="" selected>Selecciona una categoría primero</option><option value="esencial">Esencial</option><option value="importante">Importante</option><option value="discrecional">Discrecional</option><option value="extraordinario">Extraordinario</option></select></label>';
    } else if (type === 'ingreso') {
      html += '<label>Importe<input id="v2Amount" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Moneda<select id="v2Currency"><option>CUP</option><option>EUR</option><option>USD</option></select></label><label>Cuenta<select id="v2Account">'+accountOptions("CUP")+'</select></label><label>Tipo de ingreso<select id="v2Subtype"><option value="habitual">Habitual</option><option value="extraordinario">Extraordinario</option></select></label><p id="v2HabitualNote" class="muted">Para tu cobro principal usa <button type="button" class="text-button" id="v2OpenPrimaryIncome">Registrar cobro</button>.</p>';
    } else if (type === 'transferencia') {
      html += '<label>Importe<input id="v2Amount" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Moneda<select id="v2Currency"><option>CUP</option><option>EUR</option><option>USD</option></select></label><label>Cuenta de origen<select id="v2From">'+accountOptions()+'</select></label><label>Cuenta de destino<select id="v2To">'+accountOptions()+'</select></label><p id="v2TransferAvailability" class="muted" aria-live="polite"></p>';
    } else if (type === 'cambio_divisa') {
      html += '<label>Importe entregado (incluye la comisión)<input id="v2Given" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Comisión incluida en el importe entregado<input id="v2Fee" type="text" inputmode="decimal" value="0,00"></label><label>Cuenta de origen<select id="v2From">'+accountOptions()+'</select></label><label>Importe recibido<input id="v2Received" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Cuenta de destino<select id="v2To">'+accountOptions()+'</select></label><p id="v2ExchangeRate" class="muted">Introduce los importes para calcular la tasa implícita.</p>';
    } else if (type === 'aportacion' || type === 'retirada') {
      html += '<label>Importe<input id="v2Amount" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Asignación<select id="v2Allocation">'+allocationOptions(type)+'</select></label>';
    } else if (type === 'pago_deuda') {
      html += '<label>Deuda<select id="v2Debt">'+debtOptions()+'</select></label><label>Cuenta de pago<select id="v2Account">'+accountOptions()+'</select></label><label>Importe<input id="v2Amount" type="text" inputmode="decimal" placeholder="0,00" required></label>';
    } else if (type === 'adelanto') {
      html += '<label>Importe entregado<input id="v2Amount" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Importe por recuperar<input id="v2Receivable" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Cuenta<select id="v2Account">'+accountOptions('CUP')+'</select></label><label>Persona<input id="v2Person" required maxlength="80"></label>';
    } else if (type === 'recuperacion_adelanto') {
      html += '<label>Adelanto<select id="v2Advance">'+advanceOptions()+'</select></label><label>Cuenta donde recibes el dinero<select id="v2Account">'+accountOptions()+'</select></label><label>Importe recuperado<input id="v2Amount" type="text" inputmode="decimal" placeholder="0,00" required></label>';
    } else if (type === 'ajuste_conciliacion') {
      html += '<label>Cuenta a conciliar<select id="v2Account">'+accountOptions()+'</select></label><label>Saldo real que tienes<input id="v2Actual" type="text" inputmode="decimal" placeholder="0,00" required></label><label>Motivo<input id="v2Reason" maxlength="160"></label><p class="muted">Se calculará la diferencia con el saldo registrado y se pedirá confirmación antes de crear el ajuste.</p>';
    }
    $('v2DynamicFields').innerHTML = html;
    const recurringSelect=$('v2Recurring');
    if(recurringSelect)recurringSelect.addEventListener('change',()=>{
      const [recurringId,occurrenceDate]=recurringSelect.value.split('|');
      const recurrent=data.recurrentes.find(r=>r.id===recurringId&&r.estado==='activo');
      if(!recurrent)return;
      $('v2Currency').value=recurrent.moneda;
      $('v2Currency').onchange?.();
      const account=activeAccounts().find(a=>a.id===recurrent.cuenta_habitual_id&&a.moneda===recurrent.moneda)
        ||activeAccounts().find(a=>a.moneda===recurrent.moneda&&a.operativa)
        ||activeAccounts().find(a=>a.moneda===recurrent.moneda);
      if(account)$('v2Account').value=account.id;
      if($('v2Category')&&data.categorias.some(c=>c.id===recurrent.categoria_id&&c.estado==='activa')){$('v2Category').value=recurrent.categoria_id;$('v2Category').dispatchEvent(new Event('change',{bubbles:true}));}
      if($('v2Nature')){$('v2Nature').disabled=false;$('v2Nature').value=recurrent.naturaleza;}
      if($('v2Amount'))$('v2Amount').value=formatAmountInput(recurrent.importe_minor);
      if(!$('v2Description').value.trim())$('v2Description').value=recurrent.nombre;
      recurringSelect.dataset.occurrence=occurrenceDate;
    });
    const categorySelect=$('v2Category'),categorySearch=$('v2CategorySearch');
    if(categorySelect&&categorySearch){
      let selectedCategory=categorySelect.value;
      const syncCategoryChips=()=>$('v2DynamicFields').querySelectorAll('[data-v2-category]').forEach(button=>button.classList.toggle('active',button.dataset.v2Category===categorySelect.value));
      const filterCategories=()=>{
        const query=categorySearch.value.trim().toLocaleLowerCase('es');
        const matches=data.categorias.filter(c=>c.estado==='activa'&&c.nombre.toLocaleLowerCase('es').includes(query));
        categorySelect.innerHTML='<option value="">Selecciona una categoría</option>'+options(matches,c=>c.id,c=>c.nombre);
        categorySelect.value=matches.some(c=>c.id===selectedCategory)?selectedCategory:'';
        syncCategoryChips();
      };
      categorySearch.addEventListener('input',filterCategories);
      categorySelect.addEventListener('change',()=>{
        selectedCategory=categorySelect.value;
        const nature=$('v2Nature');
        if(!selectedCategory){if(nature){nature.value='';nature.disabled=true;}syncCategoryChips();return;}
        if(nature)nature.disabled=false;
        const counts={};(data.movimientos||[]).filter(m=>m.tipo==='gasto'&&m.estado!=='anulado'&&m.categoria_id===selectedCategory&&['esencial','importante','discrecional','extraordinario'].includes(m.naturaleza)).forEach(m=>counts[m.naturaleza]=(counts[m.naturaleza]||0)+1);
        const suggested=Object.entries(counts).sort((a,b)=>b[1]-a[1]||['esencial','importante','discrecional','extraordinario'].indexOf(a[0])-['esencial','importante','discrecional','extraordinario'].indexOf(b[0]))[0];
        if(nature)nature.value=suggested?.[0]||'';
        syncCategoryChips();
      });
      $('v2DynamicFields').querySelectorAll('[data-v2-category]').forEach(button=>button.onclick=()=>{
        categorySearch.value='';filterCategories();categorySelect.value=button.dataset.v2Category;categorySelect.dispatchEvent(new Event('change',{bubbles:true}));
      });
      syncCategoryChips();
    }
    $('v2NewCategory')?.addEventListener('click',()=>{dialog?.close();window.goto?.('categorias');$('stageGCategoryName')?.focus();});
    $('v2DynamicFields').querySelector('[data-open-pay-calendar]')?.addEventListener('click',()=>{dialog?.close();window.goto?.('calendario');});
    const updateSelect = (id, currency, excluded) => {
      const select=$(id);
      if (!select) return;
      const previous=select.value;
      const choices=activeAccounts().filter(a=>(!currency||a.moneda===currency)&&a.id!==excluded);
      select.innerHTML=options(choices,a=>a.id,a=>a.nombre+' ('+a.moneda+')');
      if (choices.some(a=>a.id===previous)) select.value=previous;
    };
    const currencySelect=$('v2Currency');
    const transferSubmit=$('v2MovementForm')?.querySelector('button[type="submit"]');
    const refreshTransferAvailability=()=>{
      if(type!=='transferencia'||!currencySelect)return;
      const currency=currencySelect.value,previousFrom=$('v2From')?.value||'';
      updateSelect('v2From',currency);
      if(previousFrom&&[...$('v2From').options].some(option=>option.value===previousFrom))$('v2From').value=previousFrom;
      const from=$('v2From')?.value||'';
      updateSelect('v2To',currency,from);
      const sourceCount=activeAccounts().filter(a=>a.moneda===currency).length;
      const destinationCount=activeAccounts().filter(a=>a.moneda===currency&&a.id!==from).length;
      const message=!sourceCount?'No tienes cuentas activas en '+currency+'.':!destinationCount?'Necesitas al menos dos cuentas activas en '+currency+' para realizar una transferencia.':'';
      const notice=$('v2TransferAvailability');if(notice)notice.textContent=message;
      if(transferSubmit)transferSubmit.disabled=!sourceCount||!destinationCount||!from||!$('v2To')?.value;
    };
    if (currencySelect) currencySelect.onchange=()=>{
      if (type==='gasto'||type==='ingreso') updateSelect('v2Account',currencySelect.value);
      if (type==='transferencia') refreshTransferAvailability();
    };
    if(type==='transferencia')refreshTransferAvailability();
    if ($('v2From') && type==='transferencia') $('v2From').onchange=refreshTransferAvailability;
    if ($('v2From') && type==='cambio_divisa') $('v2From').onchange=()=>{
      const from=data.cuentas.find(a=>a.id===$('v2From').value);
      const previous=$('v2To').value;
      const choices=activeAccounts().filter(a=>a.moneda!==from.moneda);
      $('v2To').innerHTML=options(choices,a=>a.id,a=>a.nombre+' ('+a.moneda+')');
      if (choices.some(a=>a.id===previous)) $('v2To').value=previous;
    };
    
    if ($('v2Currency') && (type==='gasto'||type==='ingreso')) $('v2Account').onchange=()=>{ const account=data.cuentas.find(a=>a.id===$('v2Account').value); if(account) $('v2Currency').value=account.moneda; };
    if ($('v2Debt')) $('v2Debt').onchange=()=>{
      const debt=data.deudas.find(d=>d.id===$('v2Debt').value);
      updateSelect('v2Account',debt?.moneda);
    };
    if ($('v2Advance')) $('v2Advance').onchange=()=>{
      const advance=data.movimientos.find(m=>m.id===$('v2Advance').value);
      updateSelect('v2Account',advance?.moneda);
    };
    const updateExchangeRate=()=>{
      if (!$('v2ExchangeRate')) return;
      const from=data.cuentas.find(a=>a.id===$('v2From')?.value);
      const to=data.cuentas.find(a=>a.id===$('v2To')?.value);
      const given=parseLocalizedAmount($('v2Given')?.value||'0');
      const fee=Number($('v2Fee')?.value||0);
      const received=parseLocalizedAmount($('v2Received')?.value||'0');
      const net=given-fee;
      $('v2ExchangeRate').textContent=net>0&&received>0&&from&&to?'Tasa implícita informativa: 1 '+from.moneda+' = '+new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:4,maximumFractionDigits:4}).format(received/net)+' '+to.moneda:'Introduce los importes para calcular la tasa implícita.';
    };
    for (const id of ['v2Given','v2Fee','v2Received','v2From','v2To']) if ($(id)) $(id).addEventListener('input',updateExchangeRate);
    if ($('v2From')) $('v2From').addEventListener('change',updateExchangeRate);
    if ($('v2To')) $('v2To').addEventListener('change',updateExchangeRate);
    if (existing) {
      const minor = existing.importe_minor ?? 0;
      if ($('v2Amount')) $('v2Amount').value = formatAmountInput(minor);
      if ($('v2Date')) $('v2Date').value = existing.fecha;
      if ($('v2Description')) $('v2Description').value = existing.descripcion;
      if ($('v2Currency')) $('v2Currency').value = existing.moneda;
      if ($('v2Account')) $('v2Account').value = existing.cuenta_id || '';
      if ($('v2Category')) $('v2Category').value = existing.categoria_id || '';
      if ($('v2Nature')) {$('v2Nature').disabled=!Boolean(existing.categoria_id);$('v2Nature').value = existing.naturaleza || '';}
      if ($('v2OriginalPrice')) $('v2OriginalPrice').value = existing.precio_original_minor == null ? '' : formatAmountInput(existing.precio_original_minor);
      if ($('v2Discount')) $('v2Discount').value = existing.descuento_minor == null ? '' : formatAmountInput(existing.descuento_minor);
      if ($('v2Given')) $('v2Given').value = formatAmountInput(existing.importe_entregado_minor ?? existing.importe_minor ?? 0);
      if ($('v2Fee')) $('v2Fee').value = (existing.comision_minor || 0) / 100;
      if ($('v2Received')) $('v2Received').value = formatAmountInput(existing.importe_recibido_minor || 0);
      if ($('v2From')) $('v2From').value = existing.cuenta_origen_id || '';
      if ($('v2To')) $('v2To').value = existing.cuenta_destino_id || '';
      if ($('v2Allocation')) $('v2Allocation').value = existing.asignacion_id || '';
      if ($('v2Debt')) $('v2Debt').value = existing.deuda_id || '';
      if ($('v2Advance')) $('v2Advance').value = existing.adelanto_id || '';
      if ($('v2Receivable')) $('v2Receivable').value = (existing.importe_por_cobrar_minor ?? existing.importe_minor ?? 0) / 100;
      if ($('v2Person')) $('v2Person').value = existing.persona || '';
      if ($('v2Actual')) $('v2Actual').value = formatAmountInput(existing.saldo_real_minor || 0);
      if ($('v2Reason')) $('v2Reason').value = existing.motivo || '';
    }
    if (type==='transferencia' && $('v2From') && $('v2To')) updateSelect('v2To',$('v2Currency').value,$('v2From').value);
    if (type==='cambio_divisa' && $('v2From')?.onchange) $('v2From').onchange();
    if (type==='pago_deuda' && $('v2Debt')?.onchange) $('v2Debt').onchange();
    if (type==='recuperacion_adelanto' && $('v2Advance')?.onchange) $('v2Advance').onchange();
    if (type==='cambio_divisa') updateExchangeRate();
  }
  function openMovement(existing, defaults) {
    createDialog();
    const draft=!defaults?readMovementDraft(existing||null):null;
    movementDraftActive=!defaults;
    $('v2EditId').value = existing?.id || '';
    $('v2Type').disabled = Boolean(existing);
    const validTypes=Object.keys(typeNames).filter(x=>x!=='reversion'&&x!=='ajuste_legacy'&&x!=='ajuste_conciliacion');
    $('v2Type').value = existing?.tipo || defaults?.tipo || (draft&&validTypes.includes(draft.type)?draft.type:'gasto');
    $('v2DialogTitle').textContent = existing ? 'Editar movimiento' : ({gasto:'Nuevo gasto',ingreso:'Nuevo ingreso',transferencia:'Nueva transferencia',cambio_divisa:'Nuevo cambio de divisa',pago_deuda:'Registrar pago de deuda',adelanto:'Registrar adelanto',recuperacion_adelanto:'Registrar recuperación',ajuste_conciliacion:'Ajuste de conciliación'}[$('v2Type').value] || 'Nuevo movimiento');
    $('v2Date').value = existing?.fecha || defaults?.fecha || new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')+'-'+String(new Date().getDate()).padStart(2,'0');
    $('v2Description').value = existing?.descripcion || defaults?.descripcion || '';
    if($('v2OriginReparto'))$('v2OriginReparto').value=existing?.origen_reparto||defaults?.origen_reparto||'';
    $('v2Error').textContent = '';
    renderFields(existing);
    $('v2Subtype')?.addEventListener('change',updateHabitualIncomeNote);
    $('v2OpenPrimaryIncome')?.addEventListener('click',()=>window.openPrimaryIncomeForm?.());
    updateHabitualIncomeNote();
    if(draft)restoreMovementDraft(draft);
    if(defaults&&!existing){
      if($('v2Currency')&&defaults.moneda){$('v2Currency').value=defaults.moneda;$('v2Currency').onchange?.();}
      if($('v2Amount')&&Number.isSafeInteger(defaults.importe_minor))$('v2Amount').value=formatAmountInput(defaults.importe_minor);
      if($('v2Account')&&defaults.cuenta_id)$('v2Account').value=defaults.cuenta_id;
      if($('v2Subtype')&&defaults.subtipo)$('v2Subtype').value=defaults.subtipo;
      updateHabitualIncomeNote();
      updateHabitualIncomeNote();
      if($('v2Category')&&defaults.categoria_id){$('v2Category').value=defaults.categoria_id;$('v2Category').dispatchEvent(new Event('change',{bubbles:true}));}
      if($('v2Nature')){$('v2Nature').disabled=!Boolean($('v2Category')?.value);if(defaults.naturaleza&&$('v2Category')?.value)$('v2Nature').value=defaults.naturaleza;}
      if($('v2Recurring')&&defaults.recurrente_id){
        const date=defaults.ocurrencia_fecha||defaults.fecha||today();
        const value=defaults.recurrente_id+'|'+date;
        if(![...$('v2Recurring').options].some(option=>option.value===value)){
          const recurrent=data.recurrentes.find(x=>x.id===defaults.recurrente_id);
          if(recurrent){const option=document.createElement('option');option.value=value;option.textContent=recurrent.nombre+' · '+formatDate(date)+' · '+money(defaults.importe_minor??recurrent.importe_minor,recurrent.moneda);$('v2Recurring').add(option);}
        }
        $('v2Recurring').value=value;
      }
      if($('v2Allocation')&&defaults.asignacion_id)$('v2Allocation').value=defaults.asignacion_id;
      if($('v2Advance')&&defaults.adelanto_id)$('v2Advance').value=defaults.adelanto_id;
      const fields={v2From:defaults.cuenta_origen_id,v2To:defaults.cuenta_destino_id,v2Given:defaults.importe_entregado_minor,v2Received:defaults.importe_recibido_minor,v2Fee:defaults.comision_minor,v2Debt:defaults.deuda_id,v2Person:defaults.persona,v2Receivable:defaults.importe_por_cobrar_minor,v2Subtype:defaults.subtipo};
      Object.entries(fields).forEach(([id,value])=>{if($(id)&&value!==undefined&&value!==null)$(id).value=['v2Given','v2Received','v2Fee','v2Receivable','v2Actual'].includes(id)?formatAmountInput(value):value;});
      if($('v2From')?.onchange)$('v2From').onchange();
      if($('v2To')&&defaults.cuenta_destino_id)$('v2To').value=defaults.cuenta_destino_id;
      if($('v2Debt')?.onchange)$('v2Debt').onchange();
      if($('v2Advance')?.onchange)$('v2Advance').onchange();
      if($('v2Account')&&defaults.cuenta_id)$('v2Account').value=defaults.cuenta_id;
      if($('v2To')&&defaults.cuenta_destino_id)$('v2To').value=defaults.cuenta_destino_id;
    }
    dialog.showModal();
  }
  // Compartir el formulario v2 con las acciones rápidas de Inicio.
  window.openMovement = openMovement;
  window.openMovementV2 = openMovement;
  function parseLocalizedAmount(raw){
    let value=String(raw??'').trim().replace(/\s/g,'');
    if(!value)return NaN;
    if(value.includes(',')&&value.includes('.'))value=value.replace(/\./g,'').replace(',','.');
    else if(value.includes(','))value=value.replace(',','.');
    return Number(value);
  }
  function formatAmountInput(minorValue){
    return new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:2,maximumFractionDigits:2}).format((minorValue||0)/100);
  }
  function minor(id) {
    const value = parseLocalizedAmount($(id)?.value);
    if (!Number.isFinite(value) || value < 0) throw new Error('Introduce un importe válido.');
    return Math.round((value + Number.EPSILON) * 100);
  }
  function requireActiveAccount(id,currency,label='cuenta') {
    const account=data.cuentas.find(a=>a.id===id);
    if(!account||account.estado!=='activa')throw new Error('Selecciona una '+label+' activa.');
    if(currency&&account.moneda!==currency)throw new Error('La '+label+' debe estar en '+currency+'.');
    return account;
  }
  let movementUndoTimer=null;
  function showMovementUndoToast(movementId){
    const toast=document.getElementById('toast');
    if(!toast)return;
    if(movementUndoTimer)clearTimeout(movementUndoTimer);
    toast.replaceChildren();
    const message=document.createElement('span');
    message.textContent='Movimiento guardado';
    const action=document.createElement('button');
    action.type='button';
    action.className='toast-undo-action';
    action.textContent='Deshacer';
    action.setAttribute('aria-label','Deshacer el movimiento guardado');
    action.onclick=()=>{
      if(movementUndoTimer)clearTimeout(movementUndoTimer);
      movementUndoTimer=null;
      try{
        const current=data.movimientos.find(item=>item.id===movementId);
        if(!current||current.estado==='anulado'){toast.classList.remove('show');return;}
        data=window.FinanzasEngineV2.cancelMovement(data,movementId,'Deshecho al instante');
        persist();
        toast.replaceChildren(document.createTextNode('Movimiento deshecho'));
        toast.classList.add('show');
        movementUndoTimer=setTimeout(()=>{toast.classList.remove('show');movementUndoTimer=null;},2300);
      }catch(error){
        toast.replaceChildren(document.createTextNode(error.message||'No se pudo deshacer el movimiento'));
        toast.classList.add('show');
        movementUndoTimer=setTimeout(()=>{toast.classList.remove('show');movementUndoTimer=null;},3500);
      }
    };
    toast.append(message,action);
    toast.classList.add('show','toast-with-action');
    movementUndoTimer=setTimeout(()=>{toast.classList.remove('show','toast-with-action');toast.replaceChildren();movementUndoTimer=null;},6000);
  }
  function showExtraordinaryIncomeOffer(amount){
    let offer=document.getElementById('v2ExtraordinaryIncomeOffer');
    if(offer)offer.remove();
    offer=document.createElement('dialog');offer.id='v2ExtraordinaryIncomeOffer';offer.className='dialog';
    offer.innerHTML='<div class="dialog-head"><h2>Ingreso extraordinario guardado</h2><button type="button" class="close" data-extra-close aria-label="Cerrar">×</button></div><p>Has registrado '+money(amount,'CUP')+' como ingreso extraordinario. Puedes decidir ahora cómo distribuirlo sin ejecutar ninguna acción automáticamente.</p><div class="dialog-actions"><button type="button" class="button button-outline" data-extra-close>Ahora no</button><button type="button" class="button button-primary" id="v2ViewExtraDistribution">Ver cómo repartirlo</button></div>';
    document.body.appendChild(offer);
    offer.querySelectorAll('[data-extra-close]').forEach(button=>button.onclick=()=>offer.close());
    offer.querySelector('#v2ViewExtraDistribution').onclick=()=>{
      offer.close();
      const opened=window.offerExtraordinaryIncomeDistribution?.(amount);
      if(!opened)window.showToast?.('El reparto no está disponible ahora. Revisa primero tu período y el modo prudente.');
    };
    offer.addEventListener('close',()=>offer.remove(),{once:true});
    offer.showModal();
  }
  function updateHabitualIncomeNote(){const note=$('v2HabitualNote');if(note)note.hidden=$('v2Subtype')?.value!=='habitual';}
  async function submitMovement(event) {
    event.preventDefault();
    const type = $('v2Type').value;
    const id = $('v2EditId').value;
    const currentPeriod=window.FinanzasStageCEngine?.currentPeriod(data),movementDate=$('v2Date').value;
    if(currentPeriod&&movementDate<currentPeriod.inicio&&!await window.appConfirm('Fecha anterior al período','La fecha elegida es anterior al inicio del período actual ('+formatDate(currentPeriod.inicio)+'). Los resúmenes de períodos ya cerrados no cambiarán. ¿Quieres continuar?','Continuar'))return;
    try {
      if (id) {
        const original = data.movimientos.find(m=>m.id===id);
        if(!original)throw new Error('El movimiento que intentas editar ya no existe. Actualiza la lista e inténtalo de nuevo.');
        const changes = { fecha:$('v2Date').value, descripcion:$('v2Description').value.trim() };
        if ($('v2Amount') && !['ajuste_conciliacion','cambio_divisa'].includes(original.tipo)) changes.importe_minor = minor('v2Amount');
        if (original.tipo === 'cambio_divisa' && $('v2Given')) {
          changes.importe_minor = minor('v2Given');
          changes.importe_entregado_minor = minor('v2Given');
          changes.importe_recibido_minor = minor('v2Received');
          changes.comision_minor = minor('v2Fee');
        }
        if (original.tipo === 'adelanto') {
          changes.importe_por_cobrar_minor = minor('v2Receivable');
          changes.persona = $('v2Person').value.trim();
        }
        data = window.FinanzasEngineV2.editMovement(data,id,changes);
      } else {
        const m = { id:uuid(), tipo:type, fecha:$('v2Date').value, descripcion:$('v2Description').value.trim(), estado:'vigente' };
        if (type === 'gasto') {
          const recurringValue=$('v2Recurring')?.value||'';
          const [recurringId,selectedOccurrence]=recurringValue.split('|');
          const recurrent=recurringId?data.recurrentes.find(r=>r.id===recurringId&&r.estado==='activo'):null;
          if(recurringId&&!recurrent)throw new Error('El recurrente seleccionado ya no está activo. Actualiza el formulario.');
          const account=requireActiveAccount($('v2Account').value,$('v2Currency').value);
          const category=data.categorias.find(c=>c.id===$('v2Category').value&&c.estado==='activa');
          if(!category)throw new Error('Selecciona una categoría activa.');
          if (!account.operativa && !await window.appConfirm('Usar una cuenta de reserva','Esta cuenta no es operativa: registrar el gasto utilizará dinero de una reserva. ¿Confirmas que realmente pagaste desde esa reserva?','Confirmar gasto')) return;
          const amount=minor('v2Amount');
          const original=$('v2OriginalPrice').value===''?null:minor('v2OriginalPrice');
          const discount=$('v2Discount').value===''?null:minor('v2Discount');
          if(recurrent){
            if(recurrent.moneda!==account.moneda)throw new Error('La cuenta debe usar la moneda del recurrente.');
            data=window.FinanzasStageDEngine.applyPayment(data,recurrent.id,{id:m.id,fecha:m.fecha,hoy:(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})(),ocurrencia_fecha:selectedOccurrence,importe_minor:amount,cuenta_id:account.id,descripcion:m.descripcion||recurrent.nombre});
            data={...data,movimientos:data.movimientos.map(x=>x.id===m.id?{...x,categoria_id:category.id,naturaleza:$('v2Nature').value,precio_original_minor:original,descuento_minor:discount,origen_reparto:$('v2OriginReparto')?.value||undefined}:x)};
          }else{
            Object.assign(m,{moneda:$('v2Currency').value,importe_minor:amount,cuenta_id:account.id,categoria_id:category.id,naturaleza:$('v2Nature').value,precio_original_minor:original,descuento_minor:discount,origen_reparto:$('v2OriginReparto')?.value||undefined});
          }
        }
        if (type === 'ingreso') { const account=data.cuentas.find(a=>a.id===$('v2Account').value); if(!account||account.estado!=='activa'||account.moneda!==$('v2Currency').value) throw new Error('Selecciona una cuenta activa de la misma moneda.'); const subtype=$('v2Subtype').value; Object.assign(m,{moneda:$('v2Currency').value,importe_minor:minor('v2Amount'),cuenta_id:account.id,subtipo:subtype,es_cobro_principal:false,mes_cobro:$('v2Date').value.slice(0,7)}); }
        if (type === 'transferencia') {
          const currency=$('v2Currency').value;
          const from=requireActiveAccount($('v2From').value,currency,'cuenta de origen');
          const to=requireActiveAccount($('v2To').value,currency,'cuenta de destino');
          if(from.id===to.id)throw new Error('La cuenta de origen y destino deben ser diferentes.');
          Object.assign(m,{moneda:currency,importe_minor:minor('v2Amount'),cuenta_origen_id:from.id,cuenta_destino_id:to.id});
        }
        if (type === 'cambio_divisa') {
          const from=requireActiveAccount($('v2From').value,null,'cuenta de origen');
          const to=requireActiveAccount($('v2To').value,null,'cuenta de destino');
          if(from.id===to.id)throw new Error('El cambio de divisa necesita dos cuentas diferentes.');
          if(from.moneda===to.moneda)throw new Error('Las cuentas del cambio deben tener monedas diferentes.');
          const given=minor('v2Given'),received=minor('v2Received'),fee=minor('v2Fee');
          if(given<=0||received<=0)throw new Error('Los importes entregado y recibido deben ser mayores que cero.');
          if(fee>given)throw new Error('La comisión no puede superar el importe entregado.');
          Object.assign(m,{moneda:from.moneda,importe_minor:given,importe_entregado_minor:given,importe_recibido_minor:received,comision_minor:fee,cuenta_origen_id:from.id,cuenta_destino_id:to.id});
        }
        if (type === 'aportacion' || type === 'retirada') {
          const allocation=data.asignaciones.find(a=>a.id===$('v2Allocation').value);
          if(!allocation)throw new Error('Selecciona una asignación válida.');
          if(type==='aportacion'&&allocation.tipo==='objetivo'&&allocation.estado==='pausada')throw new Error('No se pueden realizar nuevas aportaciones a un objetivo pausado. Reanúdalo primero.');
          const amount=minor('v2Amount');
          if (type === 'retirada') {
            const available=window.FinanzasEngineV2.calculateBalances(data).asignaciones[allocation.id] || 0;
            if (amount>available) throw new Error('La retirada supera el saldo de esta reserva.');
            const operationalAfter=window.FinanzasEngineV2.calculateBalances(data).dinero_operativo_CUP+(allocation.moneda==='CUP'?amount:0);
            if (!await window.appConfirm('Confirmar retirada','Vas a retirar '+money(amount,allocation.moneda)+' de «'+allocation.nombre+'». El dinero dejará de estar reservado. '+(allocation.moneda==='CUP'?'El dinero operativo CUP pasará a '+money(operationalAfter,'CUP')+'.':'La reserva en '+allocation.moneda+' se reducirá en '+money(amount,allocation.moneda)+'.')+' ¿Confirmas?','Retirar')) return;
            if(allocation.tipo==='fondo_emergencia'&&window.FinanzasStageEEngine){
              const beforeBalances=window.FinanzasEngineV2.calculateBalances(data);
              const beforeFund=window.FinanzasStageEEngine.emergencyFund(data,beforeBalances);
              const afterBalances={...beforeBalances,asignaciones:{...beforeBalances.asignaciones,[allocation.id]:available-amount}};
              const afterFund=window.FinanzasStageEEngine.emergencyFund(data,afterBalances);
              const afterMilestone=afterFund.hito_vigente_minor?afterFund.hito_meses+(afterFund.hito_meses===1?' mes':' meses')+' · meta '+money(afterFund.hito_vigente_minor,'CUP'):'sin hito vigente';
              if(!await window.appConfirm('Segunda confirmación · Fondo de emergencia','El saldo reservado bajará de '+money(available,'CUP')+' a '+money(available-amount,'CUP')+'. Hito antes: '+(beforeFund.hito_meses?beforeFund.hito_meses+(beforeFund.hito_meses===1?' mes':' meses'):'no definido')+'. Hito después: '+afterMilestone+'. Esta retirada reduce tu protección ante imprevistos. ¿Autorizas expresamente?','Autorizar retirada'))return;
            }
          }
          Object.assign(m,{moneda:allocation.moneda,importe_minor:amount,asignacion_id:allocation.id});
        }
        if (type === 'pago_deuda') {
          const debt=data.deudas.find(d=>d.id===$('v2Debt').value);
          if(!debt||debt.estado==='cancelada'||debt.tipo==='compromiso_condicionado')throw new Error('Selecciona una deuda activa que admita pagos.');
          const paymentAccount=requireActiveAccount($('v2Account').value,debt.moneda,'cuenta de pago');if(!paymentAccount.operativa&&!await window.appConfirm('Pagar desde una reserva','Esta cuenta es una reserva: el pago reducirá el dinero reservado en '+debt.moneda+'. ¿Confirmas que realizaste el pago desde esa reserva?','Confirmar pago'))return; const details={id:m.id,fecha:m.fecha,hoy:today(),importe_minor:minor('v2Amount'),cuenta_id:paymentAccount.id,descripcion:m.descripcion||('Pago a '+debt.acreedor)};
          let result=window.FinanzasStageDDebtEngine.registerPayment(data,debt.id,details);
          if(result.requires_installment_confirmation){
            const cuota=money(result.cuota_minor,debt.moneda);
            details.cuenta_como_cuota=await window.appConfirm('Aplicar pago a la cuota','El pago es inferior a la cuota de '+cuota+'. ¿Quieres que cuente como cuota pagada y avance la próxima fecha?','Sí, aplicar a la cuota');
            result=window.FinanzasStageDDebtEngine.registerPayment(data,debt.id,details);
          }
          data=result;
        }
        if (type === 'adelanto') {
          const account=requireActiveAccount($('v2Account').value,'CUP');
          const amount=minor('v2Amount'), receivable=minor('v2Receivable'), person=$('v2Person').value.trim();
          if(amount<=0||receivable<=0) throw new Error('Los importes entregado y por recuperar deben ser mayores que cero.');
          if(!person) throw new Error('Indica quién debe devolverte el dinero.');
          Object.assign(m,{moneda:account.moneda,importe_minor:amount,importe_por_cobrar_minor:receivable,cuenta_id:account.id,persona:person});
        }
        if (type === 'recuperacion_adelanto') {
          const advance=data.movimientos.find(x=>x.id===$('v2Advance').value&&x.tipo==='adelanto'&&x.estado!=='anulado');
          if(!advance)throw new Error('Selecciona un adelanto vigente.');
          const account=requireActiveAccount($('v2Account').value,advance.moneda,'cuenta de ingreso');
          Object.assign(m,{moneda:advance.moneda,importe_minor:minor('v2Amount'),adelanto_id:advance.id,cuenta_id:account.id});
        }
        if (type === 'ajuste_conciliacion') {
          const preview=window.FinanzasEngineV2.reconciliationPreview(data,$('v2Account').value,minor('v2Actual'));
          if (!preview.requiere_confirmacion) { dialog.close(); return; }
          if (!await window.appConfirm('Confirmar ajuste de conciliación','Saldo registrado: '+money(preview.saldo_registrado_minor,preview.moneda)+'\nSaldo real: '+money(preview.saldo_real_minor,preview.moneda)+'\nDiferencia: '+money(Math.abs(preview.diferencia_minor),preview.moneda)+' ('+(preview.diferencia_minor>0?'a favor':'en contra')+')\n\n¿Crear el ajuste?','Crear ajuste')) return;
          data=window.FinanzasEngineV2.createReconciliation(data,preview,{id:m.id,fecha:m.fecha,descripcion:m.descripcion,motivo:$('v2Reason').value});
        } else if(type!=='pago_deuda') {
          data=window.FinanzasEngineV2.appendMovement(data,m);
        }
      }
      const extraordinaryAmount=type==='ingreso'&&m.subtipo==='extraordinario'&&m.moneda==='CUP'&&m.importe_minor>=1000?m.importe_minor:0;
      const undoMovementId=!id&&['gasto','ingreso'].includes(type)?m.id:null;
      persist();
      if(movementDraftActive)clearMovementDraft(id||null);
      movementDraftActive=false;
      dialog.close();
      if(undoMovementId)showMovementUndoToast(undoMovementId);
      else if(window.showToast)window.showToast('Movimiento guardado');
      if(extraordinaryAmount>0)showExtraordinaryIncomeOffer(extraordinaryAmount);
    } catch (error) {
      $('v2Error').textContent = error.message || 'No se pudo guardar el movimiento.';
    }
  }
  function openGoalDialog(goal=null) {
    const form=$('goalForm');
    if(!form||!$('goalDialog'))return;
    form.reset();
    $('goalEditId').value=goal?.id||'';
    $('goalDialogTitle').textContent=goal?'Editar objetivo':'Nuevo objetivo';
    $('goalSaveButton').textContent=goal?'Guardar cambios':'Crear objetivo';
    $('goalName').value=goal?.nombre||'';
    $('goalTarget').value=goal?.meta_minor?String(goal.meta_minor/100):'';
    $('goalCurrency').value=goal?.moneda||'CUP';
    $('goalCurrency').disabled=Boolean(goal);
    $('goalPriority').value=goal?.prioridad||'media';
    $('goalDate').value=goal?.fecha_objetivo||'';
    $('goalError').textContent='';
    $('goalDialog').showModal();
    $('goalName').focus();
  }
  function createAllocation() { openGoalDialog(); }
  function submitGoalForm(event) {
    event.preventDefault();
    const id=$('goalEditId').value;
    const name=$('goalName').value.trim();
    const targetText=$('goalTarget').value.trim();
    const target=targetText===''?0:Number(targetText),targetMinor=Math.round((target+Number.EPSILON)*100);
    const currency=$('goalCurrency').value;
    const priority=$('goalPriority').value;
    const error=$('goalError');
    error.textContent='';
    if(!name||name.length>80){error.textContent='El nombre debe contener entre 1 y 80 caracteres.';return;}
    if(!Number.isFinite(target)||target<0||!Number.isSafeInteger(targetMinor)){error.textContent='Introduce una meta válida. El importe debe poder representarse con precisión de hasta dos decimales.';return;}
    if(!['CUP','EUR','USD'].includes(currency)){error.textContent='Selecciona una moneda válida.';return;}
    if(!['alta','media','baja'].includes(priority)){error.textContent='Selecciona una prioridad válida.';return;}
    try{
      if(id){
        data=window.FinanzasStageFEngine.updateGoal(data,id,{nombre:name,meta_minor:targetMinor,prioridad:priority,fecha_objetivo:$('goalDate').value||null});
      }else{
        const now=new Date().toISOString(),goalId=uuid();
        data.asignaciones.push({id:goalId,nombre:name,moneda:currency,tipo:'objetivo',estado:'activa',meta_minor:targetMinor,fecha_objetivo:$('goalDate').value||null,prioridad:priority,notas:'',creado_en:now,actualizado_en:now,historial_estado:[{id:uuid(),tipo:'creado',fecha:now.slice(0,10)}]});
      }
      persist();
      $('goalDialog').close();
      if(window.showToast)window.showToast(id?'Objetivo actualizado':'Objetivo creado');
    }catch(err){error.textContent=err.message||'No se pudo guardar el objetivo.';}
  }
  async function confirmMigratedSaved(id) {
    const allocation=data.asignaciones.find(a=>a.id===id);
    if(!allocation||allocation.legacy_saved_confirmed||!(allocation.legacy_saved_pending_minor>0)) return;
    const amount=allocation.legacy_saved_pending_minor;
    const balances=window.FinanzasEngineV2.calculateBalances(data);
    const available=Math.max(0,balances.dinero_operativo_por_moneda?.[allocation.moneda]??(allocation.moneda==='CUP'?balances.dinero_operativo_CUP:0));
    if(amount>available) {
      window.appAlert('Saldo insuficiente','No hay suficiente dinero disponible en '+allocation.moneda+' para respaldar este saldo pendiente. No se registró ninguna aportación. Si el dinero existe, concilia primero la cuenta correspondiente.');
      return;
    }
    if(!await window.appConfirm('Confirmar saldo anterior','Vas a confirmar que los '+money(amount,allocation.moneda)+' ya existían y pertenecen a «'+allocation.nombre+'». Se registrará una aportación inicial migrada. Esta acción no crea dinero nuevo. ¿Confirmas?','Confirmar saldo')) return;
    try {
      const movement={id:uuid(),tipo:'aportacion',fecha:new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')+'-'+String(new Date().getDate()).padStart(2,'0'),importe_minor:amount,moneda:allocation.moneda,descripcion:'Saldo anterior confirmado tras migración',estado:'vigente',asignacion_id:allocation.id,migrado:true};
      data=window.FinanzasEngineV2.appendMovement(data,movement);
      data.asignaciones=data.asignaciones.map(a=>a.id===id?{...a,legacy_saved_confirmed:true,legacy_saved_confirmed_minor:amount,legacy_saved_pending_minor:0,actualizado_en:new Date().toISOString()}:a);
      persist();
    } catch(error) { window.showToast?.(error.message||'No se pudo confirmar el saldo migrado.'); }
  }
  function openGoalUseDialog(goal,balance){
    $('goalUseId').value=goal.id;$('goalUseAmount').value=formatAmountInput(balance);$('goalUseAmount').max=(balance/100).toFixed(2);
    $('goalUseBalance').textContent=money(balance,goal.moneda);$('goalUseCurrency').textContent=goal.moneda;
    $('goalUseError').textContent='';$('goalUseDialog').showModal();
  }
  async function submitGoalUse(event){
    event.preventDefault();const id=$('goalUseId').value,goal=data.asignaciones.find(x=>x.id===id);if(!goal)return;
    const balance=window.FinanzasEngineV2.calculateBalances(data).asignaciones[id]||0,amount=Math.round(Number($('goalUseAmount').value)*100);
    if(!Number.isSafeInteger(amount)||amount<=0||amount>balance){$('goalUseError').textContent='Introduce un importe válido que no supere el saldo reservado.';return;}
    if(!await window.appConfirm('Usar dinero del objetivo','Retirar '+money(amount,goal.moneda)+' de «'+goal.nombre+'». El dinero volverá a estar disponible en su cuenta de origen. Después podrás registrar el gasto real; no se creará ningún gasto automáticamente. ¿Confirmas?','Continuar'))return;
    try{const result=window.FinanzasStageFEngine.useGoalForPurpose(data,id,{importe_minor:amount});data=result.state;persist();$('goalUseDialog').close();
      const account=data.cuentas.find(x=>x.estado==='activa'&&x.moneda===goal.moneda&&x.operativa),category=data.categorias.find(x=>x.nombre==='Finanzas y patrimonio'&&x.estado==='activa')||data.categorias.find(x=>x.estado==='activa');
      openMovement(null,{tipo:'gasto',moneda:goal.moneda,importe_minor:amount,cuenta_id:account?.id,categoria_id:category?.id,naturaleza:'importante',descripcion:'Uso del objetivo: '+goal.nombre});
    }catch(error){$('goalUseError').textContent=error.message||'No se pudo utilizar el objetivo.';}
  }
  function openGoalCancelDialog(goal,balance){
    $('goalCancelId').value=goal.id;$('goalCancelBalance').textContent=money(balance,goal.moneda);
    const available=type=>data.asignaciones.some(x=>x.tipo===type&&x.moneda===goal.moneda&&!['cancelada','archivada'].includes(x.estado)),choices=[];
    if(balance===0)choices.push(['liberar','Cerrar objetivo sin saldo']);
    else{
      if(available('ahorro_libre'))choices.push(['ahorro_libre','Mantener reservado como ahorro libre']);
      if(available('fondo_emergencia'))choices.push(['fondo_emergencia','Fondo de emergencia']);
      if(available('ahorro_largo_plazo'))choices.push(['ahorro_largo_plazo','Ahorro a largo plazo']);
      if(data.asignaciones.some(x=>x.tipo==='objetivo'&&x.id!==goal.id&&x.estado==='activa'&&x.moneda===goal.moneda))choices.push(['objetivo','Otro objetivo']);
      choices.push(['liberar','Liberar para uso operativo']);
    }
    $('goalCancelDestination').innerHTML=choices.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('');
    const targets=data.asignaciones.filter(x=>x.tipo==='objetivo'&&x.id!==goal.id&&x.estado==='activa'&&x.moneda===goal.moneda);
    $('goalCancelTarget').innerHTML=targets.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.nombre)+'</option>').join('');
    const updateDestinationHelp=()=>{
      const destination=$('goalCancelDestination').value,help=$('goalCancelDescription');
      $('goalCancelTargetWrap').classList.toggle('hidden',destination!=='objetivo');
      if(!help)return;
      if(balance===0)help.textContent='No queda dinero reservado. El objetivo se cerrará conservando su historial.';
      else if(destination==='liberar')help.textContent='El saldo dejará de estar reservado y volverá al dinero operativo de la cuenta.';
      else if(destination==='objetivo')help.textContent='El saldo se retirará de este objetivo y se aportará al objetivo seleccionado. El dinero seguirá reservado.';
      else help.textContent='El saldo se trasladará a '+(choices.find(x=>x[0]===destination)?.[1]||'la reserva seleccionada').toLowerCase()+'. Seguirá reservado y no pasará a dinero disponible.';
    };
    $('goalCancelDestination').onchange=updateDestinationHelp;
    updateDestinationHelp();
    $('goalCancelError').textContent='';$('goalCancelDialog').showModal();
  }
  async function submitGoalCancel(event){
    event.preventDefault();const id=$('goalCancelId').value,goal=data.asignaciones.find(x=>x.id===id);if(!goal)return;
    const destination=$('goalCancelDestination').value,targetId=$('goalCancelTarget').value||null;
    if(destination==='objetivo'&&!targetId){$('goalCancelError').textContent='Selecciona el objetivo de destino.';return;}
    const balance=window.FinanzasEngineV2.calculateBalances(data).asignaciones[id]||0;
    if(!await window.appConfirm('Cancelar objetivo','Cancelar «'+goal.nombre+'» y '+(balance>0?'mover '+money(balance,goal.moneda)+' al destino seleccionado.':'cerrar el objetivo sin saldo.')+' Esta operación conserva el historial. ¿Continuar?','Cancelar objetivo'))return;
    try{const result=window.FinanzasStageFEngine.cancelGoal(data,id,destination,{target_id:targetId});data=result.state;persist();$('goalCancelDialog').close();}
    catch(error){$('goalCancelError').textContent=error.message||'No se pudo cancelar el objetivo.';}
  }
  async function handleGoalListClick(button){
      if(!button)return;
      const confirmButton=button.closest('[data-v2-confirm-saved]');
      if(confirmButton){confirmMigratedSaved(confirmButton.dataset.v2ConfirmSaved);return;}
      const actionButton=button.closest('[data-goal-action]');
      if(!actionButton)return;
      const id=actionButton.dataset.goalId,action=actionButton.dataset.goalAction;
      const goal=data.asignaciones.find(x=>x.id===id);
      if(!goal||!window.FinanzasStageFEngine)return;
      const balances=window.FinanzasEngineV2.calculateBalances(data),balance=balances.asignaciones[id]||0;
      try{
        if(action==='pause'||action==='resume'){
          if(!await window.appConfirm(action==='pause'?'Pausar objetivo':'Reanudar objetivo',action==='pause'?'El dinero seguirá reservado y no se recomendarán nuevas aportaciones.':'El objetivo volverá a estar disponible para nuevas aportaciones.',action==='pause'?'Pausar':'Reanudar'))return;
          data=window.FinanzasStageFEngine.setGoalStatus(data,id,action==='pause'?'pausada':'activa');persist();return;
        }
        if(action==='edit'){ openGoalDialog(goal); return; }
        if(action==='contribute'||action==='withdraw'){
          if(action==='contribute'&&goal.estado==='pausada'){window.showToast?.('Reanuda el objetivo antes de aportar.');return;}
          openMovement(null,{tipo:action==='contribute'?'aportacion':'retirada',moneda:goal.moneda,asignacion_id:goal.id,descripcion:(action==='contribute'?'Aportación a objetivo: ':'Retirada de objetivo: ')+goal.nombre});
          return;
        }
        if(action==='cancel'){ openGoalCancelDialog(goal,balance); return; }
        if(action==='release-fx-funding'){
          const funding=data.asignaciones.find(x=>x.tipo==='financiacion_objetivo_divisa'&&x.objetivo_divisa_id===goal.id&&x.moneda==='CUP'&&!['cancelada','archivada'].includes(x.estado));
          if(!funding||(window.FinanzasEngineV2.calculateBalances(data).asignaciones[funding.id]||0)<=0)throw new Error('No hay CUP apartado para liberar.');
          openMovement(null,{tipo:'retirada',moneda:'CUP',asignacion_id:funding.id,descripcion:'Liberación para comprar '+goal.moneda+' destinada a '+goal.nombre});return;
        }
        if(action==='archive'){
          const funding=data.asignaciones.find(x=>x.tipo==='financiacion_objetivo_divisa'&&x.objetivo_divisa_id===goal.id);
          if(funding&&(window.FinanzasEngineV2.calculateBalances(data).asignaciones[funding.id]||0)>0){window.showToast?.('Primero libera o utiliza los CUP apartados para comprar divisa.');return;}
          if(!await window.appConfirm('Archivar objetivo','Se conservarán sus movimientos y acontecimientos. Podrás consultarlos en su historial desde el filtro «Archivados».','Archivar'))return;
          data=window.FinanzasStageFEngine.archiveGoal(data,id);persist();return;
        }
        if(action==='use'){
          if(goal.meta_minor>0&&balance<goal.meta_minor&&goal.estado!=='cumplida'){window.showToast?.('Aún no has alcanzado la meta.');return;}
          openGoalUseDialog(goal,balance);
        }
      }catch(error){window.showToast?.(error.message||'No se pudo actualizar el objetivo.');}
  }
  function showMoneyTab(tab){
    const selected=['cuentas','reservas','deudas'].includes(tab)?tab:'cuentas';
    document.querySelectorAll('[data-money-panel]').forEach(panel=>panel.classList.toggle('hidden',panel.dataset.moneyPanel!==selected));
    document.querySelectorAll('[data-money-tab]').forEach(button=>{
      const active=button.dataset.moneyTab===selected;
      button.classList.toggle('active',active);
      button.setAttribute('aria-selected',String(active));
    });
    if(selected==='deudas')window.refreshStageDDebt?.();
  }
  window.showMoneyTab=showMoneyTab;
  function openAccountEditor(account=null){
    let dlg=$('v2AccountDialog');
    if(!dlg){
      dlg=document.createElement('dialog');dlg.id='v2AccountDialog';dlg.className='dialog';
      dlg.innerHTML='<div class="dialog-head"><h2 id="v2AccountDialogTitle">Nueva cuenta</h2><button type="button" class="close" data-account-close>×</button></div><form id="v2AccountForm" novalidate><label>Nombre<input name="name" maxlength="60" required></label><div class="form-grid"><label>Moneda<select name="currency"><option value="CUP">CUP</option><option value="EUR">EUR</option><option value="USD">USD</option></select></label><label>Tipo<select name="type"><option value="efectivo">Efectivo</option><option value="tarjeta">Tarjeta</option><option value="banco">Cuenta bancaria</option><option value="billetera">Billetera digital</option><option value="divisas">Cuenta de divisas</option><option value="otra">Otra</option></select></label></div><label>Clasificación<select name="classification"><option value="operativa">Operativa</option><option value="reserva">Reserva</option></select></label><div id="v2AccountOpeningFields"><div class="form-grid"><label>Saldo inicial<input name="opening" type="text" inputmode="decimal" value="0" autocomplete="off"></label><label>Fecha del saldo inicial<input name="openingDate" type="date"></label></div></div><p class="muted">Operativa: cuenta que utilizas habitualmente. Reserva: cuenta cuyo dinero mantienes separado.</p><p id="v2AccountFormError" class="error" role="alert"></p><div class="dialog-actions"><button type="button" class="button button-outline" data-account-close>Cancelar</button><button type="submit" class="button button-primary">Guardar cuenta</button></div></form>';
      document.body.appendChild(dlg);
      dlg.querySelectorAll('[data-account-close]').forEach(x=>x.addEventListener('click',()=>dlg.close()));
      const form=$('v2AccountForm');
      const saveAccount=()=>{
        const error=$('v2AccountFormError');
        try {
        const fd=new FormData(form);
                const name=String(fd.get('name')||'').trim(),id=form.dataset.accountId||null,current=id?data.cuentas.find(a=>a.id===id):null,currency=String(fd.get('currency')||current?.moneda||''),type=String(fd.get('type')||''),classification=String(fd.get('classification')||''),operational=classification==='operativa';
                const openingRaw=String(fd.get('opening')??'0').trim().replace(',','.'),opening=openingRaw===''?0:Number(openingRaw),openingDate=String(fd.get('openingDate')||'');
                error.textContent='';
                if(!name||name.length>60){error.textContent='El nombre debe tener entre 1 y 60 caracteres.';form.elements.name.focus();return}
                if(!['CUP','EUR','USD'].includes(currency)){error.textContent='Selecciona una moneda válida.';form.elements.currency.focus();return}
                if(!['efectivo','tarjeta','banco','billetera','divisas','otra'].includes(type)){error.textContent='Selecciona un tipo de cuenta válido.';form.elements.type.focus();return}
                if(!['operativa','reserva'].includes(classification)){error.textContent='Selecciona una clasificación válida.';form.elements.classification.focus();return}
                if((openingRaw!==''&&!/^\d+(?:\.\d{1,2})?$/.test(openingRaw))||!Number.isFinite(opening)||opening<0){error.textContent='Introduce un saldo inicial válido (hasta dos decimales; puedes usar coma o punto).';form.elements.opening.focus();return}
                if(!/^\d{4}-\d{2}-\d{2}$/.test(openingDate)){error.textContent='Selecciona la fecha del saldo inicial.';form.elements.openingDate.focus();return}
                const duplicate=data.cuentas.find(a=>a.estado!=='archivada'&&a.id!==id&&a.nombre.trim().toLocaleLowerCase('es')===name.toLocaleLowerCase('es'));
                if(duplicate){error.textContent='Ya existe una cuenta con ese nombre.';return}
                const hasMovements=current&&(data.movimientos.some(m=>m.cuenta_id===id||m.cuenta_origen_id===id||m.cuenta_destino_id===id)||(current.historial_conciliaciones||[]).length>0);
                const currencyLocked=!!current&&(hasMovements||Number(current.saldo_inicial_minor||0)!==0);
                if(currencyLocked&&currency!==current.moneda){error.textContent='No puedes cambiar la moneda de una cuenta que ya tiene saldo inicial o historial. Registra el saldo en la moneda correcta mediante una cuenta nueva.';return}
                const now=new Date().toISOString();
                const nextAccount=current?{...current,nombre:name,moneda:currency,tipo:type,operativa:operational,...(!hasMovements?{saldo_inicial_minor:Math.round(opening*100),fecha_saldo_inicial:openingDate}:{}),actualizado_en:now}:{id:uuid(),nombre:name,moneda:currency,tipo:type,operativa:operational,saldo_inicial_minor:Math.round(opening*100),fecha_saldo_inicial:openingDate,estado:'activa',creado_en:now,actualizado_en:now};
                const next={...data,cuentas:current?data.cuentas.map(a=>a.id===id?nextAccount:a):[...data.cuentas,nextAccount]};
                try{data=next;persist();dlg.close();if(window.showToast)window.showToast(current?'Cuenta actualizada.':'Cuenta creada.')}
                catch(e){error.textContent=e.message}
        
        } catch(e) {
          error.textContent=e?.message||'No se pudo guardar la cuenta. Los datos anteriores se conservaron.';
        }
      };
      form.addEventListener('submit',event=>{event.preventDefault();saveAccount();});
      const saveButton=form.querySelector('button[type="submit"]');
      if(saveButton)saveButton.addEventListener('click',event=>{event.preventDefault();saveAccount();});
    }
    data=window.FinanzasStorageV2.readCurrent();
    const form=$('v2AccountForm'),current=account?data.cuentas.find(a=>a.id===account.id):null;
    $('v2AccountFormError').textContent='';
    form.dataset.accountId=current?.id||'';
    form.elements.name.value=current?.nombre||'';
    form.elements.currency.value=current?.moneda||'CUP';
    form.elements.type.value=current?.tipo||'otra';
    form.elements.classification.value=current?.operativa?'operativa':'reserva';
    form.elements.opening.value=formatAmountInput(current?.saldo_inicial_minor||0);
    form.elements.openingDate.value=current?.fecha_saldo_inicial||todayLocal();
    const hasMovements=current&&(data.movimientos.some(m=>m.cuenta_id===current.id||m.cuenta_origen_id===current.id||m.cuenta_destino_id===current.id)||(current.historial_conciliaciones||[]).length>0);
    const currencyLocked=!!current&&(hasMovements||Number(current.saldo_inicial_minor||0)!==0);
    form.elements.currency.disabled=currencyLocked;
    $('v2AccountOpeningFields').classList.toggle('hidden',!!hasMovements);
    $('v2AccountDialogTitle').textContent=current?'Editar cuenta':'Nueva cuenta';
    dlg.showModal();
  }
  function openAccountDetail(accountId) {
    const account=data.cuentas.find(a=>a.id===accountId);
    if(!account)return;
    const balances=window.FinanzasEngineV2.calculateBalances(data);
    const balance=balances.cuentas[account.id]||0;
    const linked=data.movimientos.filter(m=>m.cuenta_id===account.id||m.cuenta_origen_id===account.id||m.cuenta_destino_id===account.id)
      .slice().sort((a,b)=>b.fecha.localeCompare(a.fecha));
    const history=(account.historial_conciliaciones||[]).slice().sort((a,b)=>b.fecha.localeCompare(a.fecha));
    let dlg=$('v2AccountDetailDialog');
    if(!dlg){
      dlg=document.createElement('dialog');dlg.id='v2AccountDetailDialog';dlg.className='dialog account-detail-dialog';
      dlg.innerHTML='<div class="dialog-head"><h2 id="v2AccountDetailTitle">Detalle de cuenta</h2><button type="button" class="close" data-account-detail-close>×</button></div><div id="v2AccountDetailBody"></div><div class="dialog-actions"><button type="button" class="button button-outline" data-account-detail-close>Cerrar</button></div>';
      document.body.appendChild(dlg);
      dlg.querySelectorAll('[data-account-detail-close]').forEach(x=>x.addEventListener('click',()=>dlg.close()));
      dlg.addEventListener('click',async event=>{
        const edit=event.target.closest('[data-detail-edit-account]');
        const reconcile=event.target.closest('[data-detail-reconcile-account]');
        const transfer=event.target.closest('[data-detail-transfer-account]');
        const archive=event.target.closest('[data-detail-archive-account]');
        const movements=event.target.closest('[data-detail-account-movements]');
        if(edit){const id=edit.dataset.detailEditAccount;dlg.close();const current=data.cuentas.find(a=>a.id===id);if(current)openAccountEditor(current);return;}
        if(reconcile){const id=reconcile.dataset.detailReconcileAccount;dlg.close();openReconciliationDialog(id);return;}
        if(transfer){const current=data.cuentas.find(a=>a.id===transfer.dataset.detailTransferAccount);if(!current||current.estado!=='activa')return;dlg.close();openMovement(null,{tipo:'transferencia',moneda:current.moneda,cuenta_origen_id:current.id});return;}
        if(archive){const current=data.cuentas.find(a=>a.id===archive.dataset.detailArchiveAccount);if(!current)return;const currentBalance=window.FinanzasEngineV2.calculateBalances(data).cuentas[current.id]||0;if(currentBalance!==0){window.showToast?.('Solo puedes archivar una cuenta con saldo cero.');return;}if(!await window.appConfirm('Archivar cuenta','¿Archivar «'+current.nombre+'»? Se conservará su historial y dejará de aparecer en los selectores de nuevos movimientos.','Archivar'))return;data={...data,cuentas:data.cuentas.map(a=>a.id===current.id?{...a,estado:'archivada',actualizado_en:new Date().toISOString()}:a)};try{persist();dlg.close()}catch(error){window.showToast?.(error.message)}return;}
        if(movements){const id=movements.dataset.detailAccountMovements,linked=data.movimientos.filter(m=>m.cuenta_id===id||m.cuenta_origen_id===id||m.cuenta_destino_id===id),now=new Date(),todayKey=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');movementFilters.account=id;movementFilters.search='';movementScope='rango';movementRangeStart=linked.length?linked.reduce((min,m)=>m.fecha<min?m.fecha:min):todayKey;movementRangeEnd=todayKey;dlg.close();window.goto?.('movimientos');render();return;}
      });
    }
    $('v2AccountDetailTitle').textContent=account.nombre;
    const last=account.ultima_conciliacion;
    const lastText=last?formatDate(last.fecha)+' · '+(last.diferencia_minor===0?'Sin diferencias':money(Math.abs(last.diferencia_minor),account.moneda)+' de diferencia'):'Nunca conciliada';
    const movementRows=linked.length?linked.slice(0,15).map(m=>{
      const amount=m.tipo==='cambio_divisa'?money(m.importe_entregado_minor,m.moneda)+' → '+money(m.importe_recibido_minor,data.cuentas.find(a=>a.id===m.cuenta_destino_id)?.moneda||''):money(m.importe_minor||0,m.moneda||account.moneda);
      const state=m.estado==='anulado'?' · Anulado':'';
      return '<div class="account-history-row"><div><strong>'+esc(m.descripcion||typeNames[m.tipo]||m.tipo)+'</strong><small>'+formatDate(m.fecha)+' · '+esc(typeNames[m.tipo]||m.tipo)+state+'</small></div><b>'+amount+'</b></div>';
    }).join(''):'<p class="muted">Esta cuenta todavía no tiene movimientos.</p>';
    const reconciliationRows=history.length?history.map(h=>{
      const result=h.resultado==='sin_diferencia'?'Sin diferencias':h.resultado==='gasto_no_registrado'?'Gasto no registrado':h.resultado==='ingreso_no_registrado'?'Ingreso no registrado':'Ajuste de conciliación';
      const difference=h.diferencia_minor===0?'Sin diferencia':(h.diferencia_minor>0?'+':'−')+money(Math.abs(h.diferencia_minor),account.moneda);
      return '<div class="account-history-row"><div><strong>'+result+'</strong><small>'+formatDate(h.fecha)+' · Registrado '+money(h.saldo_registrado_minor,account.moneda)+' · Real '+money(h.saldo_real_minor,account.moneda)+(h.motivo?' · '+esc(h.motivo):'')+'</small></div><b>'+difference+'</b></div>';
    }).join(''):'<p class="muted">Todavía no hay conciliaciones registradas.</p>';
    const accountActions='<div class="dialog-actions account-detail-actions"><button type="button" class="button button-outline" data-detail-edit-account="'+esc(account.id)+'">Editar cuenta</button>'+(account.estado==='archivada'?'<p class="muted">Esta cuenta está archivada. Puedes restaurarla desde la sección Cuentas archivadas.</p>':'<button type="button" class="button button-outline" data-detail-transfer-account="'+esc(account.id)+'">Transferir</button>'+(balance===0?'<button type="button" class="button button-outline" data-detail-archive-account="'+esc(account.id)+'">Archivar</button>':'')+'<button type="button" class="button button-primary" data-detail-reconcile-account="'+esc(account.id)+'">Conciliar cuenta</button>')+'</div>';
    $('v2AccountDetailBody').innerHTML='<div class="account-detail-balance"><span>Saldo actual</span><strong>'+money(balance,account.moneda)+'</strong><small>'+account.moneda+' · '+(account.operativa?'Operativa':'Reserva')+' · '+esc(account.tipo||'otra')+(account.estado==='archivada'?' · Archivada':'')+'</small></div><dl><dt>Saldo inicial</dt><dd>'+money(account.saldo_inicial_minor||0,account.moneda)+'</dd><dt>Fecha del saldo inicial</dt><dd>'+ (account.fecha_saldo_inicial?formatDate(account.fecha_saldo_inicial):'No registrada')+'</dd><dt>Última conciliación</dt><dd>'+lastText+'</dd></dl>'+accountActions+'<h3>Historial de conciliaciones · '+history.length+'</h3>'+reconciliationRows+'<h3>Movimientos de la cuenta · '+linked.length+'</h3>'+movementRows+'<div class="dialog-actions"><button type="button" class="button button-outline" data-detail-account-movements="'+esc(account.id)+'">Ver todos los movimientos</button></div>';
    dlg.showModal();
  }
  function openReconciliationDialog(accountId=null) {
    const active=activeAccounts();
    if(!active.length){window.showToast?.('Primero debes crear una cuenta activa.');return;}
    const selected=active.find(a=>a.id===accountId)||active[0];
    let dlg=$('v2ReconciliationDialog');
    if(!dlg){
      dlg=document.createElement('dialog');dlg.id='v2ReconciliationDialog';dlg.className='dialog';
      dlg.innerHTML='<form id="v2ReconciliationForm" novalidate><div class="dialog-head"><h2>Conciliar cuenta</h2><button type="button" class="close" data-reconcile-close>×</button></div><label>Cuenta<select id="v2ReconcileAccount"></select></label><div class="reconcile-summary"><div><span>Saldo registrado</span><strong id="v2ReconcileRegistered">—</strong></div><div><span>Diferencia</span><strong id="v2ReconcileDifference">—</strong></div></div><label>Saldo real que tienes<input id="v2ReconcileActual" type="text" inputmode="decimal" required></label><p id="v2ReconcileExplanation" class="muted">Introduce el saldo real para calcular la diferencia.</p><label>Cómo registrar la diferencia<select id="v2ReconcileOutcome"></select></label><div id="v2ReconcileExpenseFields" class="hidden"><label>Categoría<select id="v2ReconcileCategory"></select></label><label>Naturaleza<select id="v2ReconcileNature"><option value="esencial">Esencial</option><option value="importante">Importante</option><option value="discrecional">Discrecional</option><option value="extraordinario" selected>Extraordinario</option></select></label></div><label>Fecha de conciliación<input id="v2ReconcileDate" type="date" required></label><label>Motivo o nota (opcional)<input id="v2ReconcileReason" maxlength="160"></label><p class="muted">La conciliación no convierte monedas. Un ajuste no se considera ingreso ni gasto de consumo. Si clasificas una diferencia como ingreso o gasto, se registrará en su historial habitual.</p><p id="v2ReconcileError" class="error" role="alert"></p><div class="dialog-actions"><button type="button" class="button button-outline" data-reconcile-close>Cancelar</button><button type="submit" class="button button-primary">Confirmar conciliación</button></div></form>';
      document.body.appendChild(dlg);
      dlg.querySelectorAll('[data-reconcile-close]').forEach(x=>x.addEventListener('click',()=>dlg.close()));
      $('v2ReconcileAccount').addEventListener('change',()=>{const selected=data.cuentas.find(a=>a.id===$('v2ReconcileAccount').value);if(selected){const balance=window.FinanzasEngineV2.calculateBalances(data).cuentas[selected.id]||0;$('v2ReconcileActual').value=formatAmountInput(balance);}updateReconciliationPreview();});
      $('v2ReconcileActual').addEventListener('input',()=>updateReconciliationPreview());
      $('v2ReconcileOutcome').addEventListener('change',()=>updateReconciliationOutcomeFields());
      $('v2ReconciliationForm').addEventListener('submit',submitReconciliation);
    }
    $('v2ReconcileAccount').innerHTML=options(active,a=>a.id,a=>a.nombre+' ('+a.moneda+')');
    $('v2ReconcileAccount').value=selected.id;
    $('v2ReconcileActual').value=formatAmountInput(window.FinanzasEngineV2.calculateBalances(data).cuentas[selected.id]||0);
    $('v2ReconcileDate').value=new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')+'-'+String(new Date().getDate()).padStart(2,'0');
    $('v2ReconcileReason').value='';
    $('v2ReconcileError').textContent='';
    $('v2ReconcileCategory').innerHTML=options(data.categorias.filter(c=>c.estado==='activa'),c=>c.id,c=>c.nombre);
    updateReconciliationPreview();
    dlg.showModal();
  }
  // Reutiliza el mismo flujo de conciliación desde el asistente de primer uso.
  window.openStageBReconciliation=function(accountId){openReconciliationDialog(accountId)};
  function updateReconciliationPreview() {
    const account=data.cuentas.find(a=>a.id===$('v2ReconcileAccount')?.value);
    if(!account)return;
    const registered=window.FinanzasEngineV2.calculateBalances(data).cuentas[account.id]||0;
    const raw=String($('v2ReconcileActual').value||'').trim().replace(',','.');
    const valid=raw!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0;
    $('v2ReconcileRegistered').textContent=money(registered,account.moneda);
    if(!valid){$('v2ReconcileDifference').textContent='—';$('v2ReconcileExplanation').textContent='Introduce un saldo real válido.';$('v2ReconcileOutcome').innerHTML='';$('v2ReconcileExpenseFields').classList.add('hidden');return;}
    const actual=Math.round((Number(raw)+Number.EPSILON)*100),difference=actual-registered;
    $('v2ReconcileDifference').textContent=(difference>0?'+':difference<0?'−':'')+money(Math.abs(difference),account.moneda);
    $('v2ReconcileExplanation').textContent=difference===0?'Los saldos coinciden. Se guardará la fecha de conciliación sin crear un movimiento.':difference>0?'El saldo real es mayor. Puedes registrar un ajuste o un ingreso que no habías anotado.':'El saldo real es menor. Puedes registrar un ajuste o un gasto que no habías anotado.';
    const previous=$('v2ReconcileOutcome').value;
    const choices=difference===0?[['sin_diferencia','Los saldos coinciden']]:difference>0?[['ajuste','Registrar ajuste de conciliación'],['ingreso_no_registrado','Era un ingreso no registrado']]:[['ajuste','Registrar ajuste de conciliación'],['gasto_no_registrado','Era un gasto no registrado']];
    $('v2ReconcileOutcome').innerHTML=choices.map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('');
    $('v2ReconcileOutcome').value=choices.some(x=>x[0]===previous)?previous:choices[0][0];
    updateReconciliationOutcomeFields();
  }
  function updateReconciliationOutcomeFields() {
    $('v2ReconcileExpenseFields').classList.toggle('hidden',$('v2ReconcileOutcome').value!=='gasto_no_registrado');
  }
  async function submitReconciliation(event) {
    event.preventDefault();
    const account=data.cuentas.find(a=>a.id===$('v2ReconcileAccount').value);
    const raw=String($('v2ReconcileActual').value||'').trim().replace(',','.');
    if(!account||raw===''||!Number.isFinite(Number(raw))||Number(raw)<0){$('v2ReconcileError').textContent='Introduce un saldo real válido.';return;}
    const actual=Math.round((Number(raw)+Number.EPSILON)*100);
    try{
      const preview=window.FinanzasEngineV2.reconciliationPreview(data,account.id,actual);
      const outcome=$('v2ReconcileOutcome').value;
      const details={fecha:$('v2ReconcileDate').value,resultado:outcome,motivo:$('v2ReconcileReason').value.trim(),descripcion:outcome==='gasto_no_registrado'?'Gasto no registrado detectado al conciliar':outcome==='ingreso_no_registrado'?'Ingreso no registrado detectado al conciliar':'Ajuste por conciliación'};
      if(outcome==='gasto_no_registrado'){details.categoria_id=$('v2ReconcileCategory').value;details.naturaleza=$('v2ReconcileNature').value;}
      const explanation=preview.diferencia_minor===0?'Los saldos coinciden. Se guardará el registro histórico sin crear movimientos.':outcome==='ajuste'?'Se creará un ajuste especial, sin clasificarlo como ingreso ni gasto.':outcome==='gasto_no_registrado'?'Se registrará un gasto normal en la categoría seleccionada.':'Se registrará un ingreso extraordinario en la cuenta.';
      if(!await window.appConfirm('Confirmar conciliación','Cuenta: '+account.nombre+'\nSaldo registrado: '+money(preview.saldo_registrado_minor,account.moneda)+'\nSaldo real: '+money(preview.saldo_real_minor,account.moneda)+'\nDiferencia: '+money(Math.abs(preview.diferencia_minor),account.moneda)+'\n\n'+explanation+'\n\n¿Confirmas la conciliación?','Confirmar'))return;
      data=window.FinanzasEngineV2.createReconciliation(data,preview,details);
      persist();$('v2ReconciliationDialog').close();
      if(window.showToast)window.showToast('Conciliación guardada');
    }catch(error){$('v2ReconcileError').textContent=error.message||'No se pudo guardar la conciliación.';}
  }
  async function handleAccountListClick(event){
    const detail=event.target.closest('[data-account-detail]');
    const edit=event.target.closest('[data-account-edit]');
    const archive=event.target.closest('[data-account-archive]');
    const restore=event.target.closest('[data-account-restore]');
    if(detail){openAccountDetail(detail.dataset.accountDetail);return}
    if(edit){const account=data.cuentas.find(a=>a.id===edit.dataset.accountEdit);if(account)openAccountEditor(account);return}
    if(restore){
      const account=data.cuentas.find(a=>a.id===restore.dataset.accountRestore&&a.estado==='archivada');if(!account)return;
      const duplicate=data.cuentas.find(a=>a.id!==account.id&&a.estado==='activa'&&a.nombre.trim().toLocaleLowerCase('es')===account.nombre.trim().toLocaleLowerCase('es'));
      if(duplicate){window.showToast?.('Ya existe una cuenta activa con ese nombre. Edita primero el nombre de una de las dos cuentas y vuelve a restaurarla.');return}
      if(!await window.appConfirm('Restaurar cuenta','«'+account.nombre+'» volverá a estar disponible para nuevos movimientos. Se conservarán su saldo, historial y conciliaciones.','Restaurar'))return;
      data={...data,cuentas:data.cuentas.map(a=>a.id===account.id?{...a,estado:'activa',actualizado_en:new Date().toISOString()}:a)};
      try{persist();if(window.showToast)window.showToast('Cuenta restaurada.')}catch(e){window.showToast?.(e.message)}
      return;
    }
    if(archive){
      const account=data.cuentas.find(a=>a.id===archive.dataset.accountArchive);if(!account)return;
      const balance=window.FinanzasEngineV2.calculateBalances(data).cuentas[account.id]||0;
      if(balance!==0){window.showToast?.('Solo puedes archivar una cuenta con saldo cero.');return}
      if(!await window.appConfirm('Archivar cuenta','«'+account.nombre+'» se conservará en el historial y dejará de aparecer en los selectores de nuevos movimientos.','Archivar'))return;
      data={...data,cuentas:data.cuentas.map(a=>a.id===account.id?{...a,estado:'archivada',actualizado_en:new Date().toISOString()}:a)};
      try{persist()}catch(e){window.showToast?.(e.message)}
    }
  }
  let registerDialog=null;
  const registerActions=[
    ['gasto','Gasto','Registrar un pago o consumo'],
    ['ingreso','Ingreso','Registrar otro ingreso realmente recibido'],
    ['transferencia','Transferencia','Mover dinero entre tus cuentas'],
    ['aportacion','Aportación','Añadir dinero a una reserva u objetivo'],
    ['retirada','Retirada','Liberar dinero de una reserva'],
    ['adelanto','Adelanto','Entregar dinero que te devolverán']
  ];
  const registerMore=[
    ['cambio_divisa','Cambio de divisa'],
    ['pago_deuda','Pago de deuda'],
    ['recuperacion_adelanto','Recuperación de adelanto'],
    ['ajuste_conciliacion','Ajuste de conciliación']
  ];
  window.openRegisterSheet=openRegisterSheet;
  function launchRegisterAction(type){
    if(registerDialog?.open)registerDialog.close();
    openMovement(null,{tipo:type});
  }
  function openRegisterSheet(){
    if(!registerDialog){
      registerDialog=document.createElement('dialog');
      registerDialog.id='registerSheet';
      registerDialog.className='dialog register-sheet';
      const cards=registerActions.map(([type,label,description])=>'<button type="button" class="register-action" data-register-type="'+type+'"><strong>'+label+'</strong><small>'+description+'</small></button>').join('');
      const more=registerMore.map(([type,label])=>'<button type="button" class="register-more-action" data-register-type="'+type+'">'+label+'</button>').join('');
      registerDialog.innerHTML='<div class="dialog-head"><div><div class="eyebrow">NUEVO REGISTRO</div><h2>¿Qué quieres registrar?</h2></div><button type="button" class="close" data-register-close aria-label="Cerrar">×</button></div><div class="register-action-grid">'+cards+'</div><details class="register-more"><summary>Más opciones</summary><div>'+more+'</div></details><div class="dialog-actions"><button type="button" class="button button-outline" data-register-close>Cancelar</button></div>';
      document.body.appendChild(registerDialog);
      registerDialog.addEventListener('click',event=>{
        if(event.target.closest('[data-register-close]')){registerDialog.close();return;}
        const action=event.target.closest('[data-register-type]');
        if(action)launchRegisterAction(action.dataset.registerType);
      });
    }
    registerDialog.showModal();
  }
  function bindActions() {
    document.querySelectorAll('[data-money-tab]').forEach(button=>{if(!button.dataset.moneyTabBound){button.dataset.moneyTabBound='true';button.addEventListener('click',()=>showMoneyTab(button.dataset.moneyTab));}});
    const reserveList=$('v2AllocationList');
    if(reserveList&&!reserveList.dataset.reserveActionsBound){reserveList.dataset.reserveActionsBound='true';reserveList.addEventListener('click',event=>{if(event.target.closest('[data-open-essential-settings]')){root.goto?.('configuracion');return;}const button=event.target.closest('[data-reserve-action]');if(!button)return;const allocation=data.asignaciones.find(x=>x.id===button.dataset.allocationId);if(!allocation)return;openMovement(null,{tipo:button.dataset.reserveAction,moneda:allocation.moneda,asignacion_id:allocation.id,descripcion:(button.dataset.reserveAction==='aportacion'?'Aportación a ':'Retirada de ')+allocation.nombre});});}
    const goalList=$('goalList');
    if (goalList && !goalList.dataset.goalActionsBound) {
      goalList.dataset.goalActionsBound='true';
      goalList.addEventListener('click', event => {
        const confirmButton=event.target.closest('[data-v2-confirm-saved]');
        const actionButton=event.target.closest('[data-goal-action]');
        const button=confirmButton||actionButton;
        if (button) handleGoalListClick(button);
      });
    }
    const receivableList=$('v2ReceivableList');
    if(receivableList&&!receivableList.dataset.receivableActionsBound){
      receivableList.dataset.receivableActionsBound='true';
      receivableList.addEventListener('click',event=>{
        const button=event.target.closest('[data-receivable-recover]');
        if(!button)return;
        const advance=data.movimientos.find(m=>m.id===button.dataset.receivableRecover&&m.tipo==='adelanto'&&m.estado!=='anulado');
        if(!advance)return;
        const originalAccount=data.cuentas.find(a=>a.id===advance.cuenta_id&&a.estado==='activa'&&a.moneda===advance.moneda);
        const fallbackAccount=activeAccounts().find(a=>a.moneda===advance.moneda);
        const account=originalAccount||fallbackAccount;
        if(!account){window.showToast?.('No hay una cuenta activa en '+advance.moneda+' donde registrar la recuperación.');return;}
        openMovement(null,{tipo:'recuperacion_adelanto',adelanto_id:advance.id,cuenta_id:account.id,descripcion:'Recuperación de adelanto · '+(advance.persona||'')});
      });
    }
    const receivableFilterSelect=$('v2ReceivableFilter');
    if(receivableFilterSelect){receivableFilterSelect.value=receivableFilter;receivableFilterSelect.onchange=()=>{receivableFilter=receivableFilterSelect.value;renderReceivables();};}
    $('v2NewMovement')?.addEventListener('click',openRegisterSheet);
    $('v2NewAccount')?.addEventListener('click',()=>openAccountEditor());
    const accountList=$('v2AccountList');
    if(accountList&&!accountList.dataset.accountActionsBound){accountList.dataset.accountActionsBound='true';accountList.addEventListener('click',handleAccountListClick);}
    const archivedAccountList=$('v2ArchivedAccountList');
    if(archivedAccountList&&!archivedAccountList.dataset.accountActionsBound){archivedAccountList.dataset.accountActionsBound='true';archivedAccountList.addEventListener('click',handleAccountListClick);}
    $('quickAdd').onclick=openRegisterSheet;
    $('v2NewAllocation').onclick=createAllocation;
    const goalFilter=$('v2GoalFilter');
    if(goalFilter){goalFilter.value=goalStatusFilter;goalFilter.onchange=()=>{goalStatusFilter=goalFilter.value;render();};}
    $('goalForm').onsubmit=submitGoalForm;
    $('goalUseForm').onsubmit=submitGoalUse;
    $('goalCancelForm').onsubmit=submitGoalCancel;
    document.querySelectorAll('[data-close="goalUseDialog"],[data-close="goalCancelDialog"]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.close).close()));
    if(!$('v2MovementFilters')){
      $('v2MovementList').insertAdjacentHTML('beforebegin','<div id="v2MovementFilters" class="movement-filters"></div>');
    }
    const filterHost=$('v2MovementFilters');
    if(!$('v2MovementFilterDialog')){
      const filterDialog=document.createElement('dialog');
      filterDialog.id='v2MovementFilterDialog';
      filterDialog.className='dialog movement-filter-dialog';
      filterDialog.innerHTML='<div class="dialog-head"><h2>Filtrar movimientos</h2><button type="button" class="close" data-close-movement-filters aria-label="Cerrar">×</button></div><p class="muted">Combina los criterios que necesites. Los cambios se aplican al confirmar.</p><div id="v2MovementFilterDialogBody"></div><div class="dialog-actions"><button type="button" class="button button-outline" data-reset-movement-filters>Limpiar</button><button type="button" class="button button-primary" data-apply-movement-filters>Aplicar filtros</button></div>';
      document.body.appendChild(filterDialog);
      filterDialog.addEventListener('click',event=>{
        if(event.target.closest('[data-close-movement-filters]'))filterDialog.close();
        if(event.target.closest('[data-reset-movement-filters]')){
          ['currency','account','category','nature'].forEach(key=>movementFilters[key]='all');movementFilters.type=[];movementFilters.showCancelled=false;
          movementFilters.search='';
          filterDialog.close();render();
        }
        if(event.target.closest('[data-apply-movement-filters]')){
          filterDialog.querySelectorAll('[data-movement-filter-draft]').forEach(control=>movementFilters[control.dataset.movementFilterDraft]=control.value);movementFilters.type=Array.from(filterDialog.querySelectorAll('[data-movement-type]:checked')).map(control=>control.dataset.movementType);movementFilters.showCancelled=Boolean(filterDialog.querySelector('[data-movement-show-cancelled]')?.checked);
          filterDialog.close();render();
        }
      });
    }
    if(!filterHost.dataset.bound){
      filterHost.dataset.bound='true';
      filterHost.addEventListener('change',event=>{
        const control=event.target.closest('[data-movement-filter="search"]');
        if(!control)return;
        movementFilters.search=control.value.trim();render();
      });
      filterHost.addEventListener('click',event=>{
        if(event.target.closest('[data-open-movement-filters]')){$('v2MovementFilterDialog').showModal();return;}
        const clear=event.target.closest('[data-clear-movement-filter]');
        if(clear){const key=clear.dataset.clearMovementFilter;if(key==='type')movementFilters.type=[];else if(key==='showCancelled')movementFilters.showCancelled=false;else movementFilters[key]='all';render();return;}
        if(event.target.closest('[data-clear-all-movement-filters]')){
          ['currency','account','category','nature'].forEach(key=>movementFilters[key]='all');movementFilters.type=[];movementFilters.showCancelled=false;
          movementFilters.search='';render();
        }
      });
    }
    $('v2MovementList').addEventListener('click',async event=>{
      const edit=event.target.closest('[data-v2-edit]');
      const cancel=event.target.closest('[data-v2-cancel]');
      const reverse=event.target.closest('[data-v2-reverse]');
      const detail=event.target.closest('[data-v2-detail]');
      if (edit) {
        const m=data.movimientos.find(x=>x.id===edit.dataset.v2Edit);
        if (m) openMovement(m);
      } else if (cancel) {
        const m=data.movimientos.find(x=>x.id===cancel.dataset.v2Cancel);
        if(m)openCancelMovementDialog(m,movementCancellationEffect(m));
      } else if (reverse) {
        const m=data.movimientos.find(x=>x.id===reverse.dataset.v2Reverse);
        if (m && await window.appConfirm('Registrar reversión','Se añadirá un contramovimiento de «'+m.descripcion+'», sin borrar el original.','Registrar reversión')) {
          try { data=window.FinanzasEngineV2.reverseMovement(data,m.id,{id:uuid(),fecha:new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')+'-'+String(new Date().getDate()).padStart(2,'0')}); persist(); }
          catch(error) { window.showToast?.(error.message); }
        }
      } else if(detail) {
        const m=data.movimientos.find(x=>x.id===detail.dataset.v2Detail);
        if(m) openMovementDetail(m);
      }
    });
  }
  window.showStageBMovementDetail=function(id){const m=data?.movimientos?.find(x=>x.id===id);if(m)openMovementDetail(m)};
  function movementNetCUP(m){
    if(m.tipo==='cambio_divisa'){
      const from=data.cuentas.find(a=>a.id===m.cuenta_origen_id),to=data.cuentas.find(a=>a.id===m.cuenta_destino_id);
      return (from?.moneda==='CUP'?-(m.importe_entregado_minor||m.importe_minor||0):0)+(to?.moneda==='CUP'?(m.importe_recibido_minor||0):0);
    }
    if((m.moneda||'CUP')!=='CUP')return 0;
    const amount=m.importe_minor||0;
    if(m.tipo==='ingreso'||m.tipo==='recuperacion_adelanto')return amount;
    if(m.tipo==='gasto'||m.tipo==='pago_deuda'||m.tipo==='adelanto')return -amount;
    if(m.tipo==='ajuste_legacy')return (m.efecto_legacy||0)*amount;
    return 0;
  }
  function movementEffect(m){
    const account=m.cuenta_id?data.cuentas.find(a=>a.id===m.cuenta_id):null;
    const source=m.cuenta_origen_id?data.cuentas.find(a=>a.id===m.cuenta_origen_id):null;
    const destination=m.cuenta_destino_id?data.cuentas.find(a=>a.id===m.cuenta_destino_id):null;
    const amount=money(m.importe_minor||0,m.moneda||account?.moneda||source?.moneda||'CUP');
    if(m.tipo==='gasto')return 'Resta '+amount+' de '+(account?.nombre||'la cuenta seleccionada')+'. '+(account&&!account.operativa?'Utiliza dinero reservado.':'No modifica las reservas.');
    if(m.tipo==='ingreso')return 'Añade '+amount+' a '+(account?.nombre||'la cuenta seleccionada')+'.';
    if(m.tipo==='pago_deuda')return 'Resta '+amount+' de '+(account?.nombre||'la cuenta de pago')+' y reduce la deuda vinculada.';
    if(m.tipo==='adelanto')return 'Resta '+amount+' de '+(account?.nombre||'la cuenta de origen')+' y crea un importe por cobrar; no se considera gasto.';
    if(m.tipo==='recuperacion_adelanto')return 'Añade '+amount+' a '+(account?.nombre||'la cuenta de destino')+' y reduce el importe pendiente por recuperar.';
    if(m.tipo==='transferencia')return 'Resta '+amount+' de '+(source?.nombre||'la cuenta de origen')+' y añade el mismo importe a '+(destination?.nombre||'la cuenta de destino')+'. No cambia el patrimonio total.';
    if(m.tipo==='cambio_divisa')return 'Entrega '+money(m.importe_entregado_minor||0,source?.moneda||m.moneda)+' desde '+(source?.nombre||'la cuenta de origen')+' y recibe '+money(m.importe_recibido_minor||0,destination?.moneda||'')+' en '+(destination?.nombre||'la cuenta de destino')+'.';
    if(m.tipo==='aportacion')return 'Aporta '+amount+' a la reserva «'+allocationName(m.asignacion_id)+'». Cambia la asignación, no el saldo de las cuentas ni el patrimonio.';
    if(m.tipo==='retirada')return 'Retira '+amount+' de la reserva «'+allocationName(m.asignacion_id)+'». Cambia la asignación, no el saldo de las cuentas ni el patrimonio.';
    if(m.tipo==='ajuste_conciliacion'){const delta=m.diferencia_minor||0;return (delta>=0?'Añade ':'Resta ')+money(Math.abs(delta),m.moneda||account?.moneda||'CUP')+' de '+(account?.nombre||'la cuenta')+' para reflejar la conciliación. No es ingreso ni gasto de consumo.';}
    if(m.tipo==='reversion')return 'Contrarresta el efecto del movimiento original vinculado.';
    return 'Este registro conserva su efecto histórico en los saldos y movimientos.';
  }
  function movementCancellationEffect(m){
    const recurrent=m.recurrente_id?data.recurrentes.find(r=>r.id===m.recurrente_id):null;
    return movementEffect(m)+(recurrent?' También se restaurará la próxima fecha del recurrente «'+recurrent.nombre+'».':'');
  }
  function openCancelMovementDialog(m,effectDescription=''){
    let preview;
    try{preview=window.FinanzasEngineV2.cancelMovement(data,m.id,'')}
    catch(error){window.showToast?.(error.message);return}
    const originalById=new Map(data.movimientos.map(x=>[x.id,x]));
    const cancelled=preview.movimientos.filter(x=>x.estado==='anulado'&&originalById.get(x.id)?.estado!=='anulado');
    const before=window.FinanzasEngineV2.calculateBalances(data).cuentas;
    const after=window.FinanzasEngineV2.calculateBalances(preview).cuentas;
    const accountEffects=data.cuentas.filter(a=>(before[a.id]||0)!==(after[a.id]||0)).map(a=>{
      const delta=(after[a.id]||0)-(before[a.id]||0);
      return '<li>'+esc(a.nombre)+' ('+a.moneda+'): saldo anterior <strong>'+money(before[a.id]||0,a.moneda)+'</strong>; saldo posterior <strong>'+money(after[a.id]||0,a.moneda)+'</strong> (variación '+(delta>0?'+':'−')+money(Math.abs(delta),a.moneda)+')</li>';
    }).join('');
    let dlg=document.getElementById('v2CancelMovementDialog');
    if(!dlg){dlg=document.createElement('dialog');dlg.id='v2CancelMovementDialog';dlg.className='dialog movement-cancel-dialog';document.body.appendChild(dlg);}
    const title=m.tipo==='adelanto'?'Anular adelanto y cadena de recuperaciones':'Anular movimiento';
    dlg.innerHTML='<div class="dialog-head"><h2>'+title+'</h2><button type="button" class="close" data-cancel-dialog-close aria-label="Cerrar">×</button></div>'+
      '<p>Esta acción anulará los siguientes registros. Se conservarán en el historial.</p>'+(effectDescription?'<p>'+esc(effectDescription)+'</p>':'')+'<ul class="movement-cancel-list">'+cancelled.map(x=>'<li><strong>'+esc(typeNames[x.tipo]||x.tipo)+'</strong> · '+esc(x.descripcion||x.persona||'Movimiento')+' · '+money(x.importe_minor,x.moneda)+' · '+esc(formatDate(x.fecha))+'</li>').join('')+'</ul>'+
      (m.tipo==='adelanto'?'<p class="muted">Las recuperaciones ya revertidas no bloquean la anulación; se anularán junto con sus reversiones para cerrar la cadena completa.</p>':'')+
      '<h3>Efecto sobre las cuentas</h3><ul class="movement-cancel-effects">'+(accountEffects||'<li>Sin cambios en las cuentas.</li>')+'</ul>'+
      '<label>Motivo (opcional)<textarea id="v2CancelReason" rows="2" maxlength="300"></textarea></label><p id="v2CancelError" class="error" role="alert"></p>'+
      '<div class="dialog-actions"><button type="button" class="button button-outline" data-cancel-dialog-close>Volver</button><button type="button" class="button button-danger" id="v2ConfirmCancel">Anular</button></div>';
    dlg.querySelectorAll('[data-cancel-dialog-close]').forEach(button=>button.onclick=()=>dlg.close());
    dlg.querySelector('#v2ConfirmCancel').onclick=()=>{
      try{data=window.FinanzasEngineV2.cancelMovement(data,m.id,dlg.querySelector('#v2CancelReason').value);dlg.close();persist();}
      catch(error){dlg.querySelector('#v2CancelError').textContent=error.message}
    };
    dlg.showModal();
  }
  function duplicateMovement(m){
    const today=new Date(),date=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
    openMovement(null,{tipo:m.tipo,fecha:date,descripcion:'Copia de '+(m.descripcion||typeNames[m.tipo]||'movimiento'),moneda:m.moneda,importe_minor:m.importe_minor,cuenta_id:m.cuenta_id,categoria_id:m.categoria_id,naturaleza:m.naturaleza,asignacion_id:m.asignacion_id,adelanto_id:m.adelanto_id,deuda_id:m.deuda_id,cuenta_origen_id:m.cuenta_origen_id,cuenta_destino_id:m.cuenta_destino_id,importe_entregado_minor:m.importe_entregado_minor,importe_recibido_minor:m.importe_recibido_minor,comision_minor:m.comision_minor,importe_por_cobrar_minor:m.importe_por_cobrar_minor,persona:m.persona,subtipo:m.subtipo,mes_cobro:m.mes_cobro});
  }
  let detailMovement=null;
  function openMovementDetail(m){
    detailMovement=m;
    let dlg=document.getElementById('v2MovementDetail');
    if(!dlg){
      dlg=document.createElement('dialog');dlg.id='v2MovementDetail';dlg.className='dialog movement-detail-dialog';
      dlg.innerHTML='<div class="dialog-head"><h2>Detalle del movimiento</h2><button type="button" class="close" data-detail-close>×</button></div><div id="v2MovementDetailBody"></div><div class="dialog-actions"><button type="button" class="button button-outline" data-detail-close>Cerrar</button></div>';
      document.body.appendChild(dlg);
      dlg.querySelectorAll('[data-detail-close]').forEach(x=>x.addEventListener('click',()=>dlg.close()));
      dlg.addEventListener('click',async event=>{
        const selected=detailMovement;if(!selected)return;
        if(event.target.closest('[data-detail-edit]')){dlg.close();openMovement(selected);return;}
        if(event.target.closest('[data-detail-duplicate]')){dlg.close();duplicateMovement(selected);return;}
        if(event.target.closest('[data-detail-cancel]')){
          const reason=await window.appDialog({title:'Anular movimiento',message:'¿Anular «'+selected.descripcion+'»? '+movementCancellationEffect(selected)+' Se conservará en el historial y dejará de afectar los saldos.',inputLabel:'Motivo de anulación (opcional)',inputValue:'',inputMaxLength:160,confirmLabel:'Anular movimiento',cancelLabel:'Cancelar'});
          if(reason!==null){try{data=window.FinanzasEngineV2.cancelMovement(data,selected.id,reason);dlg.close();persist();}catch(error){window.showToast?.(error.message);}}
          return;
        }
        if(event.target.closest('[data-detail-reverse]')){
          if(await window.appConfirm('Registrar reversión','Se añadirá un contramovimiento de «'+selected.descripcion+'». Úsalo solo si hubo una devolución real.','Registrar reversión')){
            try{data=window.FinanzasEngineV2.reverseMovement(data,selected.id,{id:uuid(),fecha:new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')+'-'+String(new Date().getDate()).padStart(2,'0')});dlg.close();persist();}catch(error){window.showToast?.(error.message);}
          }
        }
      });
    }
    const original=m.tipo==='reversion'?data.movimientos.find(x=>x.id===m.reversa_de):null;
    const reversal=data.movimientos.find(x=>x.tipo==='reversion'&&x.estado!=='anulado'&&x.reversa_de===m.id);
    const rows=[['Tipo',typeNames[m.tipo]||m.tipo],['Estado',m.estado==='anulado'?'Anulado':'Vigente'],['Fecha',formatDate(m.fecha)],['Descripción',m.descripcion],['Importe',m.tipo==='cambio_divisa'?money(m.importe_entregado_minor,m.moneda)+' → '+money(m.importe_recibido_minor,data.cuentas.find(a=>a.id===m.cuenta_destino_id)?.moneda||''):money(m.importe_minor,m.moneda)]];
    if(m.cuenta_id)rows.push(['Cuenta',accountName(m.cuenta_id)]);
    else if(m.cuenta_origen_id||m.cuenta_destino_id)rows.push(['Cuentas',accountName(m.cuenta_origen_id)+' → '+accountName(m.cuenta_destino_id)]);
    if(m.categoria_id)rows.push(['Categoría',data.categorias.find(c=>c.id===m.categoria_id)?.nombre||'Categoría archivada']);
    if(m.naturaleza)rows.push(['Naturaleza',m.naturaleza]);
    if(m.persona)rows.push(['Persona',m.persona]);
    if(m.recurrente_id)rows.push(['Recurrente',data.recurrentes.find(r=>r.id===m.recurrente_id)?.nombre||'Recurrente vinculado']);
    if(m.deuda_id)rows.push(['Deuda vinculada',data.deudas.find(d=>d.id===m.deuda_id)?.acreedor||'Deuda vinculada']);
    if(Number.isSafeInteger(m.precio_original_minor))rows.push(['Precio original',money(m.precio_original_minor,m.moneda)]);
    if(Number.isSafeInteger(m.descuento_minor))rows.push(['Descuento',money(m.descuento_minor,m.moneda)]);
    if(m.anulado_en)rows.push(['Fecha de anulación',formatDate(String(m.anulado_en).slice(0,10))]);
    if(m.motivo_anulacion)rows.push(['Motivo de anulación',m.motivo_anulacion]);
    const history=(m.historial_cambios||[]).map(h=>{const amountFields=['importe_minor','importe_por_cobrar_minor','importe_entregado_minor','importe_recibido_minor','comision_minor','precio_original_minor','descuento_minor'];const isAmount=amountFields.includes(h.campo),labels={fecha:'Fecha',descripcion:'Descripción',importe_minor:'Importe',importe_por_cobrar_minor:'Importe por recuperar',importe_entregado_minor:'Importe entregado',importe_recibido_minor:'Importe recibido',comision_minor:'Comisión',precio_original_minor:'Precio original',descuento_minor:'Descuento',persona:'Persona'};const currency=h.campo==='importe_recibido_minor'?(data.cuentas.find(a=>a.id===m.cuenta_destino_id)?.moneda||m.moneda):m.moneda;const before=isAmount?money(Number(h.valor_anterior||0),currency):String(h.valor_anterior??'—');const after=isAmount?money(Number(h.valor_nuevo??h.valor_actual??0),currency):String(h.valor_nuevo??h.valor_actual??'—');const date=h.fecha?formatDate(String(h.fecha).slice(0,10)):'Fecha no disponible';return '<li><small>'+esc(date)+'</small> · '+esc(labels[h.campo]||h.campo)+': '+esc(before)+' → '+esc(after)+'</li>'}).join('');
    const relation=original?'<p><strong>Revierte a:</strong> '+esc(original.descripcion)+' · '+formatDate(original.fecha)+'</p>':reversal?'<p><strong>Revertido por:</strong> '+esc(reversal.descripcion)+' · '+formatDate(reversal.fecha)+'</p>':'';
    const detailAmount=m.tipo==='cambio_divisa'?money(m.importe_entregado_minor,m.moneda)+' → '+money(m.importe_recibido_minor,data.cuentas.find(a=>a.id===m.cuenta_destino_id)?.moneda||''):money(m.importe_minor,m.moneda);const detailHeader='<div class="movement-detail-header"><strong>'+esc(detailAmount)+'</strong><span>'+esc(typeNames[m.tipo]||m.tipo)+'</span><span>'+esc(m.estado==='anulado'?'Anulado':'Vigente')+'</span></div>';
    const effect='<section class="movement-effect"><h3>Efecto financiero</h3><p>'+esc(movementEffect(m))+'</p></section>';
    const actions=m.estado==='anulado'?'':'<div class="v2-actions movement-detail-actions">'+(!reversal?'<button type="button" class="button button-outline" data-detail-edit>Editar</button><button type="button" class="button button-outline" data-detail-cancel>Anular</button>':'')+(m.tipo!=='reversion'&&!reversal?'<button type="button" class="button button-outline" data-detail-reverse>Revertir</button>':'')+(!['reversion','ajuste_legacy'].includes(m.tipo)?'<button type="button" class="button button-outline" data-detail-duplicate>Duplicar</button>':'')+'</div>';
    $('v2MovementDetailBody').innerHTML=detailHeader+'<dl>'+rows.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(String(v))+'</dd>').join('')+'</dl>'+effect+relation+(history?'<h3>Historial de cambios</h3><ul>'+history+'</ul>':'')+actions;
    dlg.showModal();
  }
  window.initStageB = function () {
    try {
      data=window.FinanzasStorageV2.readCurrent();
      if (!data) return;
      const synchronized=window.FinanzasStageFEngine?.syncGoalCompletion(data);
      if(synchronized&&synchronized!==data){window.FinanzasStorageV2.saveState(synchronized);data=synchronized;}
      bindActions();
      render();
      window.refreshStageE?.();
    } catch(error) {
      console.error('No se pudo cargar la vista financiera v2.0',error);
      if (window.showToast) window.showToast('No se pudo cargar Cuentas y reservas: '+error.message);
    }
  };
  window.refreshStageB = function () {
    try {
      data=window.FinanzasStorageV2.readCurrent();
      const synchronized=window.FinanzasStageFEngine?.syncGoalCompletion(data);
      if(synchronized&&synchronized!==data){window.FinanzasStorageV2.saveState(synchronized);data=synchronized;}
      render(); window.refreshStageE?.();
    } catch(error) { console.error(error); }
  };
})();