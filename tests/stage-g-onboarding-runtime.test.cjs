const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'stage-g-settings-ui.js'), 'utf8');

function createAssistantHarness(openingValue, stepNo = 2, options = {}) {
  let stored = {
    cuentas: options.accounts || [{
      id: 'cash-1', nombre: 'Efectivo', moneda: 'CUP', estado: 'activa',
      operativa: true, saldo_inicial_minor: 0
    }],
    movimientos: [],
    periodos: [],
    asignaciones: [],
    recurrentes: [],
    deudas: [],
    categorias: [],
    config: {
      tema: 'claro',
      dias_cobro: { min: 4, habitual: 8, max: 10 },
      dias_laborales: [1, 2, 3, 4, 5],
      pesos_reparto: { flexible: 50, fondo: 20, deudas: 10, objetivos: 10, largo_plazo: 10, libre: 0 },
      flexible_minimo_pct: 40,
      margen_pct: 10,
      margen_prudente_pct: 20,
      dias_prorroga: 7,
      recordatorio_copia_dias: 14,
      gasto_esencial_mensual_manual_minor: null,
      ingreso_conservador_manual_minor: null
    },
    metadatos: {
      asistente_primer_uso: { paso: stepNo, iniciado: true, completado: false },
      ...(options.migrated ? { migrado_desde: 'v0.1.4' } : {})
    }
  };

  const elements = {
    'opening_cash-1': { value: openingValue },
  };
  const essentialInput = { value: '0' };
  const form = { elements };
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, { id, textContent: '', value: '', dataset: {}, classList: { toggle() {} }, addEventListener() {} });
    return nodes.get(id);
  };
  const host = {
    innerHTML: '',
    querySelector(selector) {
      if (selector === 'form') return form;
      if (selector === '[name="essential"]') return essentialInput;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === 'input[name="operational"]:checked') {
        return (options.selectedOperationalIds || []).map(value => ({ value }));
      }
      return [];
    }
  };
  nodes.set('stageGOnboarding', host);
  const document = {
    documentElement: { dataset: {} },
    getElementById: id => nodes.get(id) || node(id)
  };
  const root = {
    FinanzasStorageV2: {
      readCurrent: () => structuredClone(stored),
      saveState: next => { stored = structuredClone(next); }
    },
    FinanzasStageCEngine: {
      currentPeriod: () => null,
      suggestPayMonth: date => date.slice(0, 7),
      DAYS: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'],
      validateConfig: () => true
    },
    FinanzasEngineV2: {
      calculateBalances: () => ({
        patrimonio_neto: { CUP: 0, EUR: 0, USD: 0 },
        dinero_operativo_CUP: 0,
        asignaciones: {}
      })
    },
    goto() {},
    showToast() {},
    refreshStageB() {},
    refreshStageC() {},
    refreshStageD() {},
    refreshStageE() {},
    refreshStageDDebt() {},
    refreshStageFReports() {},
    refreshStageGAlerts() {},
    refreshStageGCategories() {}
  };
  const context = { window: root, document, console, structuredClone };
  vm.runInNewContext(source, context, { filename: 'stage-g-settings-ui.js' });
  root.startStageGAssistant();
  return { root, stored: () => stored, next: () => node('gWizardNext'), error: () => node('gWizardError'), host };
}

test('el paso de saldos rechaza un campo vacío sin modificar los datos', () => {
  const h = createAssistantHarness('');
  const before = h.stored();
  h.next().onclick();
  assert.match(h.error().textContent, /escribe 0 si no tienes dinero/);
  assert.equal(h.stored().cuentas[0].saldo_inicial_minor, before.cuentas[0].saldo_inicial_minor);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 2);
});

test('el paso de saldos acepta cero explícito y avanza sin crear movimientos', () => {
  const h = createAssistantHarness('0');
  h.next().onclick();
  assert.equal(h.error().textContent, '');
  assert.equal(h.stored().cuentas[0].saldo_inicial_minor, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 3);
  assert.equal(h.stored().movimientos.length, 0);
});


test('el paso de días laborales no permite continuar sin seleccionar al menos uno', () => {
  const h = createAssistantHarness('', 4);
  h.next().onclick();
  assert.match(h.error().textContent, /Selecciona al menos un día laboral/);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 4);
});

test('el paso de gasto esencial acepta cero explícito y lo guarda sin movimientos', () => {
  const h = createAssistantHarness('', 6);
  h.next().onclick();
  assert.equal(h.error().textContent, '');
  assert.equal(h.stored().config.gasto_esencial_mensual_manual_minor, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 7);
  assert.equal(h.stored().movimientos.length, 0);
});


test('el paso de cuentas conserva EUR y USD como operativas cuando el usuario las selecciona', () => {
  const accounts = [
    { id: 'cash-1', nombre: 'Efectivo', moneda: 'CUP', estado: 'activa', operativa: true, saldo_inicial_minor: 0 },
    { id: 'eur-1', nombre: 'Cuenta EUR', moneda: 'EUR', estado: 'activa', operativa: false, saldo_inicial_minor: 0 },
    { id: 'usd-1', nombre: 'Cuenta USD', moneda: 'USD', estado: 'activa', operativa: false, saldo_inicial_minor: 0 }
  ];
  const h = createAssistantHarness('', 1, { accounts, selectedOperationalIds: ['cash-1', 'eur-1', 'usd-1'] });
  h.next().onclick();
  assert.deepEqual(h.stored().cuentas.map(account => account.operativa), [true, true, true]);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 2);
});


test('el asistente reanuda el paso guardado en lugar de reiniciar desde el primero', () => {
  const h = createAssistantHarness('', 4);
  assert.match(h.host.innerHTML, /PASO 4 DE 8/);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 4);
  assert.equal(h.stored().metadatos.asistente_primer_uso.completado, false);
});

test('el paso de saldos de una migración conserva los saldos existentes', () => {
  const accounts = [{
    id: 'legacy-cash', nombre: 'Efectivo', moneda: 'CUP', estado: 'activa',
    operativa: true, saldo_inicial_minor: 125000
  }];
  const h = createAssistantHarness('', 2, { accounts, migrated: true });
  h.next().onclick();
  assert.equal(h.stored().cuentas[0].saldo_inicial_minor, 125000);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 3);
});
