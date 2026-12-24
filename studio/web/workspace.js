'use strict';
const icons=[
 'M3 6h7l2 3h9v11H3z M3 10h18',
 'M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M5 21v-2a7 5 0 0 1 14 0v2',
 'M4 5h16v6H4z M6 15h12 M6 19h8',
 'M4 4h16v13H9l-5 4z M8 9h8 M8 13h5',
 'M3 4h18v16H3z M3 16l5-6 5 6 3-3 5 5 M16 8h1',
 'M3 5h18v5H3z M3 14h10v5H3z M17 12v9'
];
let projects=[],actId,undoStack=[],redoStack=[],baseline,lastField,lastEdit=0;
let projectLoading=false,projectRequest=0;
const act=()=>P.acts.find(a=>a.id===actId)||P.acts[0];
function buttons(){
 $('#title').textContent=P?.title||'';
}
function saveSoon(){
 revision++;saveStatus('pending','保存中');clearTimeout(saveTimer);
 saveTimer=setTimeout(()=>flush().catch(failure),500);buttons();
}
function mark(){
 if(!P)return;
 normalizeLayers();
 const snapshot=JSON.stringify(P);
 if(snapshot===baseline)return;
 const el=document.activeElement,field=el?.matches('input,textarea')?el:null;
 if(!field||field!==lastField||Date.now()-lastEdit>800){
   undoStack.push(baseline);
   if(undoStack.length>80)undoStack.shift();
 }
 lastField=field;lastEdit=Date.now();redoStack=[];baseline=snapshot;saveSoon();
}
function restore(from,to){
 if(!from.length||writing||importing||busy.open)return;
 stopPlayback();to.push(baseline);baseline=from.pop();P=JSON.parse(baseline);lastField=null;
 if(!line())lineId=P.lines[0]?.id;
 actId=act().id;saveSoon();if(page===-1)return refreshProjects();render(true);
}
function normalize(data){
 sessionKeys.clear();
 draft=[];bgQuery='';visualTab='looks';
 P={format:'sc-open-1',id:uid(),title:'未命名作品',outline:'',cast:[],people:{},lines:[],looks:[],pictures:[],sounds:[],imports:[],chat:[],tail:.4,...data};
 P.id??=uid();
 P.fps??=30;
 P.shutter??=0;
 P.samples??=5;
 if(!P.acts?.length)P.acts=[{id:uid(),title:'开场',text:P.outline,cast:[...P.cast],bg:''}];
 for(const k of P.cast)P.people[k]??=clone(lib.profiles[k]||{});
 const validActs=new Set(P.acts.map(a=>a.id));
 let recovered=0;
 for(const l of P.lines){
  l.history??=l.audio?[{id:l.audio,ja:l.ja,speaker:l.speaker}]:[];l.gap??=.3;
  l.act??=P.acts[0].id;
  if(!validActs.has(l.act)){
   l.act=P.acts[0].id;
   recovered++;
  }
 }
 if(recovered){
  sortLines();
  notice(`已将 ${recovered} 句找不到所属幕的台词放回第一幕，请核对后保存。`,8500);
 }
 who=P.cast[0]||allKeys()[0]||'';lineId=P.lines[0]?.id;actId=P.acts[0].id;
 resetEditor();normalizeLayers();baseline=JSON.stringify(P);
 undoStack=[];redoStack=[];lastField=null;stored=revision;saveStatus('opened','已打开');
}
function changed(){mark();render(true)}
function render(keep=false){
 closePopup();
 $('#scopeMenu')?.remove();
 if(P&&line()?.act!==actId)lineId=P.lines.find(l=>l.act===actId)?.id;
 const scroll=keep?$$('[data-scroll]',main).map(n=>[n.scrollLeft,n.scrollTop]):[];
 $('nav').innerHTML=['工程','角色','大纲','剧本','视觉','剪辑'].map((s,i)=>`<button data-act="go" data-value="${i-1}" class="${page===i-1?'selected':''}" ${!P&&i?'disabled':''}><svg viewBox="0 0 24 24"><path d="${icons[i]}"/></svg>${s}</button>`).join('');
 buttons();$('#meta').textContent=P?`${P.acts.length} 幕　${P.lines.length} 句　${P.fps} FPS`:'';
 main.innerHTML=[projectPage,libraryPage,outlinePage,scriptPage,looksPage,editorPage][page+1]();
 $$('[data-scroll]',main).forEach((n,i)=>{if(scroll[i])n.scrollTo(...scroll[i])});
 if(page===4)mountEditor().catch(failure);
}
function go(n){
 stopPlayback();player.pause();page=+n;
 if(page===4)returnToAct=true;
 if(page===-1){projectQuery='';inTrash=false;return refreshProjects().catch(failure)}
 render();
}
async function refreshProjects(){
 const request=++projectRequest,bin=inTrash;
 projects=[];projectLoading=true;if(page===-1)render();
 try{
  if(P)await flush();
  const items=await api('/projects'+(bin?'?trash=1':''));
  if(request===projectRequest)projects=items;
 }finally{
  if(request===projectRequest){
   projectLoading=false;
   if(page===-1){$('#projectList').innerHTML=projectList();buttons()}
  }
 }
}
function connect(){channel=new WebSocket(`ws://${location.host}/connect`);channel.onclose=()=>setTimeout(connect,1800)}
async function boot(){
 connect();[lib,projects,suppliers]=await Promise.all([api('/library'),api('/projects'),api('/providers')]);page=-1;render();
}
function canExit(){return !busy.open&&!writing&&!importing&&revision===stored}
async function requestExit(){
 if(busy.open||writing||importing)return notice('请先完成或停止当前任务');
 try{await flush();if(canExit())win('saved')}catch(e){failure(e)}
}
function projectForm(mode){
 const current=mode==='new'?null:P;
 dialog({new:'新建工程',copy:'另存工程',edit:'工程设置'}[mode],`<div class="stack">
 ${label('工程名',`<input id="projectName" maxlength="60" value="${esc((current?.title||'')+(mode==='copy'?' · 副本':''))}" placeholder="输入片名">`)}
 <div class="two">${label('默认句间停顿（秒）',num('defaultGap',current?.gap??.3,0,60,.01))}
 ${label('片尾留白（秒）',num('defaultTail',current?.tail??.4,0,600))}</div>
 <hr><div class="row between"><h2>渲染设置</h2><small>1920 × 1080　H.264 / MP4</small></div>
 <div class="row fpsRow">${label('帧率 · 12–120 fps',num('fps',current?.fps??60,12,120,1))}
 ${[24,30,48,60,120].map(rate=>btn('fpsPreset',rate,rate)).join('')}</div>
 <div class="two">${label('运动模糊 · 快门角度',select('shutter',{0:'关闭',90:'90° · 轻微',180:'180° · 自然',270:'270° · 柔和',360:'360° · 强烈'},current?.shutter??180))}
 ${label('每帧采样',select('samples',{3:'3 次 · 快速',5:'5 次 · 均衡',9:'9 次 · 精细'},current?.samples??5))}</div>
 <small>运动模糊仅用于导出，字幕保持清晰。帧率或采样越高，导出越慢。</small>
 ${btn('confirmProject',mode==='new'?'创建工程':'保存设置',mode,'primary')}</div>`);
 changes.shutter($('[data-field=shutter]').value);
 $('#projectName').select();
}
changes.shutter=v=>{$('[data-field=samples]').disabled=!Number(v)};
actions.fpsPreset=v=>{$('[data-field=fps]').value=v};
function switchAllowed(){if(writing||importing||busy.open)throw Error('当前任务完成后才能切换工程')}
Object.assign(actions,{
 go,close:()=>modal.close(),undo:()=>restore(undoStack,redoStack),redo:()=>restore(redoStack,undoStack),
 home(){modal.close();go(-1)},settings:()=>projectForm('edit'),create:()=>projectForm('new'),
 async save(){if(!P)return;modal.close();saveSoon();await flush();notice('工程已保存')},
 saveAs(){if(P)projectForm('copy')},
 async confirmProject(mode){
  switchAllowed();const title=$('#projectName').value.trim();if(!title)throw Error('请输入工程名');
  const data={title,gap:clamp(+$('[data-field=defaultGap]').value,0,60),tail:clamp(+$('[data-field=defaultTail]').value,0,600)};
  data.fps=Number($('[data-field=fps]').value);
  if(!Number.isInteger(data.fps)||data.fps<12||data.fps>120)throw Error('帧率请输入 12–120 之间的整数');
  data.shutter=Number($('[data-field=shutter]').value);
  data.samples=Number($('[data-field=samples]').value);
  if(P)await flush();
  if(mode==='edit'){Object.assign(P,data);mark()}
  else{normalize({...mode==='copy'?clone(P):{},...data,id:uid()});saveSoon()}
  await flush();modal.close();go(mode==='new'?0:page);
 },
 async open(id){
  switchAllowed();if(P)await flush();
  normalize(await api('/project/'+id));modal.close();go(0);
 },
 folder:()=>api('/folder',{})
});
window.addEventListener('beforeunload',e=>{if(!canExit()){e.preventDefault();e.returnValue=''}});
const win=action=>window.chrome?.webview?.postMessage(action);
$('#window').hidden=!window.chrome?.webview;
$('#window').onclick=e=>{const k=e.target.dataset.win;if(k)win(k)};
$('#dragbar').onmousedown=e=>{if(!e.button)win(e.detail===2?'max':'drag')};
document.addEventListener('keydown',e=>{
 if(busy.open)return;
 if(e.key==='Escape'&&!popup.hidden){closePopup();return}
 if(e.key==='Escape'&&$('#scopeMenu'))$('#scopeMenu').remove();
 if(modal.open||!popup.hidden&&popup.contains(e.target))return;
 const editing=e.target.matches('input,textarea,select');
 const key=e.key.toLowerCase();
 if(e.ctrlKey&&!e.altKey){
  if(editing&&['z','y'].includes(key)&&!inputs[e.target.dataset.field])return;
  const command={s:e.shiftKey?'saveAs':'save',z:e.shiftKey?'redo':'undo',y:'redo',n:'create',o:'home'}[key];
  if(command){e.preventDefault();Promise.resolve().then(()=>actions[command]()).catch(failure)}
 }
 if(page===4&&!editing&&e.code==='Space'){e.preventDefault();actions.play().catch(failure)}
});
