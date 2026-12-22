"""Paired song-level descriptive comparisons, preserving all four stems per draw."""
import csv
import json
import numpy as np
from evaluate import MODELS, STEMS


def compare():
    with open('report/scores.csv',encoding='utf8') as file:
        rows = list(csv.DictReader(file))
    assert len(rows)==len(MODELS)*50
    ids = [r['song'] for r in rows if r['model']=='scnet']
    assert len(set(ids))==50
    values = {}
    for m in MODELS:
        selected = [r for r in rows if r['model']==m]
        assert [r['song'] for r in selected]==ids
        values[m] = np.array([[float(row[k]) for k in STEMS] for row in selected])
    draws=np.random.default_rng(42).integers(0,50,size=(10000,50))
    def score(matrix):
        return np.median(matrix[draws],axis=1).mean(axis=1)
    top=score(values['scnet'])
    paired={}
    for name in MODELS:
        if name=='scnet':
            continue
        delta=values['scnet']-values[name]
        bounds=np.percentile(top-score(values[name]),[2.5,97.5])
        paired[name]={'macro_delta_interval_db':bounds.tolist(),
                      'scnet_song_mean_wins':int((delta.mean(axis=1)>0).sum()),
                      'scnet_stem_wins':dict(zip(STEMS,(delta>0).sum(axis=0).tolist()))}
    print(paired)
    with open('report/paired.json','w',encoding='utf8') as output:
        json.dump(paired,output,indent=2)
        output.write('\n')


if __name__=='__main__':
    compare()
