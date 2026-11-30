import unittest
import numpy as np
from drone_ai.decision import decide, indoor_regions, regions


class DecisionTest(unittest.TestCase):
    def setUp(self):
        self.depth = np.full((96, 144), 4., dtype=np.float32)
        self.state = dict(timestamp_unix_s=10., speed_mps=0., flight_state='flying', position_valid=True)

    def check(self, sectors, expected, action=None, **kwargs):
        args = dict(sectors=sectors, telemetry=self.state, captured_at=10., now=10.)
        args.update(kwargs)
        decision = decide(**args)
        self.assertEqual(decision['reason'], expected)
        self.assertEqual(decision['action'], action or ('MOVE_FORWARD' if expected.startswith('front_depth_above') else 'HOLD'))
        self.assertFalse(decision['execute'])
        return decision

    def test_small_front_patch(self):
        self.depth[30:37, 70:78] = 1.
        self.check(regions(self.depth,20), 'front_depth_above_experimental_margin')
        self.check(indoor_regions(self.depth), 'front_obstacle', 'AVOID_LEFT')

    def test_local_dropout(self):
        for bad in [np.nan, np.inf, 0., -1., 12.]:
            self.depth[30:37, 70:78] = bad
            self.check(indoor_regions(self.depth), 'insufficient_depth')

    def test_scaled_limit(self):
        # The limit is the model's trained range in scaled metres; beyond it depth counts as missing.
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
        # 4 m all round at 2 m/s: front is inside the 6.5 m threshold and nothing is clearer, so hold
        self.check(good, 'front_obstacle', telemetry=dict(self.state,speed_mps=2.))

    def front_wall(self, rows=slice(None)):
        self.depth[rows, 48:96] = 1.

    def test_avoid_to_clearer_side(self):
        self.front_wall()
        self.depth[:, :47] = 2.5  # left open, right more open
        decision = self.check(indoor_regions(self.depth), 'front_obstacle', 'AVOID_RIGHT')
        self.assertEqual(decision['suggested_lateral_m'], .5)
        self.assertIsNone(decision['suggested_climb_m'])
        self.depth[:, 97:] = 2.2
        decision = self.check(indoor_regions(self.depth), 'front_obstacle', 'AVOID_LEFT')
        self.assertEqual(decision['suggested_lateral_m'], -.5)

    def test_climb_over_low_obstacle(self):
        self.front_wall(slice(40, None))  # low obstacle ahead, open above it
        self.depth[:, :47] = 1.2
        self.depth[:, 97:] = 1.2
        for sectors in (indoor_regions(self.depth), regions(self.depth, 20)):
            decision = self.check(sectors, 'front_obstacle', 'CLIMB')
            self.assertEqual(decision['suggested_climb_m'], .5)
            self.assertIsNone(decision['suggested_lateral_m'])

    def test_boxed_in_holds(self):
        self.front_wall()
        self.depth[:, :47] = 1.2
        self.depth[:, 97:] = 1.2
        decision = self.check(indoor_regions(self.depth), 'front_obstacle')
        self.assertIsNone(decision['avoidance'])
        # Too close on a side: stop, do not sidestep.
        self.depth[:, :47] = .5
        self.check(indoor_regions(self.depth), 'near_obstacle')

if __name__ == '__main__':
    unittest.main()
