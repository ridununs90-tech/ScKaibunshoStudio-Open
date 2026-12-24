'use strict';
const popup=$('#popup');
let inTrash=false, projectQuery='',projectSort='updated',popupX=0,popupY=0;
function closePopup(){
 if(popup.restorePicture){
  popup.restorePicture();
  delete popup.restorePicture;
 }
 popup.hidden=true;popup.replaceChildren();
 $$('[aria-expanded=true]').forEach(n=>n.setAttribute('aria-expanded','false'));
}
function showPopup(x,y,html,cls=''){
 closePopup();popup.className=cls;popup.innerHTML=html;popup.hidden=false;
 popup.scrollTop=0;
 popupX=x;popupY=y;placePopup();
}
function placePopup(){
 if(popup.hidden)return;
 popup.style.left=clamp(popupX,6,innerWidth-popup.offsetWidth-8)+'px';
 popup.style.top=clamp(popupY,4,innerHeight-popup.offsetHeight-8)+'px';
}
new ResizeObserver(placePopup).observe(popup);
function menuRow(act,text,hint='',value='',disabled=false){
 return `<button role="menuitem" data-act="${act}" data-value="${esc(value)}" ${disabled?'disabled':''}>${esc(text)}<small>${esc(hint)}</small></button>`;
}
function near(b,html,cls=''){
 if(b.getAttribute('aria-expanded')==='true')return closePopup();
 const r=b.getBoundingClientRect();showPopup(r.left,r.bottom+3,html,cls);
 b.setAttribute('aria-expanded','true');
}
document.addEventListener('pointerdown',e=>{
 if(!popup.hidden&&!popup.contains(e.target)&&!e.target.closest('[aria-expanded=true]'))closePopup();
},true);
window.addEventListener('resize',closePopup);
document.addEventListener('click',e=>{
 if(e.target.closest('#popup [role=menuitem]')&&!e.target.closest('[data-act=split]'))closePopup();
});
document.addEventListener('keydown',e=>{
 if(popup.hidden||!popup.querySelector('[role=menuitem]')||!['ArrowDown','ArrowUp'].includes(e.key))return;
 e.preventDefault();
 const rows=$$('[role=menuitem]:enabled',popup),i=rows.indexOf(document.activeElement);
 rows[(i+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length]?.focus();
});
actions.menu=(k,b)=>{
 const save=menuRow('save','保存','Ctrl+S','',!P)+menuRow('saveAs','另存为…','Ctrl+Shift+S','',!P);
 const file=menuRow('create','新建工程…','Ctrl+N')+menuRow('home','打开工程','Ctrl+O')+
  '<hr>'+save+'<hr>'+
  menuRow('settings','工程设置…','','',!P)+menuRow('folder','打开导出目录');
 const edit=menuRow('undo','撤销','Ctrl+Z','',!undoStack.length||writing)+
  menuRow('redo','重做','Ctrl+Y','',!redoStack.length||writing)+
  (page===4?'<hr>'+menuRow('cutPick','在播放头切分','S','',!picked||!plan)+menuRow('deletePick','删除选中片段','Delete','',!picked||!plan):'');
 near(b,k==='file'?file:edit);
};
function projectList(){
 if(projectLoading)return '<div class="loading">正在读取工程…</div>';
 const rows=projects.filter(p=>p.title.toLowerCase().includes(projectQuery.toLowerCase()));
 if(projectSort==='title')rows.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'));
 if(projectSort==='lines')rows.sort((a,b)=>b.lines-a.lines);
 return rows.map(p=>{
  const date=new Date(p.updated*1000);
  const stamp=`${date.getFullYear()}.${pad(date.getMonth()+1)}.${pad(date.getDate())}　${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `<div class="projectRow"><button class="projectInfo" data-act="open" data-value="${p.id}" ${inTrash?'disabled':''}>
   <strong><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M6 4v16M18 4v16M2 9h4m-4 6h4m12-6h4m-4 6h4"/></svg>${esc(p.title)}${P?.id===p.id?'<small>当前</small>':''}</strong>
   <span>${p.acts} 幕</span><span>${p.lines} 句</span><span>${p.cast.length} 人</span><span>${stamp}</span></button>
   ${inTrash?btn('restoreProject','恢复',p.id,'tint'):btn('projectMenu','•••',p.id,'quiet','title="工程操作"')}</div>`;
 }).join('')||`<div class="empty">${projectQuery?'没有匹配的工程':inTrash?'回收站为空':'还没有工程，点击右上角新建'}</div>`;
}
function projectPage(){
 return `<div class="projects-home wrap"><div class="head projectHead"><div><small>PROJECTS</small><h1>工程管理</h1></div><div class="row">${btn('folder','导出目录','','quiet')}${P?btn('settings',`工程设置 · ${P.fps} fps`):''}${btn('create','＋ 新建工程','','primary')}</div></div>
 <div class="head"><div class="segments">${btn('projectView','全部工程','all',inTrash?'':'tint')}${btn('projectView','回收站','trash',inTrash?'tint':'')}</div>
 <div class="row"><input type="search" placeholder="搜索工程" data-field="projectQuery" value="${esc(projectQuery)}">${select('projectSort',{updated:'最近修改',title:'工程名称',lines:'台词数量'},projectSort)}</div></div>
 <section class="projectTable"><div class="projectInfo headings"><span>工程名称</span><span>幕数</span><span>台词</span><span>角色</span><span>上次修改</span></div><div class="scroll" id="projectList">${projectList()}</div></section></div>`;
}
inputs.projectQuery=q=>{projectQuery=q;$('#projectList').innerHTML=projectList()};
changes.projectSort=s=>{projectSort=s;$('#projectList').innerHTML=projectList()};
Object.assign(actions,{
 projectView(v){projectQuery='';inTrash=v==='trash';return refreshProjects()},
 projectMenu(id,b){
  near(b,menuRow('open','打开','',id)+menuRow('renderSettings','打开并设置渲染…','',id)+menuRow('copyProject','复制工程','',id)+menuRow('renameProject','重命名…','',id)+'<hr>'+menuRow('trashProject','移到回收站','',id));
 },
 async renderSettings(id){
  if(P?.id!==id){
   switchAllowed();
   if(P)await flush();
   normalize(await api('/project/'+id));
   render(true);
  }
  projectForm('edit');
 },
 renameProject(id){
  dialog('重命名工程',`<div class="stack"><input id="rename" maxlength="60" value="${esc(projects.find(p=>p.id===id).title)}">${btn('finishRename','保存',id,'primary')}</div>`);$('#rename').select();
 },
 async finishRename(id){
  const title=$('#rename').value.trim();if(!title)throw Error('请填写工程名');
  if(P?.id===id){P.title=title;mark();await flush()}
  else await api('/project/'+id,{...await api('/project/'+id),title});
  modal.close();await refreshProjects()
 },
 async copyProject(id){
  if(P)await flush();const data=await api('/project/'+id);
  data.id=uid();data.title+=' · 副本';await api('/project/'+data.id,data);await refreshProjects();
 },
 async trashProject(id){
  switchAllowed();
  if(P?.id===id)await flush();
  await api(`/projects/${id}/trash`,{});
  if(P?.id===id){
   clearTimeout(saveTimer);resetEditor();P=null;undoStack=[];redoStack=[];sessionKeys.clear();$('#save').textContent='';
  }
  await refreshProjects();notice('已移到回收站，可随时恢复');
 },
 async restoreProject(id){
  await api(`/projects/${id}/restore`,{});await actions.projectView('all');notice('工程已恢复');
 }
});
