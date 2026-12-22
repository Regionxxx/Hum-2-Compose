"""Optional local instrument detector. The two inputs are mono mix and SCNet other."""
from hashlib import file_digest
from threading import Lock

import numpy as np
from scipy.signal import resample_poly

FILENAME = 'openmic-passt-s-f128-10sec-p16-s10-ap.85.pt'
SOURCE = {
    'url': 'https://github.com/kkoutini/PaSST/releases/download/v0.0.5/' + FILENAME,
    'sha256': 'dc229428753176e8be0373d25887116fc15b490af86f671cecf9ed76a0f287da'
}
MIN_FRAMES, MAX_FRAMES = 44100 * 2, 44100 * 10


class InstrumentService:
    def __init__(self, root):
        self.path = root / FILENAME
        self.lock = Lock()
        self.net = None

    def _load(self):
        with self.path.open('rb') as model:
            if file_digest(model, 'sha256').hexdigest() != SOURCE['sha256']:
                raise ValueError('OpenMIC checkpoint checksum mismatch')
            model.seek(0)
            from separation.openmic import OpenMic
            self.net = OpenMic(model)

    def infer(self, data):
        if len(data) % 8 or not MIN_FRAMES * 8 <= len(data) <= MAX_FRAMES * 8:
            raise ValueError('Invalid label window')
        audio = np.frombuffer(data, '<f4').reshape(2, -1)
        if not np.isfinite(audio).all() or np.abs(audio).max() > 32:
            raise ValueError('Invalid PCM')
        rms = np.sqrt(np.mean(audio**2, axis=1))
        if rms[0] < 1e-4:
            return {}
        with self.lock:
            import torch
            from separation.openmic import LABELS
            torch.set_num_threads(4)
            if self.net is None:
                self._load()
            # The second pass helps expose instruments masked by the singer and drums.
            scores = []
            for i, signal in enumerate(audio):
                if i and rms[i] < max(1e-4, rms[0]*.04):
                    break
                mono = torch.from_numpy(resample_poly(signal, 320, 441))
                output = self.net.predict(mono)
                if output.shape != (len(LABELS),) or not torch.isfinite(output).all():
                    raise RuntimeError('Invalid tag scores')
                scores.append(output.tolist())
            return dict(zip(LABELS, zip(*scores)))
