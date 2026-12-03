// =====================================================================
//  server/index.js  ·  PERIFERIA IMPERATIVA · SERVIDOR (HTTP + WebSocket)
// ---------------------------------------------------------------------
//  Punto de entrada. Reúne los efectos secundarios del lado servidor:
//    · sirve la interfaz y el núcleo funcional por HTTP (mismo origen que
//      el WebSocket, para usar una sola dirección pública con el túnel);
//    · acepta conexiones WebSocket y las traduce a eventos del pipeline;
//    · mantiene vivas las conexiones con latidos (ping/pong) asíncronos;
//    · gestiona entrada, salida, errores y reconexión.
//
//  Toda la lógica de dominio vive en el núcleo funcional; aquí solo hay
//  coordinación y efectos.
// =====================================================================

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

import { parseMessage, C2S, S2C, msg } from '../core/protocol.js';
import { validarCodigoSala, validarNombre } from '../core/validation.js';
import { crearRegistroDeSalas } from './rooms.js';
import { crearPipeline } from './reactive.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(RAIZ, 'public');
const CORE_DIR = path.join(RAIZ, 'core');
const RXJS_UMD = path.join(RAIZ, 'node_modules', 'rxjs', 'dist', 'bundles', 'rxjs.umd.min.js');
const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------
//  Servidor HTTP estático (asíncrono, no bloqueante)
// ---------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
};

function resolverArchivo(urlPath) {
  if (urlPath === '/' || urlPath === '') return path.join(PUBLIC_DIR, 'index.html');
  if (urlPath === '/vendor/rxjs.umd.min.js') return RXJS_UMD;
  if (urlPath.startsWith('/core/')) {
    const p = path.join(CORE_DIR, urlPath.slice('/core/'.length));
    return p.startsWith(CORE_DIR) ? p : null; // anti path-traversal
  }
  const p = path.join(PUBLIC_DIR, urlPath);
  return p.startsWith(PUBLIC_DIR) ? p : null;
}

const rooms = crearRegistroDeSalas();

const servidor = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://local').pathname);

  // Endpoints de observabilidad
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }
  if (urlPath === '/metrics') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ metrics: pipeline.obtenerMetricas(), salas: rooms.resumen() }, null, 2));
  }

  const archivo = resolverArchivo(urlPath);
  if (!archivo) { res.writeHead(403); return res.end('Prohibido'); }

  try {
    const data = await readFile(archivo);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(archivo)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  }
});

// ---------------------------------------------------------------------
//  Efectos de salida (envío por socket) que usa el pipeline
// ---------------------------------------------------------------------
function enviar(socket, mensaje) {
  if (socket && socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(mensaje));
  }
}

const effects = {
  sendTo: (client, mensaje) => enviar(client.socket, mensaje),
  broadcast: (roomId, mensaje, exceptClientId = null) => {
    for (const c of rooms.clientesDeSala(roomId)) {
      if (c.id !== exceptClientId) enviar(c.socket, mensaje);
    }
  },
};

const pipeline = crearPipeline({ rooms, effects });

// ---------------------------------------------------------------------
//  Servidor WebSocket (mismo origen y puerto que el HTTP)
// ---------------------------------------------------------------------
const wss = new WebSocketServer({ server: servidor, path: '/ws' });

function difundirPresencia(roomId) {
  effects.broadcast(roomId, msg(S2C.PRESENCE, { users: rooms.presencia(roomId) }));
}

wss.on('connection', (socket) => {
  // Cliente aún sin identificar hasta que haga JOIN
  const client = { id: null, name: null, color: null, room: null, socket };

  socket.alive = true;
  socket.on('pong', () => { socket.alive = true; }); // respuesta al latido

  socket.on('message', (raw) => {
    const r = parseMessage(raw.toString());
    if (!r.ok) return enviar(socket, msg(S2C.ERROR, { reason: r.error }));
    const m = r.value;

    // --- JOIN: entrar/reingresar a una sala ---------------------------
    if (m.type === C2S.JOIN) {
      const vs = validarCodigoSala(m.room);
      const vn = validarNombre(m.name);
      if (!vs.ok) return enviar(socket, msg(S2C.ERROR, { reason: vs.error }));
      if (!vn.ok) return enviar(socket, msg(S2C.ERROR, { reason: vn.error }));

      // Si el cliente ya estaba en otra sala, lo retiramos de ella.
      if (client.room) { rooms.quitarCliente(client.room, client.id); difundirPresencia(client.room); }

      client.id = client.id || `u_${randomUUID().slice(0, 8)}`;
      client.name = vn.value;
      client.room = vs.value;
      rooms.agregarCliente(client.room, client);

      // RECUPERACIÓN: enviamos el estado vigente completo de la sala.
      enviar(socket, msg(S2C.WELCOME, {
        room: client.room,
        you: { userId: client.id, name: client.name, color: client.color },
        state: rooms.estadoVigente(client.room),
        users: rooms.presencia(client.room),
      }));
      difundirPresencia(client.room);
      pipeline.emitir({ kind: C2S.JOIN, client, room: client.room, payload: {} });
      return;
    }

    // Las demás acciones requieren haber hecho JOIN.
    if (!client.room) return enviar(socket, msg(S2C.ERROR, { reason: 'no_unido' }));

    switch (m.type) {
      case C2S.OP:
        // La operación se procesa en el pipeline reactivo (núcleo + difusión).
        pipeline.emitir({ kind: C2S.OP, client, room: client.room, payload: { opId: m.opId, op: m.op } });
        break;
      case C2S.CURSOR:
        pipeline.emitir({ kind: C2S.CURSOR, client, room: client.room, payload: { x: m.x, y: m.y } });
        break;
      case C2S.PING:
        enviar(socket, msg(S2C.PONG, {}));
        break;
      default:
        enviar(socket, msg(S2C.ERROR, { reason: 'tipo_desconocido' }));
    }
  });

  socket.on('close', () => {
    if (client.room) {
      const room = client.room;
      rooms.quitarCliente(room, client.id);
      pipeline.emitir({ kind: 'leave', client, room, payload: {} });
      difundirPresencia(room);
    }
  });

  socket.on('error', (err) => console.error('[ws] error de socket:', err?.message));
});

// --- Latidos: detectar conexiones muertas sin bloquear el event loop ---
const LATIDO_MS = 30000;
const latido = setInterval(() => {
  for (const socket of wss.clients) {
    if (socket.alive === false) { socket.terminate(); continue; }
    socket.alive = false;
    socket.ping();
  }
}, LATIDO_MS);

// ---------------------------------------------------------------------
//  Arranque y apagado ordenado (libera suscripciones RxJS)
// ---------------------------------------------------------------------
servidor.listen(PORT, () => {
  console.log(`SyncBoard escuchando en http://localhost:${PORT}`);
  console.log(`WebSocket en ws://localhost:${PORT}/ws`);
});

function apagar() {
  console.log('\nApagando SyncBoard...');
  clearInterval(latido);
  pipeline.cerrar();          // unsubscribe de todas las tuberías RxJS
  for (const s of wss.clients) s.close();
  servidor.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}
process.on('SIGINT', apagar);
process.on('SIGTERM', apagar);
