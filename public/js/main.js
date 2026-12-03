// =====================================================================
//  public/js/main.js  ·  PERIFERIA IMPERATIVA (navegador) · ORQUESTACIÓN
// ---------------------------------------------------------------------
//  Une la red (net.js) con el lienzo (board.js) y los paneles de la
//  interfaz. Aquí se arma el flujo: unirse a la sala, enviar operaciones,
//  reaccionar a lo que confirma el servidor y mantener presencia,
//  historial, métricas y estado de conexión.
// =====================================================================

import { crearRed } from '/js/net.js';
import { crearLienzo, PALETA } from '/js/board.js';
import { OP } from '/core/protocol.js';

const $ = (sel) => document.querySelector(sel);
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(16).slice(2));

// Verbos para el historial
const VERBO = { create: 'creó', move: 'movió', edit: 'editó', recolor: 'recoloreó', delete: 'eliminó' };
const hora = (ms) => new Date(ms).toLocaleTimeString('es-EC', { hour12: false });

// --- Estado de interfaz --------------------------------------------------
let yo = null;                          // { userId, name, color }
let colorActual = PALETA[0];
const pendientes = new Map();           // opId -> elementId (creates optimistas)

// --- Paneles -------------------------------------------------------------
function pintarPresencia(users) {
  const ul = $('#lista-conectados');
  ul.innerHTML = '';
  for (const u of users) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="punto" style="background:${u.color}"></span>${u.name}` +
      (yo && u.userId === yo.userId ? ' <em>(tú)</em>' : '');
    ul.appendChild(li);
  }
  $('#conteo-conectados').textContent = users.length;
}

const historial = [];
function agregarHistorial(entry) {
  historial.unshift(entry);
  if (historial.length > 30) historial.pop();
  const ul = $('#lista-historial');
  ul.innerHTML = historial
    .map((h) => `<li><strong>${h.name}</strong> ${VERBO[h.kind] || h.kind} una nota <span class="hora">${hora(h.at)}</span></li>`)
    .join('');
}

function toast(texto) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = texto;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

function estadoConexion(estado) {
  const dot = $('#estado-dot');
  const txt = $('#estado-texto');
  dot.className = 'dot ' + estado;
  txt.textContent = { conectado: 'Conectado', reconectando: 'Reconectando…', offline: 'Sin conexión' }[estado] || estado;
}

// --- Arranque ------------------------------------------------------------
const red = crearRed({ onEstado: estadoConexion });

const lienzo = crearLienzo($('#lienzo'), {
  onCreate(x, y) {
    const id = uuid();
    const opId = uuid();
    const element = { id, x, y, w: 160, h: 110, text: '', color: colorActual };
    lienzo.agregarPendiente(element);           // fantasma optimista
    pendientes.set(opId, id);
    red.enviarOperacion(opId, { kind: OP.CREATE, element });
    // Espera asíncrona con límite de tiempo: confirmación de la operación.
    red.confirmarOperacion(opId)
      .then(() => pendientes.delete(opId))
      .catch(() => { // timeout: el servidor no confirmó a tiempo
        if (pendientes.has(opId)) { lienzo.quitar(id); pendientes.delete(opId); toast('Nota no confirmada (sin respuesta del servidor)'); }
      });
  },
  onMove(id, x, y) { red.enviarOperacion(uuid(), { kind: OP.MOVE, id, x, y }); },
  onEdit(id, text) { red.enviarOperacion(uuid(), { kind: OP.EDIT, id, text }); },
  onRecolor(id, color) { red.enviarOperacion(uuid(), { kind: OP.RECOLOR, id, color }); },
  onDelete(id) { lienzo.quitar(id); red.enviarOperacion(uuid(), { kind: OP.DELETE, id }); },
  onCursor(x, y) { red.moverCursor(x, y); },
  onSeleccion(el) { $('#btn-eliminar').disabled = !el; },
});

// --- Suscripciones a los streams del servidor ---------------------------
red.streams.welcome$.subscribe((m) => {
  yo = m.you;
  colorActual = yo.color;
  $('#overlay').classList.add('oculto');
  $('#sala-actual').textContent = m.room;
  $('#tu-nombre').textContent = `${yo.name}`;
  $('#tu-nombre').style.color = yo.color;
  lienzo.setEstado(m.state);                 // RECUPERACIÓN del estado vigente
  pintarPresencia(m.users);
  (m.state.history || []).slice(-15).forEach((h) => agregarHistorial({ name: h.by.name, kind: h.kind, at: h.at }));
});

red.streams.applied$.subscribe((m) => {
  lienzo.aplicarConfirmada(m);               // el servidor es la fuente autoritativa
  agregarHistorial({ name: m.by.name, kind: m.op.kind, at: m.at });
  pendientes.delete(m.opId);
});

red.streams.rejected$.subscribe((m) => {
  const id = pendientes.get(m.opId);
  if (id) { lienzo.quitar(id); pendientes.delete(m.opId); }
  toast(`Operación rechazada: ${m.reason}`);
});

red.streams.presence$.subscribe((m) => { pintarPresencia(m.users); lienzo.sincronizarCursores(m.users); });
red.streams.cursor$.subscribe((m) => lienzo.cursorRemoto(m));
red.streams.error$.subscribe((m) => toast(`Error: ${m.reason}`));
red.opsConfirmadas$.subscribe((n) => { $('#metrica-ops').textContent = n; });

// --- Paleta de colores ---------------------------------------------------
const cont = $('#paleta');
PALETA.forEach((c, i) => {
  const b = document.createElement('button');
  b.className = 'swatch' + (i === 0 ? ' activo' : '');
  b.style.background = c;
  b.title = 'Color de nota';
  b.addEventListener('click', () => {
    colorActual = c;
    document.querySelectorAll('.swatch').forEach((s) => s.classList.remove('activo'));
    b.classList.add('activo');
    // Si hay una nota seleccionada, recolorearla también.
    if (lienzo.seleccionActual()) lienzo.recolorarSeleccion(c);
  });
  cont.appendChild(b);
});

$('#btn-eliminar').addEventListener('click', () => {
  const id = lienzo.seleccionActual();
  if (id) { lienzo.quitar(id); red.enviarOperacion(uuid(), { kind: OP.DELETE, id }); }
});

// --- Formulario de ingreso ----------------------------------------------
$('#form-join').addEventListener('submit', (e) => {
  e.preventDefault();
  const room = $('#inp-sala').value.trim();
  const name = $('#inp-nombre').value.trim();
  if (!room || !name) return;
  estadoConexion('reconectando');
  red.join(room, name);
});

$('#btn-salir').addEventListener('click', () => location.reload());

// Sugerir una sala si viene en la URL (?sala=XYZ) para compartir enlace.
const salaURL = new URLSearchParams(location.search).get('sala');
if (salaURL) $('#inp-sala').value = salaURL;
