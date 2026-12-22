"""Pinned CPU models shared by the benchmark and the loopback studio."""
import hashlib
import json
from pathlib import Path
import sys

MANIFEST = json.loads(Path(__file__).with_name('sources.json').read_text(encoding='utf8'))
FILES = {
    'scnet': ('scnet/scnet.py', 'scnet/separation.py', 'config_musdb18_scnet.yaml',
              'scnet_checkpoint_musdb18.ckpt'),
    'htdemucs_6s': ('5c90dfd2-34c22ccb.th',),
    'htdemucs': ('955717e8-8726e21a.th',),
}
STUDIO_MODELS = ('scnet', 'htdemucs_6s')


def verify(root, model):
    for name in FILES[model]:
        path = root / name
        with path.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != MANIFEST[name]['sha256']:
                raise ValueError(f'Unexpected file digest for {name}')


def engine(model, root=Path('.')):
    import torch
    root = root.resolve()
    verify(root, model)
    if model == 'scnet':
        import yaml
        # The upstream module imports .separation from its own package.
        sys.path.append(str(root))
        try:
            from scnet.scnet import SCNet
        finally:
            sys.path.pop()
        config = (root / 'config_musdb18_scnet.yaml').read_text(encoding='utf8')
        params = yaml.safe_load(config.split('training:')[0])['model']
        net = SCNet(**params)
        weights = root / 'scnet_checkpoint_musdb18.ckpt'
        net.load_state_dict(torch.load(weights, map_location='cpu', weights_only=True))
        net.eval()

        def forward(x):
            return net(x[None])[0]
    else:
        from demucs.apply import apply_model
        from demucs.states import load_model
        net = load_model(root / FILES[model][0]).eval()

        def forward(x):
            return apply_model(net, x[None], shifts=0, split=True, overlap=0.25)[0]

    def predict(x):
        mono = x.mean(0)
        mean, scale = mono.mean(), mono.std()
        if scale < 1e-7:
            scale = x.std().clamp_min(1e-7)
        return forward((x-mean)/scale)*scale + mean
    return list(net.sources), predict
