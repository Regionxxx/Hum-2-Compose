"""Package local-only, aligned listening material for a file:// browser tab."""
from pathlib import Path
from base64 import b64encode
from io import BytesIO
import argparse
import json
import csv
import shutil
import numpy as np
import soundfile as sf
from evaluate import ROOT, STEMS, MODELS, EXTRA, signals


def save_clip(folder, key, samples, gain):
    buf = BytesIO()
    # Use one gain per song, shared by every model and its original reference.
    pcm = np.rint(samples*gain*32768).astype(np.int16)
    sf.write(buf, pcm, 44100, format='FLAC', subtype='PCM_16')
    raw = buf.getvalue()
    buf.seek(0)
    check, rate = sf.read(buf, dtype='int16')
    assert rate == 44100 and np.array_equal(check, pcm)
    x = b64encode(raw).decode('ascii')
    (folder/(key+'.js')).write_text('window.putAudio("'+folder.name+'/'+key+'","'+x+'");\n',encoding='ascii')


def package(files, row, prefix):
    folder = files / row['id']
    folder.mkdir(parents=True, exist_ok=True)
    sources = {'ref':{}}
    for m in MODELS:
        sources[m] = signals(prefix / row['id'],m)
    for name in STEMS+['mix']+row.get('extra_ref',[]):
        if name in row.get('missing',[]):
            continue
        sources['ref'][name] = sf.read(prefix / row['id'] / 'ref' / (name+'.wav'), dtype='float32')[0]
    for m, outs in sources.items():
        if m in EXTRA:
            outs['rest'] = outs['other']
            outs['other'] = sum(outs[s] for s in ['rest',*EXTRA[m]])
    mix = sources['ref']['mix']
    peak = max(float(np.abs(x).max()) for outs in sources.values() for x in outs.values())
    peak = max(peak, max(float(np.abs(mix-x).max()) for outs in sources.values() for x in outs.values()))
    gain = min(1., .955/peak)
    row['gain'] = round(gain,7)
    row['tracks'] = {}
    for m, outs in sources.items():
        row['tracks'][m] = list(outs)
        for k,x in outs.items():
            assert x.shape == mix.shape
            save_clip(folder, m+'-'+k, x, gain)
    print(row['id'],gain,flush=True)


def main():
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('--extra',type=Path)
    p.add_argument('--reuse',action='store_true')
    a=p.parse_args()
    files = a.out / 'clips'
    rows = json.loads((ROOT/'songs.json').read_text(encoding='utf8'))
    with open('report/scores.csv',encoding='utf8') as f:
        data = list(csv.DictReader(f))
    for row in rows:
        row['scores'] = {r['model']:{k:round(float(r[k]),2) for k in STEMS} for r in data if r['song']==row['id']}
    if a.reuse:
        rows = json.loads((a.out/'musdb.json').read_text(encoding='utf8'))
    else:
        for row in rows:
            package(files,row,ROOT)
        (a.out/'musdb.json').write_text(json.dumps(rows,ensure_ascii=False),encoding='utf8')
    if a.extra:
        for row in json.loads((a.extra/'songs.json').read_text(encoding='utf8')):
            package(files,row,a.extra)
            rows.append(row)
    (a.out/'index.js').write_text('window.tracks='+json.dumps(rows,ensure_ascii=False)+';\n',encoding='utf8')
    if Path('listen.html').is_file():
        shutil.copyfile('listen.html',a.out/'listen.html')


if __name__=='__main__':
    main()
