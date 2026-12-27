import math
import unittest

from capa import crear_capa, calcular_capa


class PruebasCrearCapa(unittest.TestCase):
    def test_cantidad_de_neuronas(self):
        self.assertEqual(len(crear_capa(3, 4, 1)), 4)

    def test_cada_neurona_tiene_un_peso_por_entrada(self):
        for n in crear_capa(5, 3, 1):
            self.assertEqual(len(n["pesos"]), 5)

    def test_sesgos_en_cero(self):
        for n in crear_capa(5, 3, 1):
            self.assertEqual(n["b"], 0)

    def test_misma_semilla_mismos_pesos(self):
        self.assertEqual(crear_capa(4, 3, 7), crear_capa(4, 3, 7))

    def test_otra_semilla_otros_pesos(self):
        self.assertNotEqual(crear_capa(4, 3, 7), crear_capa(4, 3, 8))

    def test_pesos_de_una_neurona_no_son_todos_iguales(self):
        for n in crear_capa(6, 3, 1):
            self.assertGreater(len(set(n["pesos"])), 1)

    def test_escala_segun_n_entradas(self):
        pesos = [w for n in crear_capa(144, 64, 1) for w in n["pesos"]]
        media_cuadrados = sum(w * w for w in pesos) / len(pesos)
        esperado = 2 / 144
        self.assertLess(abs(media_cuadrados - esperado), esperado * 0.1)


class PruebasCalcularCapa(unittest.TestCase):
    def test_dos_neuronas(self):
        capa = [
            {"pesos": [1, 1], "b": -5},
            {"pesos": [4, -2], "b": 0},
        ]
        self.assertEqual(calcular_capa([3, 2], capa), [(0, 0), (8, 8)])

    def test_una_se_apaga(self):
        capa = [
            {"pesos": [1, 1], "b": -10},
            {"pesos": [1, 0], "b": 0},
        ]
        self.assertEqual(calcular_capa([3, 2], capa), [(-5, 0), (3, 3)])

    def test_tamano_de_la_capa_del_cubo(self):
        capa = crear_capa(144, 64, 1)
        resultado = calcular_capa([1] + [0] * 143, capa)
        self.assertEqual(len(resultado), 64)


if __name__ == "__main__":
    unittest.main()
