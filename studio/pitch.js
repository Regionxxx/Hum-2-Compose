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
    return {notes:segment(frames),frames};
  }
  // Frames are centered 10 ms apart. Pitch is fractional MIDI or absent.
  function segment(frames,opt={}){
    const {radius=5, jump=.92, minFrames=10, valley=.55, join=.06, snap=true, trim=.2}=opt;

    const smooth=frames.map((f,i)=>{
      const a=frames.slice(Math.max(0,i-radius),i+radius+1).filter(x=>x.pitch);
      return a.length>radius?median(a.map(x=>x.pitch)):null;
    });
    const energy=frames.map(f=>f.energy??f.rms);
    const peak=Math.max(...energy);
    const mean=i=>(energy[i-1]+energy[i]+energy[i+1])/3;
    // Require sustained energy on both sides of a repeated note's attack.
    const attacks=new Set();
    let last=-9;
    for(let i=7;i<frames.length-7;i++){
      if(i-last<8 || energy[i]>energy[i-1] || energy[i]>=energy[i+1])continue;
      const floor=Math.min(mean(i-6),mean(i+6));
      if(floor<peak*.05 || mean(i)>floor*valley)continue;
      if(!smooth[i-5]||!smooth[i+5]||Math.abs(smooth[i-5]-smooth[i+5])>.72)continue;
      attacks.add(i); last=i;
    }
    const groups=[];
    let group=[];
    function flush(){
      if(group.length>=minFrames){
        const start=group[0],end=group.at(-1);
        const margin=Math.floor(group.length*trim);
        const middle=group.slice(margin,group.length-margin);
        const pitch=Math.round(median(middle.map(i=>smooth[i])));
        const confidence=median(middle.map(i=>frames[i].confidence||0));
        const prev=groups.at(-1);
        const separated=prev&&Array.from(attacks).some(i=>i>prev.end&&i<=start);
        if(prev && !separated && pitch===prev.pitch && (start-prev.end-1)*.01<join)prev.end=end;
        else groups.push({start,end,pitch,confidence});
      }
      group=[];
    }
    for(let i=0;i<smooth.length;i++){
      if(attacks.has(i))flush();
      if(!smooth[i]){flush();continue}
      if(group.length){
        const center=median(group.slice(-22).map(k=>smooth[k]));
        if(Math.abs(center-smooth[i])>jump || Math.abs(smooth[group[0]]-smooth[i])>1.65)flush();
      }
      group.push(i);
    }
    flush();
    const notes=[];
    for(const g of groups){
      let a=g.start;
      const prev=notes.at(-1);
      // Refine the smoothed onset without moving into the previous note.
      if(snap&&a>3){
        const threshold=.25*Math.max(...energy.slice(a,a+7));
        while(a>g.start-4 && energy[a-1]>threshold && (!prev||frames[a-1].time>prev.end))a--;
        while(a<g.start+2&&energy[a]<threshold)a++;
      }
      const start=Math.max(prev?prev.end:0,frames[a].time-.005);
      notes.push({start,end:frames[g.end].time+.005,pitch:g.pitch,confidence:g.confidence});
    }
    return notes;
  }
  // Deterministic synthetic voiced phrase, never used as transcription output.
  function demo(sr=44100,uneven=false){
    const data=new Float32Array(sr*10);
    const pitches=[60,64,67,69,67,64,62,60,62,65,69,67,64,62,60];
    pitches.forEach((p,i)=>{
      const duration=i===14?1.1:(uneven ? .46 : .525);
      const delay=uneven?[0,.065,0,-.06,0][i%5]:0;
      const start=Math.floor(sr*(.075+i*.625+delay));
      let phase=0;
      for(let j=0;j<duration*sr;j++){
        const t=j/sr;
        const hz=440*2**((p-69+.12*Math.sin(31*t)-.45*Math.exp(-42*t))/12);
        phase+=2*Math.PI*hz/sr;
        data[start+j]=.40*Math.min(1,t*22,(duration-t)*14)*
          (Math.sin(phase)+.32*Math.sin(2*phase)+.14*Math.sin(3*phase));
      }
    });
    return data;
  }
  return {analyze,demo,segment};
})();
if(typeof module!=="undefined") module.exports=Pitch;
