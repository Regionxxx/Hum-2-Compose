const Music=(()=>{
  const sr=44100, ppq=480, channels=[0,1,2,9];
  const names=['Melody','Guitar','Bass','Drums'];
  const tick=(sec,bpm)=>Math.round(sec*bpm*ppq/60);
  const toSec=(ticks,bpm)=>ticks*60/(ppq*bpm);

  function arrange(notes,bpm,style,patterns){
    if(!notes.length || bpm<50 || bpm>180 || !Number.isFinite(bpm)) throw Error('请检查音符和速度');
    const lead=notes.map(n=>({p:n.pitch,t:tick(n.start,bpm),end:tick(n.end,bpm),v:87}));
    const tracks=[lead,[],[],[]];
    const stop=lead[lead.length-1].end;
    const first=lead[0].t;
    const chords=[];
    if(style==='solo')return {bpm,tracks,stop,chords};
    const [guitar,bass,drums]=patterns??(style==='flow'?['arp','hold','off']:['strum','walk','groove']);
    const add=(k,t,len,p,v)=>{if(t<stop)tracks[k].push({t,end:Math.min(stop,t+len),p,v})};
    // Select a major/minor triad for each pair of beats by note overlap.
    let prev=-1;
    for(let t=first;t<stop;t+=2*ppq){
      const active=lead.filter(n=>n.end>t && n.t<t+2*ppq);
      if(!active.length)continue;
      let best=-Infinity,root,third;
      for(let r=0;r<12;r++)for(const q of [4,3]){
        let score=r===prev?40:0;
        for(const n of active){
          const d=(n.p-r+12)%12;
          const overlap=Math.min(t+960,n.end)-Math.max(t,n.t);
          score+=overlap*(d===0?1.1:d===q||d===7?1:[1,6,11].includes(d)?-.55:0);
        }
        if(score>best){best=score;root=r;third=q}
      }
      prev=root;
      chords.push({root,third,t});
      const low=33+(root+3)%12, shape=[low+12,low+12+third,low+19,low+24];
      if(guitar==='arp'){
        shape.forEach((p,i)=>add(1,t+i*240,425,p,70-i*4));
      }else if(guitar==='strum'){
        for(const offset of [0,360,720])shape.slice(0,3).forEach((p,i)=>add(1,t+offset+i*8,160,p,offset?55:69));
      }
      if(bass==='hold')add(2,t,870,low,76);
      else if(bass==='walk'){
        add(2,t,410,low,84);add(2,t+600,235,low+7,61);
      }
      if(drums==='pulse'){
        add(3,t,125,36,62);add(3,t+480,75,42,50);
      }else if(drums==='groove'){
        add(3,t,145,36,98);add(3,t+480,120,38,72);
        for(let i=0;i<4;i++)add(3,t+240*i,68,42,i%2?39:56);
      }
    }
    return {bpm,tracks,stop,chords};
  }

  // Harmonic spectra, attack, decay, vibrato and General MIDI program per voice.
  const voices=[
    {name:'钢琴',en:'Piano',gm:0,attack:.005,decay:1.1,vib:0,partials:[1,.54,.23,.13,.07,.1,.06,.03]},
    {name:'木吉他',en:'Acoustic Guitar',gm:24,attack:.003,decay:2.6,vib:0,partials:[.86,.63,.16,.09,.26,.19,.05,.09,.06]},
    {name:'小提琴',en:'Violin',gm:40,attack:.074,decay:.13,vib:.006,partials:[.68,.53,.45,.24,.2,.17,.18,.16,.1,.09,.04,.07]},
    {name:'竹笛',en:'Bamboo Flute',gm:77,attack:.038,decay:.23,vib:.004,partials:[1,.12,.17,.035,.02]},
    {name:'萨克斯',en:'Saxophone',gm:65,attack:.026,decay:.19,vib:.003,partials:[.62,.72,.3,.4,.13,.09,.1,.03]},
    {name:'合成器',en:'Synth Lead',gm:80,attack:.015,decay:.42,vib:.001,partials:[1,0,.34,0,.2,0,.14,0,.1]}
  ];
  const tables=new Map();
  let bank={};
  function installSamples(data){bank=data}
  function decode(entry){
    if(entry[2])return entry[2];
    const bytes=atob(entry[1]);
    const data=new Float32Array(bytes.length);
    for(let j=0;j<data.length;j++){
      const z=bytes.charCodeAt(j)/127.5-1;
      data[j]=Math.sign(z)*(256**Math.abs(z)-1)/255;
    }
    entry[2]=data;
    return data;
  }
  function sampledTone(x,start,d,p,v,id){
    const entry=bank[id].reduce((a,b)=>Math.abs(a[0]-p)<=Math.abs(b[0]-p)?a:b);
    const source=decode(entry),step=22050/sr*2**((p-entry[0])/12);
    const pluck=id<2,fade=2600,stop=source.length-2,loop=stop-22050;
    const read=t=>{
      const k=Math.floor(t);
      return source[k]+(source[k+1]-source[k])*(t-k);
    };
    let index=0;
    for(let j=0;j<(d+.30)*sr&&start+j<x.length;j++){
      const t=j/sr;
      let sample=read(index);
      if(index>=stop-fade){
        const offset=index-(stop-fade);
        sample+=(read(loop+offset)-sample)*offset/fade;
      }
      const env=Math.min(1,t*400)*Math.exp(-Math.max(0,t-d)*(pluck?19:26));
      const sustain=pluck?Math.exp(-Math.max(0,t*step*2-2)*1.45):1;
      x[start+j]+=sample*env*sustain*v/100;
      index+=step;
      if(index>=stop)index-=stop-loop-fade;
    }
  }
  function table(id,limit){
    const key=id+':'+limit;
    if(tables.has(key))return tables.get(key);
    const v=voices[id],data=new Float32Array(4096);
    for(let j=0;j<data.length;j++){
      for(let h=1;h<=limit;h++)
        data[j]+=v.partials[h-1]*Math.sin(2*Math.PI*h*j/data.length+h*h*.17);
    }
    tables.set(key,data);
    return data;
  }
  function leadTone(x,start,d,w,v,id){
    const spec=voices[id],wave=table(id,Math.min(spec.partials.length,Math.floor(Math.PI*sr*.96/w)));
    let phase=0,seed=37,prev=0;
    const pluck=id<2;
    for(let j=0;j<(d+.30)*sr&&start+j<x.length;j++){
      const u=j/sr;
      const attack=Math.min(1,u/Math.min(spec.attack,d*.45));
      const envelope=attack*Math.exp(-spec.decay*u-Math.max(0,u-d)*(pluck?20:32));
      phase+=w/sr*(1+spec.vib*Math.min(1,u*4)*Math.sin(35*u));
      const p=phase*4096/(2*Math.PI);
      let tone=wave[p&4095];
      if(pluck){
        const bright=Math.exp(-u*(id?7:3));
        tone=tone*bright+(1-bright)*(.77*Math.sin(phase)+.28*Math.sin(2.002*phase));
        tone+=.15*Math.sin(phase*(id?3.012:1.003));
      }
      if(id===5)tone=.8*tone+.22*wave[Math.floor(p*1.006)&4095]+.14*Math.sin(phase*2);
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      prev=.74*prev+.26*(seed/2147483648-1);
      tone+=prev*(id===3?.12:id===2?.05:.02)*(.5+2*Math.exp(-u*60));
      x[start+j]+=(id===3?.215:id===5?.245:.31)*envelope*tone*v/100;
    }
  }
  function render(plan,duration){
    const len=Math.ceil(sr*(Math.max(duration,toSec(plan.stop,plan.bpm))+.32));
    return plan.tracks.map((events,k)=>{
      const x=new Float32Array(len);
      for(const {p,t,end,v} of events){
        const start=Math.round(sr*toSec(t,plan.bpm)),d=toSec(end-t,plan.bpm);
        const w=2*Math.PI*440*2**((p-69)/12);
        if(k===0&&plan.voice!=null){
          if(bank[plan.voice])sampledTone(x,start,d,p,v,plan.voice);
          else leadTone(x,start,d,w,v,plan.voice);
          continue;
        }
        let state=17+t,prev=0;
        for(let j=0;j<(d+.30)*sr && start+j<len;j++){
          const u=j/sr,a=w*u;
          let val;
          if(k===3){
            state=(Math.imul(1664525,state)+1013904223)>>>0;
            const noise=state/2147483648-1;
            val=p===36?.21*Math.sin(310*u+14*(1-Math.exp(-55*u)))*Math.exp(-16*u):
                p===38?.17*(noise+.45*Math.sin(1160*u))*Math.exp(-22*u):
                .066*(noise-prev)*Math.exp(-47*u);
            prev=noise;
          }else{
            const envelope=Math.min(1,u*(k===1?250:90))*Math.exp(-Math.max(0,u-d)*24);
            if(k===0)val=.27*envelope*(Math.sin(a+.4*Math.sin(2*a)*Math.exp(-5*u))+.15*Math.sin(2.001*a))*Math.exp(-.62*u);
            if(k===1)val=.115*envelope*(Math.sin(a)+.44*Math.sin(2*a)+.21*Math.sin(3*a))*Math.exp(-3.6*u);
            if(k===2)val=.20*envelope*(Math.sin(a)+.22*Math.sin(2*a))*Math.exp(-1.25*u);
          }
          x[start+j]+=val*v/100;
        }
      }
      return x;
    });
  }

  function mix(stems,levels,solo=-1){
    const left=new Float32Array(stems[0].length),right=new Float32Array(left.length);
    stems.forEach((x,i)=>{
      const gain=solo!==-1&&solo!==i?0:levels[i]*.76;
      const pan=[0,-.21,0,.14][i]||0;
      for(let j=0;j<x.length;j++){
        left[j]+=x[j]*gain*(1-pan);
        right[j]+=x[j]*gain*(1+pan);
      }
    });
    return [left,right];
  }

  function wav(audio){
    const count=audio[0].length,channels=audio.length,bytes=count*channels*2;
    const data=new Uint8Array(44+bytes),view=new DataView(data.buffer);
    const label=(at,s)=>data.set(Array.from(s,c=>c.charCodeAt(0)),at);
    const u32=(at,v)=>view.setUint32(at,v,true),u16=(at,v)=>view.setUint16(at,v,true);
    label(0,'RIFF');u32(4,bytes+36);label(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,channels);
    u32(24,sr);u32(28,sr*2*channels);u16(32,channels*2);u16(34,16);label(36,'data');u32(40,bytes);
    let pos=44;
    for(let i=0;i<count;i++)for(const x of audio){
      view.setInt16(pos,Math.round(32767*Math.min(1,Math.max(-1,x[i]))),true);pos+=2;
    }
    return data;
  }

  function midi({bpm,tracks,stop,voice}){
    const chars=s=>Array.from(s,c=>c.charCodeAt(0));
    const vlq=n=>{const a=[n&127];while(n>>=7)a.unshift((n&127)|128);return a};
    const chunk=bytes=>[...chars('MTrk'),0,0,bytes.length>>8,bytes.length&255,...bytes];
    const tempo=Math.round(60000000/bpm);
    const end=t=>[...vlq(stop-t),255,47,0];
    const chunks=[chunk([0,255,81,3,tempo>>16,tempo>>8,tempo,0,255,88,4,4,2,24,8,...end(0)])];
    tracks.forEach((events,k)=>{
      if(!events.length)return;
      const ch=channels[k],eventsByTime=[],name=chars(names[k]);
      const bytes=[0,255,3,name.length,...name,0,192+ch,[voices[voice]?.gm??4,24,33,0][k]];
      for(const n of events)eventsByTime.push([n.t,144+ch,n.p,n.v],[n.end,128+ch,n.p,0]);
      let last=0;
      for(const [time,type,p,v] of eventsByTime.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
        bytes.push(...vlq(time-last),type,p,v);last=time;
      }
      chunks.push(chunk([...bytes,...end(last)]));
    });
    return new Uint8Array([...chars('MThd'),0,0,0,6,0,1,0,chunks.length,1,224,...chunks.flat()]);
  }
  // Keep playback and the editable score on the recording timeline.
  function fromFirstNote(plan){
    const offset=plan.tracks[0][0].t;
    const shift=n=>({...n,t:n.t-offset,end:n.end-offset});
    return {...plan,stop:plan.stop-offset,tracks:plan.tracks.map(track=>track.map(shift)),
      chords:plan.chords.map(c=>({...c,t:c.t-offset}))};
  }
  function trimMix(plan,audio){
    const offset=Math.round(sr*toSec(plan.tracks[0][0].t,plan.bpm));
    return audio.map(channel=>channel.subarray(offset));
  }
  // Keep the score in recording seconds and MIDI ticks. Tempo changes the event
  // clock before rendering, never the sample rate of the resulting audio.
  function atRate(plan,rate){
    if(!Number.isFinite(rate)||rate<.5||rate>1.75)throw Error('不支持的演奏速度');
    return {...plan,bpm:plan.bpm*rate};
  }
  function bridge(notes,index,gap){
    return notes.map((n,i)=>{
      const next=notes[i+1];
      if(!next||index!==null&&i!==index)return {...n};
      if(index===null&&(next.start-n.end>.35+1e-8||next.start<=n.end))return {...n};
      const end=Math.min(next.start,Math.max(Math.min(n.end,n.start+.06),next.start-gap));
      return {...n,end};
    });
  }
  return {arrange,render,mix,wav,midi,sr,fromFirstNote,trimMix,voices,installSamples,atRate,bridge};
})();
if(typeof module!=="undefined")module.exports=Music;
