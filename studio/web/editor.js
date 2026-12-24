'use strict';
let stage,plan,loadChain=Promise.resolve(),stamp=0,film=new Audio(),time=0,raf,zoom=86,tab='looks',query='',limit=36,selected,drag,controller;
const tabs={looks:'本片立绘',image:'图片',audio:'声音',imports:'全部素材'};
const total=()=>plan?plan.frames/plan.fps:0;
const clips=()=>[...P.pictures,...P.sounds];
let preparedAudio, visualKey, returnToAct=false, importing=false;
function resetEditor(){
 stopPlayback();time=0;zoom=86;tab='looks';query='';selected=null;plan=null;
 preparedAudio=visualKey=picked=null;returnToAct=false;
 scrollXTrack=scrollYTrack=0;film.removeAttribute('src');
}
async function displayPlan(p,box,t){
 const ticket=++stamp;
 stage??=new Stage(document.createElement('canvas'));
 loadChain=loadChain.catch(()=>{}).then(async()=>{
  if(!box.isConnected||ticket!==stamp)return;
  for(const [i,l] of p.lines.entries()){
   try{fitText(stage.ctx,l.zh)}
   catch{p.issues.push({line:l.id,message:`第 ${i+1} 句字幕过长，请拆行`});l.zh='字幕过长，请拆行'}
  }
  const key=JSON.stringify([p.acts.map(a=>[a.id,a.bg]),p.lines.map(l=>l.act),p.pictures.map(c=>[c.id,c.src])]);
  if(key===visualKey)stage.plan=p;
  else{
   visualKey=null;
   await stage.prepare(p,true);
   if(!p.issues.length)visualKey=key;
  }
  if(!box.isConnected||ticket!==stamp)return;
  stage.draw(t);box.replaceChildren(stage.canvas);
 });return loadChain;
}
function stopPlayback(){film.pause();cancelAnimationFrame(raf);if($('#play'))$('#play').textContent='▶ 播放'}
function resources(){
 const items=tab==='looks'?P.looks.map(a=>[a.id,a.label,a.src,avatar(a.speaker),'image']):P.imports.filter(a=>tab==='imports'||tab===a.kind).map(a=>[a.id,a.name,'/file/'+a.id,'',a.kind]);
 const filtered=items.filter(([id,name])=>(id+name).toLowerCase().includes(query.toLowerCase()));
 return `<div class="assets ${tab==='looks'?'tiles':''}">`+filtered.slice(0,limit).map(([id,title,url,icon,type])=>{
  const img=type==='image';
  const listen=!img&&tab!=='looks'?btn('listen','▶',url,'quiet'):'';
  return `<div draggable="true" class="asset" data-asset="${esc(id)}" title="${esc(title)}">${icon||listen}${img?`<img loading="lazy" alt="" src="${esc(url)}">`:''}<span>${esc(title)}${title!==id&&tab!=='looks'&&tab!=='imports'?`<small> ${esc(id)}</small>`:''}</span>${btn('addClip','＋',id,'quiet')}</div>`;
 }).join('')+'</div>'+(filtered.length>limit?btn('more','加载更多','','file'):filtered.length?'':`<div class="empty">${tab==='looks'?'先在视觉页关联人物立绘。':'没有素材。可以拖入图片或音频。'}</div>`);
}
async function previewPlan(){
 const snapshot=clone(P);
 const key=JSON.stringify([snapshot.id,snapshot.tail,snapshot.fps,snapshot.sounds,
  snapshot.lines.map(l=>[l.id,l.kind,l.zh,l.audio,l.duration,l.gap,l.trimStart,l.trimLength])]);
 if(preparedAudio?.key!==key||(returnToAct&&preparedAudio.retry)){
  const pending=api('/prepare?preview=1',{...snapshot,names:names(snapshot.cast)}).then(p=>({
   token:p.token,frames:p.frames,fps:p.fps,issues:p.issues,
   timing:p.lines.map(({at,duration,zh,tick})=>({at,duration,zh,tick}))
  }));
  preparedAudio={key,pending};
 }
 const cached=preparedAudio;
 let audio;
 try{audio=await cached.pending}
 catch(error){if(cached===preparedAudio)preparedAudio=null;throw error}
 cached.retry=audio.issues.length>0;
 const {timing,issues,...info}=audio;
 return {...snapshot,...info,issues:[...issues],names:{narrator:'',...names(snapshot.cast)},
  lines:snapshot.lines.map((l,i)=>({...l,...timing[i]}))};
}
function previewStatus(){
 const warning=$('#previewWarning'),issue=plan.issues[0];
 warning.hidden=!issue;
 $('#export').disabled=!!issue;
 $('#export').title=issue?'请先处理时间轴中标记的问题':'导出 MP4';
 if(issue){
  warning.textContent=`仅预览 · ${issue.message}${plan.issues.length>1?`（共 ${plan.issues.length} 项）`:''}`;
  warning.title=plan.issues.map(x=>x.message).join('\n');
 }
}
async function mountEditor(){
 stopPlayback();const box=$('#screen');plan=null;
 try{
  const p=await previewPlan();if(!box.isConnected)return;
  time=clamp(time,0,p.frames/p.fps);
  const target=returnToAct&&p.lines.find(l=>l.act===actId);
  if(target&&p.lines.findLast(l=>l.at<=time)?.act!==actId)time=target.at;
  await displayPlan(p,box,time);if(!box.isConnected)return;
  plan=p;
  const src='/mix/'+plan.token;
  if(film.getAttribute('src')!==src)film.src=src;
  $('#play').disabled=false;previewStatus();
  $('#scrub').max=total();$('#scrub').oninput=e=>{stopPlayback();seek(+e.target.value)};
  const left=scrollXTrack,top=scrollYTrack;
  drawTracks();$('#tracks').scrollTo(left,top);$('#tracks').onscroll();seek(time,returnToAct);returnToAct=false;
  $('#resources').innerHTML=resources();
  const observer=new ResizeObserver(()=>{
   if(!box.isConnected)return observer.disconnect();
   syncHead();drawRuler();
  });
  observer.observe($('#tracks'));
 }catch(e){
  if(!box.isConnected)return;
  box.textContent=e.message;
  if(!P.lines.length)box.insertAdjacentHTML('beforeend',btn('go','去剧本添加台词',2));
  plan=null;preparedAudio=null;visualKey=null;
  $('#play').disabled=$('#export').disabled=true;
 }
}
function followNeedle(){
 const el=$('#tracks'),pos=time*zoom;
 if(pos>el.scrollLeft+el.clientWidth-trackWidth-14||pos<el.scrollLeft)
  el.scrollLeft=Math.max(0,pos-(el.clientWidth-trackWidth)*.24);
}
function seek(t,follow=true){
 if(!plan)return;time=clamp(t,0,total());stage.draw(time);
 const current=plan.lines.findLast(l=>l.at<=time);
 if(current){
  actId=current.act;lineId=current.id;
  const picker=$('[data-field=timelineAct]');
  if(picker&&picker.value!==actId)picker.value=actId;
 }
 $('#clock').textContent=`${fmt(time)} / ${fmt(total())} s`;$('#scrub').value=time;
 $('#timecode').textContent=[Math.floor(time/60),Math.floor(time)%60,Math.floor(time*plan.fps)%plan.fps].map(pad).join(':');
 if(follow)followNeedle();
 syncHead();
}
function tick(){
 if(page!==4||!plan)return;
 seek(film.currentTime);
 if(!film.paused)raf=requestAnimationFrame(tick);else stopPlayback();
}
function mediaClip(kind,id,start){
 const look=kind==='looks'?P.looks.find(l=>l.id===id):null;
 const item=look||P.imports.find(f=>f.id===id);
 if(!item)throw Error('素材已移除');
 const clip={id:uid(),label:item.label||item.name,start,end:Math.max(start+.05,total())};
 if(look||item.kind==='image')P.pictures.push({...clip,src:look?.src||'/file/'+id,front:!look,fade:0,shake:0,zoom:0,scale:look?.scale??1,x:look?-210:0,y:look?48:0,...(look?{look:id,fit:'contain',prop:true}:{})});
 else P.sounds.push({...clip,source:'file:'+id,gain:.75,loop:false,fade:0,offset:0});
}
function insert(kind,id,start){
 if(!plan)throw Error('请先准备好台词');
 start=Number(clamp(start,0,Math.max(0,total()-.05)).toFixed(2));
 mediaClip(kind,id,start);changed();
}
async function importFiles(files,start,background){
 if(!files.length)return;
 if(importing)throw Error('正在导入，请稍候');
 const target=P,failed=[];
 const imported=[];
 let added=0;
 importing=true;
 try{
  for(const file of files){
   try{
    if(background||/\.(jpe?g|webp|png)$/i.test(file.name)){
     try{(await createImageBitmap(file)).close()}
     catch{throw Error('图片无法解码')}
    }
    const r=await fetch('/import?name='+encodeURIComponent(file.name),{method:'POST',body:file});
    if(!r.ok)throw Error(await r.text());
    const item=await r.json();
    if(target!==P)break;
    if(background&&item.kind!=='image')throw Error('请选择图片');
    P.imports.push(item);imported.push(item);
    added++;
    if(background){
     if(P.acts.includes(background))background.bg='/file/'+item.id;
     bgQuery='';
    }else if(start!=null)mediaClip('imports',item.id,start);
   }catch(error){failed.push(`${file.name}：${error.message}`)}
  }
 }finally{
  importing=false;
  if(target===P&&added){
   if(!background){tab='imports';query=''}
   changed();
   await flush();
  }
 }
 if(failed.length)notice(`已导入 ${added} 个，跳过 ${failed.length} 个。${failed[0]}`,7500);
 return imported;
}
$('#files').onchange=e=>{importFiles([...e.target.files]).catch(failure);e.target.value=''};
const fieldNum=(key,name,value,min=0,max=36000,step=.1)=>label(name,num('c_'+key,value,min,max,step));
const check=(key,name,v)=>`<label class="row"><input data-field="c_${key}" type="checkbox" ${v?'checked':''}>${name}</label>`;
Object.assign(actions,{
 tab(v){tab=v;query='';limit=36;$('#assetTabs').outerHTML=assetTabs();$('[data-field=query]').value='';inputs.query('')},
 more(){limit+=48;$('#resources').innerHTML=resources()},files:()=>$('#files').click(),addClip:id=>insert(tab,id,time),
 scale(v){zoomTrack(v==='fit'?v:1.4**Number(v))},
 locate(){if(plan){followNeedle();syncHead()}},
 start(){stopPlayback();if(plan)seek(0)},
 async play(){if(!plan)return;if(!film.paused)return stopPlayback();player.pause();if(time>=total()-.02)seek(0);film.currentTime=time;await film.play();$('#play').textContent='Ⅱ 暂停';tick()},
 lineOK(){line().gap=clamp(+$('[data-field=editGap]').value,0,60);modal.close();changed()},
 zero(){line().gap=0;modal.close();changed()},backLine(){actId=line().act;modal.close();go(2);$('.active')?.scrollIntoView({block:'nearest'})},
 async export(){
  if(!plan||plan.issues.length||busy.open)return;
  if(importing||writing)return notice('请等待当前任务完成后再导出');
  const target=plan;
  stopPlayback();player.pause();await flush();
  if(plan!==target||page!==4||busy.open)return;
  controller=new AbortController();
  busy.innerHTML=`<div class="stack"><h2>正在导出 · 1080p / ${plan.fps} fps</h2><small>${plan.shutter?`运动模糊 ${plan.shutter}° · ${plan.samples} 次采样`:'运动模糊关闭'}</small><progress value="0" max="${plan.frames}"></progress><small id="count">准备第一帧…</small>${btn('cancelExport','取消导出')}</div>`;busy.showModal();
  try{
   const path=await exportVideo(stage,(n,all)=>{$('progress').value=n;$('#count').textContent=`${n} / ${all} 帧 · ${Math.round(n/all*100)}%`},controller.signal);
   busy.close();dialog('成片已保存',`<p>${esc(path)}</p>`+btn('folder','打开导出文件夹','','primary'));
  }catch(e){await api('/abort/'+plan.token,{});if(!controller.signal.aborted)throw e;notice('已取消导出')}
  finally{busy.close();seek(time)}
 },
 cancelExport(){controller?.abort()}
});
busy.oncancel=e=>{e.preventDefault();actions.cancelExport()};
changes.timelineAct=id=>{
 if(!plan)return;
 const first=plan.lines.find(l=>l.act===id);
 if(first){stopPlayback();seek(first.at)}
};
changes.tail=v=>{P.tail=v;changed()};
changes.fadeIn=v=>{P.fadeIn=v;changed()};
inputs.query=v=>{query=v;limit=36;$('#resources').innerHTML=resources();$('#resources').scrollTop=0};
