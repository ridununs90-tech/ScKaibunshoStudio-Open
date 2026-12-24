'use strict';
// Persist identity only. Undo, reload and drag operations replace the objects.
let picked=null;
function paintPick(){
 const nodes=$$('.block',main);
 const hit=nodes.find(n=>n.dataset.block===picked?.id&&n.classList.contains(picked.kind));
 for(const n of nodes)n.classList.toggle('chosen',n===hit);
 if(!hit)picked=null;
}
function pickBlock(el){
 const kind=['gap','talk','pictures','sounds'].find(k=>el.classList.contains(k));
 picked={id:el.dataset.block,kind,owner:el.closest('.lane').dataset.owner};
 paintPick();
}
function cutPoint(start,end,minimum=.05){
 if(time-start<minimum-1e-6||end-time<minimum-1e-6)
  throw Error(`请将播放头放在选中片段内，距两端至少 ${minimum} 秒`);
}
function splitClip(c){
 cutPoint(c.start,c.end);
 const group=c.src?'pictures':'sounds';
 const right={...clone(c),start:time,id:uid()};
 const elapsed=time-c.start;
 if(c.src){
  c.span??=c.end-c.start;
  right.span=c.span;
  right.elapsed=(c.elapsed||0)+elapsed;
 }else{
  right.skip=(c.skip||0)+elapsed;
  right.cutIn=true;
  c.cutOut=true;
 }
 c.end=time;
 P[group].splice(P[group].indexOf(c)+1,0,right);
 P.layers.splice(P.layers.indexOf(c.id)+1,0,right.id);
 picked={id:right.id,kind:group,owner:right.id};
}
function editDialogue(id,kind,split){
 const l=P.lines.find(x=>x.id===id);
 const row=plan.lines.find(x=>x.id===id);
 if(!l||!row)return;
 if(kind==='gap'){
  if(split)throw Error('停顿可以直接单击修改时长');
  l.gap=0;
 }else if(!split){
  P.lines.splice(P.lines.indexOf(l),1);
 }else{
  cutPoint(row.at,row.at+row.duration,.1);
  if(!l.zh.trim()||l.kind==='recorded'&&!l.audio)throw Error('请先补齐这句的字幕和音频');
  // Split on an audio sample so the two halves add up to the original.
  const seconds=Math.round((time-row.at)*48000)/48000;
  const chars=Array.from(l.zh.trim());
  const index=clamp(Math.round(seconds/row.duration*chars.length),1,chars.length-1);
  const right={...clone(l),id:uid(),duration:row.duration-seconds};
  if(chars.length>1){
   right.zh=chars.slice(index).join('').trim()||l.zh;
   l.zh=chars.slice(0,index).join('').trim()||l.zh;
  }
  if(l.kind==='recorded'){
   right.trimStart=(l.trimStart||0)+seconds;
   right.trimLength=right.duration;
   l.trimLength=seconds;
  }
  l.duration=seconds;l.gap=0;
  P.lines.splice(P.lines.indexOf(l)+1,0,right);
  picked={id:right.id,kind:'talk',owner:'dialog'};
 }
}
function editPicked(split){
 if(!plan||page!==4)return;
 if(writing||importing)return notice('请等待当前任务完成后再编辑片段');
 if(!picked)return notice('先在时间轴上选择一个片段');
 const {id,kind,owner}=picked;
 stopPlayback();
 if(kind==='talk'||kind==='gap'){
  editDialogue(id,kind,split);
 }else{
  const clip=P[kind].find(c=>c.id===id);
  if(!clip)return;
  if(split)splitClip(clip);
  else P[kind].splice(P[kind].indexOf(clip),1);
 }
 if(!split)picked=null;
 changed();
}
actions.cutPick=()=>editPicked(true);
actions.deletePick=()=>editPicked(false);
document.addEventListener('keydown',e=>{
 if(page!==4||!plan||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.isComposing||
    modal.open||busy.open||!popup.hidden||e.target.closest('input,select,textarea,[contenteditable]'))return;
 const split=e.key.toLowerCase()==='s';
 if(!split&&e.key!=='Delete')return;
 e.preventDefault();
 if(e.repeat||drag||$('.trackPane:active'))return;
 try{editPicked(split)}catch(error){failure(error)}
});
