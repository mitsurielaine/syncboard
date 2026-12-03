// =====================================================================
//  core/state.js  ·  NÚCLEO FUNCIONAL (puro)
// ---------------------------------------------------------------------
//  Forma del estado de una sala y selectores de solo lectura.
//  El estado es un dato plano (sin métodos) que se transforma de forma
//  inmutable en operations.js. El servidor es la fuente autoritativa:
//  cada sala tiene su propio estado, independiente de las demás.
//
//  RoomState = {
//    elements: { [id]: Element },   // notas del lienzo indexadas por id
//    version:  number,              // versión monotónica (se incrementa por operación aceptada)
//    history:  HistoryEntry[]       // quién hizo qué y cuándo (acotado)
//  }
//
//  Element = {
//    id, kind:'note', x, y, w, h, text, color,
//    authorId, authorName,          // quién la creó
//    rev,                           // versión de su última modificación (clave del "último gana")
//    updatedAt                      // marca de tiempo (inyectada por la periferia)
//  }
// =====================================================================

export const MAX_HISTORY = 100;

export const PALETA = Object.freeze([
  '#ffe066', '#ff8787', '#74c0fc', '#8ce99a', '#ffa94d', '#da77f2', '#ced4da',
]);

export const NOTA_POR_DEFECTO = Object.freeze({
  w: 160,
  h: 110,
  text: '',
  color: PALETA[0],
});

// Estado inicial de una sala vacía. Función pura: siempre devuelve
// una estructura nueva, nunca una referencia compartida.
export function emptyRoomState() {
  return { elements: {}, version: 0, history: [] };
}

// ---- Selectores (solo lectura, puros) --------------------------------

export const getVersion = (state) => state.version;

export const getElement = (state, id) => state.elements[id] || null;

export const listElements = (state) => Object.values(state.elements);

export const countElements = (state) => Object.keys(state.elements).length;

export const getHistory = (state) => state.history;

// Serializa el estado a un objeto simple y transferible (para el mensaje
// WELCOME de recuperación). Es pura: no muta el estado recibido.
export function snapshot(state) {
  return {
    elements: listElements(state),
    version: state.version,
    history: state.history,
  };
}
