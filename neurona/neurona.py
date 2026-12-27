def relu(z):
    if z < 0:
        return 0
    return z


def calcular_z(entradas, pesos, b):
    if len(entradas) != len(pesos):
        raise ValueError("entradas y pesos deben medir lo mismo")
    z = b
    for x, w in zip(entradas, pesos):
        z = z + w * x
    return z


def neurona(entradas, pesos, b):
    z = calcular_z(entradas, pesos, b)
    return z, relu(z)
