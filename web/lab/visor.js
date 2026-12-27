// Visor de la red en canvas 2D. El front NO calcula nada: dibuja lo que responde el backend.
//   GET  ../api/red/nueva  -> { red }     (la red: capas de neuronas {pesos, b})
//   POST ../api/red        -> { capas }   (por neurona: [z, salida])
//
// Cámara: { x, y, k } = punto del mundo al centro de la pantalla y escala (zoom).
// Controles: rueda / pellizco = zoom · arrastrar = mover (con inercia) · clic en neurona = enfocar
//            clic en vacío o Esc = volver a ver toda la red.

const g = window.gsap;
const REDUCIR = matchMedia('(prefers-reduced-motion: reduce)').matches;

const TAMANOS = [2, 3, 1];
const SEMILLA = 0;
const ENTRADAS = [3, 2];

// Distancias en "mundo" (no en píxeles): la cámara decide cuánto se ven.
const ESPACIO_X = 260;   // entre columnas
const ESPACIO_Y = 90;    // entre neuronas de una columna
const RADIO = 28;
const K_MIN = 0.25, K_MAX = 8;
const K_FOCO = 2.4;      // zoom al enfocar una neurona
const DETALLE_FORMULA = 100;  // radio desde el que aparece la cuenta completa de z
const DETALLE = 55;           // radio (px en pantalla) desde el que cada neurona muestra toda su anatomía
const MAX_CONEXIONES = 400;   // por encima de esto solo se dibujan las de la neurona enfocada

const fmt = (n) => String(+n.toFixed(2));
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

export class VisorRed {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camara = { x: 0, y: 0, k: 1 };
    this.red = null;                      // capas de {pesos, b}
    this.capas = null;                    // resultado: capas[i][j] = [z, salida]
    this.nodos = [];                      // { col, fila, x, y } en coordenadas del mundo
    this.foco = null;                     // neurona enfocada
    this.hover = null;
    this.pendiente = false;
    this.ajusteAuto = true;               // mientras nadie mueva la cámara, se ajusta sola al tamaño
    this.tween = null;
    this.vel = { x: 0, y: 0 };
    this.corre = false;                   // inercia en marcha
    this.punteros = new Map();
    this.rev = new Map();                 // llave -> { v: 0..1, meta, tw }  (aparición animada de cada detalle)
    this.vistos = new Set();

    this.observador = new ResizeObserver(() => this.#ajustar());
    this.observador.observe(canvas.parentElement);
    this.#ajustar();
    this.#eventos();
  }

  destruir() {
    if (this.tween) this.tween.kill();
    for (const e of this.rev.values()) if (e.tw) e.tw.kill();
    this.corre = false;
    this.observador.disconnect();
    removeEventListener('keydown', this.alTeclado);
  }

  async cargar() {
    const r = await fetch(`../api/red/nueva?tamanos=${TAMANOS.join(',')}&semilla=${SEMILLA}`).then((x) => x.json());
    this.red = r.red;
    await this.calcular(ENTRADAS);
  }

  async calcular(entradas) {
    this.entradas = entradas;
    const d = await fetch('../api/red', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entradas, red: this.red }),
    }).then((x) => x.json());
    this.capas = d.capas;
    this.#colocar();
    // los nodos se recrean: el foco debe apuntar al nodo nuevo de la misma posición
    this.foco = this.foco ? this.nodo(this.foco.col, this.foco.fila) : null;
    this.hover = null;
    if (this.ajusteAuto) Object.assign(this.camara, this.#vistaCompleta());
    this.pedirDibujo();
  }

  // Posición de cada neurona en el mundo. La columna 0 son las entradas (no son capa).
  #colocar() {
    const columnas = [this.entradas.length, ...this.capas.map((c) => c.length)];
    this.nodos = [];
    columnas.forEach((n, col) => {
      for (let fila = 0; fila < n; fila++) {
        this.nodos.push({
          col, fila,
          x: (col - (columnas.length - 1) / 2) * ESPACIO_X,
          y: (fila - (n - 1) / 2) * ESPACIO_Y,
        });
      }
    });
  }

  nodo(col, fila) { return this.nodos.find((n) => n.col === col && n.fila === fila); }

  // Valor que muestra cada neurona: la entrada (col 0) o la salida de la capa.
  valor(col, fila) { return col === 0 ? this.entradas[fila] : this.capas[col - 1][fila][1]; }

  // ---- coordenadas ----
  // px, py = píxeles dentro del canvas. Es la inversa de lo que hace #dibujar con la cámara.
  aMundo(px, py) {
    const c = this.camara;
    return { x: (px - this.ancho / 2) / c.k + c.x, y: (py - this.alto / 2) / c.k + c.y };
  }

  #local(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  #vistaCompleta() {
    if (!this.capas) return { x: 0, y: 0, k: 1 };
    const cols = this.capas.length + 1;
    const filas = Math.max(this.entradas.length, ...this.capas.map((c) => c.length));
    const w = (cols - 1) * ESPACIO_X + RADIO * 2 + 140;
    const h = (filas - 1) * ESPACIO_Y + RADIO * 2 + 140;
    return { x: 0, y: 0, k: limitar(Math.min(this.ancho / w, this.alto / h), K_MIN, K_MAX) };
  }

  // ---- cámara ----
  #detener() {
    this.corre = false;
    this.vel = { x: 0, y: 0 };
    if (this.tween) { this.tween.kill(); this.tween = null; }
    this.ajusteAuto = false;
  }

  // zoom manteniendo fijo el punto del mundo que está bajo el cursor
  #zoomEn(px, py, factor) {
    const c = this.camara;
    const m = this.aMundo(px, py);
    c.k = limitar(c.k * factor, K_MIN, K_MAX);
    c.x = m.x - (px - this.ancho / 2) / c.k;
    c.y = m.y - (py - this.alto / 2) / c.k;
    this.pedirDibujo();
  }

  // movimiento suave de la cámara con GSAP (expo.out: llega rápido y se asienta despacio)
  #animar(destino) {
    this.#detener();
    if (REDUCIR || !g) { Object.assign(this.camara, destino); this.pedirDibujo(); return; }
    this.tween = g.to(this.camara, { ...destino, duration: 1.1, ease: 'expo.out', onUpdate: () => this.pedirDibujo() });
  }

  enfocar(nodo) {
    this.foco = nodo;
    if (nodo) this.#animar({ x: nodo.x, y: nodo.y, k: Math.max(this.camara.k, K_FOCO) });
    else { this.#animar(this.#vistaCompleta()); this.ajusteAuto = true; }
    this.pedirDibujo();
  }

  #inercia() {
    if (this.corre || REDUCIR) return;
    this.corre = true;
    const paso = () => {
      if (!this.corre) return;
      const c = this.camara, v = this.vel;
      c.x -= v.x; c.y -= v.y;
      v.x *= 0.92; v.y *= 0.92;
      this.pedirDibujo();
      if (Math.hypot(v.x, v.y) * c.k > 0.15) requestAnimationFrame(paso); else this.corre = false;
    };
    requestAnimationFrame(paso);
  }

  // ---- eventos ----
  #eventos() {
    const cv = this.canvas;
    cv.style.touchAction = 'none';

    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.#detener();
      const p = this.#local(e);
      this.#zoomEn(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });

    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      this.#detener();
      const p = this.#local(e);
      this.punteros.set(e.pointerId, p);
      if (this.punteros.size === 1) { this.inicio = p; this.arrastro = false; this.ultimoMov = performance.now(); }
      else { this.arrastro = true; this.distPinch = this.#distanciaPunteros(); }
    });

    cv.addEventListener('pointermove', (e) => {
      const p = this.#local(e);
      const ant = this.punteros.get(e.pointerId);
      if (!ant) { this.#pasarPor(p); return; }
      this.punteros.set(e.pointerId, p);

      if (this.punteros.size === 2) {                       // pellizco: dos dedos = zoom
        const d = this.#distanciaPunteros();
        const [a, b] = [...this.punteros.values()];
        if (this.distPinch > 0) this.#zoomEn((a.x + b.x) / 2, (a.y + b.y) / 2, d / this.distPinch);
        this.distPinch = d;
        return;
      }
      if (!this.arrastro && Math.hypot(p.x - this.inicio.x, p.y - this.inicio.y) > 4) this.arrastro = true;
      if (!this.arrastro) return;
      const c = this.camara;
      const dx = (p.x - ant.x) / c.k, dy = (p.y - ant.y) / c.k;
      c.x -= dx; c.y -= dy;
      this.vel = { x: this.vel.x * 0.5 + dx * 0.5, y: this.vel.y * 0.5 + dy * 0.5 };
      this.ultimoMov = performance.now();
      this.pedirDibujo();
    });

    const soltar = (e) => {
      if (!this.punteros.has(e.pointerId)) return;
      const p = this.#local(e);
      this.punteros.delete(e.pointerId);
      if (this.punteros.size > 0) return;
      if (!this.arrastro) this.enfocar(this.#nodoEn(p));                 // fue un clic, no un arrastre
      else if (performance.now() - this.ultimoMov < 80) this.#inercia(); // soltó en movimiento
    };
    cv.addEventListener('pointerup', soltar);
    cv.addEventListener('pointercancel', (e) => this.punteros.delete(e.pointerId));
    cv.addEventListener('pointerleave', () => this.#pasarPor(null));

    this.alTeclado = (e) => { if (e.key === 'Escape') this.enfocar(null); };
    addEventListener('keydown', this.alTeclado);
  }

  #distanciaPunteros() {
    const [a, b] = [...this.punteros.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // neurona bajo un punto de pantalla (la más cercana dentro de su radio), o null
  #nodoEn(p) {
    if (!p) return null;
    const m = this.aMundo(p.x, p.y);
    let mejor = null, dMin = RADIO + 6 / this.camara.k;
    for (const n of this.nodos) {
      const d = Math.hypot(n.x - m.x, n.y - m.y);
      if (d <= dMin) { dMin = d; mejor = n; }
    }
    return mejor;
  }

  #pasarPor(p) {
    const n = this.#nodoEn(p);
    this.canvas.style.cursor = n ? 'pointer' : (this.punteros.size ? 'grabbing' : 'grab');
    if (n !== this.hover) { this.hover = n; this.pedirDibujo(); }
  }

  // ---- dibujo bajo demanda: solo cuando algo cambia, no 60 veces por segundo ----
  pedirDibujo() {
    if (this.pendiente) return;
    this.pendiente = true;
    requestAnimationFrame(() => { this.pendiente = false; this.#dibujar(); });
  }

  #ajustar() {
    const caja = this.canvas.parentElement;
    const dpr = Math.min(devicePixelRatio, 2);
    this.ancho = caja.clientWidth;
    this.alto = caja.clientHeight;
    this.canvas.width = this.ancho * dpr;          // tamaño interno (nítido en retina)
    this.canvas.height = this.alto * dpr;
    this.canvas.style.width = this.ancho + 'px';   // tamaño en pantalla
    this.canvas.style.height = this.alto + 'px';
    this.dpr = dpr;
    if (this.ajusteAuto && this.capas) Object.assign(this.camara, this.#vistaCompleta());
    this.pedirDibujo();
  }

  #colores() {
    const css = getComputedStyle(document.documentElement);
    const v = (n) => css.getPropertyValue(n).trim();
    return { bg: v('--bg'), fg: v('--fg'), mut: v('--mut'), line: v('--line'), acc: v('--acc'), ok: v('--ok'), neg: '#c0564b' };
  }

  #dibujar() {
    if (!this.capas) return;
    const { ctx, camara: c, dpr, foco } = this;
    const col = this.#colores();
    const k = c.k;

    // mundo -> pantalla: primero la escala del dpr, luego el centro y el zoom de la cámara
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.ancho, this.alto);
    ctx.translate(this.ancho / 2, this.alto / 2);
    ctx.scale(k, k);
    ctx.translate(-c.x, -c.y);

    // conexiones: grosor = |peso|, verde si es positivo, rojo si es negativo
    const total = this.red.reduce((s, capa) => s + capa.reduce((t, n) => t + n.pesos.length, 0), 0);
    const todas = total <= MAX_CONEXIONES;
    const etiquetas = [];
    for (let i = 0; i < this.red.length; i++) {
      this.red[i].forEach((neurona, j) => {
        const destino = this.nodo(i + 1, j);
        neurona.pesos.forEach((w, kk) => {
          const origen = this.nodo(i, kk);
          const toca = foco && (foco === destino || foco === origen);
          if (!todas && !toca) return;
          ctx.beginPath();
          ctx.moveTo(origen.x, origen.y);
          ctx.lineTo(destino.x, destino.y);
          ctx.strokeStyle = w >= 0 ? col.ok : col.neg;
          ctx.globalAlpha = foco ? (toca ? 0.9 : 0.12) : 0.65;
          ctx.lineWidth = 1 + Math.min(4, Math.abs(w) * 2);
          ctx.stroke();
          if (!foco || toca) etiquetas.push({ w, toca, t: 0.8, a: origen, b: destino });
        });
      });
    }
    ctx.globalAlpha = 1;

    // neuronas (solo los círculos; el texto va en otra pasada, en píxeles de pantalla)
    for (const n of this.nodos) {
      const y = this.valor(n.col, n.fila);
      const esFoco = n === foco;
      ctx.beginPath();
      ctx.arc(n.x, n.y, RADIO, 0, Math.PI * 2);
      ctx.fillStyle = col.bg;
      ctx.fill();
      ctx.lineWidth = esFoco ? 4 : n === this.hover ? 3.4 : 2.2;
      ctx.strokeStyle = esFoco ? col.ok : (y === 0 && n.col > 0 ? col.mut : col.acc);   // ReLU apagada = gris
      if (esFoco) { ctx.shadowColor = col.ok; ctx.shadowBlur = 18 * dpr; }               // brillo suave
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    this.#textos(col, etiquetas);
  }

  // ---- aparición animada con GSAP ----
  // Cada detalle tiene una llave y un valor v (0 = oculto, 1 = visible). Cuando el LOD decide mostrarlo u
  // ocultarlo, GSAP mueve v con ease y el dibujo lo usa como opacidad, subida y escala. Las partes de una
  // misma neurona entran escalonadas (retraso).
  #anim(llave, visible, retraso = 0) {
    this.vistos.add(llave);
    let e = this.rev.get(llave);
    if (!e) { e = { v: 0, meta: 0, tw: null }; this.rev.set(llave, e); }
    const meta = visible ? 1 : 0;
    if (e.meta !== meta) {
      e.meta = meta;
      if (e.tw) e.tw.kill();
      if (REDUCIR || !g) e.v = meta;
      else e.tw = g.to(e, {
        v: meta, duration: visible ? 0.7 : 0.25, delay: visible ? retraso : 0,
        ease: visible ? 'expo.out' : 'power2.in', onUpdate: () => this.pedirDibujo(),
      });
    }
    return e.v;
  }

  // dibuja f() con la entrada animada: aparece, sube 10 px y crece de 0.9 a 1 (todo en coordenadas de pantalla)
  #entra(v, x, y, f) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = v;
    ctx.translate(x, y + (1 - v) * 10);
    const e = 0.9 + 0.1 * v;
    ctx.scale(e, e);
    ctx.translate(-x, -y);
    f();
    ctx.restore();
  }

  #medir(s, tam) {
    this.ctx.font = `${tam}px -apple-system, system-ui, sans-serif`;
    return { w: this.ctx.measureText(s).width + tam * 1.1, h: tam * 1.9 };
  }

  // cápsula (pastilla) con texto; devuelve su rectángulo para reservarlo
  #capsula(s, x, y, tam, colTexto, col) {
    const { ctx } = this;
    const { w, h } = this.#medir(s, tam);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); else ctx.rect(x - w / 2, y - h / 2, w, h);
    ctx.fillStyle = col.bg; ctx.fill();
    ctx.save(); ctx.globalAlpha *= 0.45; ctx.lineWidth = 1; ctx.strokeStyle = col.mut; ctx.stroke(); ctx.restore();
    ctx.fillStyle = colTexto;
    ctx.fillText(s, x, y);
  }

  // Anatomía de una neurona cuando se ve grande (todo proporcional a su radio r, en píxeles de pantalla).
  // Dentro del círculo: z, la ReLU con su punto y la salida y. Fuera: el sesgo (arriba, con su línea) y,
  // con muchísimo zoom, la cuenta de z (abajo). Los números salen del backend; aquí solo se dibujan.
  #anatomia(n, p, r, col, fuente, reservar) {
    const { ctx } = this;
    const id = `n${n.col}.${n.fila}`;
    const parte = (nombre, retraso, f, x = p.x, y = p.y) => {
      const v = this.#anim(`${id}:${nombre}`, true, retraso);
      if (v >= 0.01) this.#entra(v, x, y, () => f(v));
    };
    const texto = (nombre, s, dy, tam, color, retraso = 0) =>
      parte(nombre, retraso, () => { fuente(tam); ctx.fillStyle = color; ctx.fillText(s, p.x, p.y + dy * r); }, p.x, p.y + dy * r);

    if (n.col === 0) {                                          // entrada: su nombre y su valor
      const sub = '₀₁₂₃₄₅₆₇₈₉'[n.fila + 1] ?? String(n.fila + 1);
      texto('nombre', `x${sub}`, -0.32, limitar(r * 0.22, 10, 22), col.mut);
      texto('valor', fmt(this.valor(0, n.fila)), 0.12, limitar(r * 0.42, 14, 40), col.fg, 0.08);
      return;
    }
    const [z, y] = this.capas[n.col - 1][n.fila];
    const neurona = this.red[n.col - 1][n.fila];
    const b = neurona.b;
    const sz = limitar(r * 0.2, 9, 18);

    texto('z', `z = ${fmt(z)}`, -0.5, sz, col.fg);

    // mini gráfica de ReLU: y = máx(0, z). El punto marca dónde cae z y viaja hasta ahí al aparecer.
    const base = p.y + 0.2 * r, ancho = 0.4 * r, x0 = p.x - ancho;
    parte('relu', 0.08, (v) => {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(1.5, r * 0.025);
      ctx.save(); ctx.globalAlpha *= 0.55; ctx.strokeStyle = col.mut;
      ctx.beginPath(); ctx.moveTo(x0, base); ctx.lineTo(p.x, base); ctx.lineTo(p.x + ancho, base - ancho); ctx.stroke();
      ctx.restore();
      const t = (z / Math.max(5, Math.abs(z))) * v;               // el punto viaja de 0 hacia su z
      const dx = p.x + t * ancho, dy = base - Math.max(0, t) * ancho;
      ctx.strokeStyle = col.ok; ctx.lineWidth *= 1.8;
      ctx.beginPath(); ctx.moveTo(x0, base); if (t > 0) ctx.lineTo(p.x, base); ctx.lineTo(dx, dy); ctx.stroke();
      ctx.fillStyle = col.ok; ctx.beginPath(); ctx.arc(dx, dy, Math.max(3, r * 0.045), 0, Math.PI * 2); ctx.fill();
    }, p.x, base);
    if (r >= 60) texto('relu-nombre', 'ReLU', 0.5, Math.max(9, sz * 0.7), col.mut, 0.14);

    // salida y: cápsula FUERA del círculo, a la derecha, con su línea (la salida única de la neurona)
    const tamY = limitar(sz * 1.05, 10, 18), colY = y === 0 ? col.mut : col.ok;
    const sy = `y = ${fmt(y)}`, my = this.#medir(sy, tamY), xy = p.x + r + 26 + my.w / 2;
    reservar({ x0: p.x + r, x1: xy + my.w / 2 + 3, y0: p.y - my.h / 2 - 3, y1: p.y + my.h / 2 + 3 });
    parte('y', 0.18, (v) => {
      ctx.lineWidth = 1.5; ctx.strokeStyle = colY; ctx.lineCap = 'round';
      const x1 = xy - my.w / 2;
      ctx.beginPath(); ctx.moveTo(p.x + r, p.y); ctx.lineTo(p.x + r + (x1 - p.x - r) * v, p.y); ctx.stroke();
      ctx.fillStyle = colY; ctx.beginPath(); ctx.arc(p.x + r, p.y, 2.6, 0, Math.PI * 2); ctx.fill();
      this.#capsula(sy, xy, p.y, tamY, y === 0 ? col.mut : col.fg, col);
    }, xy, p.y);

    // sesgo: cápsula FUERA del círculo, arriba, con una línea que entra a la neurona
    const tamB = limitar(sz * 0.9, 9, 16), yb = p.y - r - 30;
    const sb = `sesgo  b = ${fmt(b)}`;
    const mb = this.#medir(sb, tamB);
    reservar({ x0: p.x - mb.w / 2 - 3, x1: p.x + mb.w / 2 + 3, y0: yb - mb.h / 2 - 3, y1: p.y - r });
    parte('b', 0.12, (v) => {
      ctx.lineWidth = 1.5; ctx.strokeStyle = col.mut; ctx.lineCap = 'round';
      const y0 = yb + mb.h / 2;
      ctx.beginPath(); ctx.moveTo(p.x, y0); ctx.lineTo(p.x, y0 + (p.y - r - y0) * v); ctx.stroke();
      ctx.fillStyle = col.mut; ctx.beginPath(); ctx.arc(p.x, p.y - r, 2.6, 0, Math.PI * 2); ctx.fill();
      this.#capsula(sb, p.x, yb, tamB, col.mut, col);
    }, p.x, yb);

    // con muchísimo zoom: la cuenta de z con los números reales (entrada × peso + ... + b)
    if (r >= DETALLE_FORMULA) {
      const neg = (v) => (v < 0 ? `(${fmt(v)})` : fmt(v));
      const terminos = neurona.pesos.map((w, i) => `${fmt(this.valor(n.col - 1, i))} × ${neg(w)}`);
      const tamF = limitar(sz * 0.9, 9, 16), yf = p.y + r + 30;
      const arma = (m) => 'z = ' + terminos.slice(0, m).join(' + ') + (m < terminos.length ? ` + … (${terminos.length - m} más)` : '') + ` + ${neg(b)}`;
      let m = terminos.length;
      while (m > 1 && this.#medir(arma(m), tamF).w > this.ancho * 0.9) m--;
      const sf = arma(m), mf = this.#medir(sf, tamF);
      reservar({ x0: p.x - mf.w / 2 - 3, x1: p.x + mf.w / 2 + 3, y0: p.y + r, y1: yf + mf.h / 2 + 3 });
      parte('formula', 0.25, () => this.#capsula(sf, p.x, yf, tamF, col.fg, col), p.x, yf);
    }
  }

  // Texto en píxeles de pantalla (tamaño constante y nítido, no crece con el zoom).
  // LOD: cada cosa aparece solo cuando hay espacio. Se coloca por prioridad y toda etiqueta que se
  // encimaría con otra o con una neurona se omite; al acercarte hay más espacio y van apareciendo (GSAP).
  #textos(col, conexiones) {
    const { ctx, camara: c, dpr, foco } = this;
    const k = c.k, r = RADIO * k;                       // r = radio de una neurona en pantalla
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.vistos = new Set();
    const aPantalla = (x, y) => ({ x: (x - c.x) * k + this.ancho / 2, y: (y - c.y) * k + this.alto / 2 });
    const fuente = (tam) => { ctx.font = `${tam}px -apple-system, system-ui, sans-serif`; };
    const circulos = this.nodos.map((n) => ({ ...aPantalla(n.x, n.y), r: r + 3 }));
    const ocupados = [];

    const choca = (q) =>
      ocupados.some((o) => q.x0 < o.x1 && q.x1 > o.x0 && q.y0 < o.y1 && q.y1 > o.y0) ||
      circulos.some((ci) => {
        const px = Math.max(q.x0, Math.min(ci.x, q.x1)), py = Math.max(q.y0, Math.min(ci.y, q.y1));
        return (px - ci.x) ** 2 + (py - ci.y) ** 2 < ci.r ** 2;
      });
    // etiqueta suelta con control de choques: si no cabe se esconde (animada), si cabe aparece (animada)
    const etiqueta = (llave, s, x, y, tam, color, alpha = 1, retraso = 0) => {
      if (x < -60 || y < -30 || x > this.ancho + 60 || y > this.alto + 30) return;     // fuera de pantalla
      fuente(tam);
      const w = ctx.measureText(s).width;
      const q = { x0: x - w / 2 - 4, x1: x + w / 2 + 4, y0: y - tam / 2 - 3, y1: y + tam / 2 + 3 };
      const cabe = !choca(q) && alpha > 0.05;
      const v = this.#anim(llave, cabe, retraso);
      if (cabe) ocupados.push(q);
      if (v < 0.01) return;
      this.#entra(v * alpha, x, y, () => {
        fuente(tam);
        ctx.lineWidth = 4; ctx.strokeStyle = col.bg; ctx.strokeText(s, x, y);
        ctx.fillStyle = color; ctx.fillText(s, x, y);
      });
    };

    // 1) dentro de cada neurona visible: con poco zoom solo su valor; con mucho, toda su anatomía.
    //    Las que están fuera de pantalla se saltan.
    if (r >= 13) {
      for (const n of this.nodos) {
        const p = aPantalla(n.x, n.y);
        if (p.x < -r || p.y < -r - 60 || p.x > this.ancho + r || p.y > this.alto + r + 60) continue;
        if (r >= DETALLE) { this.#anatomia(n, p, r, col, fuente, (q) => ocupados.push(q)); continue; }
        const s = fmt(this.valor(n.col, n.fila));
        let tam = Math.min(16, r * 0.75);
        fuente(tam);
        const ancho = ctx.measureText(s).width;
        if (ancho > r * 1.7) tam *= (r * 1.7) / ancho;
        if (tam < 9) continue;
        const v = this.#anim(`n${n.col}.${n.fila}:v`, true, (n.col * 0.06));
        if (v >= 0.01) this.#entra(v, p.x, p.y, () => { fuente(tam); ctx.fillStyle = col.fg; ctx.fillText(s, p.x, p.y); });
      }
    }

    // 2) neurona enfocada con poco zoom: z y sesgo debajo (con mucho zoom ya salen en su anatomía)
    if (foco && foco.col > 0 && r < DETALLE) {
      const p = aPantalla(foco.x, foco.y);
      const [z] = this.capas[foco.col - 1][foco.fila];
      etiqueta('foco:z', `z = ${fmt(z)}`, p.x, p.y + r + 18, 13, col.fg);
      etiqueta('foco:b', `b = ${fmt(this.red[foco.col - 1][foco.fila].b)}`, p.x, p.y + r + 40, 12, col.mut, 1, 0.06);
    }

    // 3) pesos sobre las conexiones: primero las de la neurona enfocada, luego las de mayor |peso|.
    //    Solo si a la línea le sobra largo (entre neuronas); con largo de sobra se lee "entrada × peso".
    const orden = [...conexiones].sort((p, q) => (q.toca - p.toca) || (Math.abs(q.w) - Math.abs(p.w)));
    for (const e of orden) {
      const A = aPantalla(e.a.x, e.a.y), B = aPantalla(e.b.x, e.b.y);
      const libre = Math.hypot(B.x - A.x, B.y - A.y) - 2 * r;     // tramo visible entre los dos círculos
      const alpha = Math.max(0, Math.min(1, (libre - 40) / 50));
      const txt = libre >= 130 ? `${fmt(this.valor(e.a.col, e.a.fila))} × ${fmt(e.w)}` : fmt(e.w);
      etiqueta(`c${e.a.col}.${e.a.fila}>${e.b.fila}`, txt, A.x + (B.x - A.x) * e.t, A.y + (B.y - A.y) * e.t,
        12, e.w >= 0 ? col.ok : col.neg, alpha, 0.1);
    }

    // lo que este cuadro no se dibujó vuelve a "oculto": así, al volver a aparecer, entra animado otra vez
    for (const [llave, e] of this.rev) if (e.meta === 1 && !this.vistos.has(llave)) this.#anim(llave, false);
    if (this.rev.size > 800) for (const [llave, e] of this.rev) if (e.v === 0 && e.meta === 0) this.rev.delete(llave);
  }
}
