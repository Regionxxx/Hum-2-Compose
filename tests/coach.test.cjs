const test=require('node:test');
const assert=require('node:assert/strict');
const Coach=require('../studio/coach.js');
const Pitch=require('../studio/pitch.js');
const phrase=(bpm,count=12)=>Array.from({length:count},(_,i)=>({
  start:.12+i*60/bpm,end:.12+(i+.75)*60/bpm,pitch:60+i%5
}));

test('beat inference follows note spacing and refuses short fragments',()=>{
  for(const bpm of [72,96,120,145]){
    const grid=Coach.beat(phrase(bpm));
    assert.equal(grid.bpm,bpm);
    assert.ok(Math.abs(grid.first-.12)<.001);
  }
  assert.equal(Coach.beat([]),null);
  assert.equal(Coach.beat(phrase(96,4)),null);
});

test('dual engine combines close estimates, keeps weak-frame fallback and rejects invalid input',()=>{
  const frames=Array.from({length:50},(_,i)=>({time:.016+.01*i,rms:.3,pitch:60.1,confidence:.9}));
  const local={frames,notes:Pitch.segment(frames)};
  const rows=(pitch,c)=>frames.map(()=>[pitch,c,.3]);
  assert.equal(Coach.fuse(local,rows(61.8,.9),Pitch)[0].pitch,62);
  assert.equal(Coach.fuse(local,rows(61.8,.5),Pitch)[0].pitch,60);
  assert.equal(Coach.fuse(local,rows(60.3,.9),Pitch)[0].pitch,60);
  assert.equal(Coach.fuse(local,rows(62,.1),Pitch),local.notes);
  assert.throws(()=>Coach.fuse(local,[],Pitch));
  assert.throws(()=>Coach.fuse(local,rows(NaN,.9),Pitch));
});

test('timing preview preserves pitch, source, bounds, minimum duration and ordering',()=>{
  const {notes}=Pitch.analyze(Pitch.demo(44100,true),44100);
  const before=structuredClone(notes),grid=Coach.beat(notes);
  const [option]=Coach.proposals(notes,notes,grid);
  assert.equal(option.kind,'timing');
  assert.equal(grid.bpm,96);
  assert.ok(option.count>=5);
  assert.deepEqual(notes,before);
  option.notes.forEach((n,i)=>{
    assert.equal(n.pitch,notes[i].pitch);
    assert.ok(n.start>=0&&n.end-n.start>=.07999);
    assert.ok(Math.abs(n.start-notes[i].start)<=.090001);
    if(i)assert.ok(n.start>=option.notes[i-1].end);
  });
  assert.equal(Coach.snapped(notes,{...grid,clear:false}),notes);
});

test('pitch proposal changes one aligned note and leaves rhythm and other notes intact',()=>{
  const notes=phrase(96),local=structuredClone(notes);
  local[4].pitch++;
  const options=Coach.proposals(notes,local,null);
  assert.equal(options.length,1);
  assert.equal(options[0].index,4);
  assert.deepEqual(options[0].notes,local);
  assert.notDeepEqual(notes,local);
  local[4].end=local[4].start+.01;
  assert.deepEqual(Coach.proposals(notes,local,null),[]);
});
