"""Decode ONLY the 50 test excerpts of the official MUSDB18 sample release."""
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile
import imageio_ffmpeg
import numpy as np
import soundfile as sf

RATE = 44100
STEMS = ('mix', 'drums', 'bass', 'other', 'vocals')
SHA = '365f66acffc57282e474a4c24b32afec3678258c50b8d45646ac849b0a287df3'


def decode(archive=Path('mus.zip'), root=Path('audio')):
    if hashlib.sha256(archive.read_bytes()).hexdigest() != SHA:
        raise ValueError('Expected the official MUSDB18-7-STEMS.zip v0.4.0')
    rows = []
    with zipfile.ZipFile(archive) as z:
        files = sorted(p for p in z.namelist() if p.startswith('test/') and p.endswith('.stem.mp4'))
        assert len(files) == 50
        for i, p in enumerate(files, 1):
            tag = f'{i:02d}'
            dest = root / tag / 'ref'
            dest.mkdir(parents=True, exist_ok=True)
            cmd = [imageio_ffmpeg.get_ffmpeg_exe(), '-nostdin', '-v', 'error', '-y', '-i', 'pipe:0']
            for k, stem in enumerate(STEMS):
                cmd.extend(['-map', f'0:a:{k}', '-c:a', 'pcm_f32le', str(dest / (stem + '.wav'))])
            subprocess.run(cmd, input=z.read(p), check=True)
            signals = []
            for stem in STEMS:
                signal, rate = sf.read(dest / (stem + '.wav'), dtype='float32')
                assert rate == RATE and signal.shape[1] == 2 and np.isfinite(signal).all()
                signals.append(signal)
            mix, *parts = signals
            assert all(x.shape == mix.shape for x in parts)
            err = mix - sum(parts)
            rows.append(dict(id=tag, title=p[5:-9], frames=len(mix), group='musdb',
                             aggregate_sdr=round(float(10*np.log10((mix**2).sum()/(err**2).sum())), 3)))
    (root / 'songs.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding='utf8')
    print('MUSDB18 test', len(rows), 'songs', sum(r['frames'] for r in rows)/RATE, 's')
    print('mix vs reference sum, dB', np.percentile([r['aggregate_sdr'] for r in rows], [0, 50, 100]))


if __name__ == '__main__':
    decode()
