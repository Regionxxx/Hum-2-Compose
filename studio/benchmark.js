// Scores use MIDI pitch and quarter-note lengths. No recording is bundled.
const Benchmark = (() => {
  const songs = [
    {id:'star', title:'小星星', bpm:100,
      pitches:[60,60,67,67,69,69,67,65,65,64,64,62,62,60],
      beats:[1,1,1,1,1,1,2,1,1,1,1,1,1,2]},
    {id:'tigers', title:'两只老虎', bpm:112,
      pitches:[60,62,64,60,60,62,64,60,64,65,67,64,65,67,67,69,67,65,64,60],
      beats:[1,1,1,1,1,1,1,1,1,1,2,1,1,2,.5,.5,.5,.5,1,1]},
    {id:'birthday',title:'生日快乐',bpm:96,
      pitches:[60,60,62,60,65,64,60,60,62,60,67,65,60,60,72,69,65,64,62],
      beats:[.75,.25,1,1,1,2,.75,.25,1,1,1,2,.75,.25,1,1,1,1,2]}
  ];
  const cases = [
    {id:'plain', title:'分音'},
    {id:'low',title:'低八度 · 慢速',shift:-12,speed:.84},
    {id:'fast',title:'升三度 · 快速',shift:4,speed:1.19},
    {id:'noise',title:'颤音和底噪',vibrato:.34,noise:.025},
    {id:'joined',title:'短间隙连唱',gap:.018}
  ];

  function score(song,options={}){
    let start=.25;
    return song.pitches.map((pitch,i)=>{
      const length=song.beats[i]*60/song.bpm/(options.speed||1);
      const gap=Math.min(options.gap??.105,length*.32);
      const note={pitch:pitch+(options.shift||0),start,end:start+length-gap};
      start+=length;
      return note;
    });
  }

  function synth(notes,options={},sr=44100){
    const pcm=new Float32Array(Math.ceil((notes.at(-1).end+.25)*sr));
    let seed=4967;
    for(const n of notes){
      let phase=0;
      const len=n.end-n.start;
      for(let i=0;i<len*sr;i++){
        const t=i/sr;
        const p=n.pitch+(options.vibrato??.09)*Math.sin(31*t)-.4*Math.exp(-60*t);
        phase+=2*Math.PI*440*2**((p-69)/12)/sr;
        pcm[Math.round(n.start*sr)+i]=.32*Math.min(1,t/.025,(len-t)/.032)*
          (Math.sin(phase)+.45*Math.sin(2*phase)+.16*Math.sin(3*phase));
      }
    }
    if(options.noise)for(let i=0;i<pcm.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      pcm[i]+=options.noise*(seed/2147483648-1);
    }
    return pcm;
  }

  // Time-aware edit alignment for annotated inputs. Do not shift key or tempo.
  function measure(expected,found){
    const n=expected.length,m=found.length;
    const cost=Array.from({length:n+1},()=>new Float64Array(m+1));
    const op=Array.from({length:n+1},()=>new Uint8Array(m+1));
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      if(!i||!j){cost[i][j]=i+j;op[i][j]=i?1:2;continue}
      const ref=expected[i-1],got=found[j-1];
      const timing=Math.abs(ref.start-got.start);
      const sub=timing>.2?Infinity:cost[i-1][j-1]+(ref.pitch===got.pitch?0:1)+timing*4;
      const del=cost[i-1][j]+1,ins=cost[i][j-1]+1;
      cost[i][j]=Math.min(sub,del,ins);
      op[i][j]=sub===cost[i][j]?0:del===cost[i][j]?1:2;
    }
    const rows=[];
    let missing=0,extra=0,wrong=0,hits=0,onset=0,length=0;
    for(let i=n,j=m;i||j;){
      const action=op[i][j];
      if(action===1){missing++;rows.push({ref:expected[--i],status:'漏音'});continue}
      if(action===2){extra++;rows.push({got:found[--j],status:'多音'});continue}
      const ref=expected[--i],got=found[--j];
      const dt=got.start-ref.start,dl=(got.end-got.start)-(ref.end-ref.start);
      onset+=Math.abs(dt);length+=Math.abs(dl);
      let status='命中';
      if(got.pitch!==ref.pitch){wrong++;status='错音'}
      else if(Math.abs(dt)>.05)status='起音偏移';
      else hits++;
      rows.push({ref,got,status,dt,dl});
    }
    const paired=n-missing;
    return {reference:n,detected:m,hits,missing,extra,wrong,
      f1:n+m?2*hits/(n+m):null,
      onsetMs:paired?Math.round(1000*onset/paired):null,
      durationMs:paired?Math.round(1000*length/paired):null,rows:rows.reverse()};
  }

  // Separate query-by-humming baseline: compare pitch sequences in any global key.
  function match(found,catalog=songs){
    const pitches=found.map(n=>n.pitch);
    const ranked=catalog.map(song=>{
      const a=song.pitches;
      let best=Infinity,shift=0;
      for(let k=-24;k<=24;k++){
        let prev=Array.from({length:a.length+1},(_,i)=>i);
        for(let i=0;i<pitches.length;i++){
          const next=[i+1];
          for(let j=0;j<a.length;j++)next.push(Math.min(
            prev[j+1]+1,next[j]+1,prev[j]+Number(a[j]+k!==pitches[i])));
          prev=next;
        }
        if(prev[a.length]<best){best=prev[a.length];shift=k}
      }
      return {id:song.id,title:song.title,score:1-best/Math.max(a.length,pitches.length),shift};
    }).sort((x,y)=>y.score-x.score);
    const accepted=ranked.length>0 && ranked[0].score>=.7 && ranked[0].score-(ranked[1]?.score??0)>=.1;
    return {id:accepted?ranked[0].id:null,ranked};
  }
  return {songs,cases,score,synth,measure,match};
})();
if(typeof module!=='undefined')module.exports=Benchmark;
