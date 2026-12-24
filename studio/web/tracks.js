'use strict';
let scrollXTrack=0,scrollYTrack=0;
const trackWidth=164;
function normalizeLayers(){
 const all=['dialog',...P.pictures.filter(c=>c.front||c.look).reverse().map(c=>c.id),...P.pictures.filter(c=>!c.front&&!c.look).reverse().map(c=>c.id),...P.sounds.map(c=>c.id)];
 P.layers=(P.layers||all).filter(k=>all.includes(k));
 for(const id of all.filter(k=>!P.layers.includes(k))){
  if(P.sounds.some(c=>c.id===id))P.layers.push(id);
  else if(P.pictures.some(c=>c.id===id&&!c.front))P.layers.push(id);
  else P.layers.splice(P.layers.indexOf('dialog')+1,0,id);
 }
}
function editorPage(){
 const parts=P.panes||[34,53];
 const used=new Set(P.lines.map(l=>l.act));
 const choices=Object.fromEntries(Object.entries(actNames()).filter(([id])=>used.has(id)));
 const picker=used.size>1?select('timelineAct',choices,actId,'aria-label="定位到幕" title="定位到本幕第一句"'):'';
 return `<div class="edit" style="--bin:${parts[0]}%;--top:${parts[1]}%">
 <div class="topedit"><section class="panel bin stack">${assetTabs()}
 <div class="row"><input class="grow" placeholder="搜索素材" type="search" data-field="query" value="${esc(query)}">${btn('files','＋ 导入')}</div>
 <div id="resources" class="scroll" data-scroll>${resources()}</div></section><div class="splitter vertical" data-split="x"></div>
 <section class="preview"><div id="screen">正在载入…</div><div id="previewWarning" role="status" hidden></div>
 <div class="transport row">${btn('start','↤')}${btn('play','▶ 播放','','','id="play" disabled')}<input id="scrub" type="range" min="0" max="1" step=".001" value="0"><span id="clock"></span>${btn('export','导出 MP4','','primary','id="export" disabled')}</div></section></div>
 <div class="splitter" data-split="y"></div>
 <section class="timeline panel stack"><div class="row"><h2>时间轴</h2>${picker}<button class="quiet" data-act="locate" id="timecode" title="定位播放头"></button><span class="grow"></span><label class="row"><input type="checkbox" data-field="fadeIn" ${P.fadeIn?'checked':''}>开场淡入</label>片尾 ${num('tail',P.tail,0,600)} 秒　${btn('scale','−',-1)}${btn('scale','全片','fit','','title="缩放到整片 · 时间轴滚轮缩放，Shift + 滚轮横移"')}${btn('scale','＋',1)}</div>
 <div class="trackPane"><div id="tracks" class="scroll"></div><div id="headViewport"><div id="needle" title="拖动播放头" hidden></div></div></div></section></div>`;
}
const assetGroups={role:['人物',['looks']],visual:['画面',['image']],audio:['声音',['audio']],imports:['导入',['imports']]};
function assetTabs(){
 const active=Object.keys(assetGroups).find(k=>assetGroups[k][1].includes(tab));
 return `<div id="assetTabs"><div class="segments">${Object.entries(assetGroups).map(([k,[title,keys]])=>btn('tab',title,keys[0],active===k?'tint':'')).join('')}</div>
 <div class="row tabs">${assetGroups[active][1].map(k=>btn('tab',tabs[k],k,k===tab?'tint':'quiet')).join('')}</div></div>`;
}
const trackSpan=()=>Math.max(.1,total(),...clips().map(c=>c.end));
function syncHead(){
 const tracks=$('#tracks'),head=$('#needle');
 const width=tracks.clientWidth-trackWidth,pos=time*zoom-tracks.scrollLeft;
 head.hidden=false;
 head.style.left=clamp(pos,0,width-2)+'px';
 head.classList.toggle('beforeView',pos<0);
 head.classList.toggle('afterView',pos>width);
 head.parentNode.style.height=tracks.clientHeight+'px';
 head.parentNode.style.width=width+'px';
}
function drawRuler(){
 const tracks=$('#tracks'),ruler=$('.lane:first-child .rail',tracks);
 const step=[.2,.5,1,2,5,10,15,30,60,120,300,600,900,1800,3600,7200].find(n=>n*zoom>=58)||14400;
 const start=Math.floor(tracks.scrollLeft/zoom/step),end=Math.ceil((tracks.scrollLeft+tracks.clientWidth-trackWidth)/zoom/step);
 const range=start+':'+end+':'+step+':'+zoom;
 if(ruler.dataset.range===range)return;
 ruler.dataset.range=range;
 tracks.style.setProperty('--tick',`${step*zoom}px`);
 let html='';
 for(let i=start;i<=end;i++){
  const t=i*step;
  html+=`<small style="left:${t*zoom}px">${t>=60?Math.floor(t/60)+':'+pad(Math.round(t%60*10)/10):+t.toFixed(1)+'s'}</small>`;
 }
 ruler.innerHTML=html;
}
function drawTracks(){
 const tracks=$('#tracks'),left=tracks.scrollLeft,top=tracks.scrollTop;
 const width=Math.ceil(trackSpan()*zoom)+60;
 const lane=(name,html,owner='',kind='',move=true)=>`<div class="lane" data-owner="${owner}" data-kind="${kind}"><b title="${esc(name)}${owner?' · 拖动排序':''}">${owner&&move?'<i>⠿</i>':''}<span>${esc(name)}</span></b><div class="rail">${html}</div></div>`;
 const block=(cls,id,start,end,title,body,extra='')=>`<div class="block ${cls}${(end-start)*zoom<25?' narrow':''}" data-block="${id}" title="${esc(title)}" style="left:${start*zoom}px;width:${Math.max(.5,(end-start)*zoom)}px" ${extra}>${body}</div>`;
 const handles=s=>`<em data-edge="start"></em>${esc(s)}<em data-edge="end"></em>`;
 let rows=lane('轨道','');
 for(const id of P.layers){
  if(id==='dialog'){
   rows+=lane('台词',plan.lines.map((l,i)=>block('talk',l.id,l.at,l.at+l.duration,l.zh,esc(l.zh))+(i<plan.lines.length-1?block('gap',l.id,l.at+l.duration,plan.lines[i+1].at,`停顿 ${l.gap} 秒`,l.gap?fmt(l.gap):''):'' )).join(''),id,'dialog');
   continue;
  }
  const c=clips().find(a=>a.id===id),kind=c.src?'pictures':'sounds';
  rows+=lane(c.label,block(kind,id,c.start,c.end,c.label,handles(c.label)),id,kind);
 }
 tracks.innerHTML=`<div id="strip" style="width:${width+trackWidth}px">${rows}</div>`;
 paintPick();
 const issues=new Map(plan.issues.map(x=>[x.line||x.clip||plan.lines.find(l=>l.act===x.act)?.id,x.message]));
 if(issues.size)for(const el of $$('.block:not(.gap)',tracks)){
  const issue=issues.get(el.dataset.block);
  if(issue){el.classList.add('offline');el.title=issue}
 }
 tracks.scrollTo(left,top);tracks.onscroll=()=>{
  if(!tracks.isConnected)return;
  scrollXTrack=tracks.scrollLeft;scrollYTrack=tracks.scrollTop;syncHead();drawRuler();
 };
 tracks.onscroll();
}
const atMouse=e=>clamp((Math.max(0,e.clientX-$('#tracks').getBoundingClientRect().left-trackWidth)+$('#tracks').scrollLeft)/zoom,0,36000);
function zoomTrack(factor,anchor){
 const tracks=$('#tracks');
 if(!plan||!tracks||!$('#strip')||tracks.closest('.trackPane').matches(':active'))return;
 const width=tracks.clientWidth-trackWidth,min=Math.min(86,(width-62)/trackSpan());
 const pixel=anchor??clamp(time*zoom-tracks.scrollLeft,0,width);
 const at=(tracks.scrollLeft+pixel)/zoom;
 const next=factor==='fit'?min:clamp(zoom*factor,min,360);
 if(next===zoom&&factor!=='fit')return;
 zoom=next;drawTracks();
 tracks.scrollLeft=factor==='fit'?0:at*zoom-pixel;
 tracks.onscroll();
}
main.addEventListener('wheel',e=>{
 if(page!==4||!plan||!e.deltaY||!e.target.closest('.trackPane'))return;
 const tracks=$('#tracks'),x=e.clientX-tracks.getBoundingClientRect().left-trackWidth;
 if(x<0)return;
 e.preventDefault();
 if(e.shiftKey){tracks.scrollLeft+=e.deltaY;return}
 zoomTrack(Math.exp(-clamp(e.deltaY*(e.deltaMode?32:1),-160,160)*.0023),x);
},{passive:false});
function laneOwner(el){return clips().find(c=>c.id===el.closest('.lane')?.dataset.owner)}
main.addEventListener('dragstart',e=>{
 const el=e.target.closest('[data-asset]');if(!el)return;
 drag={kind:tab,id:el.dataset.asset};e.dataTransfer.setData('text/plain',drag.id);
});
main.addEventListener('dragend',()=>drag=null);
main.addEventListener('dragover',e=>{if(page===4)e.preventDefault()});
main.addEventListener('drop',e=>{
 if(page!==4)return;e.preventDefault();const t=e.target.closest('#strip')?atMouse(e):undefined;
 if(e.dataTransfer.files.length)return importFiles([...e.dataTransfer.files],plan?t:undefined).catch(failure);
 if(!drag||!plan)return;
 try{insert(drag.kind,drag.id,t??time)}catch(error){failure(error)}
});
function pointer(e,onMove,onDone){
 const el=e.target;el.setPointerCapture(e.pointerId);
 el.onpointermove=onMove;
 el.onpointerup=el.onpointercancel=ev=>{el.onpointermove=el.onpointerup=el.onpointercancel=null;onDone(ev)};
}
function resizePanes(e){
 const el=$('.edit'),box=el.getBoundingClientRect(),width=e.target.dataset.split==='x';
 pointer(e,ev=>{
  const size=width?clamp((ev.clientX-box.left)/box.width*100,24,55):clamp((ev.clientY-box.top)/box.height*100,32,72);
  el.style.setProperty(width?'--bin':'--top',size+'%');
 },()=>{P.panes=['--bin','--top'].map(k=>parseFloat(el.style.getPropertyValue(k)));mark()});
}
function dragPicture(e){
 const r=stage.canvas.getBoundingClientRect(),scale=Math.min(r.width/1136,r.height/640);
 return positionPicture(e,(e.clientX-r.left-r.width/2)/scale+568,(e.clientY-r.top-r.height/2)/scale+320,scale);
}
function clipPointer(e,el){
 const c=laneOwner(el),edge=e.target.dataset.edge,{start,end}=c;
 let moved=false;
 pointer(e,ev=>{
  if(!moved&&Math.abs(ev.clientX-e.clientX)<3)return;moved=true;
  const delta=(ev.clientX-e.clientX)/zoom;
  if(edge==='end')c.end=+clamp(end+delta,start+.05,36000).toFixed(3);
  else{
   c.start=+clamp(start+delta,0,edge?end-.05:36000-(end-start)).toFixed(3);
   if(!edge)c.end=+(c.start+end-start).toFixed(3);
  }
  el.style.left=c.start*zoom+'px';el.style.width=(c.end-c.start)*zoom+'px';
 },ev=>{if(moved)changed();else seek(atMouse(ev))});
}
function scrubTrack(e){
 e.preventDefault();const tracks=$('#tracks'),r=tracks.getBoundingClientRect();
 const update=ev=>{
  if(ev.clientX>r.left+tracks.clientWidth)tracks.scrollLeft+=20;
  if(ev.clientX<r.left+trackWidth)tracks.scrollLeft-=20;
  seek(atMouse(ev),false)
 };
 update(e);pointer(e,update,update)
}
function dragLayer(e,head){
 e.preventDefault();stopPlayback();
 const id=head.parentElement.dataset.owner,tracks=$('#tracks'),box=tracks.getBoundingClientRect();
 const groups=P.layers.map(key=>$$('.lane').filter(el=>el.dataset.owner===key));
 const source=P.layers.indexOf(id);
 let dest=source,moved=false;
 const clear=()=>$$('.moving,.dropTop,.dropBottom',tracks).forEach(n=>n.classList.remove('moving','dropTop','dropBottom'));
 pointer(e,ev=>{
  if(!moved&&Math.abs(ev.clientY-e.clientY)<4)return;
  moved=true;clear();
  if(ev.clientY<box.top+40)tracks.scrollTop-=10;
  if(ev.clientY>box.bottom-20)tracks.scrollTop+=10;
  groups[source].forEach(n=>n.classList.add('moving'));
  const others=groups.filter((_,i)=>i!==source);
  dest=others.filter(rows=>ev.clientY>(rows[0].getBoundingClientRect().top+rows.at(-1).getBoundingClientRect().bottom)/2).length;
  if(others[dest])others[dest][0].classList.add('dropTop');
  else others.at(-1)?.at(-1).classList.add('dropBottom');
 },ev=>{
  clear();
  if(!moved)return;
  if(dest===source||ev.type==='pointercancel')return;
  P.layers.splice(source,1);P.layers.splice(dest,0,id);changed()
 });
}
main.addEventListener('pointerdown',e=>{
 if(page!==4||e.button!==0)return;
 if(e.target.dataset.split)return resizePanes(e);
 if(!plan)return;
 if(e.target===stage.canvas){stopPlayback();return dragPicture(e)}
 if(e.target.closest('#needle')){stopPlayback();return scrubTrack(e)}
 if(!e.target.closest('#strip'))return;
 const head=e.target.closest('.lane>b');
 if(head)return head.parentElement.dataset.owner?dragLayer(e,head):undefined;
 stopPlayback();const el=e.target.closest('.block');
 if(!el){
  if(e.clientX<$('#tracks').getBoundingClientRect().left+trackWidth)return;
  return scrubTrack(e)
 }
 pickBlock(el);
 if(el.classList.contains('talk')){seek(atMouse(e));return}
 if(el.classList.contains('gap'))return openBlock(el,time,e);
 clipPointer(e,el);
});
main.addEventListener('contextmenu',e=>{
 const el=e.target.closest('#needle')?document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.matches('.block')):e.target.closest('.block');
 if(el){e.preventDefault();openBlock(el,atMouse(e),e)}
});
main.addEventListener('dblclick',e=>{const el=e.target.closest('.block');if(el)openBlock(el,atMouse(e),e)});
function openBlock(el,t,e){
 pickBlock(el);
 stopPlayback();const id=el.dataset.block;
 const panel=(title,fields)=>showPopup(e.clientX,e.clientY,`<h3>${esc(title)}</h3>${fields}`,'properties');
 if(el.matches('.talk,.gap')){
  const l=P.lines.find(l=>l.id===id);lineId=id;actId=l.act;
  panel(nameOf(l.speaker),`<div class="stack"><p>${esc(l.zh)}</p>${label('句后停顿 · 秒',num('editGap',l.gap,0,60,.01))}<div class="row">${btn('lineOK','确定','','primary')}${btn('zero','删除停顿')}${btn('backLine','回到剧本')}</div></div>`);return;
 }
 const c=laneOwner(el);selected=clone(c);seek(clamp(t,c.start,Math.min(c.end-.001,total())));
 const spec=[fieldNum('start','开始 / 秒',c.start),fieldNum('end','结束 / 秒',c.end)];
 if(c.src){
  spec.push(fieldNum('fade','淡入淡出 / 秒',c.fade,0,60),fieldNum('zoom','缓慢放大比例',c.zoom,0,4,.01),fieldNum('shake','震动幅度',c.shake,0,50,1),fieldNum('scale','基础缩放',c.scale,.01,6,.01),fieldNum('x','水平偏移',c.x,-2000,2000,5),fieldNum('y','垂直偏移',c.y,-1500,1500,5),label('画面适配',select('c_fit',{cover:'铺满',contain:'完整显示'},c.fit)),fieldNum('rotation','旋转 / °',c.rotation||0,-360,360,1),fieldNum('opacity','不透明度',c.opacity??1,0,1,.05));
 }else spec.push(fieldNum('gain','音量',c.gain,0,2,.01),fieldNum('offset','音频起点',c.offset),fieldNum('fade','淡入淡出 / 秒',c.fade,0,60),check('loop','循环播放',c.loop));
 showPopup(e.clientX,e.clientY,`<h3>${esc(c.label)}</h3>
  ${c.src?pictureTools(c):''}
  <details><summary>${c.src?'画面与动效':'音量与播放'}</summary>
  <div class="spec">${spec.join('')}</div></details>${btn('applyClip','应用','','primary fileApply')}
  <hr>${menuRow('split','在播放头切分','S')}${menuRow('deleteClip','移除片段','Delete')}`,'clipMenu');
 if(c.src)previewPicture(c);
}
Object.assign(actions,{
 deleteClip(){for(const k of ['pictures','sounds'])P[k]=P[k].filter(c=>c.id!==selected.id);modal.close();changed()},
 split:()=>actions.applyClip('split'),
 applyClip(mode){
  const c=selected;
  readClipFields(c);
  if(c.end-c.start<.049)throw Error('片段至少需要 0.05 秒');
  if(mode==='split')cutPoint(c.start,c.end);
  const live=clips().find(a=>a.id===c.id);
  if(c.retime){
   delete live.span;delete live.elapsed;delete c.span;delete c.elapsed;delete c.retime;
  }
  Object.assign(live,c);
  if(mode==='split')splitClip(live);
  modal.close();changed();
 }
});
