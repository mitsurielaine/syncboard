// =====================================================================
//  public/js/net.js  ·  PERIFERIA IMPERATIVA (navegador) · RED + RxJS
// ---------------------------------------------------------------------
//  Capa de red del cliente. Abre el WebSocket, se reconecta solo y
//  convierte los mensajes entrantes en un flujo observable (incoming$)
//  del que se derivan los streams que usa la interfaz.
//
//  Reactividad del lado cliente:
//    · incoming$  : todos los mensajes del servidor como Observable.
//    · streams derivados por tipo (welcome$, applied$, rejected$, ...).
//    · cursorOut$ : los movimientos del mouse se limitan con throttleTime
//                   antes de enviarse (control de ráfagas de presencia).
//    · confirmarOperacion(opId): ESPERA ASÍNCRONA REAL CON LÍMITE DE TIEMPO
//                   usando timeout() sobre applied$ (confirmación de una
//                   operación). Devuelve una promesa.
//
//  RxJS se carga como global `rxjs` (bundle UMD servido desde el mismo
//  origen en /vendor/rxjs.umd.min.js).
// =====================================================================

import { C2S, S2C } from '/core/protocol.js';

const { Subject, firstValueFrom, filter, map, throttleTime, timeout, take, scan } = rxjs;

export function crearRed({ onEstado } = {}) {
  const incoming$ = new Subject();   // mensajes crudos del servidor
  const cursorOut$ = new Subject();  // posiciones de cursor a enviar (sin limitar)

  let socket = null;
  let sesion = null;                 // { room, name } para reingresar al reconectar
  let intentos = 0;
  let cerradoPorUsuario = false;

  // --- Conexión + reconexión con retroceso exponencial ----------------
  function conectar() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    socket = new WebSocket(`${proto}://${location.host}/ws`);

    socket.addEventListener('open', () => {
      intentos = 0;
      onEstado?.('conectado');
      // Si ya teníamos sesión, reingresamos: el servidor responde WELCOME
      // con el estado vigente (RECUPERACIÓN tras reconexión).
      if (sesion) enviar({ type: C2S.JOIN, room: sesion.room, name: sesion.name });
    });

    socket.addEventListener('message', (ev) => {
      try { incoming$.next(JSON.parse(ev.data)); } catch { /* ignora basura */ }
    });

    socket.addEventListener('close', () => {
      if (cerradoPorUsuario) return;
      onEstado?.('reconectando');
      const espera = Math.min(1000 * 2 ** intentos, 10000); // 1s,2s,4s... máx 10s
      intentos += 1;
      setTimeout(conectar, espera);
    });

    socket.addEventListener('error', () => socket.close());
  }

  function enviar(mensaje) {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(mensaje));
      return true;
    }
    return false;
  }

  // --- API de alto nivel para la interfaz -----------------------------
  function join(room, name) {
    sesion = { room, name };
    if (!enviar({ type: C2S.JOIN, room, name })) conectar();
  }

  function enviarOperacion(opId, op) {
    enviar({ type: C2S.OP, opId, op });
  }

  function salir() {
    cerradoPorUsuario = true;
    sesion = null;
    socket?.close();
  }

  // Los cursores se emiten sin parar; throttleTime limita la frecuencia
  // de ENVÍO (una emisión cada 50 ms como máximo) para no saturar la red.
  cursorOut$.pipe(throttleTime(50)).subscribe(({ x, y }) => {
    enviar({ type: C2S.CURSOR, x, y });
  });
  const moverCursor = (x, y) => cursorOut$.next({ x, y });

  // --- Streams derivados por tipo de mensaje --------------------------
  const porTipo = (t) => incoming$.pipe(filter((m) => m.type === t));
  const streams = {
    welcome$: porTipo(S2C.WELCOME),
    applied$: porTipo(S2C.APPLIED),
    rejected$: porTipo(S2C.REJECTED),
    presence$: porTipo(S2C.PRESENCE),
    cursor$: porTipo(S2C.CURSOR),
    error$: porTipo(S2C.ERROR),
  };

  // Consumidor de MÉTRICAS en el cliente: pliega (scan) applied$ para
  // llevar el conteo de operaciones confirmadas que se muestra en pantalla.
  const opsConfirmadas$ = streams.applied$.pipe(
    map(() => 1),
    scan((acc, n) => acc + n, 0)
  );

  // ESPERA ASÍNCRONA CON LÍMITE DE TIEMPO: resuelve cuando llega el APPLIED
  // de esta opId; si no llega en `ms`, rechaza por timeout. Es la
  // "confirmación de una operación" pedida por el reto.
  function confirmarOperacion(opId, ms = 5000) {
    return firstValueFrom(
      streams.applied$.pipe(
        filter((m) => m.opId === opId),
        take(1),
        timeout(ms)
      )
    );
  }

  return {
    conectar, join, salir,
    enviarOperacion, moverCursor, confirmarOperacion,
    streams, opsConfirmadas$,
  };
}
