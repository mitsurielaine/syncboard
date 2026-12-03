# Cómo ejecutar y entregar SyncBoard

Guía paso a paso. Está pensada para seguirse de principio a fin sin conocer el
proyecto de antemano.

---

## 1. Requisito previo: instalar Node.js

SyncBoard necesita **Node.js 18 o superior**.

1. Entra a https://nodejs.org y descarga la versión **LTS**.
2. Instálala (en Windows, deja marcada la opción de agregar Node al PATH).
3. Comprueba que quedó instalado abriendo una terminal y escribiendo:

   ```bash
   node -v
   npm -v
   ```

   Deben aparecer números de versión (por ejemplo `v20.x` y `10.x`).

> En Windows puedes usar la terminal **PowerShell** o la de **VS Code**.

---

## 2. Ejecutar el proyecto en tu computadora

1. Descomprime `SyncBoard.zip`. Quedará una carpeta `SyncBoard`.
2. Abre una terminal **dentro** de esa carpeta (en VS Code: clic derecho en la
   carpeta → "Abrir en terminal integrada"; o `cd ruta\a\SyncBoard`).
3. Instala las dependencias (solo la primera vez):

   ```bash
   npm install
   ```

4. Levanta el servidor:

   ```bash
   npm start
   ```

   Verás en la terminal:

   ```
   SyncBoard escuchando en http://localhost:3000
   WebSocket en ws://localhost:3000/ws
   ```

5. Abre el navegador en **http://localhost:3000**, escribe un código de sala
   (ej. `grupo05`) y tu nombre, y entra.

Para probar que de verdad es colaborativo en tu propia computadora, abre una
segunda pestaña en la misma dirección y entra a la **misma sala** con otro
nombre: lo que hagas en una pestaña aparece en la otra al instante. (Para la
evidencia oficial debe hacerse desde **dos dispositivos distintos**; ver paso 4.)

**Para detener el servidor**: en la terminal presiona `Ctrl + C`.

### Cómo se usa el lienzo
- **Doble clic en el lienzo**: crea una nota.
- **Doble clic en una nota**: edita su texto (Enter para guardar, Esc para cancelar).
- **Arrastrar una nota**: la mueve.
- **Seleccionar una nota + tecla Supr** (o botón "Eliminar seleccionada"): la borra.
- **Paleta de colores**: elige el color de las notas nuevas o recolorea la seleccionada.

---

## 3. Ejecutar las pruebas automatizadas

En la carpeta del proyecto:

```bash
npm test
```

Debe terminar con `# pass 15` y `# fail 0`.

---

## 4. Prueba colaborativa remota (con el túnel)

Esto es lo que pide el reto para demostrar la colaboración entre **dispositivos
diferentes** usando una sola dirección pública.

1. Deja el servidor corriendo (`npm start`).
2. Instala **cloudflared** (Cloudflare Tunnel): https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
3. En **otra** terminal, ejecuta:

   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```

4. Cloudflare te dará una URL temporal como `https://algo-aleatorio.trycloudflare.com`.
5. Abre esa URL desde **dos dispositivos distintos** (por ejemplo tu laptop y tu
   celular, o pídele a un compañero que entre un momento) y entren a la **misma
   sala** con nombres diferentes.
6. Haz y anota estas pruebas en `docs/evidencias-pruebas.md` (con capturas):
   - editar al mismo tiempo desde los dos dispositivos;
   - entrar a **otra** sala y ver que está aislada;
   - mover la misma nota desde ambos lados (conflicto → gana el último);
   - cerrar y volver a abrir en un dispositivo (recupera el estado de la sala).
7. **Cierra el túnel** (`Ctrl + C`) al terminar. No se necesita dejarlo público.

---

## 5. Grabar el video (3 a 5 minutos)

Graba la pantalla mostrando la colaboración remota entre los dos dispositivos,
la reconexión y una explicación breve de las decisiones técnicas (arquitectura
FCIS, el flujo reactivo con RxJS y la política de conflictos). Sube el video
(Drive o YouTube no listado) y **pega el enlace accesible en el README**,
sección 10.

---

## 6. Qué subir a GitHub

La entrega es **solo la URL del repositorio** en Moodle (no PDF ni ZIP).

Sube **toda la carpeta del proyecto EXCEPTO `node_modules`** (el `.gitignore` ya
lo excluye). Es decir, se suben: `core/`, `server/`, `public/`, `test/`,
`docs/`, `README.md`, `COMO_EJECUTAR.md`, `package.json`, `package-lock.json` y
`.gitignore`.

Pasos con Git (desde la carpeta del proyecto, con el servidor detenido):

```bash
git init
git add .
git commit -m "SyncBoard: lienzo colaborativo (Node + WebSocket + RxJS, FCIS)"
git branch -M main

# Crea primero un repositorio vacío en GitHub (cuenta de Marisa) llamado, por
# ejemplo, syncboard. Luego enlaza y sube:
git remote add origin https://github.com/mitsurielaine/syncboard.git
git push -u origin main
```

> Consejo: en lugar de un solo commit, ve guardando el avance en **varios
> commits** (por ejemplo: núcleo funcional, servidor, cliente, pruebas, README).
> Así el historial muestra el proceso de trabajo.

Asegúrate de que el repositorio quede **accesible para el docente** (público, o
agregándolo como colaborador).

---

## 7. Checklist antes de entregar

- [ ] `npm install` y `npm start` funcionan siguiendo esta guía.
- [ ] `npm test` pasa (15/15).
- [ ] Hecha la prueba remota entre dos dispositivos y documentada en `docs/evidencias-pruebas.md` (con capturas).
- [ ] Enlace del video pegado en el README (sección 10) y verificado que abre.
- [ ] El repositorio NO contiene `node_modules` ni credenciales/secretos.
- [ ] La URL del repositorio está puesta en Moodle y es accesible para el docente.
