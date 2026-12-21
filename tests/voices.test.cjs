const test=require('node:test');
const assert=require('node:assert/strict');
const Music=require('../studio/music.js');
const Pitch=require('../studio/pitch.js');
const Notation=require('../studio/notation.js');

const notes=[60,64,67].map((pitch,i)=>({pitch,start:i*.7,end:i*.7+.6}));
test('switching instruments preserves notes, durations and accompaniment',()=>{
  const plan=Music.arrange(notes,96,'beat');
  const before=structuredClone(plan);
  const waves=new Set();
  const base=Music.render(plan,2.2);
  for(let voice=0;voice<Music.voices.length;voice++){
    const render=Music.render({...plan,voice},2.2);
    assert.deepEqual(render.slice(1),base.slice(1));
    assert.ok(render[0].every(v=>Number.isFinite(v)&&Math.abs(v)<1));
    waves.add(render[0].slice(1000,1010).join(','));
    assert.deepEqual(Pitch.analyze(render[0],Music.sr).notes.map(n=>n.pitch),[60,64,67]);
  }
  assert.equal(waves.size,6);
  assert.deepEqual(plan,before);
});
test('solo MIDI switches only the program and retains every note event',()=>{
  const plan=Music.arrange(notes,96,'solo');
  const base=Buffer.from(Music.midi(plan));
  const program=base.indexOf(Buffer.from([0,192,4]))+2;
  assert.ok(program>1);
  for(const [voice,spec] of Music.voices.entries()){
    const midi=Buffer.from(Music.midi({...plan,voice}));
    assert.equal(midi[program],spec.gm);
    midi[program]=4;
    assert.deepEqual(midi,base);
  }
});
test('staff spacing and duration mapping handle sharps, octaves and dotted beats',()=>{
  assert.deepEqual([60,61,62,65,72].map(n=>Notation.diatonic(n)-Notation.diatonic(60)),[0,0,1,3,7]);
  assert.deepEqual([.23,.51,.73,.99,1.51,1.97].map(Notation.rhythm),[.25,.5,.75,1,1.5,2]);
});
