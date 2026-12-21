const Coach=(()=>{
  // SwiftF0 and YIN share a 10 ms grid. Keep the local energy for segmentation.
  function fuse(local,rows,engine){
    if(!Array.isArray(rows)||Math.abs(rows.length-local.frames.length)>3||
      rows.some(r=>!Array.isArray(r)||r.length!==3||!r.every(Number.isFinite)))
      throw Error('SwiftF0 帧与当前音频不匹配');
    const gate=Math.max(.0006,.045*Math.max(...rows.map(r=>r[2])));
    let x=0,y=0;
    const frames=local.frames.map(({time,rms,pitch:yin,confidence},i)=>{
      const [p,c,r]=rows[i]||[0,0,0];
      const reliable=c>=.7&&r>gate&&p>38.5&&p<83.25;
      let pitch=null;
      if(reliable) pitch=yin&&Math.abs(p-yin)<1?(p+yin)/2:p;
      else if(c>=.4) pitch=yin;
      if(pitch){
        x+=Math.cos(2*Math.PI*pitch);
        y+=Math.sin(2*Math.PI*pitch);
      }
      return {time,rms,pitch,confidence:reliable?c:confidence};
    });
    // Circular mean of fractional semitones, half correction (at most 25 cents).
    const offset=Math.atan2(y,x)/(4*Math.PI);
    for(const f of frames)if(f.pitch)f.pitch-=offset;
    const notes=engine.segment(frames);
    return notes.length?notes:local.notes;
  }

  // Estimate a constant pulse and subdivision phase. A short fragment can be ambiguous.
  function beat(notes){
    if(notes.length<5||notes.at(-1).start-notes[0].start<1.5)return null;
    const candidates=[];
    for(let bpm=50;bpm<=180;bpm++){
      const step=60/bpm;
      let x=0,y=0,a=0,b=0;
      for(const note of notes){
        const t=2*Math.PI*note.start/step;
        x+=Math.cos(2*t); y+=Math.sin(2*t);
        a+=Math.cos(t); b+=Math.sin(t);
      }
      const strength=Math.hypot(x,y)/notes.length;
      const score=strength+.28*Math.hypot(a,b)/notes.length-.22*Math.abs(Math.log2(bpm/96));
      const phase=step*Math.atan2(y,x)/(4*Math.PI);
      candidates.push({bpm,step,phase,score,strength});
    }
    candidates.sort((a,b)=>b.score-a.score);
    const best=candidates[0];
    const other=candidates.find(c=>Math.abs(c.bpm-best.bpm)>best.bpm*.06);
    const near=t=>best.phase+Math.round((t-best.phase)/(best.step/2))*best.step/2;
    const first=near(notes[0].start);
    const clear=best.strength>=.42&&best.score-other.score>.05;
    return {...best,first,clear};
  }
  function snapped(notes,grid){
    if(!grid||!grid.clear)return notes;
    const half=grid.step/2;
    const copy=notes.map(n=>({...n}));
    for(let i=0;i<copy.length;i++){
      const n=copy[i],prev=copy[i-1];
      const target=grid.phase+Math.round((n.start-grid.phase)/half)*half;
      const delta=target-n.start;
      if(Math.abs(delta)>.09||target<0||target>n.end-.08||prev&&target<prev.start+.08)continue;
      n.start=target;
      if(prev)prev.end=Math.min(prev.end,target);
    }
    return copy;
  }
  // A disagreement is a listening prompt, never a claim that the singer was wrong.
  function proposals(notes,local,grid){
    const options=[];
    const timing=snapped(notes,grid);
    const changes=notes.map((n,i)=>Math.abs(n.start-timing[i].start));
    const count=changes.filter(t=>t>.01).length;
    if(count)options.push({kind:'timing',notes:timing,count,index:changes.indexOf(Math.max(...changes))});
    notes.forEach((note,index)=>{
      const overlap=n=>Math.min(n.end,note.end)-Math.max(n.start,note.start);
      const alt=local.find(n=>overlap(n)>.6*Math.max(n.end-n.start,note.end-note.start));
      if(!alt||alt.pitch===note.pitch)return;
      const changed=notes.map(n=>({...n}));
      changed[index].pitch=alt.pitch;
      options.push({kind:'pitch',notes:changed,index});
    });
    return options;
  }
  return {fuse,beat,snapped,proposals};
})();
if(typeof module!=='undefined')module.exports=Coach;
