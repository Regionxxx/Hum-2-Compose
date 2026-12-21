// Monophonic pitch estimation. All public times are seconds.
const Pitch = (() => {
  const rate = 8000, hop = 80, span = 256, limit = 112;
  function downsample(samples, sr) {
    if (sr < rate) throw Error("请使用采样率至少 8 kHz 的录音");
    const ratio = sr / rate;
    const out = new Float32Array(Math.floor(samples.length / ratio));
    for (let i = 0; i < out.length; i++) {
      const left = i * ratio, right = left + ratio;
      let sum = 0;
      for (let j = Math.floor(left); j < right && j < samples.length; j++) {
        sum += samples[j] * (Math.min(right, j+1) - Math.max(left,j));
      }
      out[i] = sum / ratio;
    }
    // Remove DC and attenuate low-frequency rumble.
    for (let i=1, prev=out[0]; i<out.length; i++) {
      const v=out[i];
      out[i]=v-prev+.96*out[i-1];
      prev=v;
    }
    return out;
  }

  // YIN cumulative mean normalized difference with sub-sample refinement.
  function frequency(x, start, diff) {
    let total = 0;
    for (let lag=1; lag<=limit; lag++) {
      let sum=0;
      for (let k=start; k<start+span; k++) {
        const d=x[k]-x[k+lag];
        sum+=d*d;
      }
      total+=sum;
      diff[lag]=total ? sum*lag/total : 1;
    }
    for (let lag=8; lag<limit; lag++) {
      if (diff[lag]>.19) continue;
      while (lag<limit && diff[lag+1]<diff[lag]) lag++;
      if (lag===limit) return null;
      const a=diff[lag-1], b=diff[lag], c=diff[lag+1];
      const offset=(a-c)/(2*(a+c-2*b)||1);
      const hz=rate/(lag+Math.max(-.5,Math.min(.5,offset)));
      return {pitch:69+12*Math.log2(hz/440), confidence:1-b};
    }
    return null;
  }

  function median(arr) {
    arr.sort((a,b)=>a-b);
    return arr[Math.floor(arr.length/2)];
  }

  function analyze(samples, sr) {
    if (!samples.length || samples.length/sr>30.001) throw Error("请选取 30 秒以内的非空片段");
    const x=downsample(samples,sr);
    const diff=new Float32Array(limit+1), frames=[];
    let peak=0;
    for(let i=0; i+span+limit<=x.length; i+=hop){
      let power=0;
      for(let j=i;j<i+span;j++) power+=x[j]*x[j];
      const rms=Math.sqrt(power/span);
      peak=Math.max(rms,peak);
      frames.push({time:(i+span/2)/rate, rms});
    }
    frames.forEach((f,i)=>{
      if(f.rms>Math.max(.0006,.045*peak)) Object.assign(f,frequency(x,i*hop,diff));
    });
    const smooth=frames.map((f,i)=>{
      const window=frames.slice(Math.max(0,i-3),i+4).filter(v=>v.pitch);
      return window.length>=4?median(window.map(v=>v.pitch)):null;
    });
    const notes=[];
    let group=[];
    function finish(){
      if(group.length>=8) {
        const midi=median(group.map(i=>smooth[i]));
        const start=Math.max(0,frames[group[0]].time-.005);
        const end=frames[group[group.length-1]].time+.005;
        const note={start,end,pitch:Math.round(midi),confidence:median(group.map(i=>frames[i].confidence||0))};
        const prev=notes[notes.length-1];
        if(prev && prev.pitch===note.pitch && start-prev.end<.055) prev.end=end;
        else notes.push(note);
      }
      group=[];
    }
    for(let i=0;i<smooth.length;i++){
      if(smooth[i]==null){finish();continue}
      if(group.length){
        const center=median(group.slice(-20).map(k=>smooth[k]));
        if(Math.abs(center-smooth[i])>.78 || Math.abs(smooth[group[0]]-smooth[i])>1.35) finish();
      }
      group.push(i);
    }
    finish();
    return {notes,frames};
  }

  // Deterministic synthetic voiced phrase, never used as transcription output.
  function demo(sr=44100){
    const data=new Float32Array(sr*10);
    const pitches=[60,64,67,69,67,64,62,60,62,65,69,67,64,62,60];
    pitches.forEach((p,i)=>{
      const duration=i===14?1.1:.525;
      let phase=0;
      for(let j=0;j<duration*sr;j++){
        const t=j/sr;
        const hz=440*2**((p-69+.12*Math.sin(31*t)-.45*Math.exp(-42*t))/12);
        phase+=2*Math.PI*hz/sr;
        data[Math.floor(sr*(.075+i*.625))+j]=.40*Math.min(1,t*22,(duration-t)*14)*
          (Math.sin(phase)+.32*Math.sin(2*phase)+.14*Math.sin(3*phase));
      }
    });
    return data;
  }
  return {analyze,demo};
})();
if(typeof module!=="undefined") module.exports=Pitch;
