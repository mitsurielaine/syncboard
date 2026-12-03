# Evidencias de la prueba colaborativa remota

Entrega individual — Programación Funcional (Unidad 4) · SyncBoard.

## Datos de la prueba

- **Fecha y hora:** 2 de diciembre de 2026, ~19:50 (UTC−5).
- **Servidor ejecutado en:** laptop (Windows), con `npm start`.
- **URL temporal del túnel (Cloudflare):** `https://actors-boring-laid-retail.trycloudflare.com`
- **Sala utilizada:** `sala2`

> Nota: el código de sala distingue mayúsculas de minúsculas, por lo que todos
> los dispositivos ingresan con el mismo texto exacto.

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

Al ingresar desde un dispositivo a una sala con un código diferente, no aparecen las
notas de `sala2`: los eventos de una sala no llegan a otra.

*Resultado:* las salas están aisladas. *(se muestra también en el video de la prueba
remota)*

## 3. Conflicto (último gana)

Los dos participantes mueven la **misma nota** casi al mismo tiempo. El servidor
ordena y versiona las operaciones, y ambos dispositivos terminan viendo la nota en la
**misma posición final** (la de la última modificación aceptada).

*Resultado:* el conflicto se resuelve con "la última edición aceptada gana" y los
clientes convergen al mismo estado. *(se muestra en el video de la prueba remota)*

## 4. Desconexión y reconexión (recuperación)

En un dispositivo se cierra la pestaña / se apaga el wifi y luego se vuelve a entrar a
`sala2`. Al reconectarse, el cliente recibe el estado vigente completo de la sala y se
vuelven a ver todas las notas.

*Resultado:* la recuperación del estado tras reconexión funciona mientras el servidor
sigue activo. *(se muestra en el video de la prueba remota)*

## Observaciones

- El servidor es la fuente autoritativa: cada operación aceptada se versiona antes de
  informar a los clientes, por eso todos los dispositivos convergen al mismo estado.
- Al terminar las pruebas se cerró el túnel de Cloudflare (no se mantiene un despliegue
  público permanente).
