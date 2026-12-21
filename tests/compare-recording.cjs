// Optional local scoring of a manually annotated recording. No uploads.
const fs=require('node:fs');
const Pitch=require('../studio/pitch.js');
const B=require('../studio/benchmark.js');

const [file,labels]=process.argv.slice(2);
if(!file)throw Error('Usage: node tests/compare-recording.cjs input.wav [notes.json]');
const {signal,sr}=require('../tools/read-wave.cjs')(file);
const found=Pitch.analyze(signal,sr).notes;
const report={match:B.match(found),found};
if(labels){
  const truth=JSON.parse(fs.readFileSync(labels,'utf8'));
  if(!Array.isArray(truth)||!truth.length||truth.length>1000)throw Error('Expected a nonempty note array');
  let prev=0;
  for(const {pitch,start,end} of truth){
    if(!Number.isInteger(pitch)||pitch<0||pitch>127||!Number.isFinite(start)||!Number.isFinite(end)||
       start<prev||end<=start||end>signal.length/sr+.001)throw Error('Invalid pitch or time in reference');
    prev=end;
  }
  report.measure=B.measure(truth,found);
}
console.log(JSON.stringify(report,null,2));
