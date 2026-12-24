'use strict';

function readClipFields(clip){
 for(const el of $$('[data-field^=c_]',popup)){
  const key=el.dataset.field.slice(2);
  if(el.type==='checkbox')clip[key]=el.checked;
  else if(el.type==='number'||el.type==='range')clip[key]=clamp(+el.value,+el.min,+el.max);
  else clip[key]=el.value;
 }
}
function pictureTools(c){
 const slider=(key,title,value)=>`<label>${title}
  <input data-field="c_${key}" type="range" min="0" max="100" value="${Number(value)}"></label>`;
 return `<section class="propTools stack">
  <div class="row">${btn('asProp','设为道具 · 居中缩小')}${btn('matchLine','对齐本句')}</div>
  ${check('popIn','弹入动效',c.popIn)}
  <div class="row between">${check('keyGreen','绿幕抠图',c.keyGreen)}${check('despill','去绿边',c.despill!==false)}</div>
  ${slider('keyStrength','抠图强度',c.keyStrength??65)}
  ${slider('keySoft','边缘柔化',c.keySoft??26)}
  </section>`;
}
function previewPicture(c){
 const original=plan.pictures.find(p=>p.id===c.id);
 const editing=plan,index=plan.pictures.indexOf(original);
 let frame;
 const update=()=>{
  if(plan!==editing||stage.plan!==editing)return;
  const copy=clone(original);
  readClipFields(copy);
  if(selected.retime){delete copy.elapsed;delete copy.span}
  editing.pictures[index]=copy;
  stage.draw(time);
 };
 const listener=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)};
 popup.addEventListener('input',listener);
 popup.restorePicture=()=>{
  cancelAnimationFrame(frame);
  popup.removeEventListener('input',listener);
  editing.pictures[index]=original;
  if(plan===editing&&stage.plan===editing)stage.draw(time);
 };
 $('[data-act=asProp]',popup).title='完整显示，缩至画面高度的 32%，应用后可拖动';
 $('[data-act=matchLine]',popup).title='让图片只在播放头所在的台词期间出现';
}
actions.matchLine=()=>{
 const l=plan.lines.findLast(row=>row.at<=time);
 if(!l||time>=l.at+l.duration)return notice('请把播放头放在台词上');
 selected.retime=true;
 $('[data-field=c_start]',popup).value=+l.at.toFixed(6);
 $('[data-field=c_end]',popup).value=+(l.at+l.duration).toFixed(6);
 $('[data-field=c_end]',popup).dispatchEvent(new Event('input',{bubbles:true}));
 $('[data-act=matchLine]',popup).textContent='已对齐本句';
};
actions.asProp=()=>{
 for(const [key,value] of Object.entries({fit:'contain',scale:.32,x:0,y:0})){
  $(`[data-field=c_${key}]`,popup).value=value;
 }
 selected.prop=true;
 $('[data-field=c_scale]',popup).dispatchEvent(new Event('input',{bubbles:true}));
};
function positionPicture(e,x,y,scale){
 for(const id of P.layers){
  const i=P.pictures.findIndex(p=>p.id===id);
  if(i<0)continue;
  const p=P.pictures[i],image=stage.pictures[i];
  if(!image||(!p.prop&&picked?.id!==id)||time<p.start||time>=p.end)continue;
  const f=pictureFrame(p,image,time),dx=x-f.x,dy=y-f.y;
  const u=(dx*Math.cos(f.angle)+dy*Math.sin(f.angle))/f.scale+image.width/2;
  const v=(-dx*Math.sin(f.angle)+dy*Math.cos(f.angle))/f.scale+image.height/2;
  if(u<0||v<0||u>=image.width||v>=image.height)continue;
  if(p.keyGreen&&pictureSource(image,p).getContext('2d').getImageData(u,v,1,1).data[3]<10)continue;
  picked={id,owner:id,kind:'pictures'};paintPick();
  const ox=p.x||0,oy=p.y||0;
  pointer(e,ev=>{
   p.x=clamp(Math.round(ox+(ev.clientX-e.clientX)/scale),-2000,2000);
   p.y=clamp(Math.round(oy+(ev.clientY-e.clientY)/scale),-1500,1500);
   Object.assign(plan.pictures[i],{x:p.x,y:p.y});
   stage.draw(time);
  },()=>mark());
  return true;
 }
 return false;
}
