'use strict';
const $=id=>document.getElementById(id);
const player=$('player'),canvas=$('score'),pen=canvas.getContext('2d');
let voice=0,view='roll',chart,rate=1;
const clockRate=key=>['melody','full','previewPart','previewAll'].includes(key)?rate:1;
const scoreTime=()=>Math.min(duration,player.currentTime*clockRate(mode));
const performPlan=base=>Music.render(Music.atRate(base,rate),duration/rate);
const labels=['钢琴','吉他','电贝斯','鼓组'];
const sliders=[], playKeys=['original','melody','full'];
let samples, analysis, notes=[], locked=null, selected=0, duration=0, style='flow';
let patterns=Arranger.preset(style), draft=null, changes=[];
let plan, stems, history=[], levels=[1,.85,.8,.7], muted=[false,false,false,false],solo=-1;
let rectangles=[], mode='', url='', cursor=0, recorder, timer, loading=false;
const noteName=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+(Math.floor(n/12)-1);
const copy=a=>a.map(n=>({...n}));
let notice;
function report(msg){
  clearTimeout(notice);$('message').textContent=msg;
  if(msg)notice=setTimeout(()=>$('message').textContent='',5200);
}
function soloPlan(seq=notes){
  return {...Music.arrange(seq,+$('bpm').value||96,'solo'),voice};
}

function stop(reset=true){
  if(mode==='audition'){
    $('audition').textContent='点击试听示例旋律';
    $('audition').classList.remove('active');
    document.querySelectorAll('.sounding').forEach(b=>b.classList.remove('sounding'));
  }
  player.pause();mode='';
  for(const id of ['previewPart','previewAll','hearSource','hearA','hearB','clickTrack'])$(id).classList.remove('active');
  $('reference').textContent='▶ 听参考';
  playKeys.forEach(k=>$(k).classList.remove('active'));
  if(reset)cursor=0;
  draw();
}
function play(audio,key,pos=0){
  stop(false);
  if(url)URL.revokeObjectURL(url);
  url=URL.createObjectURL(new Blob([Music.wav(audio)],{type:'audio/wav'}));
  player.src=url;
  mode=key;
  if(key==='reference')$('reference').textContent='■ 停止参考';
  else if(key!=='note')$(key).classList.add('active');
  player.currentTime=pos/clockRate(key);
  const current=url;
  player.play().catch(e=>{
    if(current===url&&e.name!=='AbortError'){stop();report('无法播放。'+e.message)}
  });
}
player.onended=()=>stop();
$('stop').onclick=()=>stop();
$('seek').oninput=e=>{
  cursor=+e.target.value;
  if(playKeys.includes(mode))player.currentTime=cursor/clockRate(mode);
  draw();
};
function refresh(){
  if(!player.paused && playKeys.includes(mode)){
    cursor=scoreTime();draw();
  }
  requestAnimationFrame(refresh);
}

function draw(){
  if(!samples||$('work').hidden)return;
  const bpm=Math.max(50,Math.min(180,+$('bpm').value||96));
  chart=Notation.draw(canvas,notes,view,bpm,duration,cursor,selected,grid);
  rectangles=chart.rectangles;
  const clock=mode==='original'?1:rate;
  $('seek').value=cursor;$('clock').value=(cursor/clock).toFixed(1)+' / '+(duration/clock).toFixed(1)+' s';
  const box=canvas.parentElement;
  if(mode&&(playKeys.includes(mode)||mode==='note')&&(chart.playhead>box.scrollLeft+box.clientWidth-8||chart.playhead<box.scrollLeft))
    box.scrollLeft=Math.max(0,chart.playhead-60);
}
window.onresize=draw;
let drag=null;
const edge=(r,x)=>r.rw>=12&&x>=r.rx+r.rw-7&&x<=r.rx+r.rw+2;
const under=(r,e)=>e.offsetX>=r.rx-1&&e.offsetX<=r.rx+r.rw+1&&Math.abs(e.offsetY-r.ry)<12;
canvas.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  const hit=rectangles.findIndex(r=>under(r,e));
  if(hit<0)return;
  stop(false);
  canvas.setPointerCapture(e.pointerId);
  drag={hit,x:e.clientX,y:e.clientY,resize:edge(rectangles[hit],e.offsetX),step:chart.step,px:chart.px,src:copy(notes),selected};
  selected=hit;
};
canvas.onpointermove=e=>{
  canvas.style.cursor=view==='roll'&&rectangles.some(r=>under(r,e)&&edge(r,e.offsetX))?'ew-resize':'pointer';
  if(!drag||view!=='roll'||e.pointerType==='touch')return;
  const {hit:i,x,y,step,px,src}=drag,n=src[i];
  if(Math.hypot(e.clientX-x,e.clientY-y)<4&&!drag.changed)return;
  drag.changed=true;
  if(drag.resize){
    const end=Math.max(Math.min(n.start+.06,n.end),Math.min(src[i+1]?.start??duration,n.end+(e.clientX-x)/px));
    notes[i]={...n,end};
    updateGap();draw();return;
  }
  const shift=Math.max((src[i-1]?.end??0)-n.start,Math.min((e.clientX-x)/px,(src[i+1]?.start??duration)-n.end));
  notes[i]={...n,pitch:Math.max(24,Math.min(96,n.pitch+Math.round((y-e.clientY)/step))),start:n.start+shift,end:n.end+shift};
  draw();
};
function release(cancel){
  if(!drag)return;
  const {hit,src,changed,resize,selected:old}=drag;drag=null;
  if(cancel){notes=src;selected=old;update();return}
  if(changed){history.push({notes:src,selected:old,timing:resize});if(resize)timingChanged();else invalidate()}
  choose(hit);
}
canvas.onpointerup=()=>release(false);
canvas.onpointercancel=()=>release(true);

function updateGap(){
  const n=notes[selected],next=notes[selected+1],gap=next?Math.max(0,next.start-n.end):0;
  $('gap').value=next?Math.round(gap*1000)+' ms':'末音';
  $('shorten').disabled=$('joinNext').disabled=!next||gap<.00001;
  $('lengthen').disabled=!next||n.end-n.start<=.060001;
  $('legato').disabled=!notes.some((a,i)=>notes[i+1]&&notes[i+1].start-a.end>.00001&&notes[i+1].start-a.end<=.35000001);
}
function timingChanged(){
  if(!locked){invalidate();return}
  locked=Object.freeze(copy(notes).map(Object.freeze));arrange();review();update();
}
function changeGap(index,delta){
  const gap=index===null?0:Math.max(0,notes[index+1].start-notes[index].end+delta);
  history.push({notes:copy(notes),selected,timing:true});
  notes=Music.bridge(notes,index,gap);
  timingChanged();
  const start=index===null?notes[0].start:notes[index].start;
  play(performPlan(soloPlan()).slice(0,1),'melody',Math.max(0,start-.06));
}
$('shorten').onclick=()=>changeGap(selected,-.02);
$('lengthen').onclick=()=>changeGap(selected,.02);
$('joinNext').onclick=()=>changeGap(selected,-Infinity);
$('legato').onclick=()=>changeGap(null,0);
function showSpeed(){
  $('speed').value=Math.round(rate*100);
  $('rateLabel').value=rate.toFixed(2)+'×';
  $('normal').disabled=rate===1;
}
function setSpeed(value){
  const key=mode,pos=playKeys.includes(key)?scoreTime():cursor;
  rate=value;showSpeed();
  if(locked)arrange();
  else if(key)stop();
  cursor=pos;draw();
  if(playKeys.includes(key))listen(key);
}
$('speed').oninput=()=>$('rateLabel').value=(+$('speed').value/100).toFixed(2)+'×';
$('speed').onchange=()=>setSpeed(+$('speed').value/100);
$('normal').onclick=()=>setSpeed(1);
function update(){
  const n=notes[selected];
  updateGap();showSpeed();
  $('note').textContent=noteName(n.pitch)+' · '+(440*2**((n.pitch-69)/12)).toFixed(1)+' Hz · '+(selected+1)+' / '+notes.length;
  $('note').title='当前音符的目标频率，A4 = 440 Hz';
  $('prev').disabled=selected===0;$('next').disabled=selected===notes.length-1;
  $('up').disabled=n.pitch>=96;$('down').disabled=n.pitch<=24;
  $('split').disabled=n.end-n.start<.16;$('merge').disabled=selected===notes.length-1;
  $('remove').disabled=notes.length===1;
  $('undo').disabled=!history.length;
  $('summary').textContent=analysis.notes.length+' 个识别音符 · '+(locked?'已确认 '+notes.length+' 个':'当前 '+notes.length+' 个')+' · '+n.start.toFixed(2)+'–'+n.end.toFixed(2)+' 秒';
  $('confirm').textContent=locked?'已添加伴奏':'确认旋律并加伴奏';$('confirm').disabled=!!locked;
  for(const id of ['wav','midi','full','alignExport'])$(id).disabled=!locked;
  $('mixer').hidden=!locked;
  $('agent').hidden=!locked;
  $('hint').textContent=locked?'独听只影响试听。WAV 保留音量和静音，MIDI 保留所有声部。':'这里的 BPM 只设定伴奏基础拍速。上方「演奏速度」同时控制独奏和合奏。';
  draw();
}
function preview(){
  const n=notes[selected];
  play(Music.mix(Music.render(soloPlan([{...n,start:0,end:Math.min(1,n.end-n.start)}]),0),[1,0,0,0]),'note');
}
function choose(i){selected=i;cursor=notes[i].start;update();preview();draw()}
function invalidate(){
  stop();locked=null;plan=null;stems=null;solo=-1;draft=null;changes=[];review();update();
}
function edit(action){
  history.push({notes:copy(notes),selected});action(notes[selected]);
  selected=Math.min(notes.length-1,selected);invalidate();choose(selected);
}
$('prev').onclick=()=>choose(selected-1);
$('next').onclick=()=>choose(selected+1);
$('up').onclick=()=>edit(n=>n.pitch++);
$('down').onclick=()=>edit(n=>n.pitch--);
$('remove').onclick=()=>edit(()=>notes.splice(selected,1));
$('merge').onclick=()=>edit(n=>{n.end=notes[selected+1].end;notes.splice(selected+1,1)});
$('split').onclick=()=>edit(n=>{
  const next={...n,start:(n.start+n.end)/2};
  n.end=next.start;notes.splice(selected+1,0,next);
});
$('undo').onclick=()=>{
  const prior=history.pop();
  ({notes,selected}=prior);
  if(prior.timing)timingChanged();else invalidate();
};
$('confirm').onclick=()=>{
  stop();locked=Object.freeze(copy(notes).map(Object.freeze));arrange();review();update();
};

function mix(forExport=false){
  const gains=levels.map((v,i)=>muted[i]?0:v);
  return Music.mix(stems,gains,forExport?-1:solo);
}
function listen(key){
  if(key===mode){stop();return}
  const pos=cursor>=duration-.02||mode==='note'?0:cursor;
  if(key==='original')play([samples],key,pos);
  if(key==='melody')play(performPlan(soloPlan()).slice(0,1),key,pos);
  if(key==='full')play(mix(),key,pos);
}
playKeys.forEach(k=>$(k).onclick=()=>listen(k));
function mixControls(){
  sliders.forEach(({row,volume,out,mute,single},i)=>{
    row.hidden=!plan.tracks[i].length;
    volume.value=levels[i]*100;out.value=Math.round(levels[i]*100)+'%';
    mute.setAttribute('aria-pressed',muted[i]);single.setAttribute('aria-pressed',i===solo);
  });
}
function remix(){
  mixControls();
  if(mode==='previewPart'||mode==='previewAll')stop();
  if(mode==='full')play(mix(),'full',scoreTime());
}
labels.forEach((label,i)=>{
  const row=document.createElement('div');row.className='track';
  row.innerHTML='<span>'+label+'</span><input aria-label="'+label+'音量" type="range" min="0" max="100"><output></output><button>独听</button><button>静音</button>';
  const [,volume,out,single,mute]=row.children;
  volume.oninput=()=>{out.value=volume.value+'%'};
  volume.onchange=()=>{levels[i]=+volume.value/100;remix()};
  single.onclick=()=>{solo=solo===i?-1:i;if(solo===i)muted[i]=false;remix()};
  mute.onclick=()=>{muted[i]=!muted[i];if(solo===i)solo=-1;remix()};
  $('mixer').append(row);sliders.push({row,volume,out,single,mute});
});
function arrange(){
  for(const id of ['flow','beat'])$(id).setAttribute('aria-pressed',id===style);
  if(!locked){draw();return}
  stop();solo=-1;
  const bpm=Math.max(50,Math.min(180,Math.round(+$('bpm').value||96)));
  $('bpm').value=bpm;
  plan={...Music.arrange(locked,bpm,style,patterns),voice};
  stems=performPlan(plan);mixControls();
  clearProposal();
}
for(const id of ['flow','beat'])$(id).onclick=()=>{
  if(locked)rememberArrangement();
  style=id;patterns=Arranger.preset(id);arrange();
};

// A proposal previews an isolated replacement. Only explicit acceptance
// updates the event plan used for both playback and MIDI/WAV export.
const selectors=Arranger.parts.map((part,index)=>{
  const label=document.createElement('label');
  label.textContent=part.name;
  const select=document.createElement('select');
  for(const [key,title] of Object.entries(part.options))select.add(new Option(title,key));
  select.onchange=()=>{
    $('command').value='';
    suggest(()=>Arranger.propose(patterns,index,select.value));
  };
  label.append(select);$('patterns').append(label);
  return select;
});
function clearProposal(message='选择一种奏法或输入指令，先试听，再决定是否采用。'){
  draft=null;
  selectors.forEach((select,i)=>select.value=patterns[i]);
  $('draftButtons').hidden=true;
  $('back').disabled=changes.length===0;
  $('suggestion').textContent=message;
  $('state').textContent='当前合奏 · '+patterns.map((key,i)=>Arranger.parts[i].options[key]).join(' / ');
  for(const id of ['flow','beat'])$(id).setAttribute('aria-pressed',patterns.join()===Arranger.preset(id).join());
}
function suggest(make){
  if(!locked)return;
  stop();
  try{
    const proposal=make();
    const candidate=Music.arrange(locked,plan.bpm,style,proposal.next);
    const i=proposal.track+1;
    const tracks=plan.tracks.slice();
    tracks[i]=candidate.tracks[i];
    const audio=stems.slice();
    audio[i]=performPlan({...plan,tracks:tracks.map((t,k)=>i===k?t:[])})[i];
    draft={...proposal,base:plan,plan:{...plan,tracks},audio};
    selectors.forEach((select,k)=>select.value=draft.next[k]);
    $('draftButtons').hidden=false;
    $('previewPart').disabled=!tracks[i].length;
    $('suggestion').textContent=proposal.summary+' 未采用前，导出仍使用当前合奏。'+
      (muted[i]||levels[i]===0?' 该声部当前静音或音量为零。':'');
  }catch(e){clearProposal(e.message)}
}
$('request').onsubmit=e=>{
  e.preventDefault();
  const goal={'突出主旋律':'space','增加律动':'lift','根据旋律推荐':'auto'}[$('command').value.trim()];
  suggest(()=>typeof goal==='string'?Arranger.recommend(patterns,locked,goal):Arranger.interpret(patterns,$('command').value));
};
for(const goal of ['auto','space','lift'])$(goal).onclick=()=>{
  $('command').value='';
  suggest(()=>Arranger.recommend(patterns,locked,goal));
};
$('previewPart').onclick=()=>{
  if(!draft)return;
  play(Music.mix(draft.audio,[1,1,1,1],draft.track+1),'previewPart',Math.max(0,locked[0].start-.1));
};
$('previewAll').onclick=()=>{
  if(!draft)return;
  play(Music.mix(draft.audio,levels.map((v,i)=>muted[i]?0:v)),'previewAll',Math.max(0,locked[0].start-.1));
};
function rememberArrangement(){
  changes.push({style,patterns:patterns.slice()});
  if(changes.length>30)changes.shift();
}
$('accept').onclick=()=>{
  if(!draft||draft.base!==plan)return;
  stop();rememberArrangement();solo=-1;
  patterns=draft.next;plan=draft.plan;stems=draft.audio;
  mixControls();clearProposal('已采用。可以试听合奏或继续调整下一件乐器。');
};
$('cancel').onclick=()=>{stop();clearProposal('已取消，当前合奏未改动。')};
$('back').onclick=()=>{
  if(!changes.length)return;
  ({style,patterns}=changes.pop());arrange();
};
$('bpm').onchange=()=>{$('bpm').value=Math.max(50,Math.min(180,Math.round(+$('bpm').value||96)));arrange()};
function download(bytes,filename,type){
  const a=document.createElement('a');a.download=filename;
  a.href=URL.createObjectURL(new Blob([bytes],{type}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('wav').onclick=()=>{
  const audio=mix(true);
  download(Music.wav($('alignExport').checked?Music.trimMix(Music.atRate(plan,rate),audio):audio),'hum-'+style+'.wav','audio/wav');
};
$('saveSource').onclick=()=>download(Music.wav([samples]),'hum-input.wav','audio/wav');
$('midi').onclick=()=>download(Music.midi(Music.atRate($('alignExport').checked?Music.fromFirstNote(plan):plan,rate)),'hum-'+style+'.mid','audio/midi');

let grid=null, alternatives=[], originalYin=[], pending=null;
function review(){
  grid=Coach.beat(notes);
  $('tempo').textContent=grid?grid.bpm+' BPM · '+(grid.clear?'节拍较清晰':'可能有倍速歧义'):'再哼几拍可估算速度';
  $('clickTrack').disabled=$('useTempo').disabled=!grid;
  alternatives=locked?[]:Coach.proposals(notes,originalYin,grid);
  describe();
}
function describe(){
  const next=alternatives[0];
  $('compare').hidden=!next;
  let msg=locked?'旋律已确认，纠错建议已收起。':'暂无更多建议。可以手动改音或确认旋律。';
  if(next){
    const i=next.index;
    msg=next.kind==='timing'
      ?'试试把整句靠近拍点。'+next.count+' 个起音偏移超过 10 毫秒，单次最多调整 90 毫秒。试听与采用均针对整句。'
      :'第 '+(i+1)+' 个音（'+notes[i].start.toFixed(2)+' 秒）有另一种识别结果。试听 '+noteName(notes[i].pitch)+' 和 '+noteName(next.notes[i].pitch)+'，只改这一个音。';
    $('hearSource').textContent=next.kind==='timing'?'▶ 原声':'▶ 原声片段';
  }
  $('advice').textContent=msg;
}
async function secondPass(result,pcm,example){
  pending?.abort();
  if(location.hostname!=='127.0.0.1'||location.protocol!=='http:'||!document.querySelector('main[data-swift="local"]')){
    $('engine').textContent='YIN 单引擎 · 运行 start-studio.cmd 可开启双引擎';
    return;
  }
  const request=pending=new AbortController();
  const timer=setTimeout(()=>request.abort(),12000);
  const initialNotes=notes;
  $('engine').textContent='YIN 已完成 · 正在本机运行 SwiftF0…';
  try{
    const response=await fetch('/swift',{method:'POST',body:pcm,signal:request.signal,
      headers:{'Content-Type':'application/octet-stream'}});
    if(!response.ok)throw Error('SwiftF0');
    const rows=await response.json();
    if(request!==pending||analysis!==result)return;
    if(locked||initialNotes!==notes||history.length||loading||mode||selected||drag){
      $('engine').textContent='正在编辑或试听 · 保留 YIN 版本';
      return;
    }
    const fused=Coach.fuse(result,rows,Pitch);
    if(fused===result.notes)throw Error('Empty');
    analysis={...result,notes:fused};
    notes=copy(fused);
    $('engine').textContent='双引擎 · YIN + SwiftF0';
    review();update();showMatch(example);
  }catch{
    if(request===pending&&analysis===result)$('engine').textContent='SwiftF0 不可用 · 已保留 YIN 结果';
  }finally{clearTimeout(timer)}
}
$('useTempo').onclick=()=>{
  if(!grid)return;
  $('bpm').value=grid.bpm;arrange();
  report('伴奏已设为 '+grid.bpm+' BPM，旋律时间保持不变。');
};
$('clickTrack').onclick=()=>{
  if(!grid||mode==='clickTrack'){stop();return}
  const data=samples.map(v=>v*.72);
  for(let t=grid.first;t<duration;t+=grid.step){
    const start=Math.round(t*Music.sr);
    if(start<0)continue;
    for(let j=0;j<1400&&start+j<data.length;j++)
      data[start+j]+=.24*Math.sin(2*Math.PI*1200*j/Music.sr)*Math.exp(-j/260);
  }
  play([data],'clickTrack');
};
for(const id of ['hearSource','hearA','hearB'])$(id).onclick=()=>{
  const next=alternatives[0];
  if(!next||id===mode){stop();return}
  const n=notes[next.index],whole=next.kind==='timing';
  const a=whole?0:Math.max(0,n.start-.65), b=whole?duration:Math.min(duration,n.end+.65);
  const seq=id==='hearB'?next.notes:notes;
  const audio=id==='hearSource'?[samples]:Music.mix(performPlan(soloPlan(seq)),[1,0,0,0]);
  const sr=Music.sr/(id==='hearSource'?1:rate);
  play(audio.map(ch=>ch.subarray(Math.round(a*sr),Math.round(b*sr))),id);
};
$('skip').onclick=()=>{stop();alternatives.shift();describe()};
$('adopt').onclick=()=>{
  const next=alternatives[0];
  if(!next||locked)return;
  history.push({notes:copy(notes),selected});
  notes=copy(next.notes);selected=next.index;
  invalidate();
  // Only propose the beat correction once per edit.
  alternatives=alternatives.filter(n=>n.kind!=='timing');
  describe();
};
function load(pcm,name,example=false){
  const result=Pitch.analyze(pcm,Music.sr);
  if(!result.notes.length)throw Error('没有找到稳定的单音。请靠近麦克风，清楚地哼几个长音。原片段已保留。');
  stop();saveCurrent();analysis=result;samples=pcm;duration=pcm.length/Music.sr;originalYin=result.notes;
  style='flow';rate=1;$('bpm').value=96;
  $('alignExport').checked=false;
  notes=copy(result.notes);selected=0;history=[];levels=[1,.85,.8,.7];muted=levels.map(()=>false);
  patterns=Arranger.preset(style);$('command').value='';
  $('seek').max=duration;$('name').textContent=name;$('probeResult').hidden=true;report('');invalidate();
  enterProject(name,example);
  showMatch(example);
  secondPass(result,pcm,example);
}
function busy(value){
  loading=value;
  document.querySelectorAll('section').forEach(section=>section.inert=value);
  for(const id of ['upload','demo'])$(id).disabled=value;
  $('record').disabled=value&&!recorder;
  $('home').classList.toggle('busy',value);
  $('capture').textContent=value?'正在处理…':'';
}
async function decode(file,name){
  stop();
  busy(true);report('正在分析音高…');
  try{
    if(file.size>32*1024*1024)throw Error('文件过大，请选择 32 MB 以内的短片段。');
    const bytes=await file.arrayBuffer();
    const context=new OfflineAudioContext(1,1,Music.sr);
    const sound=await context.decodeAudioData(bytes);
    if(sound.duration>30.001)throw Error('片段超过 30 秒，请先截取需要的部分。');
    const data=new Float32Array(sound.length);
    for(let c=0;c<sound.numberOfChannels;c++){
      const input=sound.getChannelData(c);
      for(let i=0;i<data.length;i++)data[i]+=input[i]/sound.numberOfChannels;
    }
    load(data,name);
  }catch(e){report(e.name==='EncodingError'?'音频无法解码，请换用 PCM WAV 文件。':e.message)}
  finally{busy(false)}
}
$('upload').onclick=()=>$('file').click();
$('file').onchange=e=>{
  const file=e.target.files[0];if(file)decode(file,file.name);e.target.value='';
};
$('record').onclick=async()=>{
  if(recorder){if(recorder.state==='recording')recorder.stop();return}
  if(loading)return;
  stop();busy(true);
  let stream;
  try{
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('当前环境无法录音，请导入音频，或使用本机 Chrome、Edge 打开。');
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const parts=[],r=new MediaRecorder(stream);recorder=r;
    let failed=false;
    r.onerror=()=>{failed=true};
    r.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    r.onstop=()=>{
      clearInterval(timer);stream.getTracks().forEach(t=>t.stop());
      recorder=null;$('record').querySelector('span').textContent='开始哼唱';
      if(failed||!parts.length){report('录音未完成，请检查麦克风后重试。');busy(false);return}
      decode(new Blob(parts,{type:r.mimeType}),'我的哼唱');
    };
    r.start();busy(true);report('录音中，请单独哼唱。');const started=performance.now();
    const time=()=>{
      const elapsed=(performance.now()-started)/1000;
      $('record').querySelector('span').textContent='结束录音';$('capture').textContent='录音中 · '+Math.floor(elapsed)+' / 30 秒';
      if(elapsed>=29.5&&r.state==='recording')r.stop();
    };
    time();timer=setInterval(time,150);
  }catch(e){
    stream?.getTracks().forEach(t=>t.stop());recorder=null;busy(false);
    report(e.name==='NotAllowedError'?'麦克风权限未开启，可以直接导入录音。':e.message);
  }
};
// The selected song only controls the listening prompt. Retrieval is blind.
for(const song of Benchmark.songs)$('song').add(new Option(song.title,song.id));
const promptSong=()=>Benchmark.songs[$('song').selectedIndex];
$('song').onchange=()=>{if(mode==='reference')stop();$('probeResult').hidden=true};
$('bench').ontoggle=()=>{if(!$('bench').open&&mode==='reference')stop()};
$('reference').onclick=()=>{
  if(mode==='reference'){stop();return}
  play([Benchmark.synth(Benchmark.score(promptSong()))],'reference');
};
function showMatch(example){
  const result=Benchmark.match(analysis.notes);
  const best=result.ranked[0];
  const title=result.id?'最像《'+best.title+'》':'没有明确匹配';
  const scores=result.ranked.map(item=>item.title+' '+Math.round(item.score*100)).join('　');
  $('matchResult').textContent=(example?'内置示例（曲库外）':'当前输入')+' · '+title+'\n'+
    '旋律相似分（满分 100）　'+scores+'\n只比较音高顺序，不能代表转写准确率。';
}
$('probe').onclick=()=>{
  const song=promptSong(),variant=Benchmark.cases.find(c=>c.id==='joined');
  const truth=Benchmark.score(song,variant);
  const found=Pitch.analyze(Benchmark.synth(truth,variant),Music.sr).notes;
  const r=Benchmark.measure(truth,found);
  $('probeResult').hidden=false;
  $('probeResult').textContent='独立合成测试 · '+song.title+' · 间隔 18 ms\n'+
    '命中 '+r.hits+' / '+r.reference+'　错音 '+r.wrong+'　漏音 '+r.missing+'　多音 '+r.extra+
    '\n平均起音误差 '+(r.onsetMs??'—')+' ms　平均时长误差 '+(r.durationMs??'—')+' ms';
};
$('demo').onclick=()=>load(Pitch.demo(),'示例 · 合成哼唱',true);
$('timingDemo').onclick=()=>load(Pitch.demo(Music.sr,true),'示例 · 忽快忽慢的哼唱',true);
refresh();
