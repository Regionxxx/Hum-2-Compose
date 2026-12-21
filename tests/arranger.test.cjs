const test=require('node:test');
const assert=require('node:assert/strict');
const A=require('../studio/arranger.js');
const M=require('../studio/music.js');
const B=require('../studio/benchmark.js');
const E=require('../tools/humtrans/evaluate.cjs');
const notes=B.score(B.songs[0]);
const original=A.preset('beat');
const before=M.arrange(notes,96,'beat',original);

test('per-instrument changes preserve other tracks, harmony and the original preset',()=>{
  for(const [i,text] of ['把吉他改成分解和弦','电贝斯根音长奏','鼓组轻拍'].entries()){
    const draft=A.interpret(original,text);
    assert.equal(draft.track,i);
    const after=M.arrange(notes,96,'beat',draft.next);
    assert.deepEqual(before.chords,after.chords);
    for(let k=0;k<4;k++){
      if(k===i+1)assert.notDeepEqual(before.tracks[k],after.tracks[k]);
      else assert.deepEqual(before.tracks[k],after.tracks[k]);
    }
    assert.deepEqual(original,A.preset('beat'));
  }
});

test('invalid, ambiguous and no-op commands cannot change a plan',()=>{
  for(const text of ['全部换掉','吉他扫弦和贝斯走动','鼓组扫弦','吉他扫弦','不要让鼓组轻拍']){
    assert.throws(()=>A.interpret(original,text));
  }
  assert.throws(()=>A.propose(original,0,'bogus'));
  assert.deepEqual(original,A.preset('beat'));
});

test('a recommendation changes one part or asks for direction',()=>{
  for(const goal of ['lift','space','auto']){
    const next=A.recommend(['arp','walk','pulse'],notes,goal).next;
    assert.equal(next.filter((v,i)=>v!==['arp','walk','pulse'][i]).length,1);
  }
  assert.throws(()=>A.recommend(A.preset('flow'),notes,'space'));
});

test('default styles are unchanged and rests omit MIDI parts',()=>{
  for(const style of ['beat','flow']){
    assert.deepEqual(M.arrange(notes,96,style),M.arrange(notes,96,style,A.preset(style)));
  }
  const solo=M.arrange(notes,96,'beat',['off','off','off']);
  assert.deepEqual(solo.tracks.slice(1),[[],[],[]]);
  assert.equal(M.midi(solo)[11],2);
});

test('retrieval rejects ties, and custom catalog does not change built-in songs',()=>{
  const catalog=['a','b'].map(id=>({id,pitches:notes.map(n=>n.pitch)}));
  assert.equal(B.match(notes,catalog).id,null);
  assert.equal(B.match(notes,[]).id,null);
  assert.equal(B.match(notes).id,'star');
});

test('diagnostic delay and octave correction never replace measured hits',()=>{
  const got=notes.map(n=>({...n,pitch:n.pitch-12,start:n.start+.25,end:n.end+.25}));
  const key='F01_0001_0001_1';
  const catalog=E.catalogFor({[key]:notes,M01_0002_0001_1:B.score(B.songs[2])});
  const out=E.evaluate(key,notes,got,catalog);
  assert.equal(out.exact50,0);
  assert.equal(out.oracleExact50,0);
  assert.equal(out.oracleOctave50,notes.length);
  // Every shift from 200 to 300 ms fits the inclusive 50 ms tolerance.
  assert.equal(out.delay,200); // tie resolved towards zero
  assert.equal(E.hits(notes,[...notes,...notes],50,()=>true),notes.length);
});
