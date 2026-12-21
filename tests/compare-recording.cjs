// Optional local scoring of a manually annotated recording. No uploads.
const fs=require('node:fs');
const Pitch=require('../studio/pitch.js');
const B=require('../studio/benchmark.js');

const [file,labels]=process.argv.slice(2);
if(!file)throw Error('Usage: node tests/compare-recording.cjs input.wav [notes.json]');
const data=fs.readFileSync(file);
if(data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WAVE')
  throw Error('Expected WAV');
let pcm,fmt;
for(let i=12;i+8<=data.length;){
  const size=data.readUInt32LE(i+4);
  const key=data.toString('ascii',i,i+4);
  if(i+8+size>data.length)throw Error('Truncated WAV');
  if(key==='fmt ')fmt=data.subarray(i+8,i+8+size);
  if(key==='data')pcm=data.subarray(i+8,i+8+size);
  i+=8+size+(size%2);
}
if(!fmt||fmt.length<16||!pcm||fmt.readUInt16LE(0)!==1||fmt.readUInt16LE(14)!==16)
  throw Error('Expected 16-bit PCM WAV');
const channels=fmt.readUInt16LE(2),sr=fmt.readUInt32LE(4);
if(![1,2].includes(channels)||pcm.length%(2*channels)||sr<8000||sr>192000||pcm.length>60*channels*sr)
  throw Error('Expected <=30s, mono or stereo, 8–192 kHz');
const signal=new Float32Array(pcm.length/(2*channels));
for(let i=0;i<signal.length;i++)for(let c=0;c<channels;c++)
  signal[i]+=pcm.readInt16LE(2*(i*channels+c))/(channels*32768);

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
