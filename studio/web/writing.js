'use strict';
let draft=[];
function rosterList(compact=false){
 const grouped=Map.groupBy(allKeys(),k=>person(k).unit);
 return [...grouped].map(([unit,keys])=>`<h3>${esc(unit)}</h3><div class="${compact?'compact':'stacklist'}">${keys.map(k=>`<button title="${esc(nameOf(k))}" data-act="${compact?'cast':'inspect'}" data-value="${k}" class="${(!compact?k===who:P.cast.includes(k))?'tint':''}">${avatar(k)}<span>${esc(nameOf(k))}</span>${!compact&&P.cast.includes(k)?'<b>✓</b>':''}</button>`).join('')}</div>`).join('');
}
function libraryPage(){
 const a=person(who),inCast=P.cast.includes(who);
 const roster=`<aside class="panel stack pad">${btn('addPerson','＋ 自定义角色','','primary')}<div class="scroll roster" data-scroll>${rosterList()}</div></aside>`;
 if(!who)return `<div class="rolepage">${roster}<div class="panel pad empty">添加原创角色，或直接在剧本中使用旁白。</div><div class="panel pad empty">立绘可在「视觉」页设置。</div></div>`;
 return `<div class="rolepage">${roster}<div class="panel pad scroll rolefields" data-scroll>
 <div class="row">${avatar(who)}<h1>${esc(a.name)}</h1><span class="grow"></span>${btn('cast',inCast?'✓ 已加入本片':'＋ 加入本片',who,inCast?'tint':'primary')}</div>
 <div class="two">${label('姓名',`<input data-field="personName" maxlength="16" value="${esc(a.name)}">`)}${label('组合',`<input data-field="unit" value="${esc(a.unit)}">`)}</div>
 ${label('角色人设',`<textarea rows="7" data-field="notes" placeholder="性格、称呼、语气…">${esc(a.notes)}</textarea>`)}
 <div class="row">${btn('saveProfile','设为角色库默认')}${btn('resetProfile','读取库设置','','quiet')}</div></div>
 <div class="panel pad stack"><h2>人物立绘</h2><p>在「视觉」中为角色关联图片。每个角色可保存多张造型，剪辑时分别放上时间轴。</p>${btn('go','打开视觉',3)}</div></div>`;
}
function editRole(key,v,redraw=false){
 P.people[who]??=clone(lib.profiles[who]||{});
 P.people[who][key]=v;redraw?changed():mark();
}
function addCast(k){
 if(!P.cast.includes(k))P.cast.push(k);
 P.people[k]??=clone(lib.profiles[k]||{});
 if(!act().cast.includes(k))act().cast.push(k);
}
Object.assign(actions,{
 inspect(k){who=k;render(true)},
 cast(k){
  if(P.cast.includes(k)){
   if(P.lines.some(l=>l.speaker===k)||P.looks.some(a=>a.speaker===k))return notice('请先移除该角色的台词和造型');
   P.cast=P.cast.filter(v=>v!==k);for(const a of P.acts)a.cast=a.cast.filter(x=>x!==k);
  }else addCast(k);
  changed();
 },
 addPerson(){dialog('新建角色',`<div class="stack"><input maxlength="16" placeholder="角色名" id="customName">${btn('confirmPerson','创建','','primary')}</div>`)},
 async confirmPerson(){
  const name=$('#customName').value.trim();if(!name)throw Error('请输入角色名');
  const key='c'+uid(),data={name,unit:'自定义',notes:''};
  await api('/profiles',{...lib.profiles,[key]:data});lib.profiles[key]=data;addCast(key);mark();modal.close();actions.inspect(key);
 },
 async saveProfile(){const updated={...lib.profiles,[who]:clone(P.people[who]||lib.profiles[who]||{})};await api('/profiles',updated);lib.profiles=updated;notice('已保存到角色库')},
 resetProfile(){P.people[who]=clone(lib.profiles[who]||{});changed()}
});
inputs.notes=v=>editRole('notes',v);
changes.personName=v=>editRole('name',v.trim()||nameOf(who),true);
changes.unit=v=>editRole('unit',v.trim()||'自定义',true);
function actNames(){return Object.fromEntries(P.acts.map((a,i)=>[a.id,`第 ${i+1} 幕 · ${a.title}`]))}
function storyCast(l){return [...new Set([...(P.acts.find(a=>a.id===l.act)?.cast||P.cast),l.speaker,'narrator'])]}
function outlinePage(){
 const cards=P.acts.map((a,i)=>`<article data-id="${a.id}" class="actcard ${a.id===actId?'current':''}">
 <div class="row"><button data-act="act" data-value="${a.id}" class="${a.id===actId?'tint':'quiet'}">第 ${i+1} 幕</button>
 <input data-field="actTitle" value="${esc(a.title)}"><span class="grow"></span>${btn('removeAct','×',a.id,'quiet')}</div>
 <textarea data-field="actText" rows="6" placeholder="写下这一幕发生的事…">${esc(a.text)}</textarea>
 <div class="row wraprow">${P.cast.map(k=>btn('toggleAct',nameOf(k),k,a.cast.includes(k)?'tint':'quiet')).join('')}</div></article>`).join('');
 const mode=P.agentMode||'brainstorm';
 return `<div class="outlinepage"><section class="panel pad scroll roster" data-scroll><h2>本片角色 · ${P.cast.length}</h2>${rosterList(true)}</section>
 <section class="stack pad"><div class="row between"><h1>故事大纲</h1>${btn('addAct','＋ 新建一幕')}</div><div class="scroll" data-scroll>${cards}</div></section>
 <aside class="agentPanel panel stack"><div class="agentHead"><div class="agentMark"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 4V7Q6.5 8.5 6.5 12H10V20H2V14Q2 6 10 4ZM22 4V7Q18.5 8.5 18.5 12H22V20H14V14Q14 6 22 4Z"/></svg></div><div class="grow"><h2>写作助手</h2><small>编剧 / ${mode==='rewrite'?'改写':'构思'}</small></div>${btn('aiSettings','⚙','','quiet','title="模型与供应商" aria-label="模型与供应商"')}${btn('clearChat','⋯','','quiet','title="清空对话"')}</div>
 <div class="agentContext">${agentContext()}</div>
 <div class="agentModes" role="group" aria-label="助手模式">${btn('agentMode','构思','brainstorm',mode==='brainstorm'?'selected':'')}${btn('agentMode','改写','rewrite',mode==='rewrite'?'selected':'')}</div>
 <div class="messages scroll" data-scroll>${P.chat.map((m,i)=>`<article class="${m.role}"><small class="messageRole">${m.role==='assistant'?'写作助手':'你'}</small><div>${esc(m.content)}</div>${m.role==='assistant'?btn('adoptText','＋ 追加到当前幕',i,'quiet'):''}</article>`).join('')}</div>
 <div class="composer"><textarea data-field="prompt" placeholder="${mode==='rewrite'?'描述你想如何调整当前幕…':'告诉助手你想构思什么…'}">${esc(P.prompt)}</textarea><div class="agentTools"><div class="agentModel">${modelPicker()}</div>${btn('chat',writing?'正在思考…':'发送  ↗','','primary agentSend',writing?'disabled':'')}</div></div></aside></div>`;
}
function agentContext(){
 const title=esc(actNames()[actId]);
 const count=P.lines.filter(l=>l.act===actId).length;
 return `<span class="contextPulse"></span><b title="${title}">${title}</b><span>${act().cast.length} 位角色</span><span>${count} 句台词</span>`;
}
function sortLines(){P.lines.sort((a,b)=>P.acts.findIndex(x=>x.id===a.act)-P.acts.findIndex(x=>x.id===b.act))}
function setAct(id){
 if(!P.acts.some(a=>a.id===id))return;
 actId=id;lineId=P.lines.find(l=>l.act===id)?.id;
}
function syncOutline(){P.outline=P.acts.map(a=>a.text).join('\n\n');mark()}
for(const [field,k] of [['actTitle','title'],['actText','text']]){
 inputs[field]=(v,el)=>{
  const a=P.acts.find(x=>x.id===el.closest('article').dataset.id);
  a[k]=v;syncOutline();
  if(k==='title')$('.agentContext').innerHTML=agentContext();
 };
}
main.addEventListener('focusin',e=>{
 const article=e.target.closest('.actcard');if(!article)return;setAct(article.dataset.id);
 $$('.actcard').forEach(el=>{el.classList.toggle('current',el===article);$('button',el).className=el===article?'tint':'quiet'});
 $('.agentContext').innerHTML=agentContext();
});
inputs.prompt=v=>{P.prompt=v;mark()};
Object.assign(actions,{
 agentMode(mode){P.agentMode=mode;mark();render(true);$('[data-field=prompt]')?.focus()},
 act(id){setAct(id);render(true)},
 addAct(){const a={id:uid(),title:'新场景',text:'',cast:[...P.cast],bg:act().bg};P.acts.push(a);setAct(a.id);changed();$('.actcard:last-child').scrollIntoView();$('.actcard:last-child input').select()},
 removeAct(id){
  if(writing)return notice('正在写作，请等回复完成后再删除幕');
  if(P.acts.length===1||P.lines.some(l=>l.act===id))return notice('保留至少一幕，有台词的幕需先移走台词');
  P.acts=P.acts.filter(a=>a.id!==id);setAct(P.acts[0].id);syncOutline();render(true)},
 toggleAct(k,b){const id=b.closest('article').dataset.id;setAct(id);const a=act();
  if(a.cast.includes(k)&&P.lines.some(l=>l.act===id&&l.speaker===k))return notice('本幕中还有该角色的台词');
  a.cast=a.cast.includes(k)?a.cast.filter(x=>x!==k):[...a.cast,k];changed()},
 adoptText(i){act().text+='\n'+P.chat[i].content;syncOutline();render(true)},
 clearChat(){if(!writing){P.chat=[];changed()}},
 chat:()=>writeWithAI(false),expand:()=>writeWithAI(true),
 adoptScript(){
  const target=P.acts.find(a=>a.id===draft.act);
  if(!target||draft.rows.some(x=>x.speaker!=='narrator'&&!target.cast.includes(x.speaker))){
   throw Error('目标幕或演员已变化，请关闭草稿并重新扩写');
  }
  for(const x of draft.rows){const l=newLine(x.speaker);l.act=draft.act;l.ja=String(x.ja||'');l.zh=x.zh;P.lines.push(l)}
  setAct(draft.act);sortLines();modal.close();mark();go(2);
 }
});
async function writeWithAI(script){
 if(writing)return;
 const slot=keySlot(P.model?.provider,P.model?.base);
 if(!P.model?.model||P.model.base.startsWith('https:')&&!sessionKeys.has(slot))return actions.aiSettings();
 const a=act(),cast=a.cast.map(k=>({key:k,name:nameOf(k),jp:person(k).jp,notes:person(k).notes}));
 if(script&&(!a.text.trim()||!cast.length))throw Error('请选择本幕角色并填写大纲');
 if(!script&&!P.prompt?.trim())return;
 const context={工程:P.title,页面:script?'剧本 · 扩写本幕':'大纲 · 协作构思',当前幕:actNames()[a.id],本幕人设:cast,
   各幕:P.acts.map(x=>[x.title,x.text,x.cast.map(nameOf)]),本幕台词:P.lines.filter(l=>l.act===a.id).map(l=>[l.speaker,l.ja,l.zh])};
 const instruction=P.agentMode==='rewrite'?'优先按用户要求润色或重写当前幕大纲，保留人物关系和设定；给出可直接粘贴采用的完整文本。':'协助用户构思当前幕的剧情走向、冲突、节奏和角色互动；清楚说明建议，并给出可直接采用的内容。';
 const system=`你是 ScKaibunshoStudio 中的编剧助手。工作流是工程、角色、大纲、剧本、视觉、剪辑。用户写日语对白与简中字幕，所有台词进对话框。人物依照笔记扮演。当前工程数据：${JSON.stringify(context)}\n`+
 (script?'根据当前幕扩写。只允许本幕角色的 key 或 narrator。只返回 JSON 数组，每项为 {"speaker":"角色键","ja":"日语原文","zh":"简中字幕"}，每句中文不超过65字。':instruction);
 if(!script){P.chat.push({role:'user',content:P.prompt});P.prompt='';mark()}
 writing=true;render(true);
 try{
  const text=await api('/chat',{...P.model,key:sessionKeys.get(slot)||'',messages:[{role:'system',content:system},...(script?[{role:'user',content:'请开始写当前幕剧本。'}]:P.chat)]});
  if(script){
   const rows=JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1));
   if(!rows.length||rows.some(x=>![...a.cast,'narrator'].includes(x.speaker)||!x.zh||typeof x.zh!=='string'))throw Error('模型返回的角色或台词格式不正确');
   draft={act:a.id,rows};dialog('剧本草稿 · '+actNames()[a.id],`<div class="draft scroll">${rows.map(x=>`<p><b>${esc(nameOf(x.speaker))}</b>　${esc(x.zh)}<br><small>${esc(x.ja)}</small></p>`).join('')}</div>`+btn('adoptScript','追加到本幕','','primary'));
  }else{P.chat.push({role:'assistant',content:text});mark()}
 }finally{writing=false;if(page===1||page===2)render(true);if($('.messages'))$('.messages').scrollTop=$('.messages').scrollHeight}
}
