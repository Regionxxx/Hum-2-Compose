"""Two independent checks with real MedleyDB tracks. Kept out of the 50-song ranking."""
from pathlib import Path
import io
import hashlib
import sys
import tarfile
import json
import numpy as np
import soundfile as sf
from evaluate import MODELS, sdr

RATE=44100
ROOT=Path('extra')
SUPPLEMENT='dbb5b4ff5122233915d04cab4486ead1'


def make(folder,title,stems,groups,note):
    out=ROOT/folder/'ref'
    out.mkdir(parents=True,exist_ok=True)
    n=RATE*7
    # One 7 s non-overlapping window, maximizing the quietest group before inference.
    count=min(len(x) for x in stems)//n
    raw={k:sum(stems[i] for i in ids) for k,ids in groups.items()}
    energy=np.array([(x[:count*n].reshape(count,-1)**2).mean(1) for x in raw.values()])
    start=int(np.argmax(energy.min(0)))*n
    slices={k:x[start:start+n] for k,x in raw.items()}
    mix=sum(slices.values())
    gain=min(1.,.95/float(np.max(np.abs(mix))))
    tracks={**slices,'other':sum(x for k,x in slices.items() if k!='vocals'),'mix':mix}
    missing=[k for k in ('bass','drums','vocals') if k not in tracks]
    for k,x in tracks.items():
        sf.write(out/(k+'.wav'),x*gain,RATE,subtype='FLOAT')
    print(folder,start/RATE, list(groups),gain)
    return dict(id=folder,title=title,group='medleydb',frames=n,start_s=start/RATE,
                extra_ref=[k for k in slices if k!='vocals'],missing=missing,
                note=note+' 采用第 '+str(int(start/RATE))+' 秒起的 7 秒重混，不计入主排名。')


def prepare(path):
    if hashlib.md5(path.read_bytes()).hexdigest()!=SUPPLEMENT:
        raise ValueError('Check the MedleyDB Sample archive digest')
    tracks={}
    with tarfile.open(path,'r|gz') as archive:
        for info in archive:
            short=Path(info.name).name
            if '_STEM_' in short and short.endswith('.wav') and not short.startswith('.'):
                x,rate=sf.read(io.BytesIO(archive.extractfile(info).read()),dtype='float32')
                assert rate==RATE and x.shape[1]==2
                tracks[short]=x
    def stems(song,n):
        return [tracks[f'{song}_STEM_{k:02}.wav'] for k in range(1,n+1)]
    rows=[
        make('A','Liz Nelson - Rainfall',stems('LizNelson_Rainfall',5),
             {'vocals':[0,1,2],'guitar':[3,4]},
             '三轨歌声与两轨吉他的原录音重混。其他伴奏在本例中就是吉他，原录音中没有单独鼓、贝斯与钢琴。'),
        make('B','Phoenix - Scotch Morris',stems('Phoenix_ScotchMorris',3),
             {'guitar':[0],'flute':[1],'violin':[2]},
             '木吉他、长笛与小提琴的同期录音重混。原始麦克风已存在串音。长笛和小提琴只提供原轨，模型没有单独分出它们。')
    ]
    (ROOT/'songs.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf8')


def analyze():
    rows=json.loads((ROOT/'songs.json').read_text(encoding='utf8'))
    report={}
    for row in rows:
        def read(m,k):
            return sf.read(ROOT/row['id']/m/(k+'.wav'),dtype='float32')[0]
        result={}
        for k in ['guitar','vocals','piano']:
            if k=='vocals' and row['id']=='B':
                continue
            for m in MODELS:
                if (ROOT/row['id']/m/(k+'.wav')).exists():
                    y=read(m,k)
                    if k!='piano':
                        db=sdr(read('ref',k),y)
                        row.setdefault('scores',{}).setdefault(m,{})[k]=round(db,2)
                        result[m+'_'+k+'_sdr']=round(db,4)
                    else:
                        result[m+'_piano_relative_to_mix_db']=round(float(10*np.log10(np.mean(y**2)/np.mean(read('ref','mix')**2))),4)
        if row['id']=='A':
            # Only this controlled clip has guitars as the entire non-vocal group.
            result['guitar_by_removing_scnet_vocals_sdr']=round(sdr(
                read('ref','guitar'),read('ref','mix')-read('scnet','vocals')),4)
        report[row['id']]={'title':row['title'],'start_s':row['start_s'],**result}
    print(report)
    (ROOT/'songs.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf8')
    Path('report/extra.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')


if __name__=='__main__':
    if len(sys.argv)==1:
        analyze()
    else:
        prepare(Path(sys.argv[1]))
