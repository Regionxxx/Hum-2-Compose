// All proposals are data. The planner never mutates the accepted arrangement.
const Arranger=(()=>{
  const parts=[
    {name:'吉他',options:{arp:'分解和弦',strum:'节奏扫弦',off:'休止'}},
    {name:'电贝斯',options:{hold:'根音长奏',walk:'根音与五度交替',off:'休止'}},
    {name:'鼓组',options:{off:'休止',pulse:'轻拍',groove:'律动鼓组'}}
  ];
  const preset=style=>style==='flow'?['arp','hold','off']:['strum','walk','groove'];
  function propose(current,track,pattern){
    const part=parts[track];
    if(!part || !Object.hasOwn(part.options,pattern))throw Error('不支持的声部或奏法');
    if(current[track]===pattern)throw Error(part.name+'已经是这个奏法了。');
    const next=current.slice();
    next[track]=pattern;
    return {track,next,summary:part.name+' · '+part.options[current[track]]+' → '+part.options[pattern]+'，其余声部和主旋律不变。'};
  }
  // A restricted local command set. Ambiguous requests require clarification.
  function interpret(current,text){
    const command=text.trim().replace(/\s/g,'');
    const request=command.match(/^(?:请)?(?:只)?(?:把|让|给)?(吉他|电?贝斯|鼓组|鼓)(?:改为|换成|改成|用|来点|加点|弹|打|变成)?(分解和弦|分解|扫弦|节奏扫弦|根音长奏|长音|走动|活泼一点|轻拍|轻一点|律动|律动鼓组|休止|停下)[。！!]?$/);
    if(!request)throw Error('一次只改一种乐器。可以说“吉他改成扫弦”“贝斯走动”或“鼓组轻拍”。也可以直接选下方奏法。');
    const track=request[1]==='吉他'?0:request[1].includes('贝斯')?1:2;
    const map=[{'分解和弦':'arp','分解':'arp','扫弦':'strum','节奏扫弦':'strum'},
      {'根音长奏':'hold','长音':'hold','走动':'walk','活泼一点':'walk'},
      {'轻拍':'pulse','轻一点':'pulse','律动':'groove','律动鼓组':'groove'}];
    const pattern=['休止','停下'].includes(request[2])?'off':map[track][request[2]];
    if(!pattern)throw Error('这件乐器没有这种奏法，请从下方选择。');
    return propose(current,track,pattern);
  }
  function recommend(current,notes,goal){
    const count=notes.length;
    const span=notes.at(-1).end-notes[0].start;
    const density=count/span;
    const space=goal==='space'||(goal==='auto'&&density>=2.5);
    const choices=space?
      [[2,'pulse','groove'],[1,'hold','walk'],[0,'arp','strum'],[2,'off','pulse']]:
      [[2,'pulse','off'],[1,'walk','hold'],[2,'groove','pulse'],[0,'strum','arp']];
    const match=choices.find(([i,,from])=>current[i]===from);
    if(!match)throw Error('现有声部已满足这组规则，请直接选择想换的奏法。');
    const proposal=propose(current,match[0],match[1]);
    const reason=space?'减少伴奏中的密集节奏，给主奏留空间。':'增加节奏层次，保留主旋律和和弦。';
    proposal.summary='当前旋律平均每秒 '+density.toFixed(1)+' 个音。建议'+reason+proposal.summary;
    return proposal;
  }
  return {parts,preset,propose,interpret,recommend};
})();
if(typeof module!=='undefined')module.exports=Arranger;
