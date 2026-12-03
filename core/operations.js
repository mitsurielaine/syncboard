// =====================================================================
//  core/operations.js  ·  NÚCLEO FUNCIONAL (puro)  ·  CORAZÓN DEL DOMINIO
// ---------------------------------------------------------------------
//  applyOperation(state, op, meta) recibe el estado vigente de una sala
//  y UNA operación, y produce:
//     - un ESTADO NUEVO (transformación inmutable), o
//     - un ERROR EXPLÍCITO ({ ok:false, error }) cuando la operación no
//       es válida o no se puede aplicar.
//
//  Es una función PURA:
//    · no accede a la red, interfaz, almacenamiento ni reloj;
//    · el reloj (at) y la identidad (userId/userName) se INYECTAN en `meta`
//      desde la periferia imperativa, porque son efectos;
//    · el número de versión, en cambio, es determinista: version + 1.
//
//  POLÍTICA DE CONFLICTOS (simple y justificada):
//    el servidor serializa las operaciones en su orden de llegada y las
//    versiona. Sobre un mismo elemento, la ÚLTIMA modificación aceptada
//    gana (last-write-wins). No se usa CRDT ni OT (no se exigen).
// =====================================================================

import { OP } from './protocol.js';
import { validarOperacion } from './validation.js';
import { MAX_HISTORY, NOTA_POR_DEFECTO } from './state.js';

// Añade una entrada al historial manteniéndolo acotado (inmutable).
function pushHistory(history, entry) {
  const next = history.concat(entry);
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

// Devuelve un nuevo mapa de elementos con `id` reemplazado (o creado).
const setElement = (elements, id, element) => ({ ...elements, [id]: element });

// Devuelve un nuevo mapa de elementos sin `id`.
function removeElement(elements, id) {
  const next = { ...elements };
  delete next[id];
  return next;
}

export function applyOperation(state, op, meta) {
  // 1) Validación estructural (pura, sin excepciones)
  const v = validarOperacion(op);
  if (!v.ok) return { ok: false, error: v.error };

  const version = state.version + 1;
  const by = { id: meta.userId, name: meta.userName };
  const at = meta.at;

  // 2) Transformación según el tipo de operación
  switch (op.kind) {
    case OP.CREATE: {
      if (state.elements[op.element.id]) {
        return { ok: false, error: 'elemento_duplicado' };
      }
      const element = {
        id: op.element.id,
        kind: 'note',
        x: op.element.x,
        y: op.element.y,
        w: op.element.w ?? NOTA_POR_DEFECTO.w,
        h: op.element.h ?? NOTA_POR_DEFECTO.h,
        text: op.element.text ?? NOTA_POR_DEFECTO.text,
        color: op.element.color ?? NOTA_POR_DEFECTO.color,
        authorId: by.id,
        authorName: by.name,
        rev: version,
        updatedAt: at,
      };
      return finish(state, setElement(state.elements, element.id, element), version, {
        kind: OP.CREATE, elementId: element.id, by, at,
      }, element);
    }

    case OP.MOVE: {
      const prev = state.elements[op.id];
      if (!prev) return { ok: false, error: 'elemento_inexistente' };
      const element = { ...prev, x: op.x, y: op.y, rev: version, updatedAt: at };
      return finish(state, setElement(state.elements, op.id, element), version, {
        kind: OP.MOVE, elementId: op.id, by, at,
      }, element);
    }

    case OP.EDIT: {
      const prev = state.elements[op.id];
      if (!prev) return { ok: false, error: 'elemento_inexistente' };
      const element = { ...prev, text: op.text, rev: version, updatedAt: at };
      return finish(state, setElement(state.elements, op.id, element), version, {
        kind: OP.EDIT, elementId: op.id, by, at,
      }, element);
    }

    case OP.RECOLOR: {
      const prev = state.elements[op.id];
      if (!prev) return { ok: false, error: 'elemento_inexistente' };
      const element = { ...prev, color: op.color, rev: version, updatedAt: at };
      return finish(state, setElement(state.elements, op.id, element), version, {
        kind: OP.RECOLOR, elementId: op.id, by, at,
      }, element);
    }

    case OP.DELETE: {
      const prev = state.elements[op.id];
      if (!prev) return { ok: false, error: 'elemento_inexistente' };
      return finish(state, removeElement(state.elements, op.id), version, {
        kind: OP.DELETE, elementId: op.id, by, at,
      }, null);
    }

    default:
      return { ok: false, error: 'op_desconocida' };
  }
}

// Arma el resultado exitoso con el nuevo estado inmutable.
function finish(prevState, elements, version, entryBase, element) {
  const entry = { seq: version, ...entryBase };
  const state = {
    elements,
    version,
    history: pushHistory(prevState.history, entry),
  };
  return { ok: true, state, version, element, entry };
}
