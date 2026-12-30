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
    asignaciones: [
      {id:'allocation-emergency',nombre:'Fondo de emergencia',tipo:'fondo_emergencia',moneda:'CUP',estado:'activa'},
      {id:'allocation-long-term',nombre:'Ahorro a largo plazo',tipo:'ahorro_largo_plazo',moneda:'CUP',estado:'activa'},
      {id:'allocation-free',nombre:'Ahorro libre',tipo:'ahorro_libre',moneda:'CUP',estado:'activa'}
    ],
    recurrentes: [],
    deudas: [],
    categorias: options.categories || [
      {id:'cat-housing',nombre:'Vivienda',estado:'activa'},
      {id:'cat-food',nombre:'Alimentación',estado:'activa'},
      {id:'cat-transport',nombre:'Transporte',estado:'activa'},
      {id:'cat-comms',nombre:'Comunicaciones',estado:'activa'},
      {id:'cat-health',nombre:'Salud y bienestar',estado:'activa'},
      {id:'cat-hygiene',nombre:'Higiene y cuidado personal',estado:'activa'},
      {id:'cat-education',nombre:'Educación y desarrollo',estado:'activa'},
      {id:'cat-obligations',nombre:'Obligaciones financieras',estado:'activa'},
      {id:'cat-family',nombre:'Familia y relaciones',estado:'activa'},
      {id:'cat-entertainment',nombre:'Ocio y entretenimiento',estado:'activa'},
      {id:'cat-home',nombre:'Hogar y vida cotidiana',estado:'activa'},
      {id:'cat-finance',nombre:'Finanzas y patrimonio',estado:'activa'}
    ],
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
  for (const account of (options.accounts || [{ id: 'cash-1' }])) {
    elements['opening_' + account.id] = { value: options.openingValues?.[account.id] ?? (account.id === 'cash-1' ? openingValue : '0') };
  }
  Object.assign(elements, {
    payMin: { value: String(options.payMin ?? 4) },
    payUsual: { value: String(options.payUsual ?? 8) },
    payMax: { value: String(options.payMax ?? 10) },
    payDate: { value: options.payDate || '2026-12-01' },
    payMonth: { value: options.payMonth || '2026-12' }
  });
  const templateDefaults=[
    ['work-school','Comida trabajo/escuela','cat-food','esencial','laboral'],
    ['transport','Transporte','cat-transport','esencial','laboral'],
    ['data-internet','Datos/internet','cat-comms','importante','mensual'],
    ['housing','Vivienda/alquiler','cat-housing','esencial','mensual'],
    ['utilities','Electricidad/agua/gas','cat-home','esencial','mensual'],
    ['family-help','Ayuda familiares','cat-family','importante','mensual'],
    ['subscription','Membresía/suscripción','cat-entertainment','discrecional','mensual']
  ];
  for(const [key,name,category,nature,frequency] of templateDefaults){
    elements['name_'+key]={value:name};
    elements['amount_'+key]={value:String(options.templateAmount??20)};
    elements['category_'+key]={value:category};
    elements['nature_'+key]={value:options.templateNature||nature};
    elements['frequency_'+key]={value:options.templateFrequency||frequency};
    elements['status_'+key]={value:options.templateStatus||'previsto'};
    elements['date_'+key]={value:options.templateDate||'2026-12-01'};
    elements['ndays_'+key]={value:String(options.templateNDays||30)};
  }
  const essentialInput = { value: '0' };
  Object.assign(elements, {
    debt_name: { value: options.debtName || '' },
    debt_amount: { value: options.debtAmount || '' },
    debt_type: { value: options.debtType || 'deuda_real' },
    debt_currency: { value: 'CUP' },
    debt_priority: { value: 'media' },
    reserve_name: { value: options.reserveName || '' },
    reserve_amount: { value: options.reserveAmount || '' },
    reserve_type: { value: options.reserveType || 'fondo_emergencia' },
    reserve_currency: { value: options.reserveCurrency || 'CUP' },
    reserve_target: { value: options.reserveTarget || '' },
    'initial_reserve_allocation-emergency': {value:options.initialEmergency||''},
    'initial_reserve_allocation-long-term': {value:options.initialLongTerm||''},
    'initial_reserve_allocation-free': {value:options.initialFree||''}
  });
  const form = { elements };
  const nodes = new Map();
  nodes.set('gWizardForm', form);
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, { id, textContent: '', value: '', dataset: {}, classList: { toggle() {}, contains() { return id === 'view-configuracion'; } }, listeners: {}, addEventListener(event, callback) { this.listeners[event] = callback; } });
    return nodes.get(id);
  };
  const host = {
    innerHTML: '',
    querySelector(selector) {
      if (selector === 'form') return form;
      if (selector === '[name="essential"]') return essentialInput;
      const match = selector.match(/^\[name="([^"]+)"\]$/);
      return match ? (elements[match[1]] || null) : null;
    },
    querySelectorAll(selector) {
      if (selector === 'input[name="operational"]:checked') {
        return (options.selectedOperationalIds || []).map(value => ({ value }));
      }
      if (selector === 'input[name="template"]:checked') {
        return (options.selectedTemplates || []).map(value => ({ value }));
      }
      if (selector === 'input[name="workday"]:checked') {
        return (options.selectedWorkdays || []).map(value => ({ value }));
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
      currentPeriod: state => state.periodos.find(period => !period.cierre) || null,
      suggestPayMonth: date => date.slice(0, 7),
      DAYS: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'],
      validateConfig: config => {
        const p = config.dias_cobro;
        if (![p.min, p.habitual, p.max].every(Number.isInteger) || !(p.min <= p.habitual && p.habitual <= p.max)) throw new Error('Los días de cobro deben cumplir: mínimo ≤ habitual ≤ máximo.');
        return true;
      },
      initializePeriod: (state, details) => ({
        ...state,
        periodos: [...state.periodos, { id: 'period-test', inicio: details.inicio, mes_cobro: details.mes_cobro, cierre: null }]
      })
    },
    FinanzasStageDEngine: {
      monthlyEstimate: recurring => recurring.importe_minor,
      saveRecurring: (state, recurring) => {
        if (!state.categorias.some(category => category.id === recurring.categoria_id && category.estado === 'activa')) throw new Error('Selecciona una categoría activa.');
        return { ...state, recurrentes: [...state.recurrentes, recurring] };
      }
    },
    FinanzasStageDDebtEngine: {
      saveDebt: (state, debt) => ({ ...state, deudas: [...state.deudas, debt] })
    },
    FinanzasEngineV2: {
      calculateBalances: () => ({
        patrimonio_neto: { CUP: 0, EUR: 0, USD: 0 },
        cuentas: Object.fromEntries((options.accounts || [{ id: 'cash-1', saldo_inicial_minor: 0 }]).map(account => [account.id, account.saldo_inicial_minor || 0])),
        dinero_operativo_CUP: options.operationalBalance ?? 100000,
        dinero_operativo_por_moneda: { CUP: options.operationalBalance ?? 100000, EUR: options.operationalBalanceByCurrency?.EUR ?? 0, USD: options.operationalBalanceByCurrency?.USD ?? 0 },
        asignaciones: {}
      }),
      appendMovement: (state, movement) => ({ ...state, movimientos: [...state.movimientos, movement] })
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
  class TestFormData {
    constructor() {}
    get(name) { return elements[name]?.value ?? null; }
  }
  let uuidCounter = 0;
  const context = { window: root, document, console, structuredClone, FormData: TestFormData, crypto: { randomUUID: () => 'test-uuid-' + (++uuidCounter) } };
  vm.runInNewContext(source, context, { filename: 'stage-g-settings-ui.js' });
  root.startStageGAssistant();
  return { root, stored: () => stored, next: () => node('gWizardNext'), skip: () => node('gWizardSkip'), finish: () => node('gWizardFinish'), exit: () => node('gWizardExit'), error: () => node('gWizardError'), essential: () => essentialInput, click: id => node(id).listeners.click?.(), host };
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


test('el paso de saldos rechaza importes que exceden los enteros seguros sin guardar', () => {
  const h = createAssistantHarness('90071992547409.92');
  h.next().onclick();
  assert.match(h.error().textContent, /supera el importe máximo admitido/);
  assert.equal(h.stored().cuentas[0].saldo_inicial_minor, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 2);
});

test('el paso de plantillas rechaza importes fuera del rango seguro sin guardar recurrentes', () => {
  const h = createAssistantHarness('', 5, {
    selectedTemplates: ['work-school'],
    templateAmount: '90071992547409.92'
  });
  h.next().onclick();
  assert.match(h.error().textContent, /supera el importe máximo admitido/);
  assert.equal(h.stored().recurrentes.length, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 5);
});

test('el paso de gasto esencial rechaza importes fuera del rango seguro sin avanzar', () => {
  const h = createAssistantHarness('', 6);
  h.essential().value = '90071992547409.92';
  h.next().onclick();
  assert.match(h.error().textContent, /supera el importe máximo admitido/);
  assert.equal(h.stored().config.gasto_esencial_mensual_manual_minor, null);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 6);
});

test('el botón de añadir deuda rechaza importes fuera del rango seguro', () => {
  const h = createAssistantHarness('', 7, { debtName: 'Préstamo', debtAmount: '90071992547409.92' });
  h.click('gWizardAddDebt');
  assert.match(h.error().textContent, /supera el importe máximo admitido/);
  assert.equal(h.stored().deudas.length, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 7);
});

test('el botón de añadir reserva rechaza saldos y metas fuera del rango seguro', () => {
  const h = createAssistantHarness('', 8, { reserveName: 'Objetivo', reserveAmount: '90071992547409.92', reserveType: 'objetivo', reserveTarget:'500' });
  h.next().onclick();
  assert.match(h.error().textContent, /supera el importe máximo admitido/);
  assert.equal(h.stored().asignaciones.length, 3);
  assert.equal(h.stored().movimientos.length, 0);
});

test('el botón de añadir reserva valida la meta del objetivo con el mismo límite seguro', () => {
  const h = createAssistantHarness('', 8, { reserveName: 'Objetivo', reserveAmount: '0', reserveType: 'objetivo', reserveTarget: '90071992547409.92' });
  h.next().onclick();
  assert.match(h.error().textContent, /supera el importe máximo admitido/);
  assert.equal(h.stored().asignaciones.length, 3);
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
  const h = createAssistantHarness('0', 1, { accounts, selectedOperationalIds: ['cash-1', 'eur-1', 'usd-1'] });
  h.next().onclick();
  assert.deepEqual(h.stored().cuentas.map(account => account.operativa), [true, true, true]);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 3);
});


test('el paso de saldos no sobrescribe cuentas activas si una cuenta archivada conserva saldo', () => {
  const accounts = [
    { id: 'cash-active', nombre: 'Efectivo', moneda: 'CUP', estado: 'activa', operativa: true, saldo_inicial_minor: 0 },
    { id: 'old-account', nombre: 'Cuenta archivada', moneda: 'CUP', estado: 'archivada', operativa: false, saldo_inicial_minor: 87500 }
  ];
  const h = createAssistantHarness('125', 2, { accounts });
  h.next().onclick();
  assert.equal(h.stored().cuentas[0].saldo_inicial_minor, 0);
  assert.equal(h.stored().cuentas[1].saldo_inicial_minor, 87500);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 3);
});

test('el asistente permite clasificar todas las cuentas como reserva sin modificar sus saldos', () => {
  const accounts = [{ id: 'cash-reserve', nombre: 'Efectivo reservado', moneda: 'CUP', estado: 'activa', operativa: true, saldo_inicial_minor: 0 }];
  const h = createAssistantHarness('0', 1, { accounts, selectedOperationalIds: [] });
  h.next().onclick();
  assert.equal(h.error().textContent, '');
  assert.equal(h.stored().cuentas[0].operativa, false);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 3);
});

test('el asistente reanuda el paso guardado en lugar de reiniciar desde el primero', () => {
  const h = createAssistantHarness('', 4);
  assert.match(h.host.innerHTML, /PASO 3 DE 7/);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 4);
  assert.equal(h.stored().metadatos.asistente_primer_uso.completado, false);
});

test('salir del asistente conserva el paso actual para continuar después', () => {
  const h = createAssistantHarness('', 4);
  let destination = '';
  h.root.goto = view => { destination = view; };
  h.exit().onclick();
  const progress = h.stored().metadatos.asistente_primer_uso;
  assert.equal(destination, 'inicio');
  assert.equal(progress.salida_pendiente, true);
  assert.equal(progress.paso, 4);
  assert.equal(progress.iniciado, true);
  assert.equal(progress.completado, false);
});

test('el paso de saldos conserva importes ya introducidos aunque no exista migración', () => {
  const accounts = [{
    id: 'cash-manual', nombre: 'Efectivo', moneda: 'CUP', estado: 'activa',
    operativa: true, saldo_inicial_minor: 87500
  }];
  const h = createAssistantHarness('', 2, { accounts });
  h.next().onclick();
  assert.equal(h.stored().cuentas[0].saldo_inicial_minor, 87500);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 3);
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

 
test('el paso de deudas guarda el saldo pendiente actual sin crear pagos históricos', () => {
  const h = createAssistantHarness('', 7, { debtName: 'Préstamo familiar', debtAmount: '15.50' });
  h.next().onclick();
  const state = h.stored();
  assert.equal(state.deudas.length, 1);
  assert.equal(state.deudas[0].acreedor, 'Préstamo familiar');
  assert.equal(state.deudas[0].importe_original_minor, 1550);
  assert.match(state.deudas[0].notas, /sin pagos históricos/);
  assert.equal(state.movimientos.length, 0);
  assert.equal(state.metadatos.asistente_primer_uso.paso, 8);
});

test('el paso de reservas registra el importe declarado en el fondo predefinido sin crear otra asignación',()=>{
 const h=createAssistantHarness('',8,{initialEmergency:'50',operationalBalance:10000});
 h.next().onclick();
 assert.equal(h.error().textContent,'');
 assert.equal(h.stored().asignaciones.length,3);
 assert.equal(h.stored().movimientos.length,1);
 assert.equal(h.stored().movimientos[0].asignacion_id,'allocation-emergency');
 assert.equal(h.stored().movimientos[0].importe_minor,5000);
 assert.equal(h.stored().movimientos[0].tipo,'aportacion');
});

test('el paso de reservas crea asignación y aportación CUP sin convertirla en ingreso', () => {
  const h = createAssistantHarness('', 8, {
    reserveName: 'Meta de ahorro',
    reserveAmount: '100',
    reserveTarget:'500',
    operationalBalance: 20000
  });
  h.next().onclick();
  assert.equal(h.error().textContent, '', h.error().textContent);
  assert.match(h.host.innerHTML,/Tu punto de partida está listo/);
  h.finish().onclick();
  const state = h.stored();
  assert.equal(state.asignaciones.length, 4);
  assert.equal(state.asignaciones[3].nombre, 'Meta de ahorro');
  assert.equal(state.asignaciones[3].tipo, 'objetivo');
  assert.equal(state.movimientos.length, 1);
  assert.equal(state.movimientos[0].tipo, 'aportacion');
  assert.equal(state.movimientos[0].importe_minor, 10000);
  assert.equal(state.metadatos.asistente_primer_uso.completado, true);
});

test('el paso de reservas no acepta una meta de objetivo sin nombre', () => {
  const h = createAssistantHarness('', 8, {
    reserveName: '',
    reserveAmount: '',
    reserveType: 'objetivo',
    reserveTarget: '500'
  });
  h.next().onclick();
  assert.match(h.error().textContent, /Completa el nombre y la meta del objetivo/);
  assert.equal(h.stored().asignaciones.length, 3);
  assert.equal(h.stored().movimientos.length, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 8);
});

test('el paso de reservas rechaza una aportación superior al dinero operativo CUP', () => {
  const h = createAssistantHarness('', 8, {
    reserveName: 'Meta',
    reserveAmount: '250',
    reserveTarget:'500',
    operationalBalance: 10000
  });
  h.next().onclick();
  assert.match(h.error().textContent, /supera el dinero operativo CUP disponible/);
  assert.equal(h.stored().asignaciones.length, 3);
  assert.equal(h.stored().movimientos.length, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 8);
});

test('el paso de reservas descuenta aportaciones EUR y USD del dinero operativo de su propia moneda', () => {
  for (const currency of ['EUR', 'USD']) {
    const h = createAssistantHarness('', 8, {
      reserveName: 'Objetivo en ' + currency,
      reserveAmount: '10',
      reserveTarget:'20',
      reserveCurrency: currency,
      operationalBalance: 100000,
      operationalBalanceByCurrency: { [currency]: 2500 }
    });
    h.next().onclick();
    assert.equal(h.error().textContent, '');
    assert.equal(h.stored().asignaciones.length, 4);
    assert.equal(h.stored().movimientos.length, 1);
    assert.equal(h.stored().movimientos[0].moneda, currency);
    assert.equal(h.stored().movimientos[0].importe_minor, 1000);
    assert.equal(h.stored().movimientos[0].tipo, 'aportacion');
  }
});

test('el paso de reservas no permite aportar más divisas que el saldo operativo de esa moneda', () => {
  for (const currency of ['EUR', 'USD']) {
    const h = createAssistantHarness('', 8, {
      reserveName: 'Objetivo en ' + currency,
      reserveAmount: '30',
      reserveTarget:'100',
      reserveCurrency: currency,
      operationalBalance: 100000,
      operationalBalanceByCurrency: { [currency]: 2500 }
    });
    h.next().onclick();
    assert.match(h.error().textContent, new RegExp('dinero operativo ' + currency + ' disponible'));
    assert.equal(h.stored().asignaciones.length, 3);
    assert.equal(h.stored().movimientos.length, 0);
  }
});


test('el paso de cobro guarda la configuración e inicializa un solo período sin registrar ingresos', () => {
  const h = createAssistantHarness('', 3, { payMin: 5, payUsual: 9, payMax: 12, payDate: '2026-12-03', payMonth: '2026-12' });
  h.next().onclick();
  const state = h.stored();
  assert.equal(h.error().textContent, '');
  assert.deepEqual(state.config.dias_cobro, { min: 5, habitual: 9, max: 12 });
  assert.equal(state.periodos.length, 1);
  assert.equal(state.periodos[0].inicio, '2026-12-03');
  assert.equal(state.periodos[0].mes_cobro, '2026-12');
  assert.equal(state.movimientos.length, 0);
  assert.equal(state.metadatos.asistente_primer_uso.paso, 4);
});

test('el paso de cobro no crea otro período si ya existe uno abierto', () => {
  const h = createAssistantHarness('', 3);
  const state = h.stored();
  state.periodos.push({ id: 'existing', inicio: '2026-11-01', mes_cobro: '2026-11', cierre: null });
  h.next().onclick();
  assert.equal(h.error().textContent, '');
  assert.equal(h.stored().periodos.length, 1);
  assert.equal(h.stored().periodos[0].id, 'existing');
  assert.equal(h.stored().movimientos.length, 0);
});

test('el paso de cobro rechaza días mínimo, habitual y máximo incoherentes sin avanzar', () => {
  const h = createAssistantHarness('', 3, { payMin: 10, payUsual: 8, payMax: 12 });
  h.next().onclick();
  assert.match(h.error().textContent, /mínimo ≤ habitual ≤ máximo/);
  assert.equal(h.stored().periodos.length, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 3);
});

test('el paso de plantillas guarda solo las seleccionadas y conserva importes y estados', () => {
  const h = createAssistantHarness('', 5, { selectedTemplates: ['work-school'], templateAmount: 25, templateStatus: 'previsto' });
  h.next().onclick();
  const state = h.stored();
  assert.equal(h.error().textContent, '');
  assert.equal(state.recurrentes.length, 1);
  assert.equal(state.recurrentes[0].origen_plantilla_asistente, 'work-school');
  assert.equal(state.recurrentes[0].importe_minor, 2500);
  assert.equal(state.recurrentes[0].estado, 'previsto');
  assert.equal(state.recurrentes[0].categoria_id, 'cat-food');
  assert.equal(state.metadatos.asistente_primer_uso.paso, 6);
});

test('el paso de plantillas rechaza un importe no positivo y no guarda recurrentes', () => {
  const h = createAssistantHarness('', 5, { selectedTemplates: ['work-school'], templateAmount: 0 });
  h.next().onclick();
  assert.match(h.error().textContent, /debe ser mayor que cero/);
  assert.equal(h.stored().recurrentes.length, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 5);
});

test('el paso de plantillas rechaza categorías inexistentes o inactivas', () => {
  const categories = [{ id: 'food-disabled', nombre: 'Alimentación', estado: 'archivada' }];
  const h = createAssistantHarness('', 5, { categories, selectedTemplates: ['work-school'] });
  h.next().onclick();
  assert.match(h.error().textContent, /Selecciona una categoría activa/);
  assert.equal(h.stored().recurrentes.length, 0);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 5);
});

test('el paso de plantillas evita duplicar una plantilla ya registrada', () => {
  const h = createAssistantHarness('', 5, { selectedTemplates: ['work-school'] });
  const state = h.stored();
  state.recurrentes.push({ id: 'existing-school-meal', origen_plantilla_asistente: 'work-school' });
  h.next().onclick();
  assert.equal(h.error().textContent, '');
  assert.equal(h.stored().recurrentes.length, 1);
  assert.equal(h.stored().recurrentes[0].id, 'existing-school-meal');
});


test('las siete plantillas genéricas se guardan con campos editables y sin valores personalizados',()=>{
  const keys=['work-school','transport','data-internet','housing','utilities','family-help','subscription'];
  const h=createAssistantHarness('',5,{selectedTemplates:keys,templateAmount:20,templateStatus:'previsto'});
  h.root.FinanzasStageDEngine=require('../stage-d-engine.js');
  assert.deepEqual(h.host.querySelectorAll('input[name="template"]:checked').map(x=>x.value),keys);
  h.next().onclick();
  const recurring=h.stored().recurrentes;
  assert.equal(h.error().textContent,'');
  assert.equal(recurring.length,7,h.error().textContent);
  const byKey=Object.fromEntries(recurring.map(item=>[item.origen_plantilla_asistente,item]));
  assert.equal(byKey['work-school'].importe_minor,2000);
  assert.equal(byKey['work-school'].frecuencia,'laboral');
  assert.equal(byKey['work-school'].naturaleza,'esencial');
  assert.equal(byKey['work-school'].categoria_id,'cat-food');
  assert.equal(byKey['data-internet'].frecuencia,'mensual');
  assert.equal(byKey['family-help'].categoria_id,'cat-family');
  assert.equal(byKey.subscription.naturaleza,'discrecional');
  assert.ok(recurring.every(item=>item.estado==='previsto'));
  assert.ok(recurring.every(item=>item.proxima_fecha==='2026-12-01'));
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso,6);
});
test('el recorrido integrado simulado completa los ocho pasos sin duplicar datos ni crear ingresos ficticios', () => {
  const h = createAssistantHarness('125', 1, {
    selectedOperationalIds: ['cash-1'],
    selectedWorkdays: ['1', '2', '3', '4', '5'],
    selectedTemplates: ['work-school'],
    templateAmount: 20,
    debtName: 'Préstamo familiar',
    debtAmount: '15.50',
    reserveName: 'Meta inicial',
    reserveAmount: '25',
    reserveTarget:'100',
    operationalBalance: 12500,
    payDate: '2026-12-01',
    payMonth: '2026-12'
  });

  const expectedSteps = [3, 4, 5, 6, 7, 8];
  for (const expected of expectedSteps) {
    h.next().onclick();
    const state = h.stored();
    assert.equal(h.error().textContent, '', h.error().textContent);
    assert.equal(state.metadatos.asistente_primer_uso.paso, expected);
    assert.equal(state.metadatos.asistente_primer_uso.completado, false);
  }

  h.next().onclick();
  assert.match(h.host.innerHTML,/Tu punto de partida está listo/);
  h.finish().onclick();
  const finalState = h.stored();
  assert.equal(h.error().textContent, '');
  assert.equal(finalState.metadatos.asistente_primer_uso.completado, true);
  assert.equal(finalState.metadatos.asistente_primer_uso.paso, 8);
  assert.equal(finalState.metadatos.asistente_completado, true);
  assert.equal(finalState.cuentas[0].saldo_inicial_minor, 12500);
  assert.equal(finalState.periodos.length, 1);
  assert.equal(finalState.recurrentes.length, 1);
  assert.equal(finalState.deudas.length, 1);
  assert.equal(finalState.asignaciones.length, 4);
  assert.equal(finalState.movimientos.length, 1);
  assert.equal(finalState.movimientos[0].tipo, 'aportacion');
  assert.equal(finalState.movimientos[0].importe_minor, 2500);
  assert.equal(finalState.fecha_inicio_real, undefined);
  assert.ok(finalState.metadatos.fecha_inicio_real);
});


test('el asistente conserva saldos y permite cuentas EUR/USD operativas con el motor real', () => {
  const accounts = [
    { id: 'cash-1', nombre: 'Efectivo CUP', moneda: 'CUP', estado: 'activa', operativa: true, saldo_inicial_minor: 12500 },
    { id: 'eur-1', nombre: 'Efectivo EUR', moneda: 'EUR', estado: 'activa', operativa: false, saldo_inicial_minor: 3500 },
    { id: 'usd-1', nombre: 'Efectivo USD', moneda: 'USD', estado: 'activa', operativa: false, saldo_inicial_minor: 4200 }
  ];
  const h = createAssistantHarness('', 1, {
    accounts,
    selectedOperationalIds: ['cash-1', 'eur-1', 'usd-1']
  });
  h.root.FinanzasEngineV2 = require('../finance-engine.js');

  h.next().onclick();
  assert.equal(h.error().textContent, '');
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 2);
  assert.deepEqual(
    h.stored().cuentas.map(account => [account.id, account.operativa, account.saldo_inicial_minor]),
    [['cash-1', true, 12500], ['eur-1', true, 3500], ['usd-1', true, 4200]]
  );

  h.next().onclick();
  const balances = h.root.FinanzasEngineV2.calculateBalances(h.stored());
  assert.equal(h.error().textContent, '');
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso, 3);
  assert.equal(balances.por_cuenta_y_moneda.CUP, 12500);
  assert.equal(balances.por_cuenta_y_moneda.EUR, 3500);
  assert.equal(balances.por_cuenta_y_moneda.USD, 4200);
  assert.equal(balances.dinero_operativo_CUP, 12500);
  assert.equal(h.stored().movimientos.length, 0);
});

test('el recorrido de ocho pasos integra los motores financieros reales', () => {
  const h = createAssistantHarness('125', 1, {
    selectedOperationalIds: ['cash-1'],
    selectedWorkdays: ['1', '2', '3', '4', '5'],
    selectedTemplates: ['work-school'],
    templateAmount: 20,
    debtName: 'Préstamo familiar',
    debtAmount: '15.50',
    initialEmergency: '25',
    operationalBalance: 12500,
    payDate: '2026-12-01',
    payMonth: '2026-12'
  });

  h.root.FinanzasEngineV2 = require('../finance-engine.js');
  h.root.FinanzasStageCEngine = require('../stage-c-engine.js');
  h.root.FinanzasStageDEngine = require('../stage-d-engine.js');
  h.root.FinanzasStageDDebtEngine = require('../stage-d-debt-engine.js');

  for (const expected of [3, 4, 5, 6, 7, 8]) {
    h.next().onclick();
    assert.equal(h.error().textContent, '', h.error().textContent);
    assert.equal(h.stored().metadatos.asistente_primer_uso.paso, expected);
  }
  h.next().onclick();
  assert.match(h.host.innerHTML,/Tu punto de partida está listo/);
  h.finish().onclick();

  const state = h.stored();
  const balances = h.root.FinanzasEngineV2.calculateBalances(state);
  assert.equal(h.error().textContent, '');
  assert.equal(state.metadatos.asistente_primer_uso.completado, true);
  assert.equal(state.periodos.length, 1);
  assert.equal(state.periodos[0].origen, 'inicio_confirmado');
  assert.equal(state.recurrentes.length, 1);
  assert.equal(state.recurrentes[0].frecuencia, 'laboral');
  assert.equal(state.deudas.length, 1);
  assert.equal(state.deudas[0].tipo, 'deuda_real');
  assert.equal(state.asignaciones.length, 3);
  assert.equal(state.movimientos.length, 1);
  assert.equal(state.movimientos[0].tipo, 'aportacion');
  assert.equal(state.movimientos[0].asignacion_id, 'allocation-emergency');
  assert.equal(state.movimientos[0].importe_minor, 2500);
  assert.equal(balances.cuentas['cash-1'], 12500);
  assert.equal(balances.asignaciones['allocation-emergency'], 2500);
  assert.equal(balances.dinero_operativo_CUP, 10000);
  assert.equal(balances.patrimonio_neto.CUP, 10950); // 12500 CUP menos 15,50 CUP de deuda pendiente.
  assert.equal(state.movimientos.some(m => m.tipo === 'ingreso'), false);
});

test('al importar o recuperar datos, el asistente sincroniza el paso guardado y respeta su finalización', () => {
  const h = createAssistantHarness('', 2);
  const imported = h.stored();
  imported.metadatos.asistente_primer_uso = { paso: 5, iniciado: true, completado: false };
  h.root.FinanzasStorageV2.saveState(imported);
  h.root.refreshStageGSettings();
  assert.match(h.host.innerHTML, /PASO 4 DE 7/);

  const completed = h.stored();
  completed.metadatos.asistente_primer_uso = { paso: 8, iniciado: true, completado: true };
  h.root.FinanzasStorageV2.saveState(completed);
  let navigated = '';
  h.root.goto = view => { navigated = view; };
  h.root.refreshStageGSettings();
  assert.equal(navigated, 'inicio');
});

test('el paso de cuentas registra saldos iniciales de cada moneda sin crear ingresos',()=>{
  const accounts=[
    {id:'cash-1',nombre:'Efectivo',moneda:'CUP',estado:'activa',operativa:true,saldo_inicial_minor:0},
    {id:'eur-1',nombre:'Reserva EUR',moneda:'EUR',estado:'activa',operativa:false,saldo_inicial_minor:0}
  ];
  const h=createAssistantHarness('125',1,{accounts,selectedOperationalIds:['cash-1'],openingValues:{'cash-1':'125','eur-1':'20'}});
  h.next().onclick();
  const state=h.stored();
  assert.deepEqual(state.cuentas.map(a=>a.saldo_inicial_minor),[12500,2000]);
  assert.equal(state.movimientos.length,0);
  assert.equal(state.metadatos.fecha_inicio_real,undefined);
  assert.equal(state.metadatos.asistente_primer_uso.paso,3);
});

test('omitir un paso opcional conserva lo guardado y avanza al siguiente',()=>{
  const h=createAssistantHarness('',5);
  h.click('gWizardSkip');
  assert.equal(h.error().textContent,'');
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso,6);
  assert.equal(h.stored().recurrentes.length,0);
});
test('omitir Reservas abre el resumen y no marca el asistente como completado hasta confirmar',()=>{
  const h=createAssistantHarness('',8);
  h.click('gWizardSkip');
  assert.match(h.host.innerHTML,/Tu punto de partida está listo/);
  assert.equal(h.stored().metadatos.asistente_primer_uso.completado,false);
  assert.equal(h.stored().metadatos.asistente_primer_uso.resumen_pendiente,true);
  h.finish().onclick();
  assert.equal(h.stored().metadatos.asistente_primer_uso.completado,true);
  assert.equal(h.stored().metadatos.asistente_primer_uso.resumen_pendiente,false);
});
test('reanudar manualmente el asistente elimina la marca de salida voluntaria',()=>{
  const h=createAssistantHarness('',4);
  const state=h.stored();
  state.metadatos.asistente_primer_uso.salida_pendiente=true;
  h.root.FinanzasStorageV2.saveState(state);
  h.root.startStageGAssistant();
  assert.equal(h.stored().metadatos.asistente_primer_uso.salida_pendiente,false);
  assert.equal(h.stored().metadatos.asistente_primer_uso.paso,4);
  assert.match(h.host.innerHTML,/PASO 3 DE 7/);
});

test('el asistente reanuda directamente el resumen final pendiente',()=>{
  const h=createAssistantHarness('',8);
  const state=h.stored();
  state.metadatos.asistente_primer_uso.resumen_pendiente=true;
  h.root.FinanzasStorageV2.saveState(state);
  h.root.startStageGAssistant();
  assert.match(h.host.innerHTML,/Tu punto de partida está listo/);
  assert.match(h.host.innerHTML,/Ver mi presupuesto de hoy/);
});
