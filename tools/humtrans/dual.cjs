const fs=require('node:fs'),path=require('node:path');
const {createInterface}=require('node:readline');
const Coach=require('../../studio/coach.js');
const Pitch=require('../../studio/pitch.js');
const Benchmark=require('../../studio/benchmark.js');
const readWave=require('../read-wave.cjs');
const {metrics}=require('./compare.cjs');
const {catalogFor}=require('./evaluate.cjs');

async function run(root,cache,valid=false){
  const read=file=>JSON.parse(fs.readFileSync(path.join(root,file+'.json'),'utf8'));
  const scores=read(valid?'valid':'scores'),bpms=read(valid?'valid-bpm':'bpm');
  const catalog=catalogFor(scores),seen=new Set();
  const beat={fixed96:0,estimated:0,correct:0,clear:0,clearCorrect:0,withFallback:0};
  const summary={beat,dual:{},preview:{},changedClips:0,changedOnsets:0,improved:0,worse:0,equal:0,
    pitchAdvice:{clips:0,options:0,improved:0,worse:0,equal:0,hits:0}};
  for await(const line of createInterface({input:fs.createReadStream(cache)})){
    const [key,,rows]=JSON.parse(line);
    if(seen.has(key)||!Object.hasOwn(scores,key)||!(bpms[key]>0)||!/^[FM]\d{2}_\d{4}_\d{4}_\d+(?:_[UD]+)?$/.test(key))throw Error('Invalid sample');
    seen.add(key);
    const {signal,sr}=readWave(path.join(root,valid?'valid-wav':'wav_data_sync_with_midi',key+'.wav'));
    const local=Pitch.analyze(signal,sr);
    const notes=Coach.fuse(local,rows,Pitch);
    const grid=Coach.beat(notes);
    const advice=Coach.proposals(notes,local.notes,grid);
    const preview=advice.find(a=>a.kind==='timing')?.notes??notes;
    const correct=b=>Number(Math.abs(b/bpms[key]-1)<=.04);
    beat.fixed96+=correct(96);
    beat.withFallback+=correct(grid?.clear?grid.bpm:96);
    if(grid){
      beat.estimated++;
      beat.correct+=correct(grid.bpm);
      if(grid.clear){beat.clear++;beat.clearCorrect+=correct(grid.bpm)}
    }
    const changed=preview.filter((n,i)=>Math.abs(n.start-notes[i].start)>.000001).length;
    summary.changedClips+=Number(changed>0);
    summary.changedOnsets+=changed;
    // Pitch/order are identical for both versions, so retrieve only once.
    const {ranked,id}=Benchmark.match(notes,catalog);
    const expected=key.split('_').slice(1,3).join('_');
    const m=metrics(scores[key],notes),p=metrics(scores[key],preview);
    const pitch=advice.filter(a=>a.kind==='pitch');
    const all=notes.slice();
    for(const a of pitch)all[a.index]=a.notes[a.index];
    const alt=metrics(scores[key],all);
    const counts=summary.pitchAdvice;
    counts.clips+=Number(pitch.length>0);
    counts.options+=pitch.length;
    counts.hits+=alt.relative100;
    if(pitch.length)counts[alt.relative100>m.relative100?'improved':alt.relative100<m.relative100?'worse':'equal']++;
    summary[p.relative100>m.relative100?'improved':p.relative100<m.relative100?'worse':'equal']++;
    for(const [out,counts] of [[summary.dual,m],[summary.preview,p]]){
      counts.unique=Number(ranked[0].score>ranked[1].score&&ranked[0].id===expected);
      counts.accepted=Number(!!id);
      counts.correct=Number(id===expected);
      for(const [k,v] of Object.entries(counts))out[k]=(out[k]||0)+v;
    }
  }
  if(seen.size!==Object.keys(scores).length||seen.size!==(valid?150:769))throw Error('Incomplete set');
  summary.count=seen.size;
  for(const out of [summary.dual,summary.preview]){
    out.f1={};
    for(const key of ['raw50','absolute100','relative50','relative100','class100','onset100'])
      out.f1[key]=+(200*out[key]/(out.reference+out.detected)).toFixed(3);
  }
  console.log(JSON.stringify(summary,null,2));
}
run(process.argv[2],process.argv[3],process.argv[4]==='--valid');
