'use strict';
(()=>{
  const ui=id=>document.getElementById('song'+id),root=ui('Editor');
  const {rate,groups,slices,stitch,coefficients,peakGain,wav}=StemMix;
  const labels={vocals:'人声',drums:'鼓组',bass:'贝斯',other:'其他伴奏',guitar:'吉他',piano:'钢琴'};
  const tones={vocals:'#94bbff',drums:'#ffba83',bass:'#64dcc5',other:'#c6abff',guitar:'#ff9fb6',piano:'#e0e681'};
  const titles={scnet:'SCNet 四轨',htdemucs_6s:'Demucs 六轨'};
  const installed=(document.querySelector('main').dataset.stems||'').split(' ');
  const hasTags=document.querySelector('main').dataset.openmic==='1';
  const setPressed=(b,v)=>b.setAttribute('aria-pressed',String(v));
  const message=text=>{ui('Status').textContent=text};
  const toTime=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
  let song=null,model='',task=null,scan=null,exporting=false,decoding=false;
  let context,nodes=[],offset=0,origin=0,selected=[],original=true,loop=false;
  let revision=0,protectTimer,animation,trim=1;
  const version=()=>song?.versions[model];
  const tracks=()=>version()?.tracks||[];
  const audio=()=>[song.mix,...tracks().map(t=>t.audio)];
  const stereo=()=>[0,1].map(c=>audio().map(buffer=>buffer.getChannelData(c)));
  const now=()=>nodes.length?Math.min(song.mix.duration,Math.max(0,context.currentTime-origin)):offset;
  const mixState=()=>tracks().map(t=>({gain:t.gain,muted:t.muted}));
  function show(){
    if(loading||recorder||!$('work').hidden)return;
    stop();$('home').hidden=true;root.hidden=false;
    if(!installed.includes('scnet')){
      ui('Choose').disabled=true;
      const info=ui('Setup');info.hidden=false;
      if(location.protocol==='file:'){
        info.textContent='歌曲分轨需要本机服务。请双击项目里的 start-studio.cmd，然后';
        const a=document.createElement('a');a.href='http://127.0.0.1:8765/#songs';a.textContent='打开本机分轨工作室';info.append(a);
      }else{
        info.textContent='分轨模型尚未安装，请运行 setup-separation.cmd 后重新启动工作室。';
      }
    }
    if(location.hash!=='#songs')window.history.replaceState(null,'','#songs');
    window.scrollTo(0,0);
  }
  for(const id of ['splitOpen','splitNav'])$(id).onclick=show;
  ui('Home').onclick=()=>{
    if(exporting||decoding)return;
    pause();root.hidden=true;$('home').hidden=false;
    window.history.replaceState(null,'',location.pathname+location.search);
    ribbon();window.scrollTo(0,0);
  };
  function paintWave(canvas,buffer,color){
    const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const l=buffer.getChannelData(0),r=buffer.getChannelData(1);
    g.clearRect(0,0,w,h);g.fillStyle=color;
    const bars=Math.floor(w/5),peaks=new Float32Array(bars);
    for(let j=0;j<bars;j++){
      const a=Math.floor(l.length*j/bars),b=Math.floor(l.length*(j+1)/bars);
      for(let i=a;i<b;i+=Math.max(1,Math.floor((b-a)/300))){
        peaks[j]=Math.max(peaks[j],Math.abs(l[i]),Math.abs(r[i]));
      }
    }
    const scale=(h*.45)/Math.max(.12,...peaks);
    peaks.forEach((p,i)=>{const amp=Math.max(.9,scale*p);g.fillRect(i*5,h/2-amp,3,amp*2)});
  }
  function clock(){
    if(!song)return;
    const pos=now(),d=song.mix.duration;
    ui('Seek').value=pos;ui('Wave').querySelector('i').style.left=100*pos/d+'%';
    ui('Clock').textContent=toTime(pos)+' / '+toTime(d);
    if(nodes.length)animation=requestAnimationFrame(clock);
  }
  function pause(){
    if(!nodes.length)return;
    offset=now();
    cancelAnimationFrame(animation);
    for(const {source,level} of nodes){
      source.onended=null;source.stop();source.disconnect();level.disconnect();
    }
    nodes=[];ui('Play').textContent='▶ 播放';clock();
  }
  function levels(){
    const gains=coefficients(tracks(),selected,original);
    nodes.forEach(({level},i)=>{
      level.gain.setTargetAtTime(gains[i]*trim,context.currentTime,.009);
    });
  }
  function updateMonitor(){
    const v=++revision;
    clearTimeout(protectTimer);
    setPressed(ui('Original'),original);setPressed(ui('Mix'),!original&&!selected.length);
    const chosen=selected.map(i=>tracks()[i]);
    setPressed(ui('Duo'),chosen.length===2&&chosen.every(t=>['piano','guitar'].includes(t.name)));
    const rowElements=ui('Tracks').children;
    tracks().forEach((t,i)=>{
      const el=rowElements[i];if(!el)return;
      el.classList.toggle('muted',t.muted);
      el.querySelector('input').value=Math.round(t.gain*100);
      el.querySelector('output').textContent=Math.round(t.gain*100)+'%';
      const active=selected.includes(i);
      el.classList.toggle('selected',active);
      el.classList.toggle('excluded',!!selected.length&&!active);
      setPressed(el.querySelector('.solo'),active&&selected.length===1);
      const join=el.querySelector('.join');
      setPressed(join,active);
      join.textContent=active?'移出':'同听';
      join.setAttribute('aria-label',(active?'移出':'同听')+labels[t.name]);
      setPressed(el.querySelector('.mute'),t.muted);
    });
    ui('Undo').disabled=!(version()?.history.length);
    ui('Listening').textContent=original?'正在试听 · 原曲':
      chosen.length?(chosen.length===1?'独听':'同听')+' · '+chosen.map(t=>labels[t.name]).join(' ＋ ')+
        (chosen.some(t=>t.muted)?'（暂时忽略所选轨静音）':''):
      tracks().every(t=>t.muted||!t.gain)?'合奏 · 全部静音':'合奏 · '+titles[model];
    const gains=coefficients(tracks(),selected,original);
    ui('Trim').textContent='';
    levels();
    protectTimer=setTimeout(async()=>{
      const measured=await peakGain(stereo(),gains,()=>v===revision);
      if(v!==revision||measured===null)return;
      trim=measured;levels();
      ui('Trim').textContent=trim<.9999?'防削波 · 统一衰减 '+(-20*Math.log10(trim)).toFixed(1)+' dB':'';
    },95);
  }
  async function play(){
    if(!song||exporting||nodes.length||root.hidden)return;
    try{
      context=context||new AudioContext({sampleRate:rate});
      if(context.state!=='running')await context.resume();
      if(nodes.length||exporting||root.hidden)return;
      if(offset>=song.mix.duration-.001)offset=0;
      const gains=coefficients(tracks(),selected,original);
      nodes=audio().map((buffer,i)=>{
        const source=context.createBufferSource(),level=context.createGain();
        source.buffer=buffer;level.gain.value=gains[i]*trim;source.connect(level);level.connect(context.destination);
        return {source,level};
      });
      const first=nodes[0];
      first.source.onended=()=>{
        if(nodes[0]!==first)return;
        pause();offset=0;clock();if(loop)play();
      };
      const at=context.currentTime+.03;
      origin=at-offset;
      for(const node of nodes)node.source.start(at,offset);
      ui('Play').textContent='Ⅱ 暂停';clock();updateMonitor();
    }catch(e){pause();message('播放未启动，请检查浏览器的音频权限后再试。')}
  }
  function monitor(isOriginal,indices=[]){
    original=isOriginal;selected=indices;updateMonitor();
    if(!nodes.length)play();
  }
  function seek(pos){
    const running=nodes.length>0;pause();offset=pos;clock();if(running)play();
  }
  ui('Play').onclick=()=>nodes.length?pause():play();
  ui('Rewind').onclick=()=>{pause();offset=0;play()};
  ui('Seek').oninput=e=>seek(+e.target.value);
  ui('Loop').onclick=()=>{loop=!loop;setPressed(ui('Loop'),loop)};
  ui('Original').onclick=()=>monitor(true);
  ui('Mix').onclick=()=>monitor(false);
  ui('Duo').onclick=()=>monitor(false,ui('Duo').getAttribute('aria-pressed')==='true'?[]:
    tracks().flatMap((t,i)=>['guitar','piano'].includes(t.name)?[i]:[]));
  function renderTags(){
    const box=ui('Candidates'),list=song.candidates;
    box.replaceChildren();
    ui('Count').textContent=list.length?list.length+' 类候选':'';
    for(const {key,label,at} of list){
      const button=document.createElement('button'),hint=document.createElement('small'),time=document.createElement('span');
      const direct=tracks().some(t=>t.name===key);
      hint.textContent=direct?'有同名轨':model==='scnet'&&['guitar','piano'].includes(key)?'六轨可尝试':'仅定位';
      time.textContent='▶ '+toTime(at);
      button.append(label,hint,time);
      button.title='从 '+toTime(at)+' 听原曲片段，核对'+label;
      button.onclick=()=>{pause();offset=at;clock();monitor(true)};
      box.append(button);
    }
  }
  async function identify(){
    if(!song?.versions.scnet||scan)return;
    const current=song,parts=InstrumentScan.windows(current.mix.length);
    const status=ui('ScanStatus'),action=ui('ScanAction');
    ui('Tags').hidden=false;
    action.hidden=true;
    if(!hasTags){status.textContent='运行 setup-instruments.cmd 安装本机识别模型后，在新标签页打开工作室。';return}
    if(!parts.length){status.textContent='乐器识别需要至少 2 秒的音频。';return}
    const job=scan=new AbortController(),rows=[];
    const {signal}=job;
    current.candidates=[];renderTags();
    action.hidden=false;action.textContent='停止识别';
    try{
      for(const [i,part] of parts.entries()){
        status.textContent='本机识别 '+(i+1)+' / '+parts.length+' 段 · 可继续混音';
        const {pcm,power}=InstrumentScan.prepare(current.mix,current.versions.scnet.tracks,part);
        const res=await fetch('/instruments',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:pcm,signal});
        if(!res.ok)throw Error('Tagging failed');
        const scores=await res.json();
        signal.throwIfAborted();
        rows.push({scores,power,start:part[0]});
        current.candidates=InstrumentScan.candidates(rows,parts.length);
        renderTags();
      }
      action.hidden=true;
      status.textContent=current.candidates.length?'点候选听原曲片段。类别可能有误或遗漏，人声不计入。':
        '暂时没有足够线索判断乐器种类，仍可逐轨试听。';
    }catch(e){
      if(current!==song)return;
      status.textContent=(signal.aborted?'识别已停止。':'乐器识别失败。')+'分轨仍可使用，候选仅覆盖已分析片段。';
      action.textContent='重新识别';
    }finally{
      if(job===scan)scan=null;
    }
  }
  ui('ScanAction').onclick=()=>scan?scan.abort():identify();
  function remember(state){
    const v=version();
    if(!state||!state.some((t,i)=>t.gain!==v.tracks[i].gain||t.muted!==v.tracks[i].muted))return;
    v.history.push(state);if(v.history.length>60)v.history.shift();
  }
  function editMix(){
    if(original)original=false;
    message('');updateMonitor();
  }
  ui('Undo').onclick=()=>{
    const prev=version()?.history.pop();if(!prev)return;
    tracks().forEach((t,i)=>Object.assign(t,prev[i]));selected=[];editMix();
  };
  ui('Reset').onclick=()=>{
    const prev=mixState();tracks().forEach(t=>{t.gain=1;t.muted=false});
    remember(prev);selected=[];editMix();
  };
  function renderRows(){
    ui('Tracks').replaceChildren();
    tracks().forEach((t,i)=>{
      const name=labels[t.name],el=document.createElement('div');
      el.className='stemRow';el.style.setProperty('--tone',tones[t.name]);
      el.innerHTML='<label></label><canvas width="700" height="78" aria-hidden="true"></canvas>'+
       '<input type="range" min="0" max="150" step="1"><output class="stemLevel"></output>'+
       '<button class="solo">独听</button><button class="join">同听</button><button class="mute">静音</button>';
      const slider=el.querySelector('input'),label=el.querySelector('label');
      label.textContent=name;label.htmlFor=slider.id='stem-'+t.name;
      slider.setAttribute('aria-label',name+'音量');slider.title='双击恢复 100%';
      let prev=null;
      slider.oninput=()=>{prev??=mixState();t.gain=Number(slider.value)/100;editMix()};
      slider.onchange=()=>{remember(prev);prev=null;updateMonitor()};
      slider.ondblclick=()=>{prev=mixState();t.gain=1;remember(prev);prev=null;editMix()};
      const one=el.querySelector('.solo'),mute=el.querySelector('.mute');
      one.setAttribute('aria-label','独听'+name);mute.setAttribute('aria-label','静音'+name);
      one.onclick=()=>monitor(false,selected.length===1&&selected[0]===i?[]:[i]);
      el.querySelector('.join').onclick=()=>monitor(false,selected.includes(i)?selected.filter(j=>j!==i):[...selected,i]);
      mute.onclick=()=>{const state=mixState();t.muted=!t.muted;remember(state);selected=[];editMix()};
      paintWave(el.querySelector('canvas'),t.audio,tones[t.name]);
      ui('Tracks').append(el);
    });
  }
  function controls(){
    const ready=!!version();
    ui('Landing').hidden=!!song;
    ui('Studio').hidden=!song;
    ui('Replace').hidden=!song;
    ui('Home').disabled=decoding||exporting;
    ui('Choose').disabled=decoding||!installed.includes('scnet');
    ui('Replace').disabled=!!task||decoding||exporting;
    ui('Export').disabled=!ready||!!task||exporting||decoding;
    ui('Mix').disabled=!ready;
    ui('Duo').hidden=model!=='htdemucs_6s';
    ui('Reset').disabled=!ready;
    ui('Undo').disabled=!version()?.history.length;
    ui('Progress').hidden=!task;
    root.querySelector('.songAssistant').classList.toggle('running',!!task);
    ui('Retry').hidden=!!task||ready;
    ui('Refine').hidden=!ready||!!task||!!song?.versions.htdemucs_6s;
    ui('Refine').disabled=!installed.includes('htdemucs_6s');
    for(const b of ui('Versions').children){
      b.disabled=!song?.versions[b.dataset.version]||exporting;
      setPressed(b,b.dataset.version===model);
    }
  }
  function switchTo(key){
    const running=nodes.length>0;pause();
    model=key;selected=[];original=false;
    renderRows();controls();updateMonitor();renderTags();
    ui('Note').textContent=key==='scnet'?
      (song.versions.htdemucs_6s?'当前使用四轨。两版各自保留混音设置。':'人声可能包含和声。想单听其他伴奏里的吉他或钢琴，可以从原曲再试六轨分离。'):
      '六轨已从原曲单独生成。吉他和钢琴是估计声部，可能有串音或接近静音。点四轨可回到原来的混音。';
    if(running)play();
  }
  for(const b of ui('Versions').children)b.onclick=()=>switchTo(b.dataset.version);
  async function separate(key){
    if(task||exporting||!song)return;
    const request=task=new AbortController(),signal=request.signal;
    const mix=song.mix,parts=Array.from(slices(mix.length)),names=groups[key];
    message('');controls();
    ui('Task').textContent=titles[key];ui('Meter').value=0;
    ui('Note').textContent=key==='scnet'?'正在本机分离，你可以先听原曲。':'从原曲重新分离。完成后可切换两版，取消不会改变四轨。';
    try{
      const result=names.map(name=>({name,audio:new AudioBuffer({length:mix.length,numberOfChannels:2,sampleRate:rate}),gain:1,muted:false}));
      for(const [index,part] of parts.entries()){
        signal.throwIfAborted();
        const n=part.end-part.from,pcm=new Float32Array(n*2);
        for(let c=0;c<2;c++)pcm.set(mix.getChannelData(c).subarray(part.from,part.end),c*n);
        ui('Steps').textContent='正在处理第 '+(index+1)+' / '+parts.length+' 段 · '+Math.floor(100*index/parts.length)+'%';
        const response=await fetch('/stems/'+key,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:pcm,signal});
        if(!response.ok){
          if([503,422].includes(response.status))throw Error('请检查模型及依赖，运行 setup-separation.cmd 后重启工作室。');
          throw Error('本机分离失败（'+response.status+'），原曲与已有版本已保留。');
        }
        const decoded=new Float32Array(await response.arrayBuffer());
        signal.throwIfAborted();
        if(decoded.length!==names.length*2*n)throw Error('模型输出长度不符，请重试。');
        result.forEach((track,i)=>{
          for(let c=0;c<2;c++){
            const start=(2*i+c)*n;
            stitch(track.audio.getChannelData(c),decoded.subarray(start,start+n),part);
          }
        });
        ui('Meter').value=(index+1)/parts.length;
      }
      song.versions[key]={tracks:result,history:[]};
      switchTo(key);
      if(key==='scnet')identify();
    }catch(error){
      ui('Note').textContent=signal.aborted?'已取消此次分离。原曲和已完成的分轨仍可用。':
        error.name==='RangeError'||error.name==='NotSupportedError'?'内存不足，请使用较短的录音。':
        error.name==='TypeError'?'连接本机服务失败，请确认工作室仍在运行。':error.message;
    }finally{
      task=null;controls();
    }
  }
  ui('Retry').onclick=()=>separate('scnet');
  ui('Refine').onclick=()=>separate('htdemucs_6s');
  ui('Cancel').onclick=()=>task?.abort();
  async function loadFile(file){
    if(!file||decoding||task||exporting||!installed.includes('scnet'))return;
    if(file.size>256*1024**2)return message('单个文件不能超过 256 MiB。');
    if(song&&!confirm('换歌会清空当前分轨和混音设置。已导出需要的合奏吗？'))return;
    pause();decoding=true;controls();message('正在本机解码，请稍候…');
    const old=ui('Studio');old.inert=true;
    let next;
    try{
      const decoder=new OfflineAudioContext(2,1,rate);
      let mix=await decoder.decodeAudioData(await file.arrayBuffer());
      if(mix.length<rate*.5||mix.length>rate*600)throw Error('请选择 0.5 秒至 10 分钟的歌曲。');
      if(mix.numberOfChannels>2)throw Error('目前支持单声道或双声道歌曲。');
      if(mix.numberOfChannels===1){
        const two=new AudioBuffer({length:mix.length,numberOfChannels:2,sampleRate:rate});
        for(let i=0;i<2;i++)two.copyToChannel(mix.getChannelData(0),i);
        mix=two;
      }
      let peak=0;
      for(let c=0;c<2;c++){
        const x=mix.getChannelData(c);
        for(let i=0;i<x.length;i++)peak=Math.max(peak,Math.abs(x[i]));
      }
      if(!Number.isFinite(peak)||peak>16)throw Error('录音中有异常采样值，请重新导出音频再试。');
      if(peak<1e-7)throw Error('没有检测到声音，请换一首歌曲。');
      next={mix,name:file.name,versions:{},peak,candidates:[]};
    }catch(e){
      message(e.name==='Error'?e.message:'无法解码这份文件，请使用 WAV、MP3 或浏览器支持的音频。');
    }finally{decoding=false;old.inert=false;controls()}
    if(!next)return;
    scan?.abort();scan=null;ui('Tags').hidden=true;
    song=next;offset=0;model='';original=true;selected=[];trim=1/Math.max(1,song.peak);
    ui('Title').textContent=song.name;ui('Format').textContent=toTime(song.mix.duration)+' · 44.1 kHz · 双声道';
    ui('Seek').max=song.mix.duration;
    renderRows();controls();clock();updateMonitor();
    paintWave(ui('Wave').querySelector('canvas'),song.mix,'#b5f682');
    window.scrollTo(0,0);
    await separate('scnet');
  }
  ui('Choose').onclick=ui('Replace').onclick=()=>ui('File').click();
  ui('File').onchange=e=>{const file=e.target.files[0];e.target.value='';loadFile(file)};
  const drop=ui('Drop');
  root.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};
  root.ondragleave=()=>drop.classList.remove('drag');
  root.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');loadFile(e.dataTransfer.files[0])};
  ui('Export').onclick=async()=>{
    if(task||decoding||exporting||!version())return;
    pause();exporting=true;controls();
    const panel=ui('Studio');panel.inert=true;
    const gains=coefficients(tracks());
    try{
      message('核对合奏峰值…');
      const channels=stereo(),trim=await peakGain(channels,gains);
      const encoded=await wav(channels,gains,trim,p=>message('正在导出合奏 · '+Math.round(p*100)+'%'));
      const link=document.createElement('a'),fileURL=URL.createObjectURL(new Blob([encoded],{type:'audio/wav'}));
      link.download=song.name.replace(/\.[^.]+$/,'')+'-'+titles[model]+'-合奏.wav';
      link.href=fileURL;link.click();setTimeout(()=>URL.revokeObjectURL(fileURL),30000);
      message('已导出当前'+titles[model]+'合奏，使用各轨音量和静音设置。'+(trim<.9999?'防削波衰减 '+(-20*Math.log10(trim)).toFixed(1)+' dB。':''));
    }catch(e){message('合奏导出失败，请检查浏览器可用内存或缩短音频。')}
    finally{exporting=false;panel.inert=false;controls()}
  };
  if(location.hash==='#songs')show();
})();
