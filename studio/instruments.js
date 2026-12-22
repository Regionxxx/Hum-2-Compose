'use strict';
// Keep musical hypotheses separate from the actual, editable source buffers.
const InstrumentScan=(()=>{
  const names={accordion:'手风琴',banjo:'班卓琴',bass:'贝斯',cello:'大提琴',clarinet:'单簧管',
    drums:'鼓组',flute:'长笛',guitar:'吉他',mallet_percussion:'槌击乐器',mandolin:'曼陀林',
    organ:'风琴',piano:'钢琴',saxophone:'萨克斯',synthesizer:'合成器',trombone:'长号',
    trumpet:'小号',ukulele:'尤克里里',violin:'小提琴'};
  const rate=44100;
  function windows(length){
    if(length<2*rate)return [];
    const count=Math.ceil(length/(10*rate)),at=i=>Math.floor(i*length/count);
    return Array.from({length:count},(_,i)=>[at(i),at(i+1)]);
  }
  function prepare(mix,tracks,[start,end]){
    const n=end-start,pcm=new Float32Array(n*2);
    const audio=name=>tracks.find(t=>t.name===name).audio;
    function energy(buffer,destination){
      const l=buffer.getChannelData(0),r=buffer.getChannelData(1);
      let sum=0;
      for(let i=start;i<end;i++){
        if(destination!==undefined)pcm[destination+i-start]=(l[i]+r[i])*.5;
        sum+=l[i]*l[i]+r[i]*r[i];
      }
      return sum;
    }
    const total=energy(mix,0);
    energy(audio('other'),n);
    const relative=name=>total?Math.sqrt(energy(audio(name))/total):0;
    return {pcm,power:{bass:relative('bass'),drums:relative('drums')}};
  }
  function candidates(rows,total){
    const results=[];
    for(const [key,label] of Object.entries(names)){
      let best=0,at=0,hits=0;
      for(const {scores,power,start} of rows){
        if(!scores[key])continue;
        const [mix,other=0]=scores[key];
        let score=mix>=.15?Math.max(mix,other):mix;
        // The dedicated rhythm stems are useful even if the mix tags miss them.
        // At lower relative RMS require tag support. Never count cymbals twice.
        if(key==='drums'||key==='bass'){
          const tag=key==='drums'?Math.max(mix,scores.cymbals?.[0]||0):mix;
          if(power[key]<.1)continue;
          score=Math.max(tag,2.5*power[key]);
        }
        if(score<.50)continue;
        hits++;
        if(score>best){at=start/rate;best=score}
      }
      if(hits&&(total<=2||hits>=2||best>=.75))results.push({key,label,at,hits});
    }
    return results.sort((a,b)=>b.hits-a.hits||a.at-b.at);
  }
  return {windows,prepare,candidates};
})();
if(typeof module!=='undefined')module.exports=InstrumentScan;
