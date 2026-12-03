// =====================================================================
//  core/reduce.js  ·  NÚCLEO FUNCIONAL (puro)
// ---------------------------------------------------------------------
//  Composición y plegado (fold) sobre el núcleo. Demuestra funciones de
//  orden superior y composición pura:
//    · replay: reconstruye el estado de una sala plegando una lista de
//      operaciones aceptadas con Array.reduce (fold). Sirve para pruebas
//      y como modelo mental de la "recuperación" del estado.
//    · compose / pipe: utilidades de composición de funciones.
// =====================================================================

import { emptyRoomState } from './state.js';
import { applyOperation } from './operations.js';

// Composición clásica: compose(f, g)(x) === f(g(x))
export const compose = (...fns) => (x) => fns.reduceRight((acc, fn) => fn(acc), x);

// Tubería: pipe(f, g)(x) === g(f(x))  (orden de lectura natural)
export const pipe = (...fns) => (x) => fns.reduce((acc, fn) => fn(acc), x);

// Pliega una secuencia de { op, meta } sobre un estado inicial.
// Las operaciones que el núcleo rechaza se IGNORAN (no detienen el pliegue),
// de modo que el resultado es el estado coherente de las aceptadas.
// Es pura: no muta `inicial` ni los elementos de `eventos`.
export function replay(eventos, inicial = emptyRoomState()) {
  return eventos.reduce((estado, { op, meta }) => {
    const r = applyOperation(estado, op, meta);
    return r.ok ? r.state : estado;
  }, inicial);
}

// Variante que además informa cuántas se aceptaron y cuántas se rechazaron.
export function replayConMetricas(eventos, inicial = emptyRoomState()) {
  return eventos.reduce(
    (acc, { op, meta }) => {
      const r = applyOperation(acc.estado, op, meta);
      if (r.ok) return { estado: r.state, aceptadas: acc.aceptadas + 1, rechazadas: acc.rechazadas };
      return { ...acc, rechazadas: acc.rechazadas + 1 };
    },
    { estado: inicial, aceptadas: 0, rechazadas: 0 }
  );
}
