from flask import Flask, request, jsonify
from neurona import neurona
from red import calcular_red, crear_red

app = Flask(__name__)


@app.get("/neurona")
def calcular():
    x1 = float(request.args["x1"])
    x2 = float(request.args["x2"])
    w1 = float(request.args["w1"])
    w2 = float(request.args["w2"])
    b = float(request.args["b"])
    z, salida = neurona([x1, x2], [w1, w2], b)
    return jsonify({"z": z, "salida": salida})


@app.post("/red")
def calcular_la_red():
    datos = request.get_json(silent=True)
    if not datos or "entradas" not in datos or "red" not in datos:
        return jsonify({"error": "manda JSON con 'entradas' y 'red'"}), 400
    try:
        capas = calcular_red(datos["entradas"], datos["red"])
    except (TypeError, KeyError, ValueError):
        return jsonify({"error": "entradas o red mal formadas"}), 400
    return jsonify({"capas": capas})


@app.get("/red/nueva")
def nueva_red():
    tamanos = [int(t) for t in request.args.get("tamanos", "2,3,1").split(",")]
    semilla = int(request.args.get("semilla", 0))
    return jsonify({"red": crear_red(tamanos, semilla)})
