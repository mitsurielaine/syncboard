// =====================================================================
//  public/js/board.js  ·  PERIFERIA IMPERATIVA (navegador) · LIENZO SVG
// ---------------------------------------------------------------------
//  Dibuja el estado del lienzo en SVG y traduce los gestos del usuario
//  (crear, mover, editar, eliminar, cursor) en llamadas a los callbacks
//  que le pasa main.js. NO contiene reglas de dominio: solo presentación
//  e interacción. El estado que pinta proviene siempre del servidor
//  (fuente autoritativa); localmente solo mantenemos un espejo para
//  renderizar y un "fantasma" optimista mientras se confirma un create.
// =====================================================================

import { PALETA, NOTA_POR_DEFECTO } from '/core/state.js';
import { OP } from '/core/protocol.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export function crearLienzo(svg, callbacks) {
  const capaNotas = svg.querySelector('#capa-notas');
  const capaCursores = svg.querySelector('#capa-cursores');

  const elementos = new Map(); // id -> element (espejo local)
  const nodos = new Map();      // id -> <g>
  const cursores = new Map();   // userId -> { g, timeout }
  let seleccion = null;         // id seleccionado

  // --- Conversión de coordenadas de pantalla a coordenadas lógicas ----
  function aLogico(evt) {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX;
    pt.y = evt.clientY;
    const inv = svg.getScreenCTM().inverse();
    const p = pt.matrixTransform(inv);
    return { x: Math.round(p.x), y: Math.round(p.y) };
  }

  // --- Renderizado de una nota ----------------------------------------
  function dibujarNota(el) {
    let g = nodos.get(el.id);
    if (!g) {
      g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('class', 'nota');
      g.dataset.id = el.id;

      const rect = document.createElementNS(SVGNS, 'rect');
      rect.setAttribute('class', 'nota-fondo');
      rect.setAttribute('rx', '12');

      const fo = document.createElementNS(SVGNS, 'foreignObject');
      fo.setAttribute('class', 'nota-fo');
      const div = document.createElement('div');
      div.setAttribute('class', 'nota-texto');
      div.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
      fo.appendChild(div);

      const autor = document.createElementNS(SVGNS, 'text');
      autor.setAttribute('class', 'nota-autor');

      g.append(rect, fo, autor);
      capaNotas.appendChild(g);
      nodos.set(el.id, g);

      // Interacción: arrastrar para mover, doble clic para editar.
      habilitarArrastre(g, el.id);
      g.addEventListener('dblclick', (e) => { e.stopPropagation(); editarNota(el.id); });
      g.addEventListener('pointerdown', () => seleccionar(el.id));
    }

    g.setAttribute('transform', `translate(${el.x} ${el.y})`);
    g.classList.toggle('pendiente', !!el.pending);

    const rect = g.querySelector('.nota-fondo');
    rect.setAttribute('width', el.w);
    rect.setAttribute('height', el.h);
    rect.setAttribute('fill', el.color);

    const fo = g.querySelector('.nota-fo');
    fo.setAttribute('width', el.w);
    fo.setAttribute('height', el.h - 18);
    const div = fo.querySelector('.nota-texto');
    div.textContent = el.text || '';

    const autor = g.querySelector('.nota-autor');
    autor.setAttribute('x', 10);
    autor.setAttribute('y', el.h - 8);
    autor.textContent = el.authorName ? `— ${el.authorName}` : '';
  }

  function quitarNota(id) {
    nodos.get(id)?.remove();
    nodos.delete(id);
    elementos.delete(id);
    if (seleccion === id) seleccion = null;
  }

  function seleccionar(id) {
    if (seleccion && nodos.get(seleccion)) nodos.get(seleccion).classList.remove('sel');
    seleccion = id;
    nodos.get(id)?.classList.add('sel');
    callbacks.onSeleccion?.(id ? elementos.get(id) : null);
  }

  // --- Arrastre (mover) con pointer events ----------------------------
  function habilitarArrastre(g, id) {
    let arrastrando = false;
    let dx = 0, dy = 0;
    let pendienteFrame = false;
    let ultimo = null;

    g.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const el = elementos.get(id);
      if (!el || el.pending) return;
      const p = aLogico(e);
      dx = p.x - el.x;
      dy = p.y - el.y;
      arrastrando = true;
      g.setPointerCapture(e.pointerId);
      e.stopPropagation();
    });

    g.addEventListener('pointermove', (e) => {
      if (!arrastrando) return;
      const p = aLogico(e);
      const el = elementos.get(id);
      if (!el) return;
      el.x = p.x - dx;
      el.y = p.y - dy;
      g.setAttribute('transform', `translate(${el.x} ${el.y})`);
      ultimo = { x: el.x, y: el.y };
      // Coalesce: un op de movimiento por frame (no se pierde el último).
      if (!pendienteFrame) {
        pendienteFrame = true;
        requestAnimationFrame(() => {
          pendienteFrame = false;
          if (ultimo) callbacks.onMove?.(id, ultimo.x, ultimo.y);
        });
      }
    });

    const soltar = (e) => {
      if (!arrastrando) return;
      arrastrando = false;
      try { g.releasePointerCapture(e.pointerId); } catch {}
      const el = elementos.get(id);
      if (el) callbacks.onMove?.(id, el.x, el.y); // movimiento final garantizado
    };
    g.addEventListener('pointerup', soltar);
    g.addEventListener('pointercancel', soltar);
  }

  // --- Editor de texto en línea (textarea superpuesto) ----------------
  function editarNota(id) {
    const el = elementos.get(id);
    if (!el) return;
    const g = nodos.get(id);
    const caja = g.querySelector('.nota-fondo').getBoundingClientRect();

    const ta = document.createElement('textarea');
    ta.className = 'editor-nota';
    ta.value = el.text || '';
    Object.assign(ta.style, {
      left: `${caja.left}px`, top: `${caja.top}px`,
      width: `${caja.width}px`, height: `${caja.height}px`,
    });
    document.body.appendChild(ta);
    ta.focus();
    ta.select();

    const cerrar = (guardar) => {
      if (guardar && ta.value !== el.text) callbacks.onEdit?.(id, ta.value.slice(0, 500));
      ta.remove();
    };
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); cerrar(true); }
      if (e.key === 'Escape') cerrar(false);
    });
    ta.addEventListener('blur', () => cerrar(true));
  }

  // --- Eventos a nivel del lienzo -------------------------------------
  // Doble clic en zona vacía: crear una nota nueva.
  svg.addEventListener('dblclick', (e) => {
    const p = aLogico(e);
    callbacks.onCreate?.(p.x - NOTA_POR_DEFECTO.w / 2, p.y - NOTA_POR_DEFECTO.h / 2);
  });
  // Clic en zona vacía: deseleccionar.
  svg.addEventListener('pointerdown', (e) => { if (e.target === svg || e.target.id === 'fondo') seleccionar(null); });
  // Movimiento del mouse: reportar cursor (presencia).
  svg.addEventListener('pointermove', (e) => { const p = aLogico(e); callbacks.onCursor?.(p.x, p.y); });
  // Tecla Suprimir/Backspace: eliminar la nota seleccionada.
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && seleccion && document.activeElement?.tagName !== 'TEXTAREA') {
      e.preventDefault();
      callbacks.onDelete?.(seleccion);
    }
  });

  // --- API pública para main.js ---------------------------------------
  return {
    // Estado completo (WELCOME): recuperación del lienzo.
    setEstado(state) {
      for (const id of [...nodos.keys()]) quitarNota(id);
      for (const el of state.elements) { elementos.set(el.id, { ...el }); dibujarNota(el); }
    },

    // Fantasma optimista: nota local pendiente de confirmación.
    agregarPendiente(el) { elementos.set(el.id, { ...el, pending: true }); dibujarNota(elementos.get(el.id)); },
    quitar(id) { quitarNota(id); },

    // Aplica una operación confirmada por el servidor (fuente autoritativa).
    aplicarConfirmada(m) {
      if (m.op.kind === OP.DELETE) { quitarNota(m.op.id); return; }
      const el = m.element;
      if (!el) return;
      elementos.set(el.id, { ...el });
      dibujarNota(elementos.get(el.id));
    },

    recolorarSeleccion(color) {
      if (seleccion) callbacks.onRecolor?.(seleccion, color);
    },
    seleccionActual: () => seleccion,

    // Cursores remotos (presencia).
    cursorRemoto({ userId, name, color, x, y }) {
      let c = cursores.get(userId);
      if (!c) {
        const g = document.createElementNS(SVGNS, 'g');
        g.setAttribute('class', 'cursor');
        const path = document.createElementNS(SVGNS, 'path');
        path.setAttribute('d', 'M0,0 L0,18 L5,13 L9,20 L12,19 L8,12 L15,12 Z');
        const etq = document.createElementNS(SVGNS, 'text');
        etq.setAttribute('x', '16'); etq.setAttribute('y', '14');
        etq.setAttribute('class', 'cursor-etq');
        etq.textContent = name;
        g.append(path, etq);
        capaCursores.appendChild(g);
        c = { g };
        cursores.set(userId, c);
      }
      c.g.querySelector('path').setAttribute('fill', color);
      c.g.querySelector('.cursor-etq').setAttribute('fill', color);
      c.g.setAttribute('transform', `translate(${x} ${y})`);
      clearTimeout(c.timeout);
      c.timeout = setTimeout(() => { c.g.remove(); cursores.delete(userId); }, 5000);
    },

    sincronizarCursores(users) {
      const vivos = new Set(users.map((u) => u.userId));
      for (const [uid, c] of cursores) {
        if (!vivos.has(uid)) { c.g.remove(); cursores.delete(uid); }
      }
    },
  };
}

export { PALETA };
