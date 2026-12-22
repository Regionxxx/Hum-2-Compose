"""Speed comparison without concurrent inference, loading or audio I/O."""
import json
from time import perf_counter
import numpy as np
import soundfile as sf
import torch
from separate import MODELS, engine
from evaluate import ROOT


@torch.inference_mode()
def time_all():
    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    torch.manual_seed(0)
    timings = {}
    ids = ['01','02','12','22','32','42']
    clips = [torch.from_numpy(sf.read(ROOT/i/'ref/mix.wav',dtype='float32')[0].T.copy()) for i in ids]
    for name in MODELS:
        names, predict = engine(name)
        predict(clips[0])
        times = []
        for tag, x in zip(ids[1:],clips[1:]):
            tic = perf_counter()
            y = predict(x)
            times.append(perf_counter()-tic)
            # Re-running the identical input must reproduce the saved audio.
            for k, track in enumerate(names):
                saved = sf.read(ROOT/tag/name/(track+'.wav'),dtype='float32')[0].T
                np.testing.assert_allclose(y[k].numpy(),saved,atol=2e-5,rtol=2e-5)
        timings[name] = dict(seconds=times, median_s=float(np.median(times)),
                             rtf=sum(times)*44100/sum(x.shape[-1] for x in clips[1:]))
        print(name, timings[name],flush=True)
        del predict
    with open('report/speed.json','w',encoding='utf8') as f:
        json.dump(dict(warmup=ids[0], timed=ids[1:],threads=4,results=timings),f,indent=2)
        f.write('\n')


if __name__ == '__main__':
    time_all()
