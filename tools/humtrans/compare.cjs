const fs = require('node:fs');
const path = require('node:path');
const {performance} = require('node:perf_hooks');
const {createInterface} = require('node:readline');
const {hits,catalogFor} = require('./evaluate.cjs');
const Pitch = require('../../studio/pitch.js');
const Benchmark = require('../../studio/benchmark.js');
const readWave = require('../read-wave.cjs');

function relative(notes) {
  return notes.map(n=>({...n,start:n.start-notes[0].start}));
}

function metrics(ref, found) {
  const a=relative(ref), b=relative(found);
  const exact=(x,y)=>x.pitch===y.pitch;
  return {
    reference:ref.length, detected:found.length,
    raw50:Benchmark.measure(ref,found).hits,
    absolute100:hits(ref,found,100,exact),
    relative50:hits(a,b,50,exact),
    relative100:hits(a,b,100,exact),
    class100:hits(a,b,100,(x,y)=>(x.pitch-y.pitch)%12===0),
    onset100:hits(a,b,100,()=>true)
  };
}

function decode(rows, threshold) {
  const gate=Math.max(.0006,.045*rows.reduce((v,r)=>Math.max(v,r[2]),0));
  return Pitch.segment(rows.map(([pitch,confidence,rms],i)=>({
    time:.016+i*.01, confidence, rms,
    pitch:rms>gate && confidence>=threshold && pitch>=38.5 && pitch<=83.25 ? pitch : null
  })));
}

async function compare(scores,source,thresholds,engine) {
  const catalog=catalogFor(scores);
  const totals=thresholds.map(()=>({}));
  const seen=new Set();
  function record(key,notes,i,seconds) {
    const counts=metrics(scores[key],notes);
    if(thresholds.length===1){
      const query=Benchmark.match(notes,catalog);
      const id=key.split('_').slice(1,3).join('_');
      const [first,second]=query.ranked;
      counts.unique=Number(first.id===id && first.score>second.score);
      counts.accepted=Number(!!query.id);
      counts.correct=Number(query.id===id);
    }
    counts.seconds=seconds;
    const total=totals[i];
    for(const [k,v] of Object.entries(counts)) total[k]=(total[k]??0)+v;
  }
  if(engine){
    for(const key of Object.keys(scores)){
      if(!/^[FM]\d{2}_\d{4}_\d{4}_\d+(?:_[UD]+)?$/.test(key)) throw Error('Invalid key');
      const {signal,sr}=readWave(path.join(source,key+'.wav'));
      const start=performance.now();
      const {notes}=engine.analyze(signal,sr);
      record(key,notes,0,(performance.now()-start)/1000);
      seen.add(key);
    }
  } else {
    for await(const line of createInterface({input:fs.createReadStream(source)})){
      const [key,seconds,rows]=JSON.parse(line);
      if(!Object.hasOwn(scores,key)||seen.has(key)) throw Error('Unexpected or duplicate recording');
      seen.add(key);
      thresholds.forEach((t,i)=>{
        const start=performance.now();
        const notes=decode(rows,t);
        record(key,notes,i,seconds+(performance.now()-start)/1000);
      });
    }
  }
  if(seen.size!==Object.keys(scores).length) throw Error('Incomplete recording set');
  return totals.map((t,i)=>{
    const f1={};
    for(const k of ['raw50','absolute100','relative50','relative100','class100','onset100']){
      f1[k]=+(200*t[k]/(t.reference+t.detected)).toFixed(3);
    }
    return {threshold:thresholds[i],count:seen.size,...t,f1};
  });
}

if(require.main===module){
  const [labels,source,mode,...params]=process.argv.slice(2);
  const engine=mode==='yin' ? (params.length?require(path.resolve(params[0])):Pitch) : null;
  const thresholds=engine?[null]:[mode,...params].map(Number);
  if(!engine && !thresholds.every(t=>t>=0&&t<=1)) throw Error('Expected threshold(s) or yin');
  compare(JSON.parse(fs.readFileSync(labels,'utf8')),source,thresholds,engine)
    .then(output=>console.log(JSON.stringify(output)));
}
module.exports={metrics,decode,compare};
