import math
import unittest

from drone_ai.geo import target_position

HERE = dict(lat=35.5, lng=129.3)
M_PER_DEG = 6371000 * math.pi / 180


class TargetPositionTest(unittest.TestCase):
    def test_straight_ahead_north(self):
        found = target_position(HERE, 0, [300, 0, 340, 100], 640, 60, 10.)
        self.assertAlmostEqual((found['lat'] - HERE['lat']) * M_PER_DEG, 10, delta=.05)
        self.assertAlmostEqual(found['lng'], HERE['lng'], places=6)
        self.assertEqual((found['distance_m'], found['bearing_deg']), (10., 0))

    def test_facing_east(self):
        found = target_position(HERE, 90, [300, 0, 340, 100], 640, 60, 10.)
        east = (found['lng'] - HERE['lng']) * M_PER_DEG * math.cos(math.radians(HERE['lat']))
        self.assertAlmostEqual(east, 10, delta=.05)
        self.assertAlmostEqual(found['lat'], HERE['lat'], places=6)

    def test_right_edge_is_half_the_field_of_view(self):
        found = target_position(HERE, 350, [640, 0, 640, 100], 640, 60, 10.)
        self.assertEqual(found['bearing_deg'], 20)
        self.assertAlmostEqual(found['distance_m'], 10 / math.cos(math.radians(30)), delta=.05)

    def test_unknown_inputs(self):
        box = [300, 0, 340, 100]
        self.assertIsNone(target_position(None, 0, box, 640, 60, 10.))
        self.assertIsNone(target_position(HERE, None, box, 640, 60, 10.))
        self.assertIsNone(target_position(HERE, 0, box, 640, 60, None))
        self.assertIsNone(target_position(HERE, 0, box, 640, 60, 0.))


if __name__ == '__main__':
    unittest.main()
