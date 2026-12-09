# SyncBoard · Lienzo colaborativo en tiempo real

Reto integrador de **Programación Funcional** (Unidad 4). SyncBoard es un
tablero de notas tipo *lluvia de ideas* en el que varias personas entran a
una misma sala y trabajan sobre el mismo lienzo a la vez: crean, mueven,
editan y eliminan notas y ven en tiempo real lo que hacen los demás, sin
recargar la página.

La aplicación está construida sobre **Node.js**, **WebSocket (`ws`)** y
**RxJS**, con una arquitectura **Functional Core / Imperative Shell (FCIS)**:
toda la lógica del dominio vive en funciones puras y los efectos (red,
interfaz, reloj) quedan en la periferia.

---

## Estudiante

- Marisa Eliana Matias Alcivar

Materia: Programación Funcional (5.º semestre). Docente: Ing. Pachay Espinoza
Anthony Abrahan. Entrega individual.

---

## 1. Descripción del proyecto

- **Salas** con código de acceso y nombre de usuario. Cada sala está aislada:
  los eventos de una no llegan a otra.
- **Edición colaborativa**: crear notas, moverlas, cambiar su texto y color, y
  eliminarlas.
- **Sincronización inmediata**: los cambios de cualquier participante se
  reflejan al instante en todos los demás, sin recargar.
- **Presencia**: lista de usuarios conectados y sus cursores remotos.
- **Historial**: quién realizó cada operación y cuándo.
- **Recuperación**: al entrar o reconectarse, el cliente recibe el estado
  vigente completo de la sala (mientras el servidor siga activo).
- **Conflictos**: el servidor es la fuente autoritativa; ordena y versiona las
  operaciones. Sobre una misma nota, gana la última modificación aceptada.

---

## 2. Arquitectura (Functional Core / Imperative Shell)

```
         Clientes web de los integrantes
      (interfaz SVG, gestos del usuario, RxJS)
                        │  ▲
                        ▼  │   Túnel HTTPS / WSS (Cloudflare)
                        │  ▲
             Servidor Node.js · WebSocket
          (conexiones, salas, latidos, difusión)
                        │  ▲
                        ▼  │
              Pipeline reactivo · RxJS
     (filtrado, transformación y propagación de eventos)
                        │  ▲
                        ▼  │
                 Functional Core (puro)
   (validaciones, reglas del dominio, estado inmutable)
```

- **Núcleo funcional** (`core/`): funciones puras que reciben el estado y una
  operación y devuelven un **estado nuevo** o un **error explícito**. No tocan
  la red, la interfaz ni el almacenamiento. El reloj y la identidad del autor
  se **inyectan** como datos (`meta`), porque son efectos.
- **Periferia imperativa** (`server/`, `public/js/`): servidor HTTP/WebSocket,
  suscripciones RxJS, interfaz, reconexión y latidos. Coordina efectos, pero
  **delega toda la transformación del estado al núcleo**.
- **Estado compartido**: el servidor mantiene el estado autoritativo de cada
  sala. Al aceptar una operación incrementa la **versión** y recién entonces
  informa a los clientes.

### Estructura de carpetas

```
syncboard/
├── core/            NÚCLEO FUNCIONAL (puro, sin efectos; se usa en servidor y navegador)
│   ├── protocol.js      contrato de mensajes y tipos de operación
│   ├── validation.js    validaciones puras (sala, nombre, operación)
│   ├── state.js         forma del estado y selectores
│   ├── operations.js    applyOperation: estado + operación → estado nuevo | error
│   └── reduce.js        composición y pliegue (replay para recuperación)
├── server/          PERIFERIA IMPERATIVA (servidor)
│   ├── index.js         HTTP estático + WebSocket + latidos (mismo origen)
│   ├── rooms.js         registro y estado autoritativo de las salas
│   └── reactive.js      pipeline RxJS: sincronización + métricas + cursores
├── public/          PERIFERIA IMPERATIVA (navegador)
│   ├── index.html
│   ├── css/styles.css
│   └── js/
│       ├── net.js       WebSocket + reconexión + streams RxJS + confirmación con timeout
│       ├── board.js     render SVG e interacción (crear, mover, editar, eliminar)
│       └── main.js      orquesta red + lienzo + paneles
├── test/            PRUEBAS AUTOMATIZADAS del núcleo (node --test)
└── docs/            plantilla de evidencias de la prueba remota
```

---

## 3. Instalación y ejecución

Requisitos: **Node.js 18 o superior**.

```bash
# 1) Instalar dependencias
npm install

# 2) Levantar el servidor (sirve la interfaz y el WebSocket en el mismo puerto)
npm start
#   → http://localhost:3000     (interfaz)
#   → ws://localhost:3000/ws     (WebSocket)

# 3) Ejecutar las pruebas automatizadas del núcleo
npm test
```

Abrir `http://localhost:3000`, escribir un **código de sala** y un **nombre**, y
entrar. Para probar la colaboración, varias personas deben entrar a la misma
sala desde **dispositivos distintos** (ver sección 7).

---

## 4. Protocolo de eventos

Mensajes en JSON sobre WebSocket. `opId` es un identificador que genera el
cliente para poder confirmar cada operación.

### Cliente → Servidor

| type     | Campos                         | Descripción                                 |
|----------|--------------------------------|---------------------------------------------|
| `join`   | `room`, `name`                 | Entrar/reingresar a una sala                |
| `op`     | `opId`, `op`                   | Operación de edición sobre el lienzo        |
| `cursor` | `x`, `y`                       | Posición del cursor (presencia)             |
| `ping`   | —                              | Latido de aplicación                        |

Operaciones de dominio (`op`):

| kind      | Campos                              |
|-----------|-------------------------------------|
| `create`  | `element: { id, x, y, [w,h,text,color] }` |
| `move`    | `id, x, y`                          |
| `edit`    | `id, text`                          |
| `recolor` | `id, color` (hex `#rrggbb`)         |
| `delete`  | `id`                                |

### Servidor → Cliente

| type       | Campos                                              | Descripción                               |
|------------|-----------------------------------------------------|-------------------------------------------|
| `welcome`  | `room`, `you`, `state`, `users`                     | Estado vigente completo (recuperación)    |
| `applied`  | `opId`, `version`, `op`, `element`, `by`, `at`      | Operación aceptada y versionada           |
| `rejected` | `opId`, `reason`                                    | Operación rechazada (error explícito)     |
| `presence` | `users: [{ userId, name, color }]`                  | Usuarios conectados                       |
| `cursor`   | `userId`, `name`, `color`, `x`, `y`                 | Cursor remoto                             |
| `error`    | `reason`                                            | Error de protocolo o de sala              |

Observabilidad: `GET /metrics` devuelve los contadores en vivo y el resumen de
salas; `GET /health` responde `{ "ok": true }`.

---

## 5. Política de conflictos

El servidor es la **única fuente de verdad** de cada sala. Como Node procesa los
mensajes en un solo hilo (event loop) y el pipeline los entrega en su **orden de
llegada**, las operaciones quedan **totalmente ordenadas**. Cada operación
aceptada incrementa la versión de la sala y marca la `rev` del elemento.

Sobre un mismo elemento aplicamos **"la última modificación aceptada gana"**
(*last-write-wins*): si dos usuarios mueven la misma nota casi a la vez, el
servidor aplica ambos movimientos en orden y el estado final es el del último.
Todos los clientes convergen porque **renderizan el estado que difunde el
servidor**, no su copia local. Es una política simple y suficiente para este
reto; no se usa CRDT ni transformación operacional (no se exigen).

---

## 6. Evidencias de programación funcional, asíncrona y reactiva

**Asincronía (WebSocket)**
- El servidor atiende a muchos clientes con el *event loop*, sin bloquear.
- Se gestionan conexión, desconexión, errores y **reconexión** (el cliente
  reintenta con retroceso exponencial y al reconectar recibe el estado vigente).
- **Espera asíncrona real con límite de tiempo**: al crear una nota, el cliente
  espera el `applied` correspondiente con `timeout()` (confirmación de la
  operación). Si no llega a tiempo, retira la nota y avisa. Ver
  `confirmarOperacion` en `public/js/net.js`.
- Operaciones **asíncronas**: envío/recepción por la red y la espera de
  confirmación. Transformaciones **síncronas del dominio**: `applyOperation` y
  las validaciones del núcleo (cálculo puro, inmediato).

**Programación reactiva (RxJS)**
- Un único flujo observable de eventos (`events$`) alimenta **dos consumidores**:
  **sincronización** (procesa las operaciones y las difunde) y **métricas**
  (pliega el flujo con `scan`). Ver `server/reactive.js`.
- Composición de operadores: `filter`, `map`, `scan`, `merge`, `groupBy`,
  `mergeMap`, `throttleTime`, `catchError`, `share`.
- **Control de ráfagas de presencia**: los cursores se agrupan por usuario y se
  limitan con `throttleTime`, sin afectar nunca a las operaciones de edición
  (que no se descartan).
- **Gestión de errores y liberación de suscripciones**: `catchError` mantiene
  vivas las tuberías y, al apagar el servidor, se hace `unsubscribe` de todas.
- En el cliente también se usa RxJS: streams por tipo de mensaje, `throttleTime`
  para enviar el cursor y `scan` para el contador de operaciones.

**Programación funcional**
- Funciones puras, de orden superior y composición (`compose`, `pipe`, `replay`
  con `reduce`).
- Transformación **inmutable** del estado del lienzo (se devuelven objetos
  nuevos; el estado anterior no se modifica).
- Las reglas de negocio están **separadas** de los listeners y efectos.
- Pruebas automatizadas de las operaciones principales del núcleo (`test/`).

> Nota: usar WebSocket o SVG no demuestra por sí solo reactividad. La reactividad
> está en el pipeline de RxJS (`server/reactive.js` y `public/js/net.js`), donde
> se compone y transforma el flujo de eventos.

---

## 7. Prueba colaborativa remota (túnel)

Un integrante ejecuta el servidor local y comparte el acceso con un túnel. La
interfaz y el WebSocket se sirven desde el **mismo origen**, así que basta una
sola dirección pública.

```bash
# Terminal 1: servidor
npm start

# Terminal 2: túnel (Cloudflare Quick Tunnel)
cloudflared tunnel --url http://localhost:3000
```

Cloudflare entrega una URL temporal `https://....trycloudflare.com`. Al ser
HTTPS, el cliente usa automáticamente **WSS** (ver `net.js`). Para evidenciar la
colaboración se abre esa URL **desde dispositivos diferentes** (por ejemplo, la
laptop y el celular, o pidiendo a un compañero que entre un momento) y se ingresa
a la misma sala con nombres distintos. No basta con varias pestañas en la misma
computadora.

Para compartir la sala directamente se puede añadir `?sala=grupo05` a la URL.

Pasos de la prueba (registrar resultados en `docs/evidencias-pruebas.md`):
1. Compartir el enlace y entrar todos a la misma sala.
2. Editar simultáneamente; verificar el aislamiento entrando a otra sala.
3. Provocar un conflicto (dos personas mueven la misma nota) y observar la
   convergencia.
4. Desconectar y reconectar a un participante y comprobar la recuperación del
   estado.

**Seguridad**: usar solo datos ficticios; el servidor valida los mensajes y los
códigos de sala; no se exponen credenciales ni recursos privados; **cerrar el
túnel al terminar** las pruebas. No se mantiene un despliegue público permanente.

---

## 8. Resultados de pruebas

Pruebas automatizadas del núcleo (`npm test`):

```
# tests 15
# pass 15
# fail 0
```

Cubren: inmutabilidad del estado, versionado, creación/movimiento/edición/
recolor/eliminación, errores explícitos (duplicado, inexistente, operación
desconocida, coordenadas inválidas), política de conflictos (último gana),
aislamiento entre estados, historial, validaciones y el pliegue `replay`
(recuperación).

Las evidencias de la prueba colaborativa remota se documentan en
`docs/evidencias-pruebas.md`.

---

## 9. Declaración del uso de IA

Durante el desarrollo se utilizaron herramientas de IA como apoyo de ingeniería:
para aprender las tecnologías nuevas (WebSocket y RxJS), consultar ejemplos,
generar y depurar código y escribir parte de las pruebas. Revisé, adapté y
comprendo el código resultante: puedo explicar las decisiones de arquitectura
(FCIS), el flujo de eventos reactivo y la política de conflictos. La verificación
se hizo ejecutando las pruebas automatizadas (`npm test`) y realizando la prueba
colaborativa remota descrita arriba.

---

## 10. Video demostrativo

> **https://upse-my.sharepoint.com/:v:/g/personal/marisa_matiasalcivar4348_upse_edu_ec/IQD0u9usCXKjR52B91qI2-j2AcvdGdpWP3nZcshic_ir6sM?nav=eyJyZWZlcnJhbEluZm8iOnsicmVmZXJyYWxBcHAiOiJTdHJlYW1XZWJBcHAiLCJyZWZlcnJhbFZpZXciOiJTaGFyZURpYWxvZy1MaW5rIiwicmVmZXJyYWxBcHBQbGF0Zm9ybSI6IldlYiIsInJlZmVycmFsTW9kZSI6InZpZXcifX0%3D&e=5VjAK0**
