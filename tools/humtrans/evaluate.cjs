// Usage: node tools/humtrans/evaluate.cjs recordings/humtrans > report.json
const fs=require('node:fs');
const path=require('node:path');
const readWave=require('../read-wave.cjs');
const Pitch=require('../../studio/pitch.js');
const B=require('../../studio/benchmark.js');
const segment=k=>k.split('_').slice(1,3).join('_');

// Maximum number of ordered one-to-one matches, without time correction.
function hits(ref,got,ms,condition){
  const dp=new Uint16Array(got.length+1);
  for(const n of ref){
    let prev=0;
    for(let i=0;i<got.length;i++){
      const old=dp[i+1],p=got[i];
      const ok=Math.abs(p.start-n.start)*1000<=ms+1e-7 && condition(n,p);
      dp[i+1]=Math.max(dp[i],old,prev+Number(ok));
      prev=old;
    }
  }
  return dp[got.length];
}

function evaluate(key,ref,found,catalog){
  const r=B.measure(ref,found);
  const query=B.match(found,catalog);
  const result={key,segment:segment(key),reference:ref.length,detected:found.length,
    top1:query.ranked[0].id===segment(key),accepted:!!query.id,correct:query.id===segment(key),
    tie:query.ranked[0].score===query.ranked[1].score,
    originalHits:r.hits,missing:r.missing,extra:r.extra,wrong:r.wrong};
  // Diagnostic only: use the answer key to estimate a single constant delay.
  // Never apply this shift to the reported unadjusted metrics.
  let best=-1,delay=0;
  for(let ms=-1500;ms<=1500;ms+=25){
    const shifted=found.map(n=>({start:n.start-ms/1000,pitch:n.pitch}));
    const count=hits(ref,shifted,50,(a,b)=>(a.pitch-b.pitch)%12===0);
    if(count>best || (count===best && Math.abs(ms)<Math.abs(delay))){
      best=count;delay=ms;
    }
  }
  result.delay=delay;
  const shifted=found.map(n=>({start:n.start-delay/1000,pitch:n.pitch}));
  result.oracleOctave50=best;
  result.oracleExact50=hits(ref,shifted,50,(a,b)=>a.pitch===b.pitch);
  result.oracleOctave100=hits(ref,shifted,100,(a,b)=>(a.pitch-b.pitch)%12===0);
  for(const ms of [50,100,150]){
    result['onset'+ms]=hits(ref,found,ms,()=>true);
    result['exact'+ms]=hits(ref,found,ms,(a,b)=>a.pitch===b.pitch);
    result['octave'+ms]=hits(ref,found,ms,(a,b)=>(a.pitch-b.pitch)%12===0);
    result['near'+ms]=hits(ref,found,ms,(a,b)=>Math.abs(a.pitch-b.pitch)<=1);
  }
  return result;
}
function catalogFor(scores){
  const catalog=new Map();
  for(const [k,ref] of Object.entries(scores)){
    const id=segment(k);
    if(!catalog.has(id)) catalog.set(id,{id,title:id,pitches:ref.map(n=>n.pitch)});
  }
  return [...catalog.values()];
}
function summarize(rows){
  const sum=k=>rows.reduce((a,r)=>a+Number(r[k]),0);
  const n=sum('reference'),d=sum('detected');
  const metrics={};
  for(const key of Object.keys(rows[0]).filter(k=>/^(originalHits|onset|exact|octave|oracle|near)/.test(k))){
    const correct=sum(key);
    metrics[key]={correct,precision:correct/d,recall:correct/n,f1:2*correct/(n+d)};
  }
  return {files:rows.length,segments:new Set(rows.map(r=>r.segment)).size,
    singers:new Set(rows.map(r=>r.key.split('_')[0])).size,reference:n,detected:d,
    top1:sum('top1'),ties:sum('tie'),accepted:sum('accepted'),correct:sum('correct'),missing:sum('missing'),
    uniqueCorrect:rows.filter(r=>r.top1&&!r.tie).length,
    medianOracleDelayMs:rows.map(r=>r.delay).sort((a,b)=>a-b)[Math.floor(rows.length/2)],
    extra:sum('extra'),wrong:sum('wrong'),metrics};
}
function run(root){
  const scores=JSON.parse(fs.readFileSync(path.join(root,'scores.json'),'utf8'));
  const catalog=catalogFor(scores);
  const rows=[];
  for(const [key,ref] of Object.entries(scores)){
    if(!/^[FM]\d{2}_\d{4}_\d{4}_\d+(?:_[UD]+)?$/.test(key))throw Error('Unexpected sample key');
    const {signal,sr}=readWave(path.join(root,'wav_data_sync_with_midi',key+'.wav'));
    const found=Pitch.analyze(signal,sr).notes;
    rows.push(evaluate(key,ref,found,catalog));
    if(rows.length%100===0)console.error(rows.length,'recordings processed');
  }
  if(rows.length!==769||catalog.length!==55)throw Error('Unexpected evaluation set');
  console.log(JSON.stringify(summarize(rows),null,2));
}
if(require.main===module)run(process.argv[2]);
module.exports={catalogFor,evaluate,summarize,hits};
