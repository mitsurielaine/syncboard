// =====================================================================
//  core/validation.js  ·  NÚCLEO FUNCIONAL (puro)
// ---------------------------------------------------------------------
//  Validaciones del dominio. Funciones puras: reciben datos y devuelven
//  un resultado { ok } o { ok:false, error } SIN lanzar excepciones ni
//  tocar la red, la interfaz o el reloj. Se usan igual en el servidor
//  (para no confiar en el cliente) y en el cliente (para avisar pronto).
// =====================================================================

import { OP } from './protocol.js';

const LIMITES = Object.freeze({
  TEXTO_MAX: 500,
  SALA_MIN: 1,
  SALA_MAX: 24,
  NOMBRE_MIN: 1,
  NOMBRE_MAX: 24,
  COORD_MAX: 100000, // límite defensivo para coordenadas
});

const esTextoNoVacio = (v, max) =>
  typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= max;

const esNumeroFinito = (v) => typeof v === 'number' && Number.isFinite(v);

const esCoordValida = (v) => esNumeroFinito(v) && Math.abs(v) <= LIMITES.COORD_MAX;

const esColorValido = (v) =>
  typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

export function validarCodigoSala(code) {
  if (typeof code !== 'string') return { ok: false, error: 'sala_requerida' };
  const c = code.trim();
  if (c.length < LIMITES.SALA_MIN || c.length > LIMITES.SALA_MAX) {
    return { ok: false, error: 'sala_longitud' };
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(c)) return { ok: false, error: 'sala_caracteres' };
  return { ok: true, value: c };
}

export function validarNombre(name) {
  if (!esTextoNoVacio(name, LIMITES.NOMBRE_MAX)) {
    return { ok: false, error: 'nombre_invalido' };
  }
  return { ok: true, value: name.trim() };
}

// Valida una operación de dominio según su tipo.
// Devuelve { ok:true } si la estructura es correcta para aplicarla.
export function validarOperacion(op) {
  if (!op || typeof op !== 'object' || typeof op.kind !== 'string') {
    return { ok: false, error: 'op_invalida' };
  }

  switch (op.kind) {
    case OP.CREATE: {
      const el = op.element;
      if (!el || typeof el !== 'object') return { ok: false, error: 'elemento_requerido' };
      if (typeof el.id !== 'string' || el.id.length < 1 || el.id.length > 64) {
        return { ok: false, error: 'id_invalido' };
      }
      if (!esCoordValida(el.x) || !esCoordValida(el.y)) {
        return { ok: false, error: 'coordenadas_invalidas' };
      }
      if (el.text !== undefined && (typeof el.text !== 'string' || el.text.length > LIMITES.TEXTO_MAX)) {
        return { ok: false, error: 'texto_invalido' };
      }
      if (el.color !== undefined && !esColorValido(el.color)) {
        return { ok: false, error: 'color_invalido' };
      }
      return { ok: true };
    }
    case OP.MOVE: {
      if (typeof op.id !== 'string') return { ok: false, error: 'id_invalido' };
      if (!esCoordValida(op.x) || !esCoordValida(op.y)) {
        return { ok: false, error: 'coordenadas_invalidas' };
      }
      return { ok: true };
    }
    case OP.EDIT: {
      if (typeof op.id !== 'string') return { ok: false, error: 'id_invalido' };
      if (typeof op.text !== 'string' || op.text.length > LIMITES.TEXTO_MAX) {
        return { ok: false, error: 'texto_invalido' };
      }
      return { ok: true };
    }
    case OP.RECOLOR: {
      if (typeof op.id !== 'string') return { ok: false, error: 'id_invalido' };
      if (!esColorValido(op.color)) return { ok: false, error: 'color_invalido' };
      return { ok: true };
    }
    case OP.DELETE: {
      if (typeof op.id !== 'string') return { ok: false, error: 'id_invalido' };
      return { ok: true };
    }
    default:
      return { ok: false, error: 'op_desconocida' };
  }
}

export { LIMITES, esColorValido };
