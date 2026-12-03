// =====================================================================
//  test/operations.test.js
//  Pruebas automatizadas del NÚCLEO FUNCIONAL (node --test).
//  Verifican las operaciones principales: inmutabilidad, versionado,
//  errores explícitos, política de conflictos (último gana) y
//  aislamiento entre estados.
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { emptyRoomState, getElement } from '../core/state.js';
import { applyOperation } from '../core/operations.js';
import { OP } from '../core/protocol.js';

const meta = (o = {}) => ({ userId: 'u1', userName: 'Ana', at: 1000, ...o });
const crear = (id, x = 0, y = 0, extra = {}) => ({ kind: OP.CREATE, element: { id, x, y, ...extra } });

test('create: acepta, versiona e inicializa la nota', () => {
  const s0 = emptyRoomState();
  const r = applyOperation(s0, crear('n1', 10, 20, { text: 'hola' }), meta());
  assert.equal(r.ok, true);
  assert.equal(r.version, 1);
  const el = getElement(r.state, 'n1');
  assert.equal(el.x, 10);
  assert.equal(el.y, 20);
  assert.equal(el.text, 'hola');
  assert.equal(el.rev, 1);
  assert.equal(el.authorName, 'Ana');
  assert.ok(el.color, 'aplica color por defecto');
});

test('inmutabilidad: el estado original no se modifica', () => {
  const s0 = emptyRoomState();
  const r = applyOperation(s0, crear('n1'), meta());
  assert.equal(s0.version, 0, 'la versión original sigue en 0');
  assert.deepEqual(s0.elements, {}, 'los elementos originales siguen vacíos');
  assert.notEqual(r.state, s0, 'devuelve un estado nuevo');
});

test('move / edit / recolor actualizan y suben la versión', () => {
  let r = applyOperation(emptyRoomState(), crear('n1', 0, 0), meta());
  r = applyOperation(r.state, { kind: OP.MOVE, id: 'n1', x: 50, y: 60 }, meta({ at: 1001 }));
  assert.equal(getElement(r.state, 'n1').x, 50);
  assert.equal(r.version, 2);
  r = applyOperation(r.state, { kind: OP.EDIT, id: 'n1', text: 'nuevo' }, meta({ at: 1002 }));
  assert.equal(getElement(r.state, 'n1').text, 'nuevo');
  r = applyOperation(r.state, { kind: OP.RECOLOR, id: 'n1', color: '#74c0fc' }, meta({ at: 1003 }));
  assert.equal(getElement(r.state, 'n1').color, '#74c0fc');
  assert.equal(r.version, 4);
});

test('delete: elimina la nota y sube la versión', () => {
  let r = applyOperation(emptyRoomState(), crear('n1'), meta());
  r = applyOperation(r.state, { kind: OP.DELETE, id: 'n1' }, meta({ at: 1001 }));
  assert.equal(r.ok, true);
  assert.equal(getElement(r.state, 'n1'), null);
  assert.equal(r.version, 2);
});

test('errores explícitos: la operación inválida no muta el estado', () => {
  let r = applyOperation(emptyRoomState(), crear('n1'), meta());
  const base = r.state;

  const dup = applyOperation(base, crear('n1'), meta());
  assert.equal(dup.ok, false);
  assert.equal(dup.error, 'elemento_duplicado');

  const inex = applyOperation(base, { kind: OP.MOVE, id: 'zzz', x: 1, y: 1 }, meta());
  assert.equal(inex.ok, false);
  assert.equal(inex.error, 'elemento_inexistente');

  const desc = applyOperation(base, { kind: 'volar', id: 'n1' }, meta());
  assert.equal(desc.ok, false);
  assert.equal(desc.error, 'op_desconocida');

  const coord = applyOperation(base, { kind: OP.MOVE, id: 'n1', x: 'x', y: 2 }, meta());
  assert.equal(coord.ok, false);
  assert.equal(coord.error, 'coordenadas_invalidas');

  assert.equal(base.version, 1, 'ninguna operación inválida cambió la versión');
});

test('conflicto (último gana): dos moves sobre la misma nota', () => {
  let r = applyOperation(emptyRoomState(), crear('n1', 0, 0), meta());
  // Ana mueve a (100,100)
  r = applyOperation(r.state, { kind: OP.MOVE, id: 'n1', x: 100, y: 100 }, meta({ userId: 'u1', userName: 'Ana', at: 1001 }));
  // Beto mueve a (500,500) después -> su cambio es el que queda
  r = applyOperation(r.state, { kind: OP.MOVE, id: 'n1', x: 500, y: 500 }, meta({ userId: 'u2', userName: 'Beto', at: 1002 }));
  const el = getElement(r.state, 'n1');
  assert.equal(el.x, 500);
  assert.equal(el.y, 500);
  assert.equal(el.rev, r.version, 'la revisión del elemento es la de la última modificación aceptada');
});

test('aislamiento: aplicar en un estado no afecta a otro', () => {
  const salaA = applyOperation(emptyRoomState(), crear('a1'), meta()).state;
  const salaB = applyOperation(emptyRoomState(), crear('b1'), meta()).state;
  assert.equal(getElement(salaA, 'b1'), null);
  assert.equal(getElement(salaB, 'a1'), null);
  assert.equal(Object.keys(salaA.elements).length, 1);
});

test('historial: registra quién, qué y cuándo', () => {
  let r = applyOperation(emptyRoomState(), crear('n1'), meta({ userName: 'Ana', at: 1000 }));
  r = applyOperation(r.state, { kind: OP.MOVE, id: 'n1', x: 5, y: 5 }, meta({ userName: 'Beto', at: 2000 }));
  const h = r.state.history;
  assert.equal(h.length, 2);
  assert.equal(h[0].kind, OP.CREATE);
  assert.equal(h[0].by.name, 'Ana');
  assert.equal(h[1].kind, OP.MOVE);
  assert.equal(h[1].by.name, 'Beto');
  assert.equal(h[1].at, 2000);
});
