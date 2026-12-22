'use strict';
const paths={
  wave:'M2 10v4 M6 6v12 M10 3v18 M14 7v10 M18 4v16 M22 9v6',
  home:'M3 10 12 3l9 7v9q0 2-2 2h-5v-7h-4v7H5q-2 0-2-2Z',
  plus:'M5 12h14 M12 5v14 M7 2h10q5 0 5 5v10q0 5-5 5H7q-5 0-5-5V7q0-5 5-5Z',
  folder:'M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z M2 10h20',
  keys:'M2 6q0-2 2-2h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2Z M7 4v9h2V4m-1 9v7m7-16v9h2V4m-1 9v7',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4 2.8Q12 12 12 14m0 3v.2',
  mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0Z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4m-4 0h8',
  upload:'M3 15v4q0 2 2 2h14q2 0 2-2v-4 M12 16V3M6 9l6-6 6 6',
  download:'M3 15v4q0 2 2 2h14q2 0 2-2v-4 M12 3v13m-6-6 6 6 6-6',
  score:'M9 17V6l12-3v12M9 10l12-3M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  disc:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M5.5 12Q6 6 12 5.5 M12 18.5Q18 18 18.5 12',
  spark:'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3Z M19 2v6m-3-3h6',
  play:'M7 4l13 8-13 8Z',stop:'M6 6h12v12H6Z',send:'M12 20V4M5 11l7-7 7 7'
};
function icon(name){
  return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(['play','stop'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
const sessions=[];
let activeProject=null,previewId=-1;
const views={roll:'钢琴卷帘',numbers:'简谱',staff:'五线谱'};
function setView(id){
  view=id;
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===id));
  $('scoreHint').textContent=id==='roll'?'拖动右边缘改时长 · 间隔按原速显示':'固定 C 调 · 时值为近似显示 · 点击试听';
  draw();
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
function setVoice(i){
  voice=i;
  if(activeProject&&activeProject.voice!==i){
    activeProject.voice=i;
    listProjects();
  }
  $('voices').querySelectorAll('button').forEach((b,k)=>b.setAttribute('aria-pressed',k===voice));
  const name=Music.voices[i].name;
  $('playingVoice').textContent=name+([0,1,2,4].includes(i)&&typeof InstrumentBank!=='undefined'?' · 实录采样':' · 合成音色')+' · 点击换音色';
  sliders[0].row.firstElementChild.textContent=name;
  sliders[0].volume.setAttribute('aria-label',name+'音量');
}
function perform(i){
  const pos=mode==='melody'&&scoreTime()<duration-.12?scoreTime():Math.max(0,notes[0].start-.08);
  setVoice(i);
  if(locked)arrange();
  cursor=pos;
  play(performPlan(soloPlan()).slice(0,1),'melody',pos);
}
function homePreview(i){
  const same=mode==='audition'&&i===previewId;
  stop();
  if(same)return;
  $('startVoice').value=i;
  previewId=i;
  const phrase=[60,64,67,71,69,67,64,62,60].map((pitch,k)=>({pitch,start:k*.36,end:k*.36+(k===8?.86:.33)}));
  const song={...Music.arrange(phrase,96,'solo'),voice:i};
  play(Music.render(song,0).slice(0,1),'audition');
  $('audition').textContent='正在试听 · '+Music.voices[i].name;
  $('covers').children[i].classList.add('sounding');
}
function art(i){return '<span class="art v'+i+'"></span>'}
Music.voices.forEach(({name,en},i)=>{
  $('startVoice').add(new Option(name,i));
  for(const parent of ['covers','voices']){
    const b=document.createElement('button');
    b.innerHTML=art(i)+'<span class="instrument">'+name+'<small>'+en+'</small></span><span class="listen">'+icon('play')+'</span>';
    b.onclick=()=>parent==='covers'?homePreview(i):perform(i);
    $(parent).append(b);
  }
});
function tell(message,user=false){
  const p=document.createElement('p');p.textContent=message;p.className=user?'user':'reply';
  $('transcript').append(p);$('transcript').scrollTop=$('transcript').scrollHeight;
}
function parse(text){
  const request=text.replaceAll('钢琴卷帘','卷帘');
  const instrument=Music.voices.findIndex((v,i)=>[v.name,v.en,['钢琴','吉他','提琴','笛','萨克斯','电子琴'][i]].some(n=>request.toLowerCase().includes(n.toLowerCase())));
  const format=Object.keys(views).find(k=>text.includes(views[k])||(k==='roll'&&text.includes('卷帘')));
  return {instrument,format};
}
function ask(text){
  text=text.trim();if(!text)return;
  tell(text,true);
  const {instrument,format}=parse(text);
  const reply=[];
  if(format){setView(format);reply.push('已切换到'+views[format]+'。')}
  if(/伴奏|鼓组|扫弦|贝斯/.test(text)){
    $('accompany').open=true;
    if(!locked)$('confirm').click();
    if(/扫弦|贝斯|鼓组/.test(text)){
      $('command').value=text;
      $('request').requestSubmit();
      reply.push($('suggestion').textContent);
    }else{
      if(/律动/.test(text))$('beat').click();
      $('full').click();reply.push('已添加伴奏，可以在分轨面板里调整或导出合奏。');
    }
    $('accompany').scrollIntoView({block:'nearest'});
  }else if(instrument>=0){
    perform(instrument);reply.push('正在用'+Music.voices[instrument].name+'演奏，音高和节奏保持不变。');
  }else if(text.includes('原声')){$('original').click();reply.push('已切换原声播放状态。')}
  else if(text.includes('撤销')&&history.length){$('undo').click();reply.push('已撤销上一次音符修改。')}
  else if(text.includes('节拍')||text.includes('速度'))reply.push($('tempo').textContent+'。可在旋律助手中跟拍试听。');
  tell(reply.join('')||'我能帮你换乐器、切换乐谱和添加伴奏。试试「用竹笛演奏」或「切换到五线谱」。');
}
$('chat').onsubmit=e=>{e.preventDefault();ask($('chat').firstElementChild.value);$('chat').reset()};
$('chat').firstElementChild.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('chat').requestSubmit()}
};
document.querySelectorAll('.quick button').forEach(b=>b.onclick=()=>ask(b.textContent));
function saveCurrent(){
  if(!activeProject)return;
  Object.assign(activeProject,{samples,analysis,originalYin,notes,selected,voice,view,history,locked,style,patterns,levels,muted,changes,
    rate,bpm:$('bpm').value,align:$('alignExport').checked,open:$('accompany').open,engine:$('engine').textContent,
    transcript:Array.from($('transcript').children,p=>[p.textContent,p.className==='user'])});
}
function listProjects(){
  for(const id of ['historyList','projects']){
    const list=$(id);list.replaceChildren();
    if(!sessions.length)list.textContent='还没有项目，录一段哼唱或从示例开始。';
    for(const project of sessions){
      const b=document.createElement('button');
      b.innerHTML=art(project.voice)+'<span></span>';
      b.lastChild.textContent=project.name;b.title=project.name;
      if(project===activeProject)b.classList.add('chosen');
      b.onclick=()=>openProject(project);
      list.append(b);
    }
  }
}
function showProject(){
  $('home').hidden=true;$('work').hidden=false;
  $('conversation').classList.remove('expanded');
  $('workspace').scrollTop=0;canvas.parentElement.scrollLeft=0;
  $('transcript').replaceChildren();$('chat').reset();
  $('name').textContent=activeProject.name;
  listProjects();window.scrollTo(0,0);
}
function enterProject(name,example){
  const text=$('brief').value.trim();
  const {instrument,format}=parse(text);
  voice=instrument>=0?instrument:+$('startVoice').value;
  const base=name;
  for(let n=2;sessions.some(p=>p.name===name);n++)name=base+' ('+n+')';
  activeProject={name,example,voice};
  sessions.unshift(activeProject);
  $('accompany').open=false;$('bench').open=false;
  showProject();setVoice(voice);setView(format||$('startView').value);
  if(text)tell(text,true);
  tell('旋律已转成音符。点击乐器就能试听，播放中也可以直接换音色。');
  if(text&&!format&&instrument<0)tell('首页支持指定音色和谱面。这次使用了默认选项，其他调整可以在这里继续。');
  $('brief').value='';
}
function openProject(project){
  if(project===activeProject&&!$('work').hidden)return;
  pending?.abort();pending=null;stop();saveCurrent();
  activeProject=project;rate=project.rate;
  ({samples,analysis,originalYin,notes,selected,voice,view,history,locked,style,patterns,levels,muted,changes}=project);
  duration=samples.length/Music.sr;plan=stems=draft=null;solo=-1;
  $('seek').max=duration;$('bpm').value=project.bpm;$('alignExport').checked=project.align;
  $('accompany').open=project.open;$('command').value='';$('probeResult').hidden=true;
  showProject();setVoice(voice);setView(view);
  project.transcript.forEach(([text,user])=>tell(text,user));
  $('engine').textContent=project.engine;review();update();arrange();showMatch(project.example);
}
function goHome(){
  stop();if($('engine').textContent.includes('正在本机'))$('engine').textContent='YIN · 已停止双引擎复核';
  pending?.abort();pending=null;
  saveCurrent();listProjects();
  $('home').hidden=false;$('work').hidden=true;
  ribbon();window.scrollTo(0,0);
}
for(const id of ['return','newProject','backHome','mobileBack'])$(id).onclick=goHome;
$('mobileChat').onclick=()=>$('conversation').classList.toggle('expanded');
$('soloWav').onclick=()=>download(Music.wav(performPlan(soloPlan()).slice(0,1)),Music.voices[voice].name+'.wav','audio/wav');
$('soloMidi').onclick=()=>download(Music.midi(Music.atRate(soloPlan(),rate)),Music.voices[voice].name+'.mid','audio/midi');
$('homeTop').onclick=()=>window.scrollTo({top:0,behavior:'smooth'});
$('goCreate').onclick=()=>$('brief').focus();
$('goLibrary').onclick=()=>$('library').scrollIntoView({behavior:'smooth'});
$('goRecent').onclick=()=>$('recent').scrollIntoView({behavior:'smooth'});
$('help').onclick=()=>$('guide').showModal();
$('gotIt').onclick=()=>$('guide').close();
$('record').addEventListener('click',()=>{if(!recorder)stop()},true);
$('upload').addEventListener('click',()=>stop(),true);
$('brief').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('record').focus()};
listProjects();
function ribbon(){
  const c=$('ribbon'),w=c.clientWidth,h=c.clientHeight;
  if(!w)return;
  const d=Math.min(2,devicePixelRatio);c.width=w*d;c.height=h*d;
  const g=c.getContext('2d');g.scale(d,h*d/550);
  const grad=g.createLinearGradient(0,0,w,0);
  ['#0089ca','#20ecff','#477dff','#ad99ff','#ff74b9','#fca985'].forEach((v,i)=>grad.addColorStop(i/5,v));
  g.strokeStyle=grad;
  for(let j=0;j<82;j++){
    const f=j/81;
    g.beginPath();
    for(let i=0;i<=w;i+=2){
      const t=i/w;
      const v=323+68*Math.sin(9*t+f*2.6)+54*Math.sin(18*t-1.2+f*1.8)+13*Math.cos(30*t+f*2);
      g.lineTo(i,v);
    }
    g.lineWidth=j%20===0?1.35:.65;g.globalAlpha=j%20===0?.36:.16;g.stroke();
  }
}
window.addEventListener('resize',ribbon);ribbon();
