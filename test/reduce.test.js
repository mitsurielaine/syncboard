// =====================================================================
//  test/reduce.test.js
//  Pruebas del plegado (fold) y la composición del núcleo. `replay`
//  reconstruye el estado a partir de una lista de operaciones, lo que
//  modela la RECUPERACIÓN del estado vigente de una sala.
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { emptyRoomState, getElement } from '../core/state.js';
import { replay, replayConMetricas, compose, pipe } from '../core/reduce.js';
import { OP } from '../core/protocol.js';

const ev = (op, at = 0) => ({ op, meta: { userId: 'u', userName: 'U', at } });

test('replay reconstruye el estado plegando las operaciones aceptadas', () => {
  const eventos = [
    ev({ kind: OP.CREATE, element: { id: 'n1', x: 0, y: 0 } }, 1),
    ev({ kind: OP.MOVE, id: 'n1', x: 80, y: 90 }, 2),
    ev({ kind: OP.CREATE, element: { id: 'n2', x: 10, y: 10 } }, 3),
  ];
  const estado = replay(eventos);
  assert.equal(estado.version, 3);
  assert.equal(getElement(estado, 'n1').x, 80);
  assert.equal(Object.keys(estado.elements).length, 2);
});

test('replay ignora las operaciones inválidas sin romper el pliegue', () => {
  const eventos = [
    ev({ kind: OP.CREATE, element: { id: 'n1', x: 0, y: 0 } }, 1),
    ev({ kind: OP.MOVE, id: 'fantasma', x: 1, y: 1 }, 2), // inválida -> se ignora
    ev({ kind: OP.MOVE, id: 'n1', x: 5, y: 5 }, 3),
  ];
  const { estado, aceptadas, rechazadas } = replayConMetricas(eventos);
  assert.equal(aceptadas, 2);
  assert.equal(rechazadas, 1);
  assert.equal(getElement(estado, 'n1').x, 5);
});

test('compose y pipe componen funciones puras', () => {
  const inc = (x) => x + 1;
  const doble = (x) => x * 2;
  assert.equal(compose(inc, doble)(5), 11); // inc(doble(5)) = 11
  assert.equal(pipe(inc, doble)(5), 12);     // doble(inc(5)) = 12
});

test('replay parte de un estado inicial dado (inmutable)', () => {
  const inicial = emptyRoomState();
  const estado = replay([ev({ kind: OP.CREATE, element: { id: 'x', x: 0, y: 0 } }, 1)], inicial);
  assert.equal(inicial.version, 0, 'no muta el estado inicial');
  assert.equal(estado.version, 1);
});
