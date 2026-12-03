// =====================================================================
//  server/rooms.js  ·  PERIFERIA IMPERATIVA
// ---------------------------------------------------------------------
//  Registro de salas y ESTADO AUTORITATIVO. El servidor es la única
//  fuente de verdad de cada sala: guarda su RoomState vigente y la lista
//  de clientes conectados. Las salas están AISLADAS entre sí (cada una
//  con su propio estado y sus propios clientes).
//
//  Esta capa es imperativa (mantiene un Map mutable y sockets), pero la
//  TRANSFORMACIÓN del estado la delega SIEMPRE al núcleo funcional
//  (applyOperation). Aquí no hay reglas de negocio: solo coordinación.
// =====================================================================

import { emptyRoomState, snapshot, PALETA } from '../core/state.js';
import { applyOperation } from '../core/operations.js';

export function crearRegistroDeSalas() {
  /** @type {Map<string, Room>} */
  const salas = new Map();

  function obtenerSala(roomId) {
    let sala = salas.get(roomId);
    if (!sala) {
      sala = { id: roomId, state: emptyRoomState(), clients: new Map() };
      salas.set(roomId, sala);
    }
    return sala;
  }

  function agregarCliente(roomId, cliente) {
    const sala = obtenerSala(roomId);
    // color estable: primer color de la paleta que no esté en uso
    const usados = new Set([...sala.clients.values()].map((c) => c.color));
    cliente.color = PALETA.find((c) => !usados.has(c)) || PALETA[sala.clients.size % PALETA.length];
    sala.clients.set(cliente.id, cliente);
    return sala;
  }

  function quitarCliente(roomId, clientId) {
    const sala = salas.get(roomId);
    if (!sala) return;
    sala.clients.delete(clientId);
    // El estado de la sala se conserva mientras el servidor siga activo,
    // aunque la sala quede vacía (requisito de recuperación).
  }

  // Aplica una operación al estado autoritativo de la sala usando el núcleo.
  // Devuelve el resultado del núcleo ({ ok, state, version, ... } | { ok:false, error }).
  function aplicarOperacion(roomId, op, meta) {
    const sala = obtenerSala(roomId);
    const r = applyOperation(sala.state, op, meta);
    if (r.ok) sala.state = r.state; // reemplazo inmutable del estado vigente
    return r;
  }

  const estadoVigente = (roomId) => snapshot(obtenerSala(roomId).state);

  const clientesDeSala = (roomId) => {
    const sala = salas.get(roomId);
    return sala ? [...sala.clients.values()] : [];
  };

  const presencia = (roomId) =>
    clientesDeSala(roomId).map((c) => ({ userId: c.id, name: c.name, color: c.color }));

  const salaExiste = (roomId) => salas.has(roomId);

  const resumen = () =>
    [...salas.values()].map((s) => ({
      room: s.id,
      usuarios: s.clients.size,
      elementos: Object.keys(s.state.elements).length,
      version: s.state.version,
    }));

  return {
    obtenerSala,
    agregarCliente,
    quitarCliente,
    aplicarOperacion,
    estadoVigente,
    clientesDeSala,
    presencia,
    salaExiste,
    resumen,
  };
}
