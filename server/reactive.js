// =====================================================================
//  server/reactive.js  ·  PERIFERIA IMPERATIVA · PIPELINE REACTIVO (RxJS)
// ---------------------------------------------------------------------
//  Todo evento que llega por WebSocket se empuja a UN solo flujo
//  observable (events$). A partir de ese flujo se componen varias
//  tuberías con operadores de RxJS y se conectan DOS consumidores
//  independientes, como pide el reto:
//
//    1) SINCRONIZACIÓN: procesa las operaciones de edición con el núcleo
//       funcional y propaga el resultado a los clientes de la sala.
//    2) MÉTRICAS: pliega (scan) el flujo para llevar contadores en vivo.
//
//  La presencia (cursores) es de alta frecuencia: se agrupa por usuario
//  y se limita con throttleTime para controlar las ráfagas, SIN afectar a
//  las operaciones de edición (que nunca se descartan).
//
//  El reloj (receivedAt) y los envíos por socket son EFECTOS: se inyectan
//  desde fuera (`ahora`, `effects`) para que esta capa quede desacoplada.
// =====================================================================

import { Subject, merge } from 'rxjs';
import { filter, map, groupBy, mergeMap, throttleTime, scan, catchError, share } from 'rxjs/operators';
import { C2S, S2C, msg } from '../core/protocol.js';

const CURSOR_THROTTLE_MS = 50;

export function crearPipeline({ rooms, effects, ahora = () => Date.now() }) {
  // Flujo único de eventos entrantes (lo alimenta la capa WebSocket).
  const events$ = new Subject();

  // Acumulador de métricas expuesto a /metrics.
  let metrics = {
    eventos: 0, ops: 0, aceptadas: 0, rechazadas: 0, cursores: 0,
    porSala: {}, desde: ahora(),
  };

  // --- Tubería de OPERACIONES: process (núcleo) --------------------------
  // filter + map. IMPORTANTE: el map aplica la operación al estado
  // autoritativo (un efecto), por lo que debe ejecutarse UNA sola vez
  // aunque haya varios consumidores. `share()` multicastea el resultado:
  // sin él, cada suscriptor re-ejecutaría el map y la operación se
  // aplicaría varias veces. `procesar` nunca lanza: devuelve el resultado
  // del núcleo (ok o error explícito).
  const procesadas$ = events$.pipe(
    filter((e) => e.kind === C2S.OP),
    map((e) => {
      const meta = { userId: e.client.id, userName: e.client.name, at: e.receivedAt };
      const resultado = rooms.aplicarOperacion(e.room, e.payload.op, meta);
      return { e, resultado };
    }),
    catchError((err, source) => {
      console.error('[reactivo] error en tubería de ops:', err?.message);
      return source; // la tubería sobrevive a un evento problemático
    }),
    share() // multicast: el núcleo se aplica una sola vez por operación
  );

  // --- Consumidor 1a: SINCRONIZACIÓN de operaciones aceptadas -----------
  const subAceptadas = procesadas$
    .pipe(filter(({ resultado }) => resultado.ok))
    .subscribe(({ e, resultado }) => {
      // Difunde la operación aceptada y versionada a TODA la sala
      // (incluido el autor: así su cambio se confirma de forma autoritativa).
      effects.broadcast(e.room, msg(S2C.APPLIED, {
        opId: e.payload.opId,
        version: resultado.version,
        op: e.payload.op,
        element: resultado.element,       // null en delete
        by: { userId: e.client.id, name: e.client.name },
        at: resultado.entry.at,
      }));
    });

  // --- Consumidor 1b: rechazos (error explícito al autor) ---------------
  const subRechazadas = procesadas$
    .pipe(filter(({ resultado }) => !resultado.ok))
    .subscribe(({ e, resultado }) => {
      effects.sendTo(e.client, msg(S2C.REJECTED, {
        opId: e.payload.opId,
        reason: resultado.error,
      }));
    });

  // --- Tubería de PRESENCIA: cursores (ráfagas controladas) -------------
  // groupBy por usuario + throttleTime: cada cursor se limita por su cuenta,
  // sin que un usuario muy activo tape a los demás. Las ops NO pasan por aquí.
  const subCursores = events$
    .pipe(
      filter((e) => e.kind === C2S.CURSOR),
      groupBy((e) => e.client.id),
      mergeMap((porUsuario$) => porUsuario$.pipe(throttleTime(CURSOR_THROTTLE_MS))),
      catchError((err, source) => {
        console.error('[reactivo] error en tubería de cursores:', err?.message);
        return source;
      })
    )
    .subscribe((e) => {
      effects.broadcast(e.room, msg(S2C.CURSOR, {
        userId: e.client.id,
        name: e.client.name,
        color: e.client.color,
        x: e.payload.x,
        y: e.payload.y,
      }), e.client.id); // a todos menos al autor
    });

  // --- Consumidor 2: MÉTRICAS (scan sobre merge de dos fuentes) ---------
  // Mezcla los eventos entrantes y los resultados procesados, y pliega
  // (scan) un acumulador inmutable. Segundo consumidor del mismo events$.
  const entrantes$ = events$.pipe(map((e) => ({ tipo: 'entrada', e })));
  const resultados$ = procesadas$.pipe(map((r) => ({ tipo: 'resultado', ...r })));

  const subMetricas = merge(entrantes$, resultados$)
    .pipe(
      scan((acc, item) => reducirMetricas(acc, item), metrics),
      catchError((err, source) => {
        console.error('[reactivo] error en métricas:', err?.message);
        return source;
      })
    )
    .subscribe((m) => { metrics = m; });

  function reducirMetricas(acc, item) {
    if (item.tipo === 'entrada') {
      const { e } = item;
      const sala = acc.porSala[e.room] || { ops: 0, aceptadas: 0, rechazadas: 0, cursores: 0 };
      const next = {
        ...acc,
        eventos: acc.eventos + 1,
        ops: acc.ops + (e.kind === C2S.OP ? 1 : 0),
        cursores: acc.cursores + (e.kind === C2S.CURSOR ? 1 : 0),
        porSala: {
          ...acc.porSala,
          [e.room]: {
            ...sala,
            ops: sala.ops + (e.kind === C2S.OP ? 1 : 0),
            cursores: sala.cursores + (e.kind === C2S.CURSOR ? 1 : 0),
          },
        },
      };
      return next;
    }
    // item.tipo === 'resultado'
    const { e, resultado } = item;
    const sala = acc.porSala[e.room] || { ops: 0, aceptadas: 0, rechazadas: 0, cursores: 0 };
    return {
      ...acc,
      aceptadas: acc.aceptadas + (resultado.ok ? 1 : 0),
      rechazadas: acc.rechazadas + (resultado.ok ? 0 : 1),
      porSala: {
        ...acc.porSala,
        [e.room]: {
          ...sala,
          aceptadas: sala.aceptadas + (resultado.ok ? 1 : 0),
          rechazadas: sala.rechazadas + (resultado.ok ? 0 : 1),
        },
      },
    };
  }

  // Empuja un evento crudo al flujo (lo usa la capa WebSocket).
  function emitir(evento) {
    events$.next({ ...evento, receivedAt: ahora() });
  }

  // Libera TODAS las suscripciones (al apagar el servidor).
  function cerrar() {
    subAceptadas.unsubscribe();
    subRechazadas.unsubscribe();
    subCursores.unsubscribe();
    subMetricas.unsubscribe();
    events$.complete();
  }

  const obtenerMetricas = () => metrics;

  return { emitir, obtenerMetricas, cerrar };
}
