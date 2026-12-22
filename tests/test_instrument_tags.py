"""Local tagger boundary and model checks. No network or song fixtures."""
import importlib.util
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))


@unittest.skipUnless(sys.version_info >= (3, 11) and all(
    importlib.util.find_spec(m) for m in ('numpy', 'scipy', 'torch', 'torchaudio')),
    'Use the Python 3.12 studio environment to test OpenMIC')
class InstrumentTests(unittest.TestCase):
    def setUp(self):
        import numpy as np
        from instrument_tags import InstrumentService
        self.service = InstrumentService(ROOT / 'models/separation')
        self.np = np

    def test_size_limits_silence_and_bad_pcm_never_load_a_model(self):
        frames = 2*44100
        for chunk in [bytes(frames*8-1), bytes(441001*8),
                      self.np.full(frames*2, float('inf'), '<f4').tobytes()]:
            with self.assertRaises(ValueError):
                self.service.infer(chunk)
        self.assertEqual(self.service.infer(bytes(frames*8)), {})
        self.assertIsNone(self.service.net)

    def test_stereo_layout_and_skipping_inaudible_other(self):
        import torch
        mock = Mock()
        mock.predict.side_effect = lambda x: torch.full((20,), x.mean().item())
        self.service.net = mock
        audio = self.np.full((2, 88200), .75, '<f4')
        audio[1] = .25
        data = self.service.infer(audio.tobytes())
        self.assertEqual(len(data), 20)
        self.np.testing.assert_allclose(data['piano'], [.75, .25], atol=.001)
        self.assertEqual(len(mock.predict.call_args.args[0]), 64000)
        audio[1] = 0
        self.assertEqual(len(self.service.infer(audio.tobytes())['violin']), 1)

    def test_installed_model(self):
        if not self.service.path.is_file():
            self.skipTest('Optional OpenMIC weights are absent')
        audio = self.np.zeros((2, 88200), '<f4')
        audio[0] = .1*self.np.sin(self.np.arange(88200)*440*2*self.np.pi/44100)
        scores = self.service.infer(audio.tobytes())
        self.assertEqual(len(scores), 20)
        self.assertTrue(all(0 <= value[0] <= 1 for value in scores.values()))
