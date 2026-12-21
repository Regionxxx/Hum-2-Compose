const test=require('node:test');
const assert=require('node:assert/strict');
const Pitch=require('../studio/pitch.js');
const Music=require('../studio/music.js');

const demo=Pitch.analyze(Pitch.demo(),44100).notes;
const tune=[60,64,67,69,67,64,62,60,62,65,69,67,64,62,60];
const flow=Music.arrange(demo,96,'flow');
const beat=Music.arrange(demo,96,'beat');

test('detect synthetic melody with vibrato and preserve onset times',()=>{
  assert.deepEqual(demo.map(n=>n.pitch),tune);
  demo.forEach((n,i)=>assert.ok(Math.abs(n.start-(.075+i*.625))<.035));
});

test('silence, white noise and input limits',()=>{
  const blank=new Float32Array(16000);
  assert.deepEqual(Pitch.analyze(blank,16000).notes,[]);
  let seed=403;
  const noise=blank.map(()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648-1)*.1);
  assert.deepEqual(Pitch.analyze(noise,16000).notes,[]);
  assert.throws(()=>Pitch.analyze(new Float32Array(31*16000),16000));
  assert.throws(()=>Pitch.analyze(blank,4000));
});

test('two equal notes separated by silence, different rates and registers',()=>{
  for(const sr of [16000,44100,48000])for(const pitch of [40,55,67,79]){
    const w=2*Math.PI*440*2**((pitch-69)/12)/sr;
    const data=Float32Array.from({length:sr},(_,i)=>i>.4*sr&&i<.6*sr?0:.18*Math.sin(i*w));
    assert.deepEqual(Pitch.analyze(data,sr).notes.map(n=>n.pitch),[pitch,pitch]);
  }
});

test('changing arrangement leaves the lead intact, even after tempo changes',()=>{
  assert.deepEqual(flow.tracks[0],beat.tracks[0]);
  assert.equal(flow.tracks[3].length,0);
  assert.ok(beat.tracks[3].length>0);
  for(const bpm of [50,96,171,180]){
    const plan=Music.arrange(demo,bpm,'beat');
    for(const [i,n] of plan.tracks[0].entries()){
      assert.equal(n.p,tune[i]);
      assert.ok(Math.abs(n.t*60/bpm/480-demo[i].start)<.0013);
    }
    for(const n of plan.tracks.flat())assert.ok(n.end<=plan.stop&&n.end>n.t);
  }
});

function readTracks(plan){
  const file=Buffer.from(Music.midi(plan));
  assert.equal(file.toString('ascii',0,4),'MThd');
  assert.equal(file.readUInt16BE(12),480);
  let ptr=14;
  const tracks=[];
  while(ptr<file.length){
    assert.equal(file.toString('ascii',ptr,ptr+4),'MTrk');
    const len=file.readUInt32BE(ptr+4);
    ptr+=8;
    tracks.push(file.subarray(ptr,ptr+len));
    ptr+=len;
  }
  assert.equal(ptr,file.length);
  assert.equal(file.readUInt16BE(10),tracks.length);
  return tracks;
}

test('MIDI conductor, melody, instrument and drum track boundaries',()=>{
  const a=readTracks(flow),b=readTracks(beat);
  assert.equal(a.length,4);assert.equal(b.length,5);
  assert.deepEqual(a[1],b[1]);
  assert.ok(b[4].includes(0x99));
});

test('stereo WAV, headroom, temporary solo and committed mute',()=>{
  const stems=Music.render(beat,10);
  const levels=[1,.85,.8,.7];
  const full=Music.mix(stems,levels);
  const solo=Music.mix(stems,levels,0);
  assert.notDeepEqual(solo,full);
  assert.deepEqual(solo,Music.mix(stems,[1,0,0,0]));
  assert.deepEqual(full,Music.mix(stems,levels));
  assert.ok(full.every(a=>a.every(v=>Math.abs(v)<1)));
  const bytes=Buffer.from(Music.wav(full));
  assert.equal(bytes.toString('ascii',8,12),'WAVE');
  assert.equal(bytes.readUInt16LE(22),2);
  assert.equal(bytes.readUInt32LE(24),44100);
  assert.equal(bytes.readUInt32LE(40),full[0].length*4);
  assert.equal(bytes.length,full[0].length*4+44);
});
