/* Motor financiero puro v2.0: efectos de movimientos y saldos derivados.
 * No accede al DOM ni al almacenamiento. Los importes se expresan en unidades menores.
 */
(function (root) {
  'use strict';

  const CURRENCIES = ['CUP', 'EUR', 'USD'];
  const ACCOUNT_TYPES = new Set([
    'gasto', 'ingreso', 'transferencia', 'cambio_divisa',
    'aportacion', 'retirada', 'pago_deuda', 'adelanto',
    'recuperacion_adelanto', 'ajuste_conciliacion', 'reversion',
    'ajuste_legacy'
  ]);

  function assertMinor(value, label = 'importe') {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(label + ' debe ser un entero no negativo en unidades menores.');
    }
  }

  function localDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function activeMovement(m) {
    return m.estado !== 'anulado';
  }

  function accountById(state, id) {
    const account = (state.cuentas || []).find(a => a.id === id);
    if (!account || account.estado === 'archivada') throw new Error('La cuenta indicada no existe o está archivada.');
    return account;
  }

  function allocationById(state, id) {
    const allocation = (state.asignaciones || []).find(a => a.id === id);
    if (!allocation || ['cancelada', 'archivada'].includes(allocation.estado)) {
      throw new Error('La asignación indicada no existe o no admite movimientos.');
    }
    return allocation;
  }

  function validateMovement(state, m, options = {}) {
    if (!m || typeof m !== 'object' || !ACCOUNT_TYPES.has(m.tipo)) throw new Error('Tipo de movimiento no reconocido.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.fecha || '')) throw new Error('La fecha debe tener formato AAAA-MM-DD.');
    const [year, month, day] = m.fecha.split('-').map(Number);
    const dateCheck = new Date(year, month - 1, day);
    if (dateCheck.getFullYear() !== year || dateCheck.getMonth() !== month - 1 || dateCheck.getDate() !== day) {
      throw new Error('La fecha del movimiento no existe en el calendario.');
    }
    if (!CURRENCIES.includes(m.moneda)) throw new Error('Moneda no admitida.');
    if (typeof m.descripcion !== 'string' || !m.descripcion.trim()) throw new Error('El movimiento necesita una descripción.');
    if (!['vigente', 'anulado'].includes(m.estado || 'vigente')) throw new Error('Estado de movimiento no válido.');

    const amountFields = ['importe_minor'];
    if (m.tipo === 'cambio_divisa') amountFields.push('importe_entregado_minor', 'importe_recibido_minor');
    for (const field of amountFields) {
      if (m[field] == null && field === 'importe_minor' && m.tipo === 'cambio_divisa') continue;
      assertMinor(m[field], field);
    }
    if (m.tipo !== 'ajuste_legacy' && m.tipo !== 'reversion' && m.importe_minor === 0) {
      throw new Error('El importe debe ser mayor que cero.');
    }

    const sameCurrencyAccount = id => {
      const account = accountById(state, id);
      if (account.moneda !== m.moneda) throw new Error('La moneda del movimiento no coincide con la cuenta.');
      return account;
    };

    if (m.tipo === 'gasto') {
      if (!['esencial', 'importante', 'discrecional', 'extraordinario'].includes(m.naturaleza)) {
        throw new Error('El gasto necesita una naturaleza válida.');
      }
      if (!m.categoria_id && !m.legacy_type && !m.legacy_origin_type) throw new Error('El gasto necesita una categoría.');
      if (m.categoria_id && !(state.categorias || []).some(x => x.id === m.categoria_id && x.estado === 'activa')) {
        throw new Error('La categoría del gasto no existe o está archivada.');
      }
    }
    if (m.tipo === 'ingreso' && !['habitual', 'extraordinario'].includes(m.subtipo || ((m.legacy_type || m.legacy_origin_type) ? 'habitual' : ''))) {
      throw new Error('El ingreso necesita un subtipo válido.');
    }

    if (m.tipo === 'gasto') {
      for (const field of ['precio_original_minor', 'descuento_minor']) {
        if (m[field] != null) assertMinor(m[field], field);
      }
      if (m.precio_original_minor != null && m.precio_original_minor < m.importe_minor) {
        throw new Error('El precio original no puede ser menor que el importe realmente pagado.');
      }
      if (m.descuento_minor != null && m.precio_original_minor != null &&
          m.descuento_minor > m.precio_original_minor - m.importe_minor) {
        throw new Error('El descuento no coincide con la diferencia entre precio original e importe pagado.');
      }
    }
    if (m.tipo === 'adelanto') {
      const receivable = m.importe_por_cobrar_minor ?? m.importe_minor;
      assertMinor(receivable, 'importe_por_cobrar_minor');
      if (receivable <= 0) throw new Error('El importe por recuperar debe ser mayor que cero.');
      if (!String(m.persona || '').trim() && !m.legacy_type && !m.legacy_origin_type) {
        throw new Error('El adelanto necesita indicar a quién se entregó.');
      }
    }

    switch (m.tipo) {
      case 'gasto':
      case 'ingreso':
      case 'adelanto':
      case 'recuperacion_adelanto':
      case 'pago_deuda':
      case 'ajuste_conciliacion':
        sameCurrencyAccount(m.cuenta_id);
        break;
      case 'transferencia': {
        const from = sameCurrencyAccount(m.cuenta_origen_id);
        const to = sameCurrencyAccount(m.cuenta_destino_id);
        if (from.id === to.id) throw new Error('El origen y el destino deben ser cuentas diferentes.');
        if (from.moneda !== to.moneda) throw new Error('Una transferencia normal debe conservar la moneda.');
        break;
      }
      case 'cambio_divisa': {
        const from = accountById(state, m.cuenta_origen_id);
        const to = accountById(state, m.cuenta_destino_id);
        if (from.id === to.id || from.moneda === to.moneda) throw new Error('El cambio de divisa requiere dos cuentas distintas y monedas diferentes.');
        if (from.moneda !== m.moneda || !CURRENCIES.includes(to.moneda)) throw new Error('Las monedas del cambio no coinciden con las cuentas.');
        if (m.importe_entregado_minor <= 0 || m.importe_recibido_minor <= 0) throw new Error('Los importes entregado y recibido deben ser mayores que cero.');
        if (m.comision_minor != null) assertMinor(m.comision_minor, 'comisión');
        if ((m.comision_minor || 0) > m.importe_entregado_minor) throw new Error('La comisión no puede superar el importe entregado.');
        break;
      }
      case 'aportacion':
      case 'retirada': {
        const allocation = allocationById(state, m.asignacion_id);
        if (allocation.moneda !== m.moneda) throw new Error('La moneda del movimiento no coincide con la asignación.');
        if (m.tipo === 'aportacion' && allocation.tipo === 'objetivo' && allocation.estado === 'pausada') {
          throw new Error('No se pueden realizar nuevas aportaciones a un objetivo pausado. Reanúdalo primero.');
        }
        if (m.tipo === 'retirada' && m.importe_minor > (calculateBalances(state).asignaciones[allocation.id] || 0)) {
          throw new Error('La retirada supera el saldo disponible de la asignación.');
        }
        break;
      }
      case 'reversion': {
        const original = (state.movimientos || []).find(x => x.id === m.reversa_de);
        if (!original || original.tipo === 'reversion' || original.estado === 'anulado') throw new Error('Solo se puede revertir un movimiento vigente original.');
        if (original.tipo === 'adelanto' && (state.movimientos || []).some(x =>
          x.tipo === 'recuperacion_adelanto' && x.estado !== 'anulado' && x.adelanto_id === original.id)) {
          throw new Error('Primero anula o revierte las recuperaciones vinculadas al adelanto.');
        }
        if ((state.movimientos || []).some(x => x.tipo === 'reversion' && x.estado !== 'anulado' && x.reversa_de === original.id && x.id !== options.excludeId)) {
          throw new Error('Este movimiento ya fue revertido.');
        }
        // Una reversión de aportación no puede retirar dinero que ya salió de la reserva.
        // Una reversión de retirada tampoco puede volver a reservar dinero ya gastado.
        if (original.tipo === 'aportacion') {
          const reserved = calculateBalances(state).asignaciones[original.asignacion_id] || 0;
          if (reserved < original.importe_minor) {
            throw new Error('No se puede revertir la aportación: parte del dinero reservado ya fue utilizada. Revierte primero las retiradas vinculadas.');
          }
        }
        if (original.tipo === 'retirada') {
          const available = calculateBalances(state).dinero_operativo_por_moneda?.[original.moneda] || 0;
          if (available < original.importe_minor) {
            throw new Error('No se puede revertir la retirada: el dinero liberado ya no está disponible en las cuentas operativas. Revisa o revierte primero los gastos correspondientes.');
          }
        }
        break;
      }
      case 'ajuste_legacy':
        sameCurrencyAccount(m.cuenta_id);
        if (![-1, 1].includes(m.efecto_legacy)) throw new Error('El ajuste migrado no tiene un efecto válido.');
        break;
    }

    if (m.tipo === 'pago_deuda') {
      const debt = (state.deudas || []).find(d => d.id === m.deuda_id);
      if (!debt || !['deuda_real', 'obligacion_confirmada'].includes(debt.tipo) || debt.moneda !== m.moneda) throw new Error('La deuda no existe, no es una obligación confirmada o su moneda no coincide.');
      const outstanding = debtOutstanding(state, debt.id, options.excludeId);
      if (m.importe_minor > outstanding) throw new Error('El pago supera el saldo pendiente de la deuda.');
    }
    if (m.tipo === 'recuperacion_adelanto') {
      const advance = (state.movimientos || []).find(x => x.id === m.adelanto_id && x.tipo === 'adelanto' && x.estado !== 'anulado');
      if (!advance || advance.moneda !== m.moneda) throw new Error('El adelanto original no existe o su moneda no coincide.');
      if (m.importe_minor > advanceOutstanding(state, advance.id, options.excludeId)) throw new Error('La recuperación supera el importe pendiente del adelanto.');
    }
    return true;
  }

  function movementEffects(state, m) {
    const accounts = {};
    const allocations = {};
    const receivables = {};
    const debts = {};
    const add = (map, key, amount) => { map[key] = (map[key] || 0) + amount; };
    const amount = m.importe_minor || 0;
    switch (m.tipo) {
      case 'ingreso': add(accounts, m.cuenta_id, amount); break;
      case 'gasto': add(accounts, m.cuenta_id, -amount); break;
      case 'transferencia':
        add(accounts, m.cuenta_origen_id, -amount);
        add(accounts, m.cuenta_destino_id, amount);
        break;
      case 'cambio_divisa':
        add(accounts, m.cuenta_origen_id, -m.importe_entregado_minor);
        add(accounts, m.cuenta_destino_id, m.importe_recibido_minor);
        break;
      case 'aportacion': add(allocations, m.asignacion_id, amount); break;
      case 'retirada': add(allocations, m.asignacion_id, -amount); break;
      case 'pago_deuda': add(accounts, m.cuenta_id, -amount); add(debts, m.deuda_id, -amount); break;
      case 'adelanto':
        add(accounts, m.cuenta_id, -amount);
        add(receivables, m.id, m.importe_por_cobrar_minor ?? amount);
        break;
      case 'recuperacion_adelanto':
        add(accounts, m.cuenta_id, amount);
        add(receivables, m.adelanto_id, -amount);
        break;
      case 'ajuste_conciliacion': add(accounts, m.cuenta_id, m.diferencia_minor || 0); break;
      case 'ajuste_legacy': add(accounts, m.cuenta_id, amount * m.efecto_legacy); break;
      case 'reversion': {
        const original = (state.movimientos || []).find(x => x.id === m.reversa_de);
        const effects = movementEffects(state, original);
        for (const [id, value] of Object.entries(effects.accounts)) add(accounts, id, -value);
        for (const [id, value] of Object.entries(effects.allocations)) add(allocations, id, -value);
        for (const [id, value] of Object.entries(effects.receivables)) add(receivables, id, -value);
        for (const [id, value] of Object.entries(effects.debts)) add(debts, id, -value);
        break;
      }
    }
    return { accounts, allocations, receivables, debts };
  }

  function calculateBalances(state) {
    const accounts = {};
    const allocations = {};
    const receivables = {};
    const debtPayments = {};
    for (const a of state.cuentas || []) accounts[a.id] = a.saldo_inicial_minor || 0;
    for (const a of state.asignaciones || []) allocations[a.id] = 0;

    for (const m of state.movimientos || []) {
      if (!ACCOUNT_TYPES.has(m.tipo)) throw new Error('El historial contiene un tipo de movimiento no reconocido: '+String(m.tipo));
      if (!activeMovement(m)) continue;
      const effects = movementEffects(state, m);
      for (const [id, value] of Object.entries(effects.accounts)) accounts[id] = (accounts[id] || 0) + value;
      for (const [id, value] of Object.entries(effects.allocations)) allocations[id] = (allocations[id] || 0) + value;
      for (const [id, value] of Object.entries(effects.receivables)) receivables[id] = (receivables[id] || 0) + value;
      for (const [id, value] of Object.entries(effects.debts)) debtPayments[id] = (debtPayments[id] || 0) - value;
    }

    const accountTotals = { CUP: 0, EUR: 0, USD: 0 };
    const operationalByCurrency = { CUP: 0, EUR: 0, USD: 0 };
    const reserveAccountTotals = { CUP: 0, EUR: 0, USD: 0 };
    for (const a of state.cuentas || []) {
      if (a.estado === 'archivada') continue;
      const balance = accounts[a.id] || 0;
      accountTotals[a.moneda] += balance;
      if (a.operativa) operationalByCurrency[a.moneda] += balance;
      else reserveAccountTotals[a.moneda] += balance;
    }
    const allocationTotals = { CUP: 0, EUR: 0, USD: 0 };
    for (const a of state.asignaciones || []) {
      if (a.estado === 'cancelada' || a.estado === 'archivada') continue;
      allocationTotals[a.moneda] += allocations[a.id] || 0;
    }
    const receivableByCurrency = { CUP: 0, EUR: 0, USD: 0 };
    for (const [advanceId, amount] of Object.entries(receivables)) {
      const advance = (state.movimientos || []).find(m => m.id === advanceId);
      if (advance && amount > 0) receivableByCurrency[advance.moneda] += amount;
    }
    const debtByCurrency = { CUP: 0, EUR: 0, USD: 0 };
    for (const debt of state.deudas || []) {
      if (!['deuda_real', 'obligacion_confirmada'].includes(debt.tipo) || ['saldada', 'cancelada'].includes(debt.estado)) continue;
      const paid = debtPayments[debt.id] || 0;
      debtByCurrency[debt.moneda] += Math.max(0, (debt.importe_original_minor || 0) - paid);
    }
    const netWorth = {};
    for (const currency of CURRENCIES) {
      netWorth[currency] = accountTotals[currency] + receivableByCurrency[currency] - debtByCurrency[currency];
    }
    return {
      cuentas: accounts,
      asignaciones: allocations,
      por_cuenta_y_moneda: accountTotals,
      asignado_por_moneda: allocationTotals,
      reservado_por_moneda: {
        CUP: reserveAccountTotals.CUP + allocationTotals.CUP,
        EUR: reserveAccountTotals.EUR + allocationTotals.EUR,
        USD: reserveAccountTotals.USD + allocationTotals.USD
      },
      dinero_operativo_por_moneda: {
        CUP: operationalByCurrency.CUP - allocationTotals.CUP,
        EUR: operationalByCurrency.EUR - allocationTotals.EUR,
        USD: operationalByCurrency.USD - allocationTotals.USD
      },
      dinero_operativo_CUP: operationalByCurrency.CUP - allocationTotals.CUP,
      por_cobrar: receivableByCurrency,
      deudas_pendientes: debtByCurrency,
      patrimonio_neto: netWorth
    };
  }

  function debtOutstanding(state, debtId, excludeId) {
    const debt = (state.deudas || []).find(d => d.id === debtId);
    if (!debt) return 0;
    let outstanding = debt.importe_original_minor || 0;
    for (const movement of state.movimientos || []) {
      if (!activeMovement(movement) || movement.id === excludeId) continue;
      outstanding += movementEffects(state, movement).debts[debtId] || 0;
    }
    return Math.max(0, outstanding);
  }

  function advanceOutstanding(state, advanceId, excludeId) {
    const advance = (state.movimientos || []).find(m => m.id === advanceId);
    if (!advance) return 0;
    let outstanding = advance.importe_por_cobrar_minor ?? advance.importe_minor;
    for (const movement of state.movimientos || []) {
      if (!activeMovement(movement) || movement.id === excludeId || movement.id === advanceId) continue;
      outstanding += movementEffects(state, movement).receivables[advanceId] || 0;
    }
    return Math.max(0, outstanding);
  }

  function appendMovement(state, movement) {
    const candidate = { ...movement, estado: movement.estado || 'vigente' };
    if ((state.movimientos || []).some(m => m.id === candidate.id)) throw new Error('Ya existe un movimiento con ese identificador.');
    validateMovement(state, candidate);
    return { ...state, movimientos: [...(state.movimientos || []), candidate] };
  }

  function cancelMovement(state, id, reason = '') {
    const target = (state.movimientos || []).find(m => m.id === id);
    if (!target || target.estado === 'anulado') throw new Error('El movimiento no existe o ya está anulado.');
    if ((state.movimientos || []).some(m => m.tipo === 'reversion' && m.estado !== 'anulado' && m.reversa_de === id)) {
      throw new Error('No se puede anular un movimiento que ya tiene una reversión vigente.');
    }
    const now = new Date().toISOString();
    const cancelledIds = new Set([id]);
    if (target.tipo === 'adelanto') {
      for (const recovery of (state.movimientos || [])) {
        if (recovery.tipo !== 'recuperacion_adelanto' || recovery.estado === 'anulado' || recovery.adelanto_id !== id) continue;
        cancelledIds.add(recovery.id);
        for (const reversal of (state.movimientos || [])) {
          if (reversal.tipo === 'reversion' && reversal.estado !== 'anulado' && reversal.reversa_de === recovery.id) {
            cancelledIds.add(reversal.id);
          }
        }
      }
    }
    const cancellationReason = String(reason || '').trim();
    const updatedMovements = (state.movimientos || []).map(m => {
      if (!cancelledIds.has(m.id)) return m;
      const updated = {...m,estado:'anulado',anulado_en:now,
        motivo_anulacion:m.id===id?cancellationReason:(cancellationReason||'Anulación en cadena del adelanto')};
      if (updated.legacy_type) {
        updated.legacy_origin_type = updated.legacy_type;
        delete updated.legacy_type;
      }
      return updated;
    });
    const updated = updatedMovements.find(m => m.id === id);
    if (updated.legacy_type) {
      updated.legacy_origin_type = updated.legacy_type;
      delete updated.legacy_type;
    }
    let recurrentes = state.recurrentes;
    if (target.recurrente_id && target.proxima_fecha_previa) {
      const recurrent = (state.recurrentes || []).find(r => r.id === target.recurrente_id);
      const linkedPayments = (state.movimientos || []).filter(m => m.tipo === 'gasto' && m.recurrente_id === target.recurrente_id && m.proxima_fecha_previa);
      // Solo conservar el avance si queda vigente un pago realizado después
      // del movimiento anulado. Un anticipo realizado antes para una fecha futura
      // no debe impedir restaurar una ocurrencia actual que quedó pendiente.
      const hasLaterActivePayment = recurrent?.frecuencia !== 'cada_periodo' && linkedPayments.some(m =>
        m.id !== id && m.estado !== 'anulado' && m.fecha > target.fecha
      );
      const earliest = linkedPayments.map(m => m.proxima_fecha_previa).sort()[0] || target.proxima_fecha_previa;
      const stateAfterCancellation = { ...state, movimientos: updatedMovements };
      // Si se anula un pago antiguo mientras existe otro posterior vigente, no retroceder
      // el calendario: la próxima fecha ya refleja el avance del pago posterior.
      let restoredDate = hasLaterActivePayment ? recurrent?.proxima_fecha || earliest : earliest;
      let guard = 0;
      while (recurrent && root.FinanzasStageDEngine && guard++ < 500) {
        const covered = stateAfterCancellation.movimientos.some(m =>
          m.tipo === 'gasto' && m.estado !== 'anulado' && m.recurrente_id === target.recurrente_id &&
          (m.proxima_fecha_cubierta || m.fecha) === restoredDate
        );
        if (!covered) break;
        restoredDate = root.FinanzasStageDEngine.nextDate(recurrent, restoredDate);
      }
      recurrentes = (state.recurrentes || []).map(r => r.id === target.recurrente_id
        ? { ...r, proxima_fecha: restoredDate, actualizado_en: new Date().toISOString() } : r);
    }
    let deudas = state.deudas;
    if (target.tipo === 'pago_deuda' && target.cuota_proxima_fecha_previa) {
      const linkedPayments = (state.movimientos || []).filter(m => m.tipo === 'pago_deuda' && m.deuda_id === target.deuda_id && m.cuota_proxima_fecha_previa);
      const activePayments = linkedPayments.filter(m => m.id !== id && m.estado !== 'anulado');
      const latest = activePayments[activePayments.length - 1];
      const earliest = linkedPayments.slice().sort((a, b) => a.cuota_proxima_fecha_previa.localeCompare(b.cuota_proxima_fecha_previa))[0];
      const restoredDate = latest?.cuota_proxima_fecha_siguiente || earliest?.cuota_proxima_fecha_previa || target.cuota_proxima_fecha_previa;
      deudas = (state.deudas || []).map(d => d.id === target.deuda_id
        ? { ...d, cuota_proxima_fecha: restoredDate, actualizado_en: new Date().toISOString() } : d);
    }
    return { ...state, movimientos: updatedMovements, recurrentes, deudas };
  }

  function reverseMovement(state, id, details = {}) {
    const original = (state.movimientos || []).find(m => m.id === id);
    if (!original) throw new Error('El movimiento original no existe.');
    if (original.tipo === 'pago_deuda' && original.cuota_proxima_fecha_previa) throw new Error('Anula el pago de deuda en lugar de revertirlo para restaurar también la próxima cuota.');
    const reversal = {
      id: details.id || (root.crypto?.randomUUID ? root.crypto.randomUUID() : 'rev-' + Date.now()),
      tipo: 'reversion',
      fecha: details.fecha || original.fecha,
      importe_minor: original.importe_minor || 0,
      moneda: original.moneda,
      descripcion: details.descripcion || ('Reversión: ' + original.descripcion),
      estado: 'vigente',
      reversa_de: id
    };
    validateMovement(state, reversal);
    return { ...state, movimientos: [...state.movimientos, reversal] };
  }

  function editMovement(state, id, changes) {
    const target = (state.movimientos || []).find(m => m.id === id);
    if (!target || target.estado === 'anulado') throw new Error('No se puede editar un movimiento inexistente o anulado.');
    if (target.tipo === 'pago_deuda' && target.cuota_proxima_fecha_previa) throw new Error('Anula el pago de deuda y regístralo de nuevo para conservar la programación de cuotas.');
    if ((state.movimientos || []).some(m => m.tipo === 'reversion' && m.estado !== 'anulado' && m.reversa_de === id)) {
      throw new Error('No se puede editar un movimiento que ya tiene una reversión vigente.');
    }
    if (target.tipo === 'adelanto' && changes.importe_por_cobrar_minor != null &&
        changes.importe_por_cobrar_minor < (target.importe_por_cobrar_minor ?? target.importe_minor) - advanceOutstanding(state, id, id)) {
      throw new Error('El importe por cobrar no puede quedar por debajo de las recuperaciones ya registradas.');
    }
    if (changes.tipo && changes.tipo !== target.tipo) throw new Error('No se puede cambiar el tipo: anula el movimiento y registra otro.');
    if (changes.moneda && changes.moneda !== target.moneda) throw new Error('No se puede cambiar la moneda: anula el movimiento y registra otro.');
    const next = { ...target, ...changes, id: target.id, tipo: target.tipo, moneda: target.moneda };
    const history = [...(target.historial_cambios || [])];
    for (const [field, newValue] of Object.entries(changes)) {
      if (['tipo', 'moneda', 'id', 'historial_cambios'].includes(field) || target[field] === newValue) continue;
      history.push({ fecha: new Date().toISOString(), campo: field, valor_anterior: target[field] ?? null, valor_nuevo: newValue ?? null });
    }
    next.historial_cambios = history;
    if (next.legacy_type) {
      next.legacy_origin_type = next.legacy_type;
      delete next.legacy_type;
    }
    const withoutOld = { ...state, movimientos: state.movimientos.filter(m => m.id !== id) };
    validateMovement(withoutOld, next, { excludeId: id });
    return { ...state, movimientos: state.movimientos.map(m => m.id === id ? next : m) };
  }

  function reconciliationPreview(state, accountId, actualMinor) {
    assertMinor(actualMinor, 'saldo real');
    const account = accountById(state, accountId);
    const balances = calculateBalances(state);
    const registered = balances.cuentas[accountId] || 0;
    return {
      cuenta_id: accountId,
      saldo_registrado_minor: registered,
      saldo_real_minor: actualMinor,
      diferencia_minor: actualMinor - registered,
      moneda: account.moneda,
      requiere_confirmacion: actualMinor !== registered
    };
  }

  function createReconciliation(state, preview, details = {}) {
    if (!preview || !preview.cuenta_id) throw new Error('La conciliación no contiene una cuenta válida.');
    const fresh = reconciliationPreview(state, preview.cuenta_id, preview.saldo_real_minor);
    if (fresh.saldo_registrado_minor !== preview.saldo_registrado_minor ||
        fresh.diferencia_minor !== preview.diferencia_minor) {
      throw new Error('El saldo de la cuenta cambió. Actualiza la conciliación antes de confirmarla.');
    }
    const fecha = details.fecha || localDateString();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error('La fecha de conciliación no es válida.');
    const [year, month, day] = fecha.split('-').map(Number);
    const check = new Date(year, month - 1, day);
    if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) {
      throw new Error('La fecha de conciliación no existe en el calendario.');
    }
    const account = accountById(state, fresh.cuenta_id);
    const difference = fresh.diferencia_minor;
    const outcome = details.resultado || (difference === 0 ? 'sin_diferencia' : 'ajuste');
    let movement = null;
    if (difference === 0) {
      if (outcome !== 'sin_diferencia') throw new Error('No hay diferencia que clasificar.');
    } else {
      const amount = Math.abs(difference);
      const common = {
        id: details.id || (root.crypto?.randomUUID ? root.crypto.randomUUID() : 'rec-' + Date.now()),
        fecha, importe_minor: amount, moneda: fresh.moneda,
        descripcion: details.descripcion || 'Registro derivado de conciliación',
        cuenta_id: fresh.cuenta_id, estado: 'vigente',
        conciliacion: true, saldo_registrado_minor: fresh.saldo_registrado_minor,
        saldo_real_minor: fresh.saldo_real_minor, diferencia_minor: difference,
        motivo: String(details.motivo || '').trim()
      };
      if (outcome === 'ajuste') {
        movement = { ...common, tipo: 'ajuste_conciliacion', descripcion: details.descripcion || 'Ajuste por conciliación' };
      } else if (outcome === 'gasto_no_registrado') {
        if (difference >= 0) throw new Error('El saldo real no es inferior al registrado; no corresponde registrar un gasto no anotado.');
        movement = { ...common, tipo: 'gasto', categoria_id: details.categoria_id,
          naturaleza: details.naturaleza || 'extraordinario' };
      } else if (outcome === 'ingreso_no_registrado') {
        if (difference <= 0) throw new Error('El saldo real no es superior al registrado; no corresponde registrar un ingreso no anotado.');
        movement = { ...common, tipo: 'ingreso', subtipo: details.subtipo || 'extraordinario' };
      } else {
        throw new Error('Selecciona cómo deseas registrar la diferencia.');
      }
      validateMovement(state, movement);
    }
    const record = {
      id: details.record_id || (root.crypto?.randomUUID ? root.crypto.randomUUID() : 'hist-' + Date.now()),
      fecha, cuenta_id: fresh.cuenta_id, moneda: fresh.moneda,
      saldo_registrado_minor: fresh.saldo_registrado_minor,
      saldo_real_minor: fresh.saldo_real_minor, diferencia_minor: difference,
      resultado: outcome, motivo: String(details.motivo || '').trim(),
      movimiento_id: movement?.id || null,
      creada_en: new Date().toISOString()
    };
    const updatedAccount = {
      ...account, ultima_conciliacion: record,
      historial_conciliaciones: [...(account.historial_conciliaciones || []), record],
      actualizado_en: new Date().toISOString()
    };
    return {
      ...state,
      cuentas: state.cuentas.map(item => item.id === account.id ? updatedAccount : item),
      movimientos: movement ? [...(state.movimientos || []), movement] : [...(state.movimientos || [])]
    };
  }

  const api = {
    validateMovement, movementEffects, calculateBalances, debtOutstanding,
    advanceOutstanding, appendMovement, cancelMovement, reverseMovement,
    editMovement, reconciliationPreview, createReconciliation
  };
  root.FinanzasEngineV2 = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
