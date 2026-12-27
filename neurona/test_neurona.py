import unittest

from neurona import relu, calcular_z, neurona


class PruebasRelu(unittest.TestCase):
    def test_negativo_da_cero(self):
        self.assertEqual(relu(-3), 0)

    def test_cero_da_cero(self):
        self.assertEqual(relu(0), 0)

    def test_positivo_se_queda_igual(self):
        self.assertEqual(relu(4), 4)


class PruebasZ(unittest.TestCase):
    def test_criterio_l0(self):
        self.assertEqual(calcular_z([3, 2], [1, 1], -5), 0)
        self.assertEqual(calcular_z([6, 2], [1, 1], -5), 3)

    def test_con_peso_negativo(self):
        self.assertEqual(calcular_z([2, 3], [2, -1], 1), 2)

    def test_tres_entradas(self):
        self.assertEqual(calcular_z([1, 4, 2], [2, -1, 3], 0), 4)

    def test_con_sesgo(self):
        self.assertEqual(calcular_z([1, 4, 2], [2, -1, 3], 1), 5)

    def test_144_entradas_como_el_cubo(self):
        self.assertEqual(calcular_z([1] * 144, [2] * 144, -10), 278)

    def test_sin_entradas_solo_queda_el_sesgo(self):
        self.assertEqual(calcular_z([], [], 7), 7)

    def test_listas_de_distinto_largo(self):
        with self.assertRaises(ValueError):
            calcular_z([1, 2, 3], [1, 2], 0)


class PruebasNeurona(unittest.TestCase):
    def test_criterio_3_2_da_0(self):
        self.assertEqual(neurona([3, 2], [1, 1], -5), (0, 0))

    def test_criterio_6_2_da_3(self):
        self.assertEqual(neurona([6, 2], [1, 1], -5), (3, 3))

    def test_z_negativo_se_apaga(self):
        self.assertEqual(neurona([1, 4, 2], [2, -1, 3], -10), (-6, 0))

    def test_z_positivo_pasa(self):
        self.assertEqual(neurona([1, 4, 2], [2, -1, 3], 0), (4, 4))


if __name__ == "__main__":
    unittest.main()
