# Red neuronal para el cubo Rubik 2×2

Una red neuronal hecha desde cero en Python, sin librerías de IA, con la meta de que aprenda a armar un cubo Rubik de 2×2.

**Estado: en construcción. La red todavía no arma el cubo.** Ya calcula sus salidas a partir de unas entradas, pero falta conectarla al cubo y programar su entrenamiento.

*A neural network built from scratch in Python, with no ML libraries, meant to learn to solve a 2×2 Rubik's cube. The forward pass and a 3D cube simulator work today. Encoding the cube, training and solving are not done yet.*

## Qué funciona hoy

- **La red hacia adelante:** neurona con ReLU, capas y red de varias capas, solo con la biblioteca estándar de Python. Los pesos iniciales usan la inicialización de He y una semilla, para poder repetir resultados.
- **33 pruebas** de la neurona, las capas y la red, varias con cuentas que se pueden seguir en papel.
- **Un simulador 3D del cubo 2×2** en el navegador, con los giros R, U, F y sus inversos, mezclar y deshacer.
- **Un visor de la red** con zoom, que muestra los pesos, los sesgos y la salida de cada neurona. Hoy dibuja una red pequeña de ejemplo (2 entradas, 3 neuronas y 1 salida) con pesos al azar.

El botón "Deshacer todo" del simulador repite los movimientos al revés. No usa la red.

## Cómo está pensado

El cubo tiene 24 pegatinas y 6 colores, así que cada estado se puede escribir como 24 × 6 = 144 entradas de 0 o 1. La salida sería una probabilidad para cada uno de los 6 movimientos.

Una esquina se deja fija para no contar los giros del cubo completo. Así quedan 3 674 160 estados posibles.

## Qué falta

- [x] Simulador del cubo
- [x] Neurona, capas y red hacia adelante
- [ ] Convertir el cubo en 144 entradas
- [ ] Softmax, para que la salida sean probabilidades
- [ ] Descenso de gradiente y retropropagación
- [ ] Primera tarea: adivinar qué movimiento deshace una mezcla de un solo giro
- [ ] Red más profunda para mezclas de 2 a 4 giros
- [ ] Cubo completo

La forma de medirlo será el porcentaje de mezclas que quedan resueltas al aplicar lo que diga la red.

## Cómo correrlo

Necesitas Python 3 y conexión a internet, porque la página carga GSAP desde su CDN.

```bash
cd neurona
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python servir.py
```

Abre http://127.0.0.1:5001/lab/ en el navegador. En Mac también puedes abrir `Abrir-Lab.command` con doble clic.

Las pruebas no necesitan instalar nada:

```bash
cd neurona
python3 -m unittest -v
```

## Archivos

| Archivo | Qué hace |
|---|---|
| `neurona/neurona.py` | Suma ponderada, sesgo y ReLU |
| `neurona/capa.py` | Crear y calcular una capa |
| `neurona/red.py` | Unir capas: las salidas de una son las entradas de la siguiente |
| `neurona/api.py`, `neurona/servir.py` | API en Flask y servidor local |
| `web/lab/cubo.js` | Lógica del cubo: estado, movimientos y mezclas |
| `web/lab/vista.js` | Cubo en 3D |
| `web/lab/visor.js` | Visor de la red |

## Quién hizo qué

Es un proyecto para aprender cómo funciona una red por dentro, y lo hago con ayuda de Claude Code.

- **Yo:** `neurona.py`, `capa.py`, la primera ruta de la API y el inicio de `red.py`.
- **Claude Code:** el resto de `red.py`, las rutas de la red en la API y la página web (simulador y visor).

## Licencias de terceros

- [three.js](https://threejs.org) r160, licencia MIT. Va incluido en `web/vendor/three/` con su licencia.
- [GSAP](https://gsap.com) 3.15, con su [licencia estándar](https://gsap.com/standard-license). No va incluido; la página lo carga desde jsDelivr.
