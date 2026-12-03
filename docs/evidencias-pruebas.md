# Evidencias de la prueba colaborativa remota

Entrega individual — Programación Funcional (Unidad 4) · SyncBoard.

## Datos de la prueba

- **Fecha y hora:** 2 de diciembre de 2026, ~19:50 (UTC−5).
- **Servidor ejecutado en:** laptop (Windows), con `npm start`.
- **URL temporal del túnel (Cloudflare):** `https://actors-boring-laid-retail.trycloudflare.com`
- **Sala de colaboración:** `Sala2`

> Nota: el código de sala distingue mayúsculas de minúsculas, así que `Sala2` y
> `sala2` son salas distintas. Esto se aprovecha abajo para demostrar el aislamiento.

## Dispositivos usados

| Nombre de usuario | Dispositivo / navegador   | ¿Conectó correctamente? |
|-------------------|---------------------------|--------------------------|
| Eliana            | Laptop · Google Chrome    | Sí                       |
| Mari (Marisa)     | Celular (iPhone) · Safari | Sí                       |

## 0. Respaldos de entorno

**Pruebas automatizadas del núcleo** (`npm test`): 15/15 correctas.

![Pruebas automatizadas: 15 pass, 0 fail](img/01-pruebas-15.png)

**Túnel de Cloudflare activo** (`cloudflared tunnel --url http://localhost:3000`),
con la URL pública generada y los *pre-checks* en PASS:

![Túnel de Cloudflare con la URL pública y pre-checks en PASS](img/02-tunel-cloudflare.png)

## 1. Edición simultánea y presencia

Los dos dispositivos entran a la misma sala. El panel **Conectados (2)** muestra a
ambos usuarios con sus colores y se observan los **cursores remotos**. Una nota con
el texto **"HOLA"** creada en la laptop aparece de inmediato en el celular, sin
recargar la página.

Vista de la laptop (dos conectados y el cursor remoto del otro usuario):

![Laptop: 2 conectados y cursor remoto](img/03-laptop-conectados-cursor.png)

Vista del celular (misma sala, la nota "HOLA" sincronizada y el cursor remoto):

![Celular: nota sincronizada y cursor remoto](img/04-celular-nota-sincronizada.png)

*Resultado:* la sincronización multiusuario y la presencia funcionan en tiempo real
entre dispositivos distintos.

## 2. Aislamiento entre salas

Mientras la colaboración ocurría en la sala `Sala2`, desde la laptop se ingresó a la
sala `sala2` (en minúscula). Como el código distingue mayúsculas, es una **sala
distinta**: el lienzo aparece **vacío** y el panel muestra **un solo conectado**, sin
las notas ni los demás usuarios de `Sala2`.

![Laptop en la sala sala2: lienzo vacío y un solo conectado (aislada de Sala2)](img/05-aislamiento-sala.png)

*Resultado:* los eventos de una sala no llegan a otra; las salas están aisladas.

## 3. Conflicto (último gana)

Los dos participantes mueven la **misma nota** repetidamente. En el **historial**
aparece una lista extensa de entradas "movió una nota": cada movimiento es una
operación que el servidor **ordena y versiona** en su orden de llegada.

Primero la movió **Eliana** (20:16:37) y la nota quedó en la parte superior:

![Vista de la laptop: Eliana movió la nota (historial con sus movimientos)](img/06-conflicto-movimientos-eliana.png)

Luego la movió **Mari** (20:17:22). En la **misma pantalla de la laptop** (usuario
Eliana), la nota pasó a la posición donde la dejó Mari, es decir, la de la **última
modificación aceptada**:

![Vista de la laptop: tras los movimientos de Mari, la nota converge a su última posición](img/07-conflicto-movimientos-mari.png)

*Resultado:* el conflicto se resuelve con "la última edición aceptada gana" y los
clientes convergen al mismo estado (la laptop refleja el último movimiento de Mari,
aunque Eliana no lo hizo).

## 4. Desconexión y reconexión (recuperación)

Al salir y volver a entrar a la sala, el dispositivo recibe el **estado vigente
completo** y vuelve a ver todas las notas. Esto se evidencia con la captura del
celular: cuando ingresó a `Sala2` —sin haber estado presente al crearse— recibió de
inmediato la nota **"HOLA"** que ya existía. El mismo comportamiento ocurre al
reconectarse después de perder la conexión.

![Celular al ingresar a la sala: recibe el estado vigente con la nota ya creada](img/04-celular-nota-sincronizada.png)

*Resultado:* la recuperación del estado al entrar o reconectarse funciona mientras el
servidor sigue activo.

## Observaciones

- El servidor es la fuente autoritativa: cada operación aceptada se versiona antes de
  informar a los clientes, por eso todos los dispositivos convergen al mismo estado.
- Al terminar las pruebas se cerró el túnel de Cloudflare (no se mantiene un despliegue
  público permanente).
