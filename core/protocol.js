// =====================================================================
//  core/protocol.js  ·  NÚCLEO FUNCIONAL (puro)
// ---------------------------------------------------------------------
//  Contrato de mensajes y nombres de operaciones compartido por el
//  servidor (Node) y el cliente (navegador). Aquí NO hay efectos:
//  solo constantes y funciones puras para armar/leer mensajes.
//  El mismo archivo se importa en ambos lados para que el protocolo
//  sea una única fuente de verdad.
// =====================================================================

// Mensajes que el CLIENTE envía al SERVIDOR
export const C2S = Object.freeze({
  JOIN: 'join',     // entrar a una sala { room, name }
  OP: 'op',         // operación de edición sobre el lienzo { opId, op }
  CURSOR: 'cursor', // posición del cursor (presencia, alta frecuencia)
  PING: 'ping',     // latido para mantener viva la conexión
});

// Mensajes que el SERVIDOR envía al CLIENTE
export const S2C = Object.freeze({
  WELCOME: 'welcome',   // estado vigente completo al entrar/reconectar (recuperación)
  APPLIED: 'applied',   // una operación fue aceptada y versionada
  REJECTED: 'rejected', // una operación fue rechazada (error explícito del núcleo)
  PRESENCE: 'presence', // lista de usuarios conectados
  CURSOR: 'cursor',     // cursor remoto de otro usuario
  PONG: 'pong',         // respuesta al latido
  ERROR: 'error',       // error de protocolo/sala
});

// Tipos de operación de dominio sobre el lienzo
export const OP = Object.freeze({
  CREATE: 'create',   // crear una nota
  MOVE: 'move',       // mover una nota
  EDIT: 'edit',       // cambiar el texto de una nota
  RECOLOR: 'recolor', // cambiar el color de una nota
  DELETE: 'delete',   // eliminar una nota
});

// --- Funciones puras de ayuda para construir mensajes --------------------
// (devuelven objetos nuevos; no tocan nada externo)

export const msg = (type, payload = {}) => ({ type, ...payload });

// Lee un mensaje JSON de texto de forma segura, sin lanzar excepciones.
// Devuelve { ok, value } para que la periferia decida qué hacer.
export function parseMessage(text) {
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== 'object' || typeof value.type !== 'string') {
      return { ok: false, error: 'formato_invalido' };
    }
    return { ok: true, value };
  } catch {
    return { ok: false, error: 'json_invalido' };
  }
}
