import math
import random

from neurona import neurona


def crear_capa(n_entradas, n_neuronas, semilla):
    rng = random.Random(semilla)
    desviacion = math.sqrt(2 / n_entradas)
    return [
        {"pesos": [rng.gauss(0, desviacion) for _ in range(n_entradas)], "b": 0}
        for _ in range(n_neuronas)
    ]


def calcular_capa(entradas, capa):
    resultados = []
    for n in capa:
        resultado = neurona(entradas, n["pesos"], n["b"])
        resultados.append(resultado)
    return resultados
