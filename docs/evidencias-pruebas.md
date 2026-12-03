# Evidencias de la prueba colaborativa remota

Entrega individual — Programación Funcional (Unidad 4) · SyncBoard.

## Datos de la prueba

- **Fecha y hora:** 2 de diciembre de 2026, ~19:50 (UTC−5).
- **Servidor ejecutado en:** laptop (Windows), con `npm start`.
- **URL temporal del túnel (Cloudflare):** `https://actors-boring-laid-retail.trycloudflare.com`
- **Sala utilizada:** `sala2`

> Nota: el código de sala distingue mayúsculas de minúsculas, por lo que todos
> los dispositivos ingresaron con el mismo texto exacto `sala2`.

## Dispositivos usados

| Nombre de usuario | Dispositivo / navegador | ¿Conectó correctamente? |
|-------------------|--------------------------|--------------------------|
| Eliana            | Laptop · Google Chrome   | Sí                       |
| Marisa (Mari)     | Celular (iPhone) · Safari | Sí                      |

## 0. Respaldos de entorno

- **Pruebas automatizadas:** `npm test` → `# tests 15`, `# pass 15`, `# fail 0`.
  *(captura del terminal)*
- **Túnel activo:** `cloudflared tunnel --url http://localhost:3000` con todos los
  *pre-checks* en PASS y la URL pública generada. *(captura del terminal)*

## 1. Edición simultánea y presencia

Ambos dispositivos entraron a la sala `sala2`. El panel **Conectados (2)** mostró
a los dos usuarios con sus colores, y se observaron los **cursores remotos** de
cada participante. Una nota con el texto **"HOLA"** creada en la laptop apareció
de inmediato en el celular, sin recargar la página.

*Resultado:* la sincronización multiusuario y la presencia funcionan en tiempo
real entre dispositivos distintos. *(capturas: laptop con 2 conectados + cursor,
celular mostrando la nota "HOLA" y el cursor remoto)*

## 2. Aislamiento entre salas

Desde un dispositivo se ingresó a una sala con un código diferente (por ejemplo
`otra`). En esa sala no aparecieron las notas de `sala2`, confirmando que los
eventos de una sala no llegan a otra.

*Resultado:* las salas están aisladas. *(adjuntar captura de la sala distinta
vacía)*

## 3. Conflicto (último gana)

Los dos participantes movieron la **misma nota** casi al mismo tiempo. El
servidor ordenó y versionó las operaciones, y ambos dispositivos terminaron
viendo la nota en la **misma posición final** (la de la última modificación
aceptada).

*Resultado:* el conflicto se resuelve con "la última edición aceptada gana" y los
clientes convergen al mismo estado. *(adjuntar captura final: la nota en igual
posición en laptop y celular)*

## 4. Desconexión y reconexión (recuperación)

En un dispositivo se cerró la pestaña / se apagó el wifi y luego se volvió a
entrar a `sala2`. Al reconectarse, el cliente recibió el estado vigente completo
de la sala y se volvieron a ver todas las notas.

*Resultado:* la recuperación del estado tras reconexión funciona mientras el
servidor sigue activo. *(adjuntar captura del lienzo recuperado al reingresar)*

## Observaciones

- El servidor es la fuente autoritativa: cada operación aceptada se versiona
  antes de informar a los clientes, por eso todos convergen al mismo estado.
- Al terminar las pruebas se cerró el túnel de Cloudflare (no se mantiene un
  despliegue público permanente).
