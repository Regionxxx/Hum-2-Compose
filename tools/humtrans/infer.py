"""Cache mono pitch candidates without consulting target notes."""
import argparse
import json
import re
from pathlib import Path
from time import perf_counter

import numpy as np
import onnxruntime as ort
from scipy.io import wavfile
from scipy.signal import resample_poly


def predict(model, session, x):
    if model == "basic":
        hop = 43844 - 30 * 256
        padded = np.pad(x, (15 * 256, 43844))
        windows = np.lib.stride_tricks.sliding_window_view(padded, 43844)[::hop]
        notes, = session.run(["StatefulPartitionedCall:1"],
                             {"serving_default_input_2:0": windows[:, :, None].copy()})
        # Monophonic note head only. Remove overlapping margins on both sides.
        notes = notes[:, 15:-15].reshape(-1, 88)
        return 21 + notes.argmax(1), notes.max(1), hop / 142 / 22050
    if model == "swift":
        pitch, confidence = session.run(None, {"audio": x[None, :],
                                              "fmin": np.array(72, np.float32),
                                              "fmax": np.array(1000, np.float32)})
        hz, score, step = pitch[0], confidence[0], .016
    else:
        frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, 512), 1024)[::160]
        frames = (frames - frames.mean(1, keepdims=True)) / frames.std(1, keepdims=True).clip(1e-7)
        weights = np.concatenate([session.run(None, {"frames": frames[i:i+256]})[0]
                                  for i in range(0, len(frames), 256)])
        peak = weights[:, 48:277].argmax(1) + 48
        indices = peak[:, None] + np.arange(-4, 5)
        local = np.take_along_axis(weights, indices, axis=1)
        center = (indices * local).sum(1) / local.sum(1).clip(1e-9)
        hz = 10 * 2 ** ((1997.3794084376191 + 20 * center) / 1200)
        score, step = weights[np.arange(len(peak)), peak], .01
    return 69 + 12 * np.log2(hz.clip(1) / 440), score, step


def analyze(model, session, samples, sr, rate):
    x = resample_poly(samples, rate, sr)
    pitch, confidence, step = predict(model, session, x)
    times = np.arange(.016, len(x) / rate - .016, .01)
    idx = np.minimum(np.rint(times / step).astype(int), len(pitch)-1)
    sums = np.cumsum(np.r_[0., x.astype(float)**2])
    left = np.rint((times - .016) * rate).astype(int)
    width = round(.032 * rate)
    rms = np.sqrt((sums[(left + width).clip(max=len(x))] - sums[left]) / width)
    rows = np.column_stack((pitch[idx], confidence[idx], rms))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", choices=["swift", "basic", "crepe"])
    parser.add_argument("scores", type=Path)
    parser.add_argument("wav", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1
    session = ort.InferenceSession(args.model + ".onnx", opts, providers=["CPUExecutionProvider"])
    rate = 22050 if args.model == "basic" else 16000
    with args.output.open("w", encoding="utf8") as out:
        for key in json.loads(args.scores.read_text(encoding="utf8")):
            if not re.fullmatch(r'[FM]\d{2}_\d{4}_\d{4}_\d+(?:_[UD]+)?', key):
                raise ValueError("Invalid recording key")
            sr, data = wavfile.read(args.wav / (key + ".wav"))
            if data.ndim != 1 or data.dtype != np.int16:
                raise ValueError(key + " requires mono PCM16")
            start = perf_counter()
            rows = analyze(args.model, session, data.astype(np.float32) / 32768, sr, rate)
            elapsed = perf_counter() - start
            out.write(json.dumps([key, elapsed, rows.astype(float).round(5).tolist()],
                                 separators=(",", ":"), allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
