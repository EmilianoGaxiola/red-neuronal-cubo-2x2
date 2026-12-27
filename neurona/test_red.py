import unittest

from red import calcular_red, crear_red


# Red hecha a mano para poder sacar las cuentas en papel:
#   capa 1: dos neuronas, pesos [1, 1] y [1, -1], b = 0
#   capa 2: una neurona, pesos [1, 2], b = -1
RED_A_MANO = [
    [{"pesos": [1, 1], "b": 0}, {"pesos": [1, -1], "b": 0}],
    [{"pesos": [1, 2], "b": -1}],
]


class PruebasCalcularRed(unittest.TestCase):
    def test_una_lista_por_capa(self):
        self.assertEqual(len(calcular_red([3, 1], RED_A_MANO)), 2)

    def test_todo_positivo(self):
        # capa 1: z = 3+1 = 4 y z = 3-1 = 2 (ReLU no cambia nada)
        # capa 2: z = 1*4 + 2*2 - 1 = 7
        self.assertEqual(calcular_red([3, 1], RED_A_MANO), [[(4, 4), (2, 2)], [(7, 7)]])

    def test_relu_apaga_una_neurona(self):
        # capa 1: z = 1+3 = 4 y z = 1-3 = -2 -> salida 0
        # capa 2 usa las SALIDAS (4 y 0), no las z: z = 4 + 0 - 1 = 3
        self.assertEqual(calcular_red([1, 3], RED_A_MANO), [[(4, 4), (-2, 0)], [(3, 3)]])

    def test_una_sola_capa_es_calcular_capa(self):
        from capa import calcular_capa
        capa = RED_A_MANO[0]
        self.assertEqual(calcular_red([5, 2], [capa]), [calcular_capa([5, 2], capa)])


class PruebasCrearRed(unittest.TestCase):
    def test_numero_de_capas(self):
        # tamaños [2, 3, 1]: 2 entradas -> capa de 3 -> capa de 1
        self.assertEqual(len(crear_red([2, 3, 1], 0)), 2)

    def test_tamanos_de_cada_capa(self):
        red = crear_red([2, 3, 1], 0)
        self.assertEqual(len(red[0]), 3)
        self.assertEqual(len(red[1]), 1)

    def test_pesos_por_neurona(self):
        # cada neurona tiene tantos pesos como salidas tiene la capa anterior
        red = crear_red([2, 3, 1], 0)
        for n in red[0]:
            self.assertEqual(len(n["pesos"]), 2)
        for n in red[1]:
            self.assertEqual(len(n["pesos"]), 3)

    def test_la_red_creada_calcula(self):
        resultado = calcular_red([0.5, -1], crear_red([2, 4, 3, 1], 7))
        self.assertEqual([len(r) for r in resultado], [4, 3, 1])

    def test_misma_semilla_misma_red(self):
        self.assertEqual(crear_red([2, 3, 1], 7), crear_red([2, 3, 1], 7))


if __name__ == "__main__":
    unittest.main()
