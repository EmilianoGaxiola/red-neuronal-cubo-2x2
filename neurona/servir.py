"""Sirve el laboratorio en local: http://127.0.0.1:5001/lab/
Una sola orden:  python servir.py
Sirve la carpeta ../web (la página) y la ruta /api/neurona (el código de neurona.py).
"""
from pathlib import Path

from flask import Flask, redirect, send_from_directory

from api import calcular, calcular_la_red, nueva_red

WEB = Path(__file__).resolve().parent.parent / "web"

app = Flask(__name__, static_folder=None)
app.add_url_rule("/api/neurona", view_func=calcular)
app.add_url_rule("/api/red", view_func=calcular_la_red, methods=["POST"])
app.add_url_rule("/api/red/nueva", view_func=nueva_red)


@app.get("/")
def inicio():
    return redirect("/lab/")


@app.get("/lab/")
def lab():
    return send_from_directory(WEB / "lab", "index.html")


@app.get("/<path:ruta>")
def estatico(ruta):
    return send_from_directory(WEB, ruta)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5001, debug=True)
