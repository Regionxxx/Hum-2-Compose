const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {rate,groups,slices,stitch,coefficients,render,peakGain,wav}=require('../studio/stem-mix.js');
const settings=()=>groups.scnet.map(()=>({gain:1,muted:false}));
const f=(...v)=>Float32Array.from(v);

test('preview sums only the selected estimates and leaves export gains untouched',()=>{
  const tracks=groups.htdemucs_6s.map(()=>({gain:1,muted:false}));
  tracks[3]={gain:1.5,muted:true};
  tracks[4].gain=.75;
  const before=coefficients(tracks);
  const pair=coefficients(tracks,[3,4]);
  assert.deepEqual(pair,[0,0,0,0,1.5,.75,0]);
  const sources=[1,.5,.25,-.25,.125,.25,.5].map(v=>f(v));
  assert.equal(render(sources,pair,0,f(0))[0],.375);
  assert.deepEqual(coefficients(tracks,[3,4,2]),[0,0,0,1,1.5,.75,0]);
  assert.deepEqual(coefficients(tracks,[4,3],true),[1,0,0,0,0,0,0]);
  assert.deepEqual(coefficients(tracks,[]),before);
});

test('the song editor and humming project have separate controls',()=>{
  const html=fs.readFileSync(require.resolve('../studio/index.html'),'utf8');
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  assert.ok(ids.includes('songEditor')&&ids.includes('song')&&ids.includes('splitOpen'));
});

test('every frame survives stitching including a tail of one frame',()=>{
  assert.throws(()=>[...slices(22049)]);
  for(const length of [rate/2,rate*7.5,rate*7.5+1,rate*14.25,rate*14.25+1,rate*40+5]){
    const x=Float32Array.from({length},(_,i)=>i+1),y=new Float32Array(length);
    for(const part of slices(length)){
      assert.ok(part.end-part.from<=8*rate);
      stitch(y,x.subarray(part.from,part.end),part);
    }
    assert.deepEqual(y,x);
  }
  const pieces=[...slices(rate*600)];
  assert.equal(pieces.at(-1).end,rate*600);
});

test('adjacent predictions fade across the overlap without a step or double gain',()=>{
  const out=new Float32Array(8*rate),[a,b]=[...slices(out.length)];
  stitch(out,new Float32Array(a.end).fill(1),a);
  stitch(out,new Float32Array(b.end-b.from).fill(-1),b);
  assert.equal(out[b.start-1],1);
  assert.equal(out[a.end],-1);
  for(let i=b.start;i<=a.end;i++)assert.ok(out[i]<out[i-1]&&out[i-1]-out[i]<.0001);
  assert.throws(()=>stitch(out,f(1),b));
});

test('unchanged mix equals source even when separated tracks have a residual',()=>{
  const tracks=settings(),x=[f(.5),f(.25),f(.25),f(.125),f(0)];
  const mixed=()=>render(x,coefficients(tracks),0,f(0))[0];
  assert.equal(mixed(),.5);
  tracks[0].gain=1.5;
  assert.equal(mixed(),.625);
  tracks[0].muted=true;
  assert.equal(mixed(),.25);
  tracks[2].gain=.25;
  assert.equal(mixed(),.15625);
  assert.deepEqual(coefficients(tracks,[],true),[1,0,0,0,0]);
  assert.deepEqual(coefficients(tracks,[0]),[0,1.5,0,0,0]);
});

test('muting all but one is identical to solo on both models, all muted is silent',()=>{
  for(const names of Object.values(groups)){
    const tracks=names.map(()=>({gain:1.4,muted:true}));
    assert.ok(coefficients(tracks).every(v=>v===0));
    tracks.forEach((t,i)=>{
      t.muted=false;
      assert.deepEqual(coefficients(tracks),coefficients(tracks,[i]));
      t.muted=true;
    });
  }
});

test('peak protection uses both channels, preserves balance and can cancel stale scans',async()=>{
  const stereo=[[f(.5,-.5)],[f(1,-1)]];
  assert.equal(await peakGain(stereo,[2]),.5);
  assert.equal(await peakGain(stereo,[.5]),1);
  assert.equal(await peakGain(stereo,[2],()=>false),null);
  const data=new DataView(await wav(stereo,[2],.5));
  assert.equal(data.getUint32(24,true),44100);
  assert.equal(data.getUint16(22,true),2);
  assert.equal(data.getUint16(34,true),16);
  assert.equal(data.getUint32(40,true),8);
  assert.deepEqual([44,46,48,50].map(i=>data.getInt16(i,true)),[16384,32767,-16384,-32768]);
});

test('WAV includes the final partial block and renders the edited mix',async()=>{
  const frames=65537,mix=new Float32Array(frames).fill(.5),drums=new Float32Array(frames).fill(.25);
  const channels=[mix,f(0),drums,f(0),f(0)];
  const tracks=settings();tracks[1].muted=true;
  const data=new DataView(await wav([channels,channels],coefficients(tracks),1));
  assert.equal(data.byteLength,44+4*frames);
  assert.equal(data.getInt16(data.byteLength-2,true),8192);
});
