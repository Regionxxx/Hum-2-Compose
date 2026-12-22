"""Score complete stereo excerpts. All outputs are from native, unclipped float WAVs."""
from pathlib import Path
import csv
import json
import numpy as np
import soundfile as sf

ROOT = Path('audio')
MODELS = ['htdemucs','htdemucs_6s','scnet','umxhq','spleeter5']
STEMS = ['vocals','drums','bass','other']
EXTRA = {'htdemucs_6s':['guitar','piano'], 'spleeter5':['piano']}


def signals(folder, engine):
    data = {}
    for name in STEMS + EXTRA.get(engine, []) + (['mix'] if engine == 'ref' else []):
        x, rate = sf.read(folder / engine / (name+'.wav'), dtype='float32')
        assert rate == 44100 and x.shape[1] == 2 and np.isfinite(x).all()
        data[name] = x
    return data


def four(stems):
    return {**stems,'other':sum(stems[k] for k in ['other','guitar','piano'] if k in stems)}


def sdr(ref, out):
    assert ref.shape == out.shape
    energy = np.sum(ref**2, dtype=np.float64)
    assert np.mean(ref**2) > 1e-6
    return float(10*np.log10((energy+1e-7)/(np.sum((ref-out)**2,dtype=np.float64)+1e-7)))


def score(folder, models):
    ref = signals(folder, 'ref')
    row = {}
    for model in models:
        pred = four(signals(folder,model))
        row[model] = {k:sdr(ref[k],pred[k]) for k in STEMS}
        row[model]['backing'] = sdr(ref['mix']-ref['vocals'], ref['mix']-pred['vocals'])
    return row


def summarize(scores):
    out = {}
    for name in scores[0]:
        by_stem = {k:np.array([row[name][k] for row in scores]) for k in STEMS+['backing']}
        medians = {k:float(np.median(v)) for k,v in by_stem.items()}
        medians['macro'] = float(np.mean([medians[k] for k in STEMS]))
        medians['wins'] = {k:sum(max(r, key=lambda m:r[m][k]) == name for r in scores) for k in STEMS}
        out[name] = medians
    return out


def evaluate(models, dest=Path('report')):
    dest.mkdir(exist_ok=True)
    songs = json.loads((ROOT/'songs.json').read_text(encoding='utf8'))
    scores = [score(ROOT/r['id'],models) for r in songs]
    summary = summarize(scores)
    filtered = summarize([r for s,r in zip(songs,scores) if s['id'] != '29'])
    with (dest/'scores.csv').open('w',newline='',encoding='utf8') as file:
        w = csv.writer(file)
        w.writerow(['song','title','frames','mix_sum_sdr_db','model',*STEMS,'backing'])
        for song, result in zip(songs,scores):
            for name in models:
                w.writerow([song['id'],song['title'],song['frames'],song['aggregate_sdr'],name,
                            *[round(result[name][k],5) for k in STEMS+['backing']]])
    for key, m in summary.items():
        print(key, {k:round(v,3) if isinstance(v,float) else v for k,v in m.items()},
              'without #29',round(filtered[key]['macro'],3))
    (dest/'summary.json').write_text(json.dumps(dict(all=summary,without_29=filtered),indent=2)+'\n', encoding='utf8')


if __name__ == '__main__':
    evaluate(MODELS)
