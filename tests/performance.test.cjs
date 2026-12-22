const test=require('node:test');
const assert=require('node:assert/strict');
const Music=require('../studio/music.js');
const samples=require('../studio/samples.js');
Music.installSamples(samples);
const notes=[{pitch:60,start:.2,end:.5},{pitch:62,start:.68,end:1},{pitch:64,start:1.55,end:2}];

test('manual gap controls change one release and cannot cross the next attack',()=>{
  const changed=Music.bridge(notes,0,.16);
  assert.ok(Math.abs(changed[0].end-.52)<1e-8);
  assert.equal(notes[0].end,.5);
  assert.deepEqual(changed.slice(1),notes.slice(1));
  assert.equal(Music.bridge(notes,0,-1)[0].end,notes[1].start);
  assert.equal(Music.bridge(notes,0,2)[0].end,.26);
  assert.deepEqual(Music.bridge(notes,2,0),notes);
});
test('legato preserves longer rests and never reorders, moves or retunes a note',()=>{
  const result=Music.bridge(notes,null,0);
  assert.deepEqual(result,[{...notes[0],end:.68},...notes.slice(1)]);
  assert.deepEqual(Music.bridge(result,null,0),result);
});
test('speed changes tempo but preserves all MIDI tracks and changes WAV alignment proportionally',()=>{
  const base=Music.arrange(notes,100,'beat');
  const fast=Music.atRate(base,1.25);
  assert.equal(fast.bpm,125);
  assert.equal(base.bpm,100);
  assert.deepEqual(fast.tracks,base.tracks);
  const bytes=Buffer.from(Music.midi(fast));
  const pos=bytes.indexOf(Buffer.from([255,81,3]))+3;
  assert.equal(bytes.readUIntBE(pos,3),480000);
  const audio=Music.render(fast,2/1.25);
  assert.ok(Math.abs(audio[0].length/Music.sr-1.92)<.0001);
  assert.equal(audio[0].length-Music.trimMix(fast,audio)[0].length,Math.round(Music.sr*.16));
  assert.throws(()=>Music.atRate(base,0));
});

test('all six voices retain a strong A4 component across playback speeds',()=>{
  assert.deepEqual(Object.keys(samples),['0','1','2','4']);
  function power(x,f){
    let a=0,b=0;
    for(let i=4000;i<24000;i++){
      const t=i*2*Math.PI*f/Music.sr;
      a+=x[i]*Math.sin(t);b+=x[i]*Math.cos(t);
    }
    return a*a+b*b;
  }
  for(let voice=0;voice<6;voice++){
    const plan={...Music.arrange([{pitch:69,start:0,end:1}],96,'solo'),voice};
    const render=rate=>Music.render(Music.atRate(plan,rate),0)[0];
    const original=render(1),slow=render(.5),fast=render(1.75);
    assert.deepEqual(original.slice(0,24000),fast.slice(0,24000));
    assert.deepEqual(original.slice(0,24000),slow.slice(0,24000));
    assert.ok(power(original,440)>Math.max(power(original,415.3),power(original,466.16))*5,Music.voices[voice].name);
  }
});
test('every sample has a usable loop region and long notes remain finite',()=>{
  for(const bank of Object.values(samples))for(const [,data] of bank)assert.ok(atob(data).length>24500);
  for(const id of Object.keys(samples)){
    const long={...Music.arrange([{pitch:70,start:0,end:5}],120,'solo'),voice:+id};
    const audio=Music.render(long,0)[0];
    assert.ok(audio.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
    assert.ok(audio.slice(4*Music.sr).some(v=>Math.abs(v)>.0001));
  }
});
