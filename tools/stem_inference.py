"""In-memory, fixed-size stereo inference for the local song editor."""
from pathlib import Path
from threading import Lock
import numpy as np

from separation.backends import engine, FILES, STUDIO_MODELS

ROOT = Path(__file__).resolve().parents[1] / 'models' / 'separation'
LIMIT = 44100 * 8
ORDER = {
    'scnet': ('vocals', 'drums', 'bass', 'other'),
    'htdemucs_6s': ('vocals', 'drums', 'bass', 'guitar', 'piano', 'other'),
}


class StemService:
    def __init__(self, root=ROOT):
        self.root = root
        self.models = {}
        self.lock = Lock()

    def installed(self, model):
        return model in STUDIO_MODELS and all((self.root / f).is_file() for f in FILES[model])

    def infer(self, model, data):
        if model not in ORDER or len(data) % 8 or not 22050 <= len(data)//8 <= LIMIT:
            raise ValueError('Invalid frame count or model')
        samples = np.frombuffer(data, dtype='<f4').reshape(2, -1)
        if not np.isfinite(samples).all() or np.abs(samples).max() > 16:
            raise ValueError('Invalid PCM')
        with self.lock:
            import torch
            if model not in self.models:
                torch.set_num_threads(4)
                self.models[model] = engine(model, self.root)
            names, predict = self.models[model]
            with torch.inference_mode():
                x = torch.from_numpy(samples.copy())
                if x.abs().max() < 1e-7:
                    return bytes(len(data) * len(names))
                # A short recording needs context for the spectral front ends.
                padded = torch.nn.functional.pad(x, (0, max(0, 44100*3 - x.shape[-1])))
                y = predict(padded)[:, :, :x.shape[-1]]
                if list(y.shape) != [len(ORDER[model]), 2, x.shape[-1]] or not torch.isfinite(y).all():
                    raise RuntimeError('Unexpected source output')
                return y[[names.index(k) for k in ORDER[model]]].numpy().astype('<f4',copy=False).tobytes()
