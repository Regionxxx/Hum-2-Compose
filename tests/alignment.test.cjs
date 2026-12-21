const test=require('node:test');
const assert=require('node:assert/strict');
const Pitch=require('../studio/pitch.js');
const Music=require('../studio/music.js');
const {metrics,decode}=require('../tools/humtrans/compare.cjs');

const frames=Array.from({length:80},(_,i)=>({
  time:i*.01+.016,pitch:60.1,rms:.4,confidence:.9
}));

test('a renewed attack separates repeated pitches but a shallow dip does not',()=>{
  const dip=amount=>frames.map((f,i)=>({...f,rms:Math.abs(i-40)<=2?amount:f.rms}));
  assert.equal(Pitch.segment(dip(.32)).length,1);
  const notes=Pitch.segment(dip(.04));
  assert.deepEqual(notes.map(n=>n.pitch),[60,60]);
  assert.ok(notes[0].end<=notes[1].start);
  assert.ok(Math.abs(notes[1].start-.44)<.045);
});

test('suppress unvoiced frames and avoid octave errors at note edges',()=>{
  const rows=frames.map((f,i)=>[i<2||i>=78?72:60,.81,.1]);
  assert.deepEqual(decode(rows,.85),[]);
  assert.deepEqual(decode(rows,.8).map(n=>n.pitch),[60]);
  assert.deepEqual(Pitch.segment([]),[]);
});

test('relative time tolerates leading silence, preserves drift and distinguishes octaves',()=>{
  const ref=[{start:0,end:.5,pitch:60},{start:.6,end:.9,pitch:62}];
  const shifted=ref.map(n=>({...n,start:n.start+.3,end:n.end+.3}));
  assert.equal(metrics(ref,shifted).relative100,2);
  assert.equal(metrics(ref,shifted).absolute100,0);
  shifted[1].pitch+=12;
  assert.equal(metrics(ref,shifted).relative100,1);
  assert.equal(metrics(ref,shifted).class100,2);
  shifted[1].start+=.15;
  assert.equal(metrics(ref,shifted).class100,1);
  assert.equal(metrics(ref,[]).relative100,0);
});

test('export aligns every track and both PCM channels without changing playback',()=>{
  const plan=Music.arrange([{pitch:62,start:.5,end:1.7}],120,'beat');
  const before=structuredClone(plan);
  const aligned=Music.fromFirstNote(plan);
  assert.equal(aligned.stop,plan.stop-480);
  assert.equal(aligned.chords[0].t,0);
  for(const [i,track] of aligned.tracks.entries()){
    assert.equal(track[0].t,0);
    track.forEach((n,j)=>{
      assert.equal(n.t,plan.tracks[i][j].t-480);
      assert.equal(n.end,plan.tracks[i][j].end-480);
    });
  }
  const audio=Music.mix(Music.render(plan,2),[1,1,1,1]);
  const trimmed=Music.trimMix(plan,audio);
  trimmed.forEach((channel,i)=>assert.deepEqual(channel,audio[i].slice(Music.sr/2)));
  assert.deepEqual(plan,before);
  assert.notDeepEqual(Music.midi(plan),Music.midi(aligned));
});
