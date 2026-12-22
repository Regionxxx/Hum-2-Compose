const Notation=(()=>{
  const degrees=[0,0,1,1,2,3,3,4,4,5,5,6];
  const sharp=p=>[1,3,6,8,10].includes(p%12);
  const diatonic=p=>7*Math.floor(p/12)+degrees[p%12];
  function rhythm(beats){
    return [.125,.25,.375,.5,.75,1,1.5,2,3,4,6,8].reduce((a,b)=>Math.abs(beats-a)<Math.abs(beats-b)?a:b);
  }
  function draw(canvas,notes,view,bpm,duration,cursor,selected,grid){
    const ctx=canvas.getContext('2d'),scale=devicePixelRatio||1,staff=view==='staff',roll=view==='roll';
    const left=50, pitches=notes.map(n=>n.pitch),low=Math.min(...pitches)-1,high=Math.max(...pitches)+1;
    const bass=(low+high)/2<59, base=diatonic(bass?43:64);
    const staffHeight=Math.max(110,(diatonic(high)-base)*5+51);
    const height=staff?staffHeight+Math.max(94,(base-diatonic(low))*5+62):214;
    const gap=Math.min(.5,...notes.slice(1).map((n,i)=>n.start-notes[i].start));
    const density=roll?72:Math.max(72,Math.min(320,33/gap));
    const w=Math.max(canvas.parentElement.clientWidth,Math.ceil(duration*density+left+20));
    const width=w-left-22, px=width/duration, step=Math.min(23,160/(high-low));
    const x=t=>left+t*px;
    const pos=p=>staffHeight-(diatonic(p)-base)*5;
    const y=p=>98+((high+low)/2-p)*step;
    canvas.style.width=w+'px';canvas.style.height=height+'px';
    if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(height*scale)){
      canvas.width=Math.round(w*scale);canvas.height=Math.round(height*scale);
    }
    ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,height);
    function line(a,b,c,d,color,size=1){
      ctx.strokeStyle=color;ctx.lineWidth=size;ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();
    }
    function label(t,a,b,size,color){
      ctx.fillStyle=color;ctx.font=size+'px "Segoe UI Symbol", "Microsoft YaHei", sans-serif';ctx.fillText(t,a,b);
    }
    const ink='#ced5e1';
    if(roll){
      for(let p=low;p<=high;p++){
        ctx.fillStyle=sharp(p)?'#171922':'#20232c';
        ctx.fillRect(left,y(p)-step/2,width,step-.75);
        if(step>12||p%12===0)label(['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][p%12]+(Math.floor(p/12)-1),8,y(p)+4,11,'#a3aab8');
      }
    }else if(staff){
      for(let i=0;i<5;i++)line(4,staffHeight-10*i,w-6,staffHeight-10*i,'#868b9a');
      // Draw clefs as paths to remain legible without a music font.
      ctx.save();ctx.translate(23,staffHeight);ctx.strokeStyle=ink;ctx.lineWidth=2.2;
      const clef=bass?'M-10 -28 C-9 -44 22 -39 -9 -5 Q15 -35 2 -36 Q-6 -39 -10 -28':'M-3 -3 C-19 -21 13 -18 8 -4 C5 5 -15 2 -13 -12 C-11 -27 13 -36 1 -53 C-10 -43 4 -14 4 7 Q3 19 -5 14';
      ctx.stroke(new Path2D(clef));ctx.fillStyle=ink;
      for(const [a,b,r] of bass?[[11,-35,1.5],[11,-25,1.5],[-8,-28,3]]:[[-5,12,3]]){
        ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }else label('1=C',7,108,15,ink);
    const beat=60/bpm;
    for(let t=grid?.first??notes[0].start;t<duration;t+=beat){
      if(t<0)continue;
      line(x(t),8,x(t),height-25,roll?'#ffffff20':'#ffffff0c');
    }
    const stride=Math.max(1,Math.ceil(48/px));
    for(let t=0;t<duration;t+=stride)label(t+'s',x(t),height-7,11,'#878ea0');
    const rectangles=notes.map((n,i)=>{
      const a=x(n.start),len=Math.max(3,(n.end-n.start)*px-2);
      const color=cursor>0&&cursor>=n.start&&cursor<n.end?'#ffca73':i===selected?'#94ff59':roll?'#91b7ff':'#e7ecf7';
      const next=notes[i+1];
      const end=next&&next.start-n.end<.19*beat?next.start:n.end;
      const beats=rhythm((end-n.start)/beat),dotted=[.375,.75,1.5,3,6].includes(beats);
      if(roll){
        const h=Math.max(3,Math.min(17,step*.86));
        ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(a,y(n.pitch)-h/2,len,h,3);ctx.fill();
        if(i===selected&&len>=12)line(a+len-4,y(n.pitch)-h*.31,a+len-4,y(n.pitch)+h*.31,'#234b2f',2);
        return {rx:a,ry:y(n.pitch),rw:len};
      }
      const b=staff?pos(n.pitch):102;
      if(sharp(n.pitch))label('♯',a-13,b+6,16,color);
      if(staff){
        for(let j=staffHeight-50;j>=b;j-=10)line(a-9,j,a+9,j,ink);
        for(let j=staffHeight+10;j<=b;j+=10)line(a-9,j,a+9,j,ink);
        ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(a,b,6,4,-.35,0,Math.PI*2);ctx.fill();
        if(beats>=2){ctx.fillStyle='#171922';ctx.beginPath();ctx.ellipse(a,b,3,2,-.35,0,Math.PI*2);ctx.fill()}
        if(beats<4){
          const dir=b>staffHeight-20?1:-1;
          const stem=a+dir*5,tip=b-dir*29;
          line(stem,b,stem,tip,color,1.6);
          for(let j=0;j<(beats<.25?3:beats<.5?2:beats<1?1:0);j++){
            const q=tip+j*dir*5;
            ctx.beginPath();ctx.moveTo(stem,q);ctx.quadraticCurveTo(stem+10,q+dir*6,stem+7,q+dir*13);ctx.stroke();
          }
        }
      }else{
        label(String(degrees[n.pitch%12]+1),a-6,b+7,22,color);
        const octave=Math.floor(n.pitch/12)-5;
        const bars=beats<.25?3:beats<.5?2:beats<1?1:0;
        for(let j=0;j<bars;j++)line(a-8,b+11+4*j,a+8,b+11+4*j,color,1.6);
        for(let j=0;j<Math.abs(octave);j++)label('•',a-3,b+(octave>0?-17-6*j:20+4*bars+6*j),12,color);
        for(let j=1;j<Math.floor(beats);j++)if(a+j*beat*px<a+len)label('–',a+j*beat*px,b+4,16,color);
      }
      if(dotted)label('•',a+8,b+2,13,color);
      return {rx:a-8,ry:b,rw:16};
    });
    line(x(cursor),5,x(cursor),height-22,'#ffca73',1.4);
    return {rectangles,step,px,playhead:x(cursor)};
  }
  return {draw,diatonic,rhythm};
})();
if(typeof module!=='undefined')module.exports=Notation;
