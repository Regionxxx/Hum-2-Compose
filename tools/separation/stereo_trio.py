"""Mix-specific spatial postprocessing for the Phoenix three-stem experiment."""
import argparse
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.ndimage import gaussian_filter
from scipy.signal import istft, stft

RATE = 44100
PARAMS = dict(fs=RATE, nperseg=4096, noverlap=3584)


def split(mix, guitar_estimate):
    """Expect this recording's layout: guitar near center, flute left, violin right."""
    if mix.ndim != 2 or mix.shape[1] != 2 or len(mix) < PARAMS['nperseg']:
        raise ValueError('Expected at least 4096 stereo frames')
    if mix.shape != guitar_estimate.shape:
        raise ValueError('Mix and guitar must be aligned and the same length')
    if not np.isfinite(mix).all() or not np.isfinite(guitar_estimate).all():
        raise ValueError('Non-finite samples')
    if np.array_equal(mix[:, 0], mix[:, 1]):
        raise ValueError('This experiment needs a stereo image')

    def smooth(power):
        return gaussian_filter(power, (.9, 1.1))

    def energy(spectrum):
        return smooth((abs(spectrum)**2).sum(axis=0))

    x = stft(mix.T, **PARAMS)[2]
    g = stft(guitar_estimate.T, **PARAMS)[2]
    left, right = x
    total = energy(x) + 1e-14
    # Parameters chosen for the main example, held fixed for the adjacent clips.
    center = np.exp(-smooth(abs(left - .94*right)**2) / total / .018)
    amplitude = np.minimum(1, np.sqrt(energy(g) / total))
    guitar = x * (.45*center + .55*amplitude)
    rest = x - guitar
    l, r = rest
    balance = (smooth(abs(l)**2) - smooth(abs(r)**2)) / (energy(rest) + 1e-14)
    mask = (1 + np.tanh(4*balance)) / 2
    estimates = (guitar, rest*mask, rest*(1-mask))
    return [istft(z, **PARAMS)[1].T[:len(mix)] for z in estimates]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mix', type=Path)
    parser.add_argument('guitar_estimate', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    audio = []
    for path in (args.mix, args.guitar_estimate):
        x, rate = sf.read(path, always_2d=True)
        if rate != RATE:
            parser.error('Expected 44.1 kHz WAV files')
        audio.append(x)
    tracks = split(*audio)
    np.testing.assert_allclose(sum(tracks), audio[0], atol=1e-6)
    args.output.mkdir(parents=True, exist_ok=False)
    for label, track in zip(('guitar', 'flute', 'violin'), tracks):
        sf.write(args.output / (label + '.wav'), track, RATE, subtype='FLOAT')


if __name__ == '__main__':
    main()
