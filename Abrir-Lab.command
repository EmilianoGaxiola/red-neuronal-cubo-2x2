#!/bin/bash
# Doble clic en este archivo: enciende el servidor y abre el laboratorio en el navegador.
# Para apagarlo: cierra esta ventana de Terminal (o Ctrl+C).
cd "$(dirname "$0")/neurona" || exit 1
URL="http://127.0.0.1:5001/lab/"

if [ ! -d .venv ]; then
  echo "Primera vez: creando el entorno de Python e instalando Flask..."
  python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt || { echo "No pude preparar el entorno."; read -n 1 -s -r -p "Pulsa una tecla para cerrar"; exit 1; }
fi

if curl -s -o /dev/null "$URL"; then
  echo "El laboratorio ya estaba encendido."
  open "$URL"
  exit 0
fi

(sleep 1.5; open "$URL") &
echo "Laboratorio en $URL"
echo "Cierra esta ventana o pulsa Ctrl+C para apagarlo."
exec .venv/bin/python servir.py
