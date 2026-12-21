from pathlib import Path
import numpy as np, math, struct, wave
import hashlib
out=Path(__file__).resolve().parents[2] / 'build' / 'arrangement'
out.mkdir(parents=True,exist_ok=True)
sr=44100
bpm=96
beat=60/bpm
ppq=480
n=round((beat*32+2.25)*sr)
def event(seq,b,p,d,v):
    seq.append((round(ppq*b),p,round(ppq*d),v))

# One original melodic phrase, then a variation and a cadence.
lead=[]
for bar,line in enumerate([
    [(0,66,.92,86),(1,69,.46,78),(1.5,71,1.35,91),(3,69,.43,74),(3.5,66,.41,72)],
    [(0,64,1.55,82),(2,64,.41,64),(2.5,66,.43,70),(3,69,.94,79)],
    [(0,73,1.35,91),(1.5,71,.43,73),(2,69,1.21,82),(3.5,64,.43,67)],
    [(0,66,2.58,82),(3,62,.43,65),(3.5,64,.44,70)],
    [(0,66,.92,85),(1,69,.43,77),(1.5,71,1.36,89),(3,74,.92,95)],
    [(0,73,.95,86),(1,71,.43,73),(1.5,69,1.3,81),(3,66,.44,72),(3.5,64,.41,63)],
    [(0,67,.94,80),(1,66,.41,72),(1.5,64,.43,69),(2,61,.92,78),(3,64,.87,69)],
    [(0,62,3.6,84)]
]):
    for b,p,d,v in line: event(lead,bar*4+b,p,d,v)

# start, length, bass, plucked voicing
chords=[
    (0,4,31,[43,50,54,59,62]), (4,4,33,[45,52,57,59,61]),
    (8,4,30,[42,49,52,57,61]), (12,4,35,[47,54,57,59,62]),
    (16,4,31,[43,50,54,59,62]),(20,4,30,[42,49,52,57,61]),
    (24,2,28,[40,47,52,55,62]),(26,2,33,[45,52,55,57,61]),
    (28,4,38,[50,54,57,62,64])
]
def arrange(busy):
    plucks,bass,kit=[],[],[]
    for st,L,root,notes in chords:
        if not busy or st<16 or st==28:
            pat=[(0,0,2.4,70),(.98,1,2.3,58),(2.02,3,1.39,61),(3.01,2,.94,53)]
            if st==28: pat=[(0,0,3.9,67),(.12,1,3.74,55),(.25,2,3.6,56),(.41,4,3.4,43)]
            if L==2: pat=[(0,0,1.86,68),(.55,1,1.37,55),(1.03,3,.88,56)]
            event(bass,st,root,L-.23,66 if st!=28 else 69)
        else:
            pat=[(0,0,1.31,72),(.51,1,1.05,57),(1.01,2,.77,57),
                 (1.49,3,.89,66),(1.54,4,.84,50),(2.03,1,.75,55),
                 (2.51,2,.73,57),(3.01,3,.91,63),(3.49,1,.41,51)]
            event(bass,st,root,1.29,70)
            if L==4:
                event(bass,st+1.51,root+7,.39,57)
                event(bass,st+2,root,1.09,67)
                event(bass,st+3.52,root+12,.37,47)
            else:
                event(bass,st+1.51,root+7,.38,55)
        for b,k,d,v in pat:
            if b<L: event(plucks,st+b,notes[k],min(d,L-b-.015),v)
    if busy:
        for st in (16,20,24):
            for off,v in [(0,84),(1.5,64),(2,74),(3.5,60)]:
                if off==3.5 and st!=20: continue
                event(kit,st+off,36,.32,v)
            for off in (1.025,3.025): event(kit,st+off,38,.27,59)
            for i in range(8):
                event(kit,st+i*.5+.018*(i%2),42,.18,[43,59,42,57,44,62,39,58][i])
        event(kit,28,36,.33,73)
    return [lead,plucks,bass,kit]

def var(n):
    s=bytes([n&127])
    while n>127:
        n>>=7
        s=bytes([(n&127)|128])+s
    return s
def chunk(name,payload):
    return name+struct.pack('>I',len(payload))+payload
def midi(path,tracks):
    raw=[chunk(b'MTrk',b'\0\xff\x51\x03'+round(beat*1e6).to_bytes(3,'big')+b'\0\xff\x58\x04\x04\x02\x18\x08'+var(32*ppq)+b'\xff\x2f\0')]
    for seq,ch,prog,label,volume,pan in zip(tracks,[0,1,2,9],[4,24,33,0],[b'Melody',b'Nylon',b'Bass',b'Drums'],[106,85,80,80],[64,48,64,68]):
        if not seq: continue
        track=b'\0\xff\x03'+var(len(label))+label+bytes([0,192+ch,prog,0,176+ch,7,volume,0,176+ch,10,pan])
        evs=[]
        for s,p,d,v in seq:
            evs.extend([(s,144+ch,p,v),(s+d,128+ch,p,0)])
        tm=0
        for t,kind,p,v in sorted(evs):
            track+=var(t-tm)+bytes([kind,p,v])
            tm=t
        raw.append(chunk(b'MTrk',track+var(32*ppq-tm)+b'\xff\x2f\0'))
    path.write_bytes(chunk(b'MThd',struct.pack('>HHH',1,len(raw),ppq))+b''.join(raw))
    return raw[1]

def tone(part,p,d,v,rng):
    hz=440*2**((p-69)/12)
    a=v/90
    t=np.arange(round(sr*(d+[1.15,.56,.26,.36][part])))/sr
    w=t*hz*2*np.pi
    r=np.maximum(t-d,0)
    noise=rng.standard_normal(len(t))
    if part==0:
        env=(1-np.exp(-t/.005)) * np.exp(-t*(.84+.00065*hz)-r/.17)
        phi=w+.011*np.sin(t*30)+.035*np.exp(-t*32)
        y=.70*np.sin(phi+.46*a*np.exp(-t*5)*np.sin(2*phi))
        y+=.15*np.sin(w*1.0019)+.15*np.sin(w*.9983)
        y+=.29*np.sin(w*2.0009)*np.exp(-t*1.1)
        y+=.085*np.sin(w*3.002)*np.exp(-t*3)+.105*a*np.sin(w*4.013)*np.exp(-t*6)
        y+=.06*a*np.sin(w*6.05)*np.exp(-t*18)
        return .235*y*env*a**1.55
    if part==1:
        y=0
        for h,amp in enumerate([1,.62,.31,.094,-.09,-.109,-.066,.037,.063,.042,.025],1):
            y+=amp*np.sin(w*h*(1+.000042*h*h)-.14*h*np.exp(-t*45))*np.exp(-t*(1.49+.155*h**1.55))
        y+=.095*np.sin(2*np.pi*192*t)*np.exp(-t*24)+.055*noise*np.exp(-t*150)
        return .14*a**1.3*y*(1-np.exp(-t/.002))*np.exp(-r/.077)
    if part==2:
        phi=w-.07*np.exp(-t*30)
        y=np.sin(phi)+.36*np.sin(2*phi)*np.exp(-t*1.22)+.14*np.sin(3*phi)*np.exp(-t*3)+.08*np.sin(4*phi)*np.exp(-t*6)
        return .235*a*y*(1-np.exp(-t/.009))*np.exp(-.6*t-r/.049)
    if p==36:
        y=np.sin(2*np.pi*(50*t+2.5*(1-np.exp(-48*t))))+.039*noise*np.exp(-t*220)
        return .26*a*y*(1-np.exp(-t/.001))*np.exp(-t*14)
    if p==38:
        y=np.sin(2*np.pi*(189*t+.51*(1-np.exp(-78*t))))*np.exp(-t*27)
        band=np.convolve(noise,np.ones(5)/5,'same')-np.convolve(noise,np.ones(18)/18,'same')
        y+=1.13*band*(np.exp(-t*24)+.48*np.exp(-np.abs(t-.014)*190))
        return .162*a*y*(1-np.exp(-t/.001))
    return .053*a**1.8*np.diff(noise,prepend=0)*np.exp(-t*24)*(1-np.exp(-t/.003))

def mix(tracks):
    dry=np.zeros((n,2))
    send=np.zeros((n,2))
    for k,seq in enumerate(tracks):
        for tick,p,d,v in seq:
            t=round(tick/ppq*beat*sr)
            x=tone(k,p,d/ppq*beat,v,np.random.default_rng(tick*128+p))
            pan=[.0,-.23+.009*(p-50),0,.21 if p==42 else 0][k]
            part=x[:,None]*np.sqrt([1-pan,1+pan])
            dry[t:t+len(x)]+=part
            send[t:t+len(x)]+=part*[.19,.13,.023,.081][k]
    # A short, causal stereo room, with fixed early reflections.
    for c in range(2):
        rng=np.random.default_rng(928+c)
        t=np.arange(int(sr*1.82))/sr
        ir=rng.normal(size=len(t))*np.exp(-t*4.4)*(1-np.exp(-t*52))*(t>.021)
        ir/=np.linalg.norm(ir)
        for delay,gain in [(.029,.39),(.054,.27),(.106,.18),(.314,.20)]:
            ir[int((delay+c*.013)*sr)]+=gain
        size=2**math.ceil(math.log2(n+len(t)))
        dry[:,c]+=np.fft.irfft(np.fft.rfft(ir,size)*np.fft.rfft(send[:,c],size),size)[:n]
    dry[-sr//2:]*=np.linspace(1,0,sr//2)[:,None]
    return dry

a,b=arrange(False),arrange(True)
assert a[0]==b[0]
assert all([e for e in x if e[0]<16*ppq]==[e for e in y if e[0]<16*ppq] for x,y in zip(a,b))
assert midi(out/'a.mid',a)==midi(out/'b.mid',b)
sounds=[mix(a),mix(b)]
scale=.86/max(abs(x).max() for x in sounds)
for name,x in zip(['a','b'],sounds):
    x=np.rint(scale*x*32767).astype('<i2')
    print(name,'peak',abs(x).max(),'rms',np.sqrt(np.mean((x.astype(float).reshape(-1,sr*2*2))**2,axis=1)).round(0) if n%(sr*2)==0 else np.std(x),len(lead))
    with wave.open(str(out/(name+'.wav')),'wb') as f:
        f.setparams((2,2,sr,0,'NONE',''))
        f.writeframes(x.tobytes())
with wave.open(str(out/'a.wav')) as f, wave.open(str(out/'b.wav')) as g:
    assert f.readframes(sr*10)==g.readframes(sr*10)
    assert f.readframes(sr*10)!=g.readframes(sr*10)
    print('verified: identical first 4 measures, distinct second half')

stems = out / 'stems'
stems.mkdir(exist_ok=True)
for i, name in enumerate(['electric-piano', 'nylon-guitar', 'electric-bass', 'drums']):
    audio = mix([track if idx == i else [] for idx, track in enumerate(b)])
    with wave.open(str(stems / (name + '.wav')), 'wb') as f:
        f.setparams((2, 2, sr, 0, 'NONE', ''))
        f.writeframes(np.rint(audio * scale * 32767).astype('<i2').tobytes())
