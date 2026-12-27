from capa import crear_capa, calcular_capa

def calcular_red(entradas, red):
    resultados = []
    actuales = entradas
    for capa in red:
        resultado_capa = calcular_capa(actuales, capa)
        resultados.append(resultado_capa)
        actuales = []
        for pareja in resultado_capa:
            actuales.append(pareja[1])
    return resultados


def crear_red(tamaños, semilla):
    red = []
    for i, (entra, sale) in enumerate(zip(tamaños, tamaños[1:])):
        red.append(crear_capa(entra, sale, semilla + i))
    return red