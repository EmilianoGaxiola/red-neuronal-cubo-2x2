// Vista 3D del cubo (three.js). La lógica vive en cubo.js; aquí solo se dibuja lo que dice el estado.
import * as THREE from '../vendor/three/three.module.min.js';
import * as C from './cubo.js';

const HEX = [0xffffff, 0xffeb94, 0xadebb3, 0x9ed2f6, 0xffc4d9, 0xffc48a];   // U D F B R L: blanco, amarillo, verde, azul cielo, rosa, naranja (pastel, color exacto)
const EJES_V = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const GRADOS = { R: [0, -1], U: [1, -1], F: [2, -1] };                        // eje y sentido horario (−90°)

// Pegatina con esquinas redondeadas (más suave que un cuadrado)
const PEGATINA = (() => {
  const w = 0.8, r = 0.16, h = w / 2, f = new THREE.Shape();
  f.moveTo(-h + r, -h); f.lineTo(h - r, -h); f.quadraticCurveTo(h, -h, h, -h + r);
  f.lineTo(h, h - r); f.quadraticCurveTo(h, h, h - r, h);
  f.lineTo(-h + r, h); f.quadraticCurveTo(-h, h, -h, h - r);
  f.lineTo(-h, -h + r); f.quadraticCurveTo(-h, -h, -h + r, -h);
  return new THREE.ShapeGeometry(f, 8);
})();

export class VistaCubo {
  constructor(contenedor, { alCambiar = () => {} } = {}) {
    this.alCambiar = alCambiar;
    this.estado = C.RESUELTO;
    this.historial = [];              // movimientos hechos desde el cubo resuelto
    this.cola = [];
    this.animando = null;
    this.rapido = false;

    this.render = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.render.setPixelRatio(Math.min(devicePixelRatio, 2));
    contenedor.appendChild(this.render.domElement);
    this.escena = new THREE.Scene();
    this.camara = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    this.camara.position.set(5.2, 4.4, 6.4);
    this.camara.lookAt(0, 0, 0);
    // Sin luces ni filtros: cada pegatina se ve exactamente con su color
    this.render.toneMapping = THREE.NoToneMapping;
    this.render.outputColorSpace = THREE.SRGBColorSpace;

    this.raiz = new THREE.Group();
    this.escena.add(this.raiz);
    this.cubitos = C.ESQUINAS.map((p, c) => this.#crearCubito(p, c));

    this.#arrastre();
    new ResizeObserver(() => this.#ajustar(contenedor)).observe(contenedor);
    this.#ajustar(contenedor);
    this.pintar();
    this.render.setAnimationLoop((t) => this.#cuadro(t));
  }

  #crearCubito(p, c) {
    const grupo = new THREE.Group();
    grupo.position.set(p[0] * 0.5, p[1] * 0.5, p[2] * 0.5);
    const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.97, 0.97), new THREE.MeshBasicMaterial({ color: 0x16181d }));
    grupo.add(cuerpo);
    grupo.userData.pegatinas = [];
    for (let a = 0; a < 3; a++) {
      const m = new THREE.Mesh(PEGATINA, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const n = EJES_V[a].clone().multiplyScalar(p[a]);
      m.position.copy(n).multiplyScalar(0.4866);
      m.lookAt(m.position.clone().add(n));
      grupo.add(m);
      grupo.userData.pegatinas[a] = m;
    }
    this.raiz.add(grupo);
    return grupo;
  }

  pintar() {
    this.cubitos.forEach((g, c) => { for (let a = 0; a < 3; a++) g.userData.pegatinas[a].material.color.setHex(HEX[this.estado[3 * c + a]]); });
  }

  // ---- movimientos ----
  girar(mov) { this.cola.push(mov); }
  girarTodos(movs) { movs.forEach((m) => this.girar(m)); }

  #cuadro(t) {
    if (!this.animando && this.cola.length) this.#empezar(this.cola.shift(), t);
    if (this.animando) {
      const a = this.animando;
      const k = Math.min(1, (t - a.t0) / a.dur), suave = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      a.pivote.quaternion.setFromAxisAngle(EJES_V[a.eje], a.angulo * suave);
      if (k >= 1) this.#terminar();
    }
    this.render.render(this.escena, this.camara);
  }

  #empezar(mov, t) {
    const base = mov.replace("'", ''), [eje, signo] = GRADOS[base], inv = mov.endsWith("'");
    const pivote = new THREE.Group();
    this.raiz.add(pivote);
    const capa = this.cubitos.filter((g, c) => C.ESQUINAS[c][eje] === 1);
    capa.forEach((g) => pivote.attach(g));
    this.animando = { mov, pivote, capa, eje, angulo: signo * (inv ? -1 : 1) * Math.PI / 2, t0: t, dur: this.rapido ? 90 : 320 };
  }

  #terminar() {
    const { mov, pivote, capa } = this.animando;
    capa.forEach((g) => { this.raiz.attach(g); });
    this.raiz.remove(pivote);
    // Cada cubito vuelve a su lugar fijo; los colores nuevos salen del estado
    this.cubitos.forEach((g, c) => { g.position.set(...C.ESQUINAS[c].map((v) => v * 0.5)); g.quaternion.identity(); });
    this.estado = C.aplicar(this.estado, mov);
    this.historial.push(mov);
    this.animando = null;
    this.pintar();
    this.alCambiar(this);
  }

  ocupado() { return !!this.animando || this.cola.length > 0; }

  reiniciar() {
    this.cola.length = 0;
    if (this.animando) { this.raiz.remove(this.animando.pivote); this.animando = null; }
    this.cubitos.forEach((g, c) => { if (g.parent !== this.raiz) this.raiz.add(g); g.position.set(...C.ESQUINAS[c].map((v) => v * 0.5)); g.quaternion.identity(); });
    this.estado = C.RESUELTO; this.historial = [];
    this.pintar(); this.alCambiar(this);
  }

  // ---- arrastrar para rotar la vista ----
  #arrastre() {
    const el = this.render.domElement; let ult = null;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => { ult = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointerup', () => { ult = null; });
    el.addEventListener('pointermove', (e) => {
      if (!ult) return;
      const dx = e.clientX - ult[0], dy = e.clientY - ult[1]; ult = [e.clientX, e.clientY];
      const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx * 0.01);
      const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy * 0.01);
      this.raiz.quaternion.premultiply(qy).premultiply(qx);
    });
  }

  #ajustar(c) {
    const w = c.clientWidth, h = Math.max(100, c.clientHeight);
    this.render.setSize(w, h); this.camara.aspect = w / h; this.camara.updateProjectionMatrix();
  }
}
