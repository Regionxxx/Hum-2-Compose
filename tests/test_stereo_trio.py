"""Checks for the targeted separation experiment. No weights or music needed."""
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'tools' / 'separation'
HAS_DSP = all(importlib.util.find_spec(k) for k in ('numpy', 'scipy', 'soundfile'))


class TrioReport(unittest.TestCase):
    def test_reference_comparisons(self):
        data = json.loads((ROOT / 'report' / 'trio.json').read_text(encoding='utf8'))
        main = data['main_154s']
        self.assertEqual(data['metrics'][1], 'SI_SDR_dB')
        self.assertLess(main['banquet']['flute'][3], -50)
        self.assertEqual(set(main['demucs']), {'guitar'})
        for label in ('guitar', 'flute', 'violin'):
            self.assertGreater(main['six'][label][1], main['pan'][label][1])
            for case in ('early', 'late'):
                scores = data['checks_same_recording'][case][label]
                self.assertGreater(scores['six'][1], scores['mix'][1])


@unittest.skipUnless(HAS_DSP, 'Needs numpy, scipy, soundfile')
class StereoTrio(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import numpy as np
        spec = importlib.util.spec_from_file_location('stereo_trio', ROOT / 'stereo_trio.py')
        cls.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.module)
        cls.np = np

    def test_complement_and_channel_assignment(self):
        np = self.np
        t = np.arange(16397) / 44100
        left = np.sin(2*np.pi*440*t)
        right = np.sin(2*np.pi*980*t)
        center = np.sin(2*np.pi*220*t)
        mix = np.stack([left, right], axis=1) + center[:, None]
        guitar, flute, violin = self.module.split(mix, np.stack([center, center], axis=1))
        np.testing.assert_allclose(guitar + flute + violin, mix, atol=1e-6)
        for estimate, original in zip((guitar, flute, violin), (center, left, right)):
            self.assertGreater(np.corrcoef(estimate.mean(1), original)[0, 1], .95)

    def test_reject_invalid_audio(self):
        stereo = self.np.eye(5000, 2)
        for mix, guitar in [(stereo, stereo[:-1]), (stereo[:, 0], stereo[:, 0]),
                            (stereo[:100], stereo[:100]), (stereo*0, stereo*0),
                            (stereo, stereo * self.np.nan)]:
            with self.assertRaises(ValueError):
                self.module.split(mix, guitar)
