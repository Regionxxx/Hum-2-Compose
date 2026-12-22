"""Write short, clearly ordered A/B playlists and standalone instrumental estimates."""
from pathlib import Path
import sys
import json
import numpy as np
import soundfile as sf

out=Path(sys.argv[1])/'quick'
out.mkdir(parents=True,exist_ok=True)
gains={r['id']:r['gain'] for r in json.loads((out.parent/'musdb.json').read_text(encoding='utf8'))}


def clip(song,model,stem):
    samples,rate=sf.read(Path('audio')/song/model/(stem+'.wav'))
    assert rate==44100
    return samples*gains[song]


def write(name,samples):
    assert abs(samples).max()<1
    sf.write(out/(name+'.wav'),samples,44100,subtype='PCM_16')


def sequence(name, parts):
    out=[]
    ramp=np.linspace(0,1,661)[:,None]
    for x in parts:
        x=x.copy()
        x[:661]*=ramp
        x[-661:]*=ramp[::-1]
        if out:
            out.append(np.zeros((15435,2)))
        out.append(x)
    write(name,np.concatenate(out))


parts=[clip('45','ref','mix')]
for k in ['vocals','drums','bass','other']:
    parts.append(clip('45','scnet',k))
    write('45-'+k,parts[-1])
write('45-mix',parts[0])
sequence('45-band',parts)
for track in ['11','25']:
    sequence(track+'-vocals',[clip(track,m,'vocals') for m in ['ref','scnet','htdemucs','htdemucs_6s','spleeter5','umxhq']])
sequence('46-guitar',[clip('46','ref','mix'),clip('46','htdemucs_6s','guitar')])
sequence('03-piano',[clip('03','ref','mix'),clip('03','htdemucs_6s','piano'),clip('03','spleeter5','piano')])
if Path('extra/A/htdemucs_6s/guitar.wav').is_file():
    def extra(model,stem):
        return sf.read(Path('extra/A')/model/(stem+'.wav'))[0]
    sequence('A-guitar-comparison',[extra('ref','mix'),extra('ref','guitar'),extra('htdemucs_6s','guitar'),
                                    extra('ref','mix')-extra('scnet','vocals')])
    write('A-guitar',extra('htdemucs_6s','guitar'))
print('Quick previews generated', len(list(out.glob('*.wav'))))
