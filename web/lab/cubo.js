// Cubo de Rubik 2×2 — lógica propia, sin librerías (corre en el navegador y en Node).
//
// Estado = 24 pegatinas (8 esquinas × 3 caras), un número 0–5 por pegatina (el color).
// Se deja fija la esquina (−1,−1,−1): con solo R, U y F (y sus inversos) nunca se mueve,
// así no contamos giros del cubo entero y quedan 3 674 160 estados posibles.
//
// Pegatina s = 3·c + a  →  esquina c, eje a (0=x, 1=y, 2=z); su normal es el signo de la esquina en ese eje.

export const COLORES = { U: 0, D: 1, F: 2, B: 3, R: 4, L: 5 };   // blanco, amarillo, verde, azul, rojo, naranja
export const MOVIMIENTOS = ["R", "U", "F", "R'", "U'", "F'"];

// Esquinas en orden (x,y,z) con −1 antes que +1: c = 4·[x>0] + 2·[y>0] + [z>0]
export const ESQUINAS = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) ESQUINAS.push([x, y, z]);

export const posicion = (s) => ESQUINAS[Math.floor(s / 3)];
export const eje = (s) => s % 3;
export const normal = (s) => { const n = [0, 0, 0]; n[eje(s)] = posicion(s)[eje(s)]; return n; };
const indice = (p, n) => 3 * (4 * (p[0] > 0) + 2 * (p[1] > 0) + (p[2] > 0)) + n.findIndex((v) => v !== 0);

// Color de la cara a la que apunta una normal
const colorDeNormal = (n) => n[1] === 1 ? COLORES.U : n[1] === -1 ? COLORES.D : n[2] === 1 ? COLORES.F
  : n[2] === -1 ? COLORES.B : n[0] === 1 ? COLORES.R : COLORES.L;

export const RESUELTO = Uint8Array.from({ length: 24 }, (_, s) => colorDeNormal(normal(s)));

// Giro de 90° en sentido horario mirando esa cara (convención estándar de R, U, F)
const GIRO = {
  R: { eje: 0, rot: ([x, y, z]) => [x, z, -y] },    // F→U→B→D
  U: { eje: 1, rot: ([x, y, z]) => [-z, y, x] },    // F→L→B→R
  F: { eje: 2, rot: ([x, y, z]) => [y, -x, z] },    // U→R→D→L
};

// Cada movimiento es una permutación: nuevo[PERM[m][s]] = viejo[s]
export const PERM = {};
for (const [m, { eje: k, rot }] of Object.entries(GIRO)) {
  const perm = Array.from({ length: 24 }, (_, s) => s);
  for (let s = 0; s < 24; s++) {
    if (posicion(s)[k] !== 1) continue;                  // solo la capa que gira
    perm[s] = indice(rot(posicion(s)), rot(normal(s)));
  }
  PERM[m] = perm;
  const inv = new Array(24);
  perm.forEach((t, s) => { inv[t] = s; });
  PERM[m + "'"] = inv;
}

export const CAPA = { R: 0, U: 1, F: 2 };               // eje de la capa que gira (el movimiento fija x=+1, y=+1 o z=+1)
export const inverso = (m) => (m.endsWith("'") ? m.slice(0, -1) : m + "'");

export function aplicar(estado, mov) {
  const p = PERM[mov];
  if (!p) throw new Error("Movimiento desconocido: " + mov);
  const nuevo = new Uint8Array(24);
  for (let s = 0; s < 24; s++) nuevo[p[s]] = estado[s];
  return nuevo;
}

export const aplicarTodos = (estado, movs) => movs.reduce(aplicar, estado);
export const resuelto = (estado) => estado.every((c, s) => c === RESUELTO[s]);
export const clave = (estado) => estado.join("");
export const deshacer = (movs) => [...movs].reverse().map(inverso);

// Generador pseudoaleatorio con semilla (para que las pruebas se puedan repetir)
export function azar(semilla = 1) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Mezcla con n movimientos al azar, sin deshacer el anterior ni repetir el mismo giro tres veces seguidas
export function mezclar(n, rng = Math.random, desde = RESUELTO) {
  const movs = [];
  while (movs.length < n) {
    const m = MOVIMIENTOS[Math.floor(rng() * 6)];
    const ult = movs[movs.length - 1];
    if (ult && m === inverso(ult)) continue;
    if (movs.length >= 2 && movs.slice(-2).every((x) => x === m)) continue;
    movs.push(m);
  }
  return { movs, estado: aplicarTodos(desde, movs) };
}

// Busca a lo ancho desde el cubo resuelto y cuenta cuántos estados hay a cada distancia
export function contarPorProfundidad(maxProf) {
  const vistos = new Set([clave(RESUELTO)]);
  let frontera = [RESUELTO];
  const cuenta = [1];
  for (let d = 1; d <= maxProf; d++) {
    const siguiente = [];
    for (const e of frontera) for (const m of MOVIMIENTOS) {
      const n = aplicar(e, m), k = clave(n);
      if (!vistos.has(k)) { vistos.add(k); siguiente.push(n); }
    }
    cuenta.push(siguiente.length);
    frontera = siguiente;
  }
  return cuenta;
}
