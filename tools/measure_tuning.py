"""Run the studio renderer and measure near-target harmonic peaks. Requires Node and NumPy."""
import json
from pathlib import Path
import subprocess

import numpy as np

STUDIO = Path(__file__).resolve().parents[1] / "studio"
SR = 44100
RENDER = """
const M = require('./music.js');
if(require('node:fs').existsSync('samples.js'))M.installSamples(require('./samples.js'));
const notes=Array.from({length:37},(_,i)=>({start:i*1.4,end:i*1.4+1,pitch:48+i}));
const plan=M.arrange(notes,120,'solo');
const signal=M.render({...plan,voice:Number(process.argv[1])},0)[0];
process.stdout.write(Buffer.from(signal.buffer));
"""


def offset(signal, midi):
    section = signal[int(.12 * SR):int(.88 * SR)]
    spectrum = np.abs(np.fft.rfft(section * np.hanning(len(section)), SR * 4))
    target = 440 * 2 ** ((midi - 69) / 12)
    cents, weights = [], []
    for h in range(1, 6):
        expected = target * h * 4
        left, right = int(expected * .977), int(expected * 1.023)
        i = left + np.argmax(spectrum[left:right])
        a, b, c = spectrum[i-1:i+2]
        if b == 0 or a + c == 2*b:
            raise ValueError("No measurable spectral peak")
        peak = i + .5 * (a-c) / (a-2*b+c)
        cents.append(1200 * np.log2(peak / expected))
        weights.append(b**1.5)
    return np.average(cents, weights=weights)


if __name__ == "__main__":
    for voice in range(6):
        raw = subprocess.check_output(["node", "-e", RENDER, str(voice)], cwd=STUDIO)
        x = np.frombuffer(raw, dtype="<f4")
        errors = [offset(x[i*61740:i*61740+SR], i+48) for i in range(37)]
        print(json.dumps(dict(voice=voice, medianAbsCents=round(np.median(np.abs(errors)), 2),
                              maxAbsCents=round(max(map(abs, errors)), 2),
                              a4Hz=round(440*2**(errors[21]/1200), 2))))
