const test=require('node:test');
const assert=require('node:assert/strict');
const B=require('../studio/benchmark.js');
const Pitch=require('../studio/pitch.js');
const Music=require('../studio/music.js');

// Independent reader for the fixed SMF writer in studio/music.js.
function melody(bytes){
  const data=Buffer.from(bytes);
  assert.equal(data.readUInt16BE(12),480);
  let at=14+8+data.readUInt32BE(18);
  assert.equal(data.toString('ascii',at,at+4),'MTrk');
  const stop=at+8+data.readUInt32BE(at+4);
  at+=8;
  let tick=0;
  const notes=[];
  function number(){
    let n=0,v;
    do {assert.ok(at<stop);v=data[at++];n=128*n+(v&127)}while(v&128);
    return n;
  }
  while(at<stop){
    tick+=number();
    const type=data[at++];
    if(type===255){at++;const len=number();at+=len}
    else if(type===192)at++;
    else if(type===144)notes.push({t:tick,p:data[at++],v:data[at++]});
    else{
      assert.equal(type,128);
      assert.equal(notes.at(-1).p,data[at++]);at++;
      notes.at(-1).end=tick;
    }
  }
  assert.equal(at,stop);
  return notes;
}

for(const song of B.songs)for(const variant of B.cases){
  test(song.title+' / '+variant.title,()=>{
    const expected=B.score(song,variant);
    const found=Pitch.analyze(B.synth(expected,variant),44100).notes;
    const result=B.measure(expected,found);
    const match=B.match(found);
    console.log(song.id,variant.id,match.id,result.reference,result.detected,result.hits,
      result.wrong,result.missing,result.extra,result.onsetMs,result.durationMs);
    assert.ok(found.length);
    assert.equal(match.id,song.id);
    assert.equal(result.f1,1);
    assert.ok(result.durationMs<=35);
    const frozen=found.map(n=>({
      p:n.pitch,t:Math.round(n.start*song.bpm*8),end:Math.round(n.end*song.bpm*8),v:87
    }));
    for(const style of ['flow','beat']){
      const midi=Music.midi(Music.arrange(found,song.bpm,style));
      assert.deepEqual(melody(midi),frozen);
    }
  });
}

test('retrieval tolerates a changed key while transcription remains strict',()=>{
  const ref=B.score(B.songs[0]);
  const shifted=ref.map(n=>({...n,pitch:n.pitch+12}));
  assert.equal(B.match(shifted).id,'star');
  assert.equal(B.measure(ref,shifted).wrong,ref.length);
  const late=ref.map(n=>({...n,start:n.start+.09,end:n.end+.09}));
  assert.equal(B.measure(ref,late).hits,0);
  assert.equal(B.measure(ref,late).onsetMs,90);
});
test('reject silence and an unrelated melody',()=>{
  assert.equal(B.match([]).id,null);
  assert.equal(B.match(Pitch.analyze(Pitch.demo(),44100).notes).id,null);
});
test('short separations split repeated notes, continuous vibrato does not',()=>{
  const ref=[53,53,56,58,58,53,53,51,51,51].map((pitch,i)=>({
    pitch,start:.17+.35*i,end:.17+.35*(i+1)-.033
  }));
  const options={noise:.012,vibrato:.22};
  const sequence=Pitch.analyze(B.synth(ref,options),44100).notes;
  assert.equal(B.measure(ref,sequence).f1,1);
  const held=B.synth([{pitch:53,start:.17,end:3.7}],options);
  assert.equal(Pitch.analyze(held,44100).notes.length,1);
});
test('an insertion and deletion do not shift all following notes',()=>{
  const ref=B.score(B.songs[1]);
  const got=ref.slice(1);
  got.splice(4,0,{pitch:80,start:ref[4].end,end:ref[4].end+.07});
  const result=B.measure(ref,got);
  assert.equal(result.missing,1);
  assert.equal(result.extra,1);
  assert.equal(result.wrong,0);
  assert.equal(result.hits,ref.length-1);
});
