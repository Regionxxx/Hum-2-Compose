"""Local inference. Each backend gets the same published stereo mix, never reference stems."""
import argparse
import hashlib
import json
from pathlib import Path
import time
import numpy as np
import soundfile as sf
import torch
from prepare import RATE, STEMS

FOUR = list(STEMS[1:])
MODELS = ['htdemucs', 'htdemucs_6s', 'scnet', 'spleeter5', 'umxhq']


def checked(path, prefix):
    path = Path(path)
    expected = json.loads(Path('sources.json').read_text(encoding='utf8'))[path.as_posix()]['sha256']
    if not expected.startswith(prefix) or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError(f'Unexpected model digest for {path}')
    return path


def engine(model):
    import backends
    if model in backends.FILES:
        return backends.engine(model)
    if model == 'umxhq':
        import openunmix
        hashes = ['9619578f','8d85a5bd','b52fbbf7','b62c91ce']
        net = openunmix.umxhq(targets=FOUR, pretrained=False, niter=1, device='cpu')
        for name, code in zip(FOUR, hashes):
            weights = checked(name+'-'+code+'.pth', code)
            state = torch.load(weights, map_location='cpu', weights_only=True)
            # Legacy training checkpoints include the frontend now provided by Separator.
            for key in ('sample_rate', 'stft.window', 'transform.0.window'):
                state.pop(key, None)
            net.target_models[name].load_state_dict(state)
        net.eval()
        return list(net.target_models.keys()), lambda x: net(x[None])[0]
    if model == 'spleeter5':
        from spleeter5 import make_spleeter
        return make_spleeter()
    raise ValueError(model)


@torch.inference_mode()
def run(model, songs, root):
    names, predict = engine(model)
    print(model, names, flush=True)
    for row in songs:
        folder = root / row['id']
        dest = folder / model
        dest.mkdir(exist_ok=True)
        sig, sr = sf.read(folder / 'ref/mix.wav', dtype='float32')
        assert sr == RATE and sig.shape == (row['frames'], 2)
        x = torch.from_numpy(sig.T.copy())
        tic = time.perf_counter()
        y = predict(x)
        elapsed = time.perf_counter()-tic
        assert y.shape == (len(names), 2, len(sig)) and torch.isfinite(y).all(), y.shape
        for name, audio in zip(names, y):
            sf.write(dest / (name+'.wav'), audio.numpy().T, RATE, subtype='FLOAT')
        (dest / 'timing.json').write_text(json.dumps({'cpu_seconds_wall': elapsed}), encoding='utf8')
        print(model, row['id'], round(elapsed,3), flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('models', nargs='*', default=MODELS)
    p.add_argument('--root', type=Path, default=Path('audio'))
    p.add_argument('--count', type=int, default=50)
    p.add_argument('--start', type=int, default=1)
    args = p.parse_args()
    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    torch.manual_seed(0)
    samples = json.loads((args.root/'songs.json').read_text(encoding='utf8'))
    for m in args.models:
        run(m, samples[args.start-1:args.start-1+args.count], args.root)
