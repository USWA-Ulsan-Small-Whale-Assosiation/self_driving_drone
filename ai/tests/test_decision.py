import unittest
import numpy as np
from drone_ai.decision import decide, indoor_regions, regions


class DecisionTest(unittest.TestCase):
    def setUp(self):
        self.depth = np.full((96, 144), 4., dtype=np.float32)
        self.state = dict(timestamp_unix_s=10., speed_mps=0., flight_state='flying', position_valid=True)

    def check(self, sectors, expected, **kwargs):
        args = dict(sectors=sectors, telemetry=self.state, captured_at=10., now=10.)
        args.update(kwargs)
        decision = decide(**args)
        self.assertEqual(decision['reason'], expected)
        self.assertEqual(decision['action'], 'MOVE_FORWARD' if expected.startswith('front_depth_above') else 'HOLD')
        self.assertFalse(decision['execute'])

    def test_small_front_patch(self):
        self.depth[30:37, 70:78] = 1.
        self.check(regions(self.depth,20), 'front_depth_above_experimental_margin')
        self.check(indoor_regions(self.depth), 'front_obstacle')

    def test_local_dropout(self):
        for bad in [np.nan, np.inf, 0., -1., 12.]:
            self.depth[30:37, 70:78] = bad
            self.check(indoor_regions(self.depth), 'insufficient_depth')

    def test_scaled_limit(self):
        # With a calibration scale of 0.5 the trained 10 m range ends at 5 scaled metres.
        self.depth[30:37, 70:78] = 6.
        self.check(indoor_regions(self.depth), 'front_depth_above_experimental_margin')
        self.check(indoor_regions(self.depth, 5.), 'insufficient_depth')

    def test_fit_scale(self):
        from drone_ai.depth_estimation import fit_scale
        self.assertAlmostEqual(fit_scale([(1., 2.), (2., 4.)]), .5)

    def test_near_side(self):
        self.depth[:12,:10] = .5
        self.check(indoor_regions(self.depth), 'near_obstacle')

    def test_gate_conditions(self):
        good = indoor_regions(self.depth)
        self.check(good, 'front_depth_above_experimental_margin')
        self.check(good, 'stale_or_future_frame', captured_at=7.)
        self.check(good, 'missing_telemetry', telemetry={})
        self.check(good, 'position_unavailable', telemetry=dict(self.state, position_valid=False))
        self.check(good, 'perception_failed', perception_ok=False)
        self.check({}, 'insufficient_depth')
        self.check(good, 'front_obstacle', telemetry=dict(self.state,speed_mps=2.))

if __name__ == '__main__':
    unittest.main()
