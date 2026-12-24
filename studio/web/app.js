'use strict';
const $=(s,p=document)=>p.querySelector(s), $$=(s,p=document)=>[...p.querySelectorAll(s)];
const escapeMap={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>escapeMap[c]);
const uid=()=>crypto.randomUUID().replaceAll('-','');
const clone=structuredClone, clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const fmt=v=>Number(v).toFixed(2), pad=i=>String(i).padStart(2,'0');
const main=$('main'), modal=$('#modal'), busy=$('#busy'), player=new Audio();
const pages=['角色管理库','大纲创作','双语剧本','视觉准备','剪辑成片'];
const modes={silent:'只显示文字',recorded:'使用音频'};
const actions={},changes={},inputs={};
let lib,P,page=0,who='',lineId,toastTimer,saveTimer,saving=Promise.resolve(),revision=0,stored=0;
let writing=false,channel;
const btn=(act,label,value='',cls='',extra='')=>`<button data-act="${act}" data-value="${esc(value)}" class="${cls}" ${extra}>${esc(label)}</button>`;
const opts=(dict,selected)=>Object.entries(dict).map(([k,v])=>`<option value="${esc(k)}" ${k===String(selected)?'selected':''}>${esc(v)}</option>`).join('');
const select=(key,dict,value,extra='')=>`<select data-field="${key}" ${extra}>${opts(dict,value)}</select>`;
const num=(field,val,min=0,max=36000,step=.1)=>`<input type="number" data-field="${field}" value="${Number(val??0)}" min="${min}" max="${max}" step="${step}">`;
const label=(title,html)=>`<label>${esc(title)}${html}</label>`;
const head=(title,sub,tools='')=>`<div class="head"><div><h1>${esc(title)}</h1><small>${esc(sub)}</small></div><div class="row">${tools}</div></div>`;
const avatar=k=>`<span class="avatar">${esc(nameOf(k)[0])}</span>`;
const fallback={narrator:{name:'旁白',mode:'silent'}};
const allKeys=()=>[...new Set([...Object.keys(lib.profiles),...Object.keys(P.people)])];
function person(k){return {...fallback[k],...(P.people[k]||lib.profiles[k])}}
const nameOf=k=>person(k).name||'未命名';
const names=keys=>Object.fromEntries(keys.map(k=>[k,nameOf(k)]));
const line=()=>P.lines.find(l=>l.id===lineId);
const castKeys=()=>[...P.cast,'narrator'];
const nextBtn=()=>btn('go',pages[page+1]+'  →',page+1,'primary');
function notice(text,ms=3600){clearTimeout(toastTimer);$('#notice').textContent=text;$('#notice').classList.add('show');toastTimer=setTimeout(()=>$('#notice').classList.remove('show'),ms)}
function failure(e){
 const message=e.message||String(e);
 if(modal.open){let error=$('.warn',modal);if(!error){error=document.createElement('div');error.className='warn';modal.append(error)}error.textContent=message;error.scrollIntoView({block:'nearest'})}
 else notice(message,7500);
}
function dialog(title,html){modal.innerHTML=`<div class="head"><h2>${esc(title)}</h2>${btn('close','✕','','quiet')}</div>${html}`;if(!modal.open)modal.showModal()}
async function api(path,data){const r=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok)throw Error((await r.text()).slice(0,250));return r.json()}
function sample(src){if(!player.paused&&player.getAttribute('src')===src){player.pause();return}player.src=src;return player.play()}
function saveStatus(state,text){
 const label=$('#save');
 label.dataset.state=state;
 label.textContent=text;
}
function flush(){
  clearTimeout(saveTimer);if(stored===revision)return saving;
  const snapshot=clone(P),seq=revision;
  saving=saving.catch(()=>{}).then(async()=>{
   await api('/project/'+snapshot.id,snapshot);
   stored=seq;
   if(seq===revision)saveStatus('saved','已保存');
  }).catch(e=>{saveStatus('error','保存失败');throw e});
  return saving;
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b||b.disabled)return;Promise.resolve().then(()=>actions[b.dataset.act](b.dataset.value,b,e)).catch(failure)});
for(const [event,handlers] of [['change',changes],['input',inputs]])document.addEventListener(event,e=>{
 const el=e.target,fn=handlers[el.dataset.field];if(!fn)return;
 const val=el.type==='checkbox'?el.checked:el.type==='number'?clamp(+el.value,+el.min,+el.max):el.value;
 Promise.resolve().then(()=>fn(val,el)).catch(failure);
});
