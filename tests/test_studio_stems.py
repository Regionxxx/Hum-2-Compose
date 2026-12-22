"""The model manifest is testable without weights or an inference environment."""
import importlib.util
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from separation.backends import FILES, MANIFEST, STUDIO_MODELS, verify


class StudioInstall(unittest.TestCase):
    def test_installer_uses_only_pinned_studio_assets(self):
        self.assertEqual(STUDIO_MODELS, ('scnet', 'htdemucs_6s'))
        assets = [name for model in STUDIO_MODELS for name in FILES[model]]
        self.assertEqual(len(assets), 5)
        for name in assets:
            self.assertRegex(MANIFEST[name]['sha256'], '^[0-9a-f]{64}$')
            self.assertTrue(MANIFEST[name]['url'].startswith('https://'))
            self.assertFalse(Path(name).is_absolute() or '..' in Path(name).parts)

    @unittest.skipUnless(sys.version_info >= (3, 11), 'hashlib.file_digest needs Python 3.11+')
    def test_model_checksum_rejects_unexpected_bytes(self):
        # Use this test file as a deliberately mismatched local asset.
        from unittest.mock import patch
        with patch.dict(FILES, sample=(Path(__file__).name,)), patch.dict(
                MANIFEST, {Path(__file__).name: {'sha256': '0'*64}}):
            with self.assertRaises(ValueError):
                verify(Path(__file__).parent, 'sample')


@unittest.skipUnless(importlib.util.find_spec('torch') and importlib.util.find_spec('numpy'),
                     'Run in models/studio-env for inference tests')
class StudioStems(unittest.TestCase):
    def setUp(self):
        import numpy as np
        import torch
        from stem_inference import StemService
        self.np, self.torch = np, torch
        self.service = StemService()

    def test_invalid_input_is_rejected_before_loading(self):
        for buf in (b'', bytes(22050*8-1), bytes(44100*8*8+8),
                    self.np.full(44100, float('nan'), '<f4').tobytes()):
            with self.assertRaises(ValueError):
                self.service.infer('scnet', buf)
        with self.assertRaises(ValueError):
            self.service.infer('htdemucs', bytes(44100*8))
        self.assertFalse(self.service.models)

    def test_reorder_channels_crop_short_input_and_bypass_silence(self):
        def forward(x):
            self.assertEqual(tuple(x.shape), (2, 3*44100))
            return self.torch.stack([x*k for k in range(1,7)])

        self.service.models['htdemucs_6s'] = (
            ['drums', 'bass', 'other', 'vocals', 'guitar', 'piano'], forward)
        x = self.np.ones((2,22050), '<f4')
        x[1] *= -1
        raw = self.service.infer('htdemucs_6s', x.tobytes())
        y = self.np.frombuffer(raw, '<f4').reshape(6,2,-1)
        for track,k in zip(y, [4,1,2,5,6,3]):
            self.np.testing.assert_array_equal(track, x*k)
        self.assertEqual(self.service.infer('htdemucs_6s', bytes(x.nbytes)), bytes(x.nbytes*6))

    def test_fails_on_non_finite_predictions(self):
        names = ['drums','bass','other','vocals']
        self.service.models['scnet'] = (names, lambda x: x.repeat(4,1,1)*float('nan'))
        with self.assertRaises(RuntimeError):
            self.service.infer('scnet', self.np.ones(44100, '<f4').tobytes())
