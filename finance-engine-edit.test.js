const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('./finance-engine');

function account(id, currency, opening) {
  return { id, nombre: id, moneda: currency, estado: 'activa', saldo_inicial_minor: opening, operativa: true };
}

test('editar un cambio de divisa actualiza importe entregado, recibido y comisión', () => {
  const state = {
    cuentas: [account('cup', 'CUP', 50000), account('eur', 'EUR', 0)],
    asignaciones: [],
    movimientos: [{
      id: 'fx-1', tipo: 'cambio_divisa', fecha: '2026-12-10',
      moneda: 'CUP', importe_minor: 10000, importe_entregado_minor: 10000,
      importe_recibido_minor: 10000, comision_minor: 100,
      cuenta_origen_id: 'cup', cuenta_destino_id: 'eur',
      descripcion: 'Cambio inicial', estado: 'vigente'
    }]
  };

  const updated = Engine.editMovement(state, 'fx-1', {
    importe_minor: 12000,
    importe_entregado_minor: 12000,
    importe_recibido_minor: 11000,
    comision_minor: 200
  });
  const movement = updated.movimientos[0];
  const balances = Engine.calculateBalances(updated);

  assert.equal(movement.importe_entregado_minor, 12000);
  assert.equal(movement.importe_recibido_minor, 11000);
  assert.equal(movement.comision_minor, 200);
  assert.equal(balances.cuentas.cup, 38000);
  assert.equal(balances.cuentas.eur, 11000);
});

test('editar un adelanto actualiza el importe por recuperar y la persona', () => {
  const state = {
    cuentas: [account('cash', 'CUP', 50000)],
    asignaciones: [],
    movimientos: [{
      id: 'advance-1', tipo: 'adelanto', fecha: '2026-12-10',
      moneda: 'CUP', importe_minor: 10000, importe_por_cobrar_minor: 12000,
      cuenta_id: 'cash', persona: 'Persona inicial',
      descripcion: 'Adelanto', estado: 'vigente'
    }]
  };

  const updated = Engine.editMovement(state, 'advance-1', {
    importe_minor: 11000,
    importe_por_cobrar_minor: 15000,
    persona: 'Persona actualizada'
  });

  assert.equal(updated.movimientos[0].importe_por_cobrar_minor, 15000);
  assert.equal(updated.movimientos[0].persona, 'Persona actualizada');
  assert.equal(Engine.advanceOutstanding(updated, 'advance-1'), 15000);
  assert.equal(Engine.calculateBalances(updated).cuentas.cash, 39000);
});

test('editar un adelanto no permite reducir lo que ya se ha recuperado', () => {
  const state = {
    cuentas: [account('cash', 'CUP', 50000)],
    asignaciones: [],
    movimientos: [
      {
        id: 'advance-1', tipo: 'adelanto', fecha: '2026-12-10',
        moneda: 'CUP', importe_minor: 10000, importe_por_cobrar_minor: 12000,
        cuenta_id: 'cash', persona: 'Persona',
        descripcion: 'Adelanto', estado: 'vigente'
      },
      {
        id: 'recovery-1', tipo: 'recuperacion_adelanto', fecha: '2026-12-10',
        moneda: 'CUP', importe_minor: 5000, adelanto_id: 'advance-1',
        cuenta_id: 'cash', descripcion: 'Recuperación parcial', estado: 'vigente'
      }
    ]
  };

  assert.throws(
    () => Engine.editMovement(state, 'advance-1', { importe_por_cobrar_minor: 4000 }),
    /por debajo de las recuperaciones/
  );
});

test('el motor rechaza un importe por recuperar nulo o cero', () => {
  const state = {
    cuentas: [account('cash', 'CUP', 50000)],
    asignaciones: [],
    movimientos: []
  };

  assert.throws(() => Engine.appendMovement(state, {
    id: 'advance-1', tipo: 'adelanto', fecha: '2026-12-10',
    moneda: 'CUP', importe_minor: 10000, importe_por_cobrar_minor: 0,
    cuenta_id: 'cash', persona: 'Persona',
    descripcion: 'Adelanto'
  }), /importe por recuperar debe ser mayor que cero/);
});
