// =====================================================================
//  test/validation.test.js
//  Pruebas de las validaciones puras del dominio (códigos de sala,
//  nombres y estructura de operaciones).
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { validarCodigoSala, validarNombre, validarOperacion } from '../core/validation.js';
import { OP } from '../core/protocol.js';

test('validarCodigoSala acepta códigos razonables y rechaza inválidos', () => {
  assert.equal(validarCodigoSala('grupo05').ok, true);
  assert.equal(validarCodigoSala('  sala-1  ').value, 'sala-1'); // recorta espacios
  assert.equal(validarCodigoSala('').ok, false);
  assert.equal(validarCodigoSala('con espacios').ok, false);
  assert.equal(validarCodigoSala('x'.repeat(40)).ok, false);
});

test('validarNombre exige texto no vacío y acotado', () => {
  assert.equal(validarNombre('Marisa').ok, true);
  assert.equal(validarNombre('   ').ok, false);
  assert.equal(validarNombre('a'.repeat(40)).ok, false);
});

test('validarOperacion revisa la estructura según el tipo', () => {
  assert.equal(validarOperacion({ kind: OP.CREATE, element: { id: 'n1', x: 1, y: 2 } }).ok, true);
  assert.equal(validarOperacion({ kind: OP.CREATE, element: { id: 'n1' } }).ok, false); // sin coords
  assert.equal(validarOperacion({ kind: OP.MOVE, id: 'n1', x: 1, y: 2 }).ok, true);
  assert.equal(validarOperacion({ kind: OP.EDIT, id: 'n1', text: 'hola' }).ok, true);
  assert.equal(validarOperacion({ kind: OP.RECOLOR, id: 'n1', color: 'rojo' }).ok, false); // color no hex
  assert.equal(validarOperacion({ kind: OP.RECOLOR, id: 'n1', color: '#ffe066' }).ok, true);
  assert.equal(validarOperacion({ kind: OP.DELETE, id: 'n1' }).ok, true);
  assert.equal(validarOperacion(null).ok, false);
  assert.equal(validarOperacion({ kind: 'otra' }).ok, false);
});
