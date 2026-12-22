const test=require('node:test');
const assert=require('node:assert/strict');
const {prepare,windows,candidates}=require('../studio/instruments.js');

test('tagging windows cover each frame once, with no short tail',()=>{
  assert.deepEqual(windows(88199),[]);
  for(const size of [88200,441000,441001,44100*201,44100*600]){
    let offset=0;
    for(const [start,end] of windows(size)){
      assert.equal(start,offset);
      assert.ok(end-start>=88200&&end-start<=441000);
      offset=end;
    }
    assert.equal(offset,size);
  }
});

test('scan uses the original and unedited SCNet other, independent of fader state',()=>{
  const buf=x=>({getChannelData:c=>Float32Array.from([10,x,2*x])});
  const tracks=['bass','drums','other'].map((name,i)=>({name,audio:buf(i),muted:true,gain:0}));
  const {pcm,power}=prepare(buf(4),tracks,[1,3]);
  assert.deepEqual(Array.from(pcm),[4,8,2,4]);
  assert.deepEqual(power,{bass:0,drums:.25});
  assert.equal(prepare(buf(0),tracks,[1,3]).power.drums,0);
});

test('unconfirmed or silent rhythm stems do not create instruments by name',()=>{
  const scores={voice:[1],cymbals:[1],drums:[1],bass:[.04],guitar:[.7,.82],ukulele:[.02,.65],piano:[.1]};
  const row={scores,power:{drums:0,bass:0},start:0};
  assert.deepEqual(candidates([row],1).map(x=>x.key),['guitar']);
  assert.deepEqual(candidates([{...row,power:{drums:.4,bass:.3}}],1).map(x=>x.key),['bass','drums','guitar']);
  assert.deepEqual(candidates([{...row,scores:{}}],1),[]);
});

test('candidate list deduplicates labels, points at the best passage and filters weak one-offs',()=>{
  const rows=[{scores:{violin:[.6],banjo:[.52]},start:0},
    {scores:{violin:[.63,.7],flute:[.89]},start:441000}];
  assert.deepEqual(candidates(rows,3),[
    {key:'violin',label:'小提琴',hits:2,at:10},
    {key:'flute',label:'长笛',hits:1,at:10}
  ]);
});
