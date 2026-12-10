/* Capa de datos v2.0. Mantiene compatibilidad con la interfaz v0.1.4 durante la etapa A. */
(function (root) {
  'use strict';

  const KEYS = {
    current: 'finanzas-personales-v2',
    legacy: 'finanzas-personales-v1',
    temporary: 'finanzas-personales-v2-tmp',
    snapshots: 'finanzas-personales-snapshots-v2'
  };
  const SCHEMA_VERSION = 2;
  const APP_VERSION = '0.2.0-alpha.43';
  const CURRENCIES = ['CUP', 'EUR', 'USD'];
  const CATEGORY_NAMES = [
    'Vivienda', 'Alimentación', 'Transporte', 'Comunicaciones',
    'Salud y bienestar', 'Higiene y cuidado personal', 'Educación y desarrollo',
    'Obligaciones financieras', 'Familia y relaciones', 'Ocio y entretenimiento',
    'Hogar y vida cotidiana', 'Finanzas y patrimonio'
  ];
  const ACCOUNT_IDS = { cash: 'account-cash', card: 'account-card', eur: 'account-eur', usd: 'account-usd' };
  const LEGACY_TYPE_MAP = {
    income: 'ingreso',
    expense: 'gasto',
    transfer: 'transferencia',
    advance: 'adelanto',
    recovery: 'recuperacion_adelanto',
    temporary: 'ajuste_legacy',
    reversal: 'ajuste_legacy'
  };
  const LEGACY_SIGNS = { temporary: -1, reversal: 1 };

  function nowIso() { return new Date().toISOString(); }
  function todayLocal() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }
  function uuid() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return root.crypto.randomUUID();
    if (root.crypto && typeof root.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      root.crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
    }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }
  function toMinor(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) throw new Error('Importe no válido durante la migración.');
    return Math.round((n + Number.EPSILON) * 100);
  }
  function fromMinor(value) { return Number(value || 0) / 100; }
  function record(fields) {
    const timestamp = nowIso();
    return { id: fields.id || uuid(), creado_en: fields.creado_en || timestamp, actualizado_en: timestamp, ...fields };
  }
  function assertLegacy(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        value.version !== 1 || !value.opening || typeof value.opening !== 'object' ||
        !Array.isArray(value.transactions) || !Array.isArray(value.goals || [])) {
      throw new Error('Los datos existentes no tienen la estructura v0.1.4 esperada. No se modificó ningún dato.');
    }
    for (const key of ['cash', 'card', 'eur', 'usd']) {
      if (!Number.isFinite(Number(value.opening[key] || 0)) || Number(value.opening[key] || 0) < 0) {
        throw new Error('El saldo inicial de ' + key + ' no es válido. No se modificó ningún dato.');
      }
    }
  }
  function baseState(today = todayLocal()) {
    const categories = CATEGORY_NAMES.map(name => record({ nombre: name, personalizada: false, estado: 'activa' }));
    return {
      schema_version: SCHEMA_VERSION,
      config: record({
        dias_cobro: { min: 4, habitual: 8, max: 10 },
        margen_pct: 10,
        margen_prudente_pct: 20,
        dias_prorroga: 7,
        pesos_reparto: { flexible: 50, fondo: 20, deudas: 10, objetivos: 10, largo_plazo: 10, libre: 0 },
        flexible_minimo_pct: 40,
        dias_laborales: [1, 2, 3, 4, 5],
        excepciones_laborales: [],
        gasto_esencial_mensual_manual_minor: null,
        ingreso_conservador_manual_minor: null,
        recordatorio_copia_dias: 14
      }),
      cuentas: [],
      asignaciones: [
        record({ id: 'allocation-emergency', nombre: 'Fondo de emergencia', moneda: 'CUP', tipo: 'fondo_emergencia', estado: 'activa' }),
        record({ id: 'allocation-long-term', nombre: 'Ahorro a largo plazo', moneda: 'CUP', tipo: 'ahorro_largo_plazo', estado: 'activa' }),
        record({ id: 'allocation-free', nombre: 'Ahorro libre', moneda: 'CUP', tipo: 'ahorro_libre', estado: 'activa' })
      ],
      movimientos: [],
      categorias: categories,
      deudas: [],
      recurrentes: [],
      periodos: [],
      planes: [],
      metadatos: {
        app_version: APP_VERSION,
        creado_en: nowIso(),
        migrado_desde: null,
        migration_pending: [],
        legacy_plan_inputs: null,
        ultimo_snapshot: null,
        ultima_exportacion: null
      }
    };
  }
  function categoryFor(state, name) {
    const label = String(name || 'Sin categoría').trim() || 'Sin categoría';
    let found = state.categorias.find(c => c.nombre.toLocaleLowerCase('es') === label.toLocaleLowerCase('es'));
    if (!found) {
      found = record({ nombre: label, personalizada: true, estado: 'activa' });
      state.categorias.push(found);
    }
    return found.id;
  }
  function migrateLegacy(legacy, options = {}) {
    assertLegacy(legacy);
    const today = options.today || todayLocal();
    const state = baseState(today);
    state.metadatos.migrado_desde = 'v0.1.4';
    state.metadatos.migrado_en = nowIso();
    state.metadatos.legacy_plan_inputs = legacy.planInputs ? {
      income_minor: toMinor(legacy.planInputs.income || 0),
      obligations_minor: toMinor(legacy.planInputs.obligations || 0),
      solo_informativo: true
    } : null;

    // La migración heredada conserva las cuatro cuentas históricas para que
    // los saldos y movimientos v0.1.4 sigan vinculados a sus cuentas originales.
    state.cuentas = [
      record({ id: ACCOUNT_IDS.cash, nombre: 'Efectivo', moneda: 'CUP', tipo: 'efectivo', operativa: true, saldo_inicial_minor: toMinor(legacy.opening.cash || 0), fecha_saldo_inicial: today, estado: 'activa' }),
      record({ id: ACCOUNT_IDS.card, nombre: 'Tarjeta', moneda: 'CUP', tipo: 'tarjeta', operativa: true, saldo_inicial_minor: toMinor(legacy.opening.card || 0), fecha_saldo_inicial: today, estado: 'activa' }),
      record({ id: ACCOUNT_IDS.eur, nombre: 'Reserva EUR', moneda: 'EUR', tipo: 'divisas', operativa: false, saldo_inicial_minor: toMinor(legacy.opening.eur || 0), fecha_saldo_inicial: today, estado: 'activa' }),
      record({ id: ACCOUNT_IDS.usd, nombre: 'Reserva USD', moneda: 'USD', tipo: 'divisas', operativa: false, saldo_inicial_minor: toMinor(legacy.opening.usd || 0), fecha_saldo_inicial: today, estado: 'activa' })
    ];


    const categoryCache = new Map();
    for (const old of legacy.transactions) {
      if (!old || typeof old !== 'object') throw new Error('Se encontró un movimiento antiguo inválido. No se modificó ningún dato.');
      const currency = CURRENCIES.includes(old.currency) ? old.currency : 'CUP';
      const oldType = String(old.type || '');
      const type = LEGACY_TYPE_MAP[oldType];
      if (!type) throw new Error('Tipo de movimiento antiguo no reconocido: ' + oldType + '. No se modificó ningún dato.');
      const amountMinor = toMinor(old.amount || 0);
      const accountKey = old.account === 'usd' ? 'usd' : old.account === 'eur' ? 'eur' : old.account === 'card' ? 'card' : 'cash';
      const destinationKey = old.destination === 'usd' ? 'usd' : old.destination === 'eur' ? 'eur' : old.destination === 'cash' ? 'cash' : 'card';
      const movement = record({
        id: String(old.id || uuid()),
        tipo: type,
        fecha: /^\d{4}-\d{2}-\d{2}$/.test(old.date || '') ? old.date : today,
        importe_minor: amountMinor,
        moneda: currency,
        descripcion: String(old.concept || old.description || 'Movimiento migrado'),
        estado: 'vigente',
        cuenta_id: ACCOUNT_IDS[accountKey],
        categoria_id: old.category ? categoryFor(state, old.category) : null,
        naturaleza: 'discrecional',
        cuenta_origen_id: oldType === 'transfer' ? ACCOUNT_IDS[accountKey] : undefined,
        cuenta_destino_id: oldType === 'transfer' ? ACCOUNT_IDS[destinationKey] : undefined,
        persona: old.person || null,
        importe_por_cobrar_minor: oldType === 'advance' ? toMinor(old.receivableAmount ?? old.amount) : undefined,
        adelanto_id: oldType === 'recovery' ? (old.advanceId || null) : undefined,
        efecto_legacy: LEGACY_SIGNS[oldType] || null,
        legacy_type: oldType,
        legacy_data: { ...old }
      });
      if (oldType === 'expense' && old.category) {
        movement.categoria_id = categoryFor(state, old.category);
      }
      state.movimientos.push(movement);
    }

    for (const oldGoal of (legacy.goals || [])) {
      if (!oldGoal || typeof oldGoal !== 'object') continue;
      const currency = CURRENCIES.includes(oldGoal.currency) ? oldGoal.currency : 'CUP';
      const allocation = record({
        id: String(oldGoal.id || uuid()),
        nombre: String(oldGoal.name || 'Objetivo migrado'),
        moneda: currency,
        tipo: 'objetivo',
        estado: 'activa',
        meta_minor: toMinor(oldGoal.target || 0),
        fecha_objetivo: null,
        prioridad: 'media',
        notas: 'Migrado desde v0.1.4.',
        legacy_saved_pending_minor: toMinor(oldGoal.saved || 0),
        legacy_saved_confirmed: false
      });
      state.asignaciones.push(allocation);
      if (allocation.legacy_saved_pending_minor > 0) {
        state.metadatos.migration_pending.push({
          tipo: 'objetivo_con_saldo_manual',
          asignacion_id: allocation.id,
          importe_minor: allocation.legacy_saved_pending_minor,
          moneda: currency,
          requiere_confirmacion: true
        });
      }
    }

    const previousIncome = [...legacy.transactions]
      .filter(t => t && t.type === 'income' && t.currency === 'CUP')
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];
    state.metadatos.periodo_inicial_pendiente = {
      fecha_candidata: previousIncome?.date || today,
      requiere_confirmacion: true
    };
    state.metadatos.legacy_created_at = legacy.createdAt || null;
    return state;
  }
  function legacyView(state) {
    const opening = { cash: 0, card: 0, eur: 0, usd: 0 };
    for (const account of state.cuentas || []) {
      if (account.id === ACCOUNT_IDS.cash) opening.cash = fromMinor(account.saldo_inicial_minor);
      if (account.id === ACCOUNT_IDS.card) opening.card = fromMinor(account.saldo_inicial_minor);
      if (account.id === ACCOUNT_IDS.eur) opening.eur = fromMinor(account.saldo_inicial_minor);
      if (account.id === ACCOUNT_IDS.usd) opening.usd = fromMinor(account.saldo_inicial_minor);
    }
    const transactions = (state.movimientos || []).map(m => {
      const old = m.legacy_data || {};
      const account = m.cuenta_id === ACCOUNT_IDS.usd || m.cuenta_origen_id === ACCOUNT_IDS.usd ? 'usd' :
        m.cuenta_id === ACCOUNT_IDS.card || m.cuenta_origen_id === ACCOUNT_IDS.card ? 'card' :
        m.cuenta_id === ACCOUNT_IDS.eur || m.cuenta_origen_id === ACCOUNT_IDS.eur ? 'eur' : 'cash';
      const type = m.legacy_type || ({
        ingreso: 'income', gasto: 'expense', transferencia: 'transfer',
        adelanto: 'advance', recuperacion_adelanto: 'recovery'
      }[m.tipo] || 'temporary');
      return {
        ...old,
        id: m.id,
        date: m.fecha,
        concept: m.descripcion,
        type,
        amount: fromMinor(m.importe_minor),
        currency: m.moneda,
        account,
        destination: m.cuenta_destino_id === ACCOUNT_IDS.cash ? 'cash' : m.cuenta_destino_id === ACCOUNT_IDS.eur ? 'eur' : m.cuenta_destino_id === ACCOUNT_IDS.usd ? 'usd' : old.destination || 'card',
        category: state.categorias?.find(c => c.id === m.categoria_id)?.nombre || old.category || '',
        person: m.persona || old.person || '',
        receivableAmount: m.importe_por_cobrar_minor == null ? old.receivableAmount : fromMinor(m.importe_por_cobrar_minor)
      };
    });
    const goals = (state.asignaciones || []).filter(a => a.tipo === 'objetivo').map(a => ({
      id: a.id, name: a.nombre, target: fromMinor(a.meta_minor),
      saved: fromMinor(a.legacy_saved_pending_minor || 0), currency: a.moneda
    }));
    const plan = state.metadatos?.legacy_plan_inputs;
    return {
      version: 1, opening, transactions, goals,
      planInputs: plan ? { income: fromMinor(plan.income_minor), obligations: fromMinor(plan.obligations_minor) } : { income: '', obligations: 0 },
      createdAt: state.metadatos?.legacy_created_at || state.metadatos?.creado_en || nowIso()
    };
  }
  function replaceFromLegacy(current, legacy) {
    const migrated = migrateLegacy(legacy);
    if (current) {
      migrated.config = current.config || migrated.config;
      migrated.periodos = current.periodos || [];
      migrated.planes = current.planes || [];
      migrated.deudas = current.deudas || [];
      migrated.recurrentes = current.recurrentes || [];

      // El adaptador heredado solo puede modificar las cuatro cuentas históricas.
      // Nunca debe eliminar cuentas personalizadas ni sobrescribir su configuración.
      const legacyAccounts = new Map(migrated.cuentas.map(account => [account.id, account]));
      const legacyMovementAccountIds = new Set();
      for (const movement of migrated.movimientos || []) {
        for (const id of [movement.cuenta_id, movement.cuenta_origen_id, movement.cuenta_destino_id]) {
          if (id) legacyMovementAccountIds.add(id);
        }
      }
      const mergedAccounts = (current.cuentas || []).map(account => {
        const legacyAccount = legacyAccounts.get(account.id);
        if (!legacyAccount) return account;
        return {
          ...account,
          saldo_inicial_minor: legacyAccount.saldo_inicial_minor,
          fecha_saldo_inicial: legacyAccount.fecha_saldo_inicial || account.fecha_saldo_inicial
        };
      });
      const currentAccountIds = new Set(mergedAccounts.map(account => account.id));
      for (const account of migrated.cuentas) {
        if (!currentAccountIds.has(account.id) &&
            (account.saldo_inicial_minor !== 0 || legacyMovementAccountIds.has(account.id))) {
          mergedAccounts.push(account);
        }
      }
      migrated.cuentas = mergedAccounts;

      // Conserva las categorías personalizadas y las usadas por movimientos heredados.
      const mergedCategories = [...(current.categorias || [])];
      const categoryIds = new Set(mergedCategories.map(category => category.id));
      for (const category of migrated.categorias || []) {
        if (!categoryIds.has(category.id)) mergedCategories.push(category);
      }
      migrated.categorias = mergedCategories;

      migrated.metadatos = {
        ...migrated.metadatos,
        ...(current.metadatos || {}),
        legacy_plan_inputs: migrated.metadatos?.legacy_plan_inputs || current.metadatos?.legacy_plan_inputs || null,
        ultimo_snapshot: current.metadatos?.ultimo_snapshot || null,
        ultima_exportacion: current.metadatos?.ultima_exportacion || null
      };
      // El adaptador heredado representa algunos tipos v2 como registros genéricos.
      // Se sustituyen esas representaciones por los registros v2 originales para no perder semántica.
      const v2MovementIds = new Set((current.movimientos || []).filter(m => !m.legacy_type).map(m => m.id));
      migrated.movimientos = migrated.movimientos.filter(m => !v2MovementIds.has(m.id));
      migrated.movimientos.push(...(current.movimientos || []).filter(m => !m.legacy_type));

      // Conserva las asignaciones v2 completas (prioridad, estado, notas y metas).
      const currentAllocationIds = new Set((current.asignaciones || []).map(a => a.id));
      migrated.asignaciones = migrated.asignaciones.filter(a => !currentAllocationIds.has(a.id));
      migrated.asignaciones.push(...(current.asignaciones || []));
    }
    return migrated;
  }
  function parseJson(raw, label) {
    try { return JSON.parse(raw); }
    catch { throw new Error(label + ' está dañado. Los datos actuales se conservaron.'); }
  }
  function readCurrent() {
    const raw = root.localStorage.getItem(KEYS.current);
    if (!raw) return null;
    const value = parseJson(raw, 'El almacenamiento principal');
    if (!value || value.schema_version !== SCHEMA_VERSION || !Array.isArray(value.cuentas) || !Array.isArray(value.movimientos)) {
      throw new Error('La versión de datos almacenada no es compatible. No se modificó ningún dato.');
    }
    return value;
  }
  function snapshots() {
    const raw = root.localStorage.getItem(KEYS.snapshots);
    if (!raw) return [];
    const value = parseJson(raw, 'El historial de snapshots');
    return Array.isArray(value) ? value : [];
  }
  function createSnapshot(data, reason) {
    const list = snapshots();
    list.unshift({ creado_en: nowIso(), motivo: reason, schema_version: data.schema_version || 1, datos: data });
    root.localStorage.setItem(KEYS.snapshots, JSON.stringify(list.slice(0, 3)));
  }
  function writeAtomic(data) {
    data = {
      ...data,
      metadatos: { ...(data.metadatos || {}), app_version: APP_VERSION }
    };
    const serialized = JSON.stringify(data);
    if (serialized.length >= 3 * 1024 * 1024 && typeof root.alert === 'function') {
      root.alert('Tus datos se acercan a 3 MB. Exporta una copia de seguridad y evita acumular archivos o imágenes dentro de la aplicación.');
    }
    root.localStorage.setItem(KEYS.temporary, serialized);
    const check = parseJson(root.localStorage.getItem(KEYS.temporary), 'La escritura temporal');
    if (JSON.stringify(check) !== serialized) throw new Error('No se pudo verificar la escritura. Los datos anteriores siguen intactos.');
    root.localStorage.setItem(KEYS.current, serialized);
    const committed = parseJson(root.localStorage.getItem(KEYS.current), 'La escritura principal');
    if (committed.schema_version !== SCHEMA_VERSION) throw new Error('Falló la verificación final del almacenamiento.');
    root.localStorage.removeItem(KEYS.temporary);
  }
  function loadLegacyState(fallback) {
    const current = readCurrent();
    if (current) return legacyView(current);
    const oldRaw = root.localStorage.getItem(KEYS.legacy);
    if (oldRaw) {
      const old = parseJson(oldRaw, 'Los datos v0.1.4');
      const migrated = migrateLegacy(old);
      createSnapshot(old, 'Antes de migrar desde v0.1.4');
      writeAtomic(migrated);
      return legacyView(migrated);
    }
    const initial = fallback || { version: 1, opening: { cash: 0, card: 0, eur: 0 }, transactions: [], goals: [], planInputs: { income: '', obligations: 0 } };
    const hasLegacyData = (initial.transactions||[]).length>0 || (initial.goals||[]).length>0 ||
      Object.values(initial.opening||{}).some(value=>Number(value||0)!==0) ||
      (initial.planInputs&&String(initial.planInputs.income||'').trim()!=='' ) ||
      Number(initial.planInputs?.obligations||0)!==0;
    const migrated = hasLegacyData ? migrateLegacy(initial) : baseState();
    writeAtomic(migrated);
    return legacyView(migrated);
  }
  function saveState(data) {
    const current = readCurrent();
    if (!data || data.schema_version !== SCHEMA_VERSION ||
        !Array.isArray(data.cuentas) || !Array.isArray(data.asignaciones) ||
        !Array.isArray(data.movimientos) || !Array.isArray(data.categorias) ||
        !Array.isArray(data.deudas) || !Array.isArray(data.recurrentes) ||
        !Array.isArray(data.periodos) || !Array.isArray(data.planes)) {
      throw new Error('El estado financiero no tiene una estructura v2 válida. No se guardó ningún cambio.');
    }
    if (current && data === current) throw new Error('El estado no contiene cambios que guardar.');
    writeAtomic(data);
    return data;
  }
  function saveLegacyState(legacy) {
    const current = readCurrent();
    const next = replaceFromLegacy(current, legacy);
    writeAtomic(next);
  }
  function resetToInitial(today = todayLocal()) {
    const current = readCurrent();
    if (current) createSnapshot(current, 'Antes de restablecer todos los datos');
    const initial = baseState(today);
    initial.metadatos.asistente_primer_uso = {
      paso: 1, completado: false, iniciado: false, actualizado_en: nowIso()
    };
    initial.metadatos.restablecido_en = nowIso();
    writeAtomic(initial);
    return initial;
  }
  async function sha256(text) {
    if (!root.crypto?.subtle) throw new Error('Este dispositivo no permite calcular SHA-256 en el contexto actual. No se modificó ningún dato.');
    const bytes = new TextEncoder().encode(text);
    const digest = await root.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }
  async function exportBackup() {
    const data = readCurrent();
    if (!data) throw new Error('No hay datos para exportar.');
    const payload = JSON.stringify(data);
    const checksum = await sha256(payload);
    const backup = {
      schema_version: SCHEMA_VERSION,
      app_version: APP_VERSION,
      creado_en: nowIso(),
      checksum_sha256: checksum,
      datos: data
    };
    return JSON.stringify(backup, null, 2);
  }
  async function validateBackup(content) {
    const backup = parseJson(String(content || '').replace(/^\uFEFF/, '').trim(), 'El archivo de copia');
    if (!backup || typeof backup !== 'object' || Array.isArray(backup)) throw new Error('El archivo no contiene una copia válida.');
    if ((backup.schema_version == null || backup.schema_version === 1) && backup.version === 1) {
      assertLegacy(backup);
      const data = migrateLegacy(backup);
      return { data, summary: { ...summarizeLegacy(backup), copia_creada_en: backup.createdAt || null }, migrated: true };
    }
    if (backup.schema_version !== SCHEMA_VERSION || !backup.datos || typeof backup.datos !== 'object') {
      throw new Error('La versión de la copia no es compatible. Los datos actuales se conservaron.');
    }
    const serialized = JSON.stringify(backup.datos);
    const checksum = await sha256(serialized);
    if (checksum !== backup.checksum_sha256) throw new Error('La copia está dañada: el checksum SHA-256 no coincide.');
    const data = backup.datos;
    if (data.schema_version !== SCHEMA_VERSION ||
        !data.config || typeof data.config !== 'object' ||
        !Array.isArray(data.cuentas) || !Array.isArray(data.asignaciones) ||
        !Array.isArray(data.movimientos) || !Array.isArray(data.categorias) ||
        !Array.isArray(data.deudas) || !Array.isArray(data.recurrentes) ||
        !Array.isArray(data.periodos) || !Array.isArray(data.planes) ||
        !data.metadatos || typeof data.metadatos !== 'object') {
      throw new Error('La estructura de datos de la copia no es válida.');
    }
    for (const account of data.cuentas) {
      if (!account || !CURRENCIES.includes(account.moneda) ||
          !Number.isSafeInteger(account.saldo_inicial_minor) || account.saldo_inicial_minor < 0) {
        throw new Error('La copia contiene una cuenta o saldo inicial no válido.');
      }
    }
    for (const movement of data.movimientos) {
      if (!movement || typeof movement.id !== 'string' ||
          !Number.isSafeInteger(movement.importe_minor) || movement.importe_minor < 0 ||
          !CURRENCIES.includes(movement.moneda)) {
        throw new Error('La copia contiene un movimiento no válido.');
      }
    }
    return { data, summary: { ...summarizeV2(data), copia_creada_en: backup.creado_en || null }, migrated: false };
  }
  function summarizeV2(data) {
    const dates = (data.movimientos || []).map(m => m.fecha).filter(Boolean).sort();
    return { movimientos: (data.movimientos || []).length, desde: dates[0] || null, hasta: dates.at(-1) || null, creado_en: data.metadatos?.creado_en || null };
  }
  function summarizeLegacy(data) {
    const dates = (data.transactions || []).map(m => m.date).filter(Boolean).sort();
    return { movimientos: data.transactions.length, desde: dates[0] || null, hasta: dates.at(-1) || null, creado_en: data.createdAt || null };
  }
  async function importBackup(content) {
    const validated = await validateBackup(content);
    const current = readCurrent();
    if (current) createSnapshot(current, 'Antes de importar una copia');
    const importedData = {
      ...validated.data,
      metadatos: {
        ...(validated.data.metadatos || {}),
        ultima_exportacion: validated.summary.copia_creada_en || validated.data.metadatos?.ultima_exportacion || null
      }
    };
    writeAtomic(importedData);
    return { legacy: legacyView(importedData), summary: validated.summary, migrated: validated.migrated };
  }
  const api = {
    SCHEMA_VERSION, APP_VERSION, KEYS, toMinor, fromMinor, baseState, migrateLegacy,
    legacyView, loadLegacyState, saveLegacyState, saveState, createSnapshot,
    exportBackup, validateBackup, importBackup, resetToInitial, readCurrent, summarizeV2
  };
  root.FinanzasStorageV2 = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
