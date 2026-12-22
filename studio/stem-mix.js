'use strict';
// Pure stereo math shared by the browser, WAV writer and regression tests.
const StemMix=(()=>{
  const rate=44100, block=rate*7.5, overlap=rate*.75;
  const groups={scnet:['vocals','drums','bass','other'],htdemucs_6s:['vocals','drums','bass','guitar','piano','other']};
  function* slices(frames){
    if(!Number.isInteger(frames)||frames<rate/2)throw RangeError('录音至少需要半秒。');
    for(let start=0;;start+=block-overlap){
      const end=Math.min(frames,start+block);
      // The final prediction gets full left context even for a tiny tail.
      yield {start,end,from:Math.max(0,end-block)};
      if(end===frames)return;
    }
  }
  function stitch(target,source,{start,end,from}){
    if(source.length!==end-from||end>target.length)throw Error('音轨长度不一致，请重试。');
    const n=start?overlap:0;
    for(let i=0;i<n;i++){
      const w=(i+1)/(n+1);
      target[start+i]+=(source[start-from+i]-target[start+i])*w;
    }
    target.set(source.subarray(start-from+n),start+n);
  }
  function coefficients(tracks,selected=[],original=false){
    const out=new Array(tracks.length+1).fill(0);
    if(original){out[0]=1;return out}
    if(selected.length){
      for(const i of selected)out[i+1]=tracks[i].gain;
      return out;
    }
    const values=tracks.map(t=>t.muted?0:t.gain);
    // Follow the second-highest fader for x - sum(stems). Moving just one fader
    // edits that source only. Leaving one active track gives exactly its solo.
    const base=[...values].sort((a,b)=>b-a)[1]||0;
    return [base,...values.map(v=>v-base)];
  }
  function render(channels,coeffs,start,out){
    out.fill(0);
    for(let k=0;k<coeffs.length;k++){
      const g=coeffs[k];if(!g)continue;
      const src=channels[k];
      for(let i=0;i<out.length;i++)out[i]+=src[start+i]*g;
    }
    return out;
  }
  // Keep input unity unless the exact current mix would overflow.
  async function peakGain(stereo,coeffs,alive=()=>true){
    let peak=1;
    const frames=stereo[0][0].length, scratch=new Float32Array(65536);
    let last=performance.now();
    for(let start=0;start<frames;start+=scratch.length){
      if(!alive())return null;
      const buf=scratch.subarray(0,Math.min(scratch.length,frames-start));
      for(const channel of stereo){
        render(channel,coeffs,start,buf);
        for(let i=0;i<buf.length;i++)peak=Math.max(peak,Math.abs(buf[i]));
      }
      if(performance.now()-last>16){await new Promise(resolve=>setTimeout(resolve,0));last=performance.now()}
    }
    return 1/peak;
  }
  async function wav(stereo,coeffs,gain,onProgress=()=>{}){
    const frames=stereo[0][0].length;
    const raw=new ArrayBuffer(44+frames*4),view=new DataView(raw);
    function tag(at,s){for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i))}
    tag(0,'RIFF');view.setUint32(4,raw.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');
    view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,2,true);
    view.setUint32(24,rate,true);view.setUint32(28,rate*4,true);
    view.setUint16(32,4,true);view.setUint16(34,16,true);
    tag(36,'data');view.setUint32(40,frames*4,true);
    const scratch=new Float32Array(65536);
    let last=performance.now();
    for(let start=0;start<frames;start+=scratch.length){
      const buf=scratch.subarray(0,Math.min(scratch.length,frames-start));
      for(let c=0;c<2;c++){
        render(stereo[c],coeffs,start,buf);
        for(let i=0;i<buf.length;i++){
          const v=Math.round(buf[i]*gain*32768);
          view.setInt16(44+4*(start+i)+c*2,Math.max(-32768,Math.min(32767,v)),true);
        }
      }
      if(performance.now()-last>20){
        onProgress((start+buf.length)/frames);
        await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();
      }
    }
    onProgress(1);
    return raw;
  }
  return {rate,groups,slices,stitch,coefficients,render,peakGain,wav};
})();
if(typeof module!=='undefined')module.exports=StemMix;
