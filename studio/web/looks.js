'use strict';
let visualTab='looks',bgQuery='',bgMax=48;
function visualHeader(){
 return `<div class="head visualHead"><h1>视觉</h1><div class="segments">${btn('visual','人物立绘','looks',visualTab==='looks'?'tint':'')}${btn('visual','分幕背景','bg',visualTab==='bg'?'tint':'')}</div>${nextBtn()}</div>`;
}
const images=()=>P.imports.filter(f=>f.kind==='image');
function looksPage(){
 if(visualTab==='bg')return backgroundPage();
 const cast=P.cast,files=images();
 return `<div class="wrap">${visualHeader()}<div class="bgpage">
 <section class="panel pad stack"><h2>关联立绘</h2>${cast.length?label('角色',select('lookActor',names(cast),cast.includes(who)?who:cast[0])):btn('go','先添加角色',0)}
 ${btn('lookFile','＋ 导入立绘')}${files.length?label('图片',select('lookImage',Object.fromEntries(files.map(f=>[f.id,f.name])),files[0].id)):''}
 ${btn('addLook','加入本片立绘','','primary',!cast.length||!files.length?'disabled':'')}<p>在剪辑页的「人物」素材栏添加到时间轴。透明 PNG 可直接使用，也可对绿底图片抠图。</p></section>
 <section class="panel pad stack"><h2>本片立绘 · ${P.looks.length}</h2><div class="scroll" data-scroll><div class="bggrid">${P.looks.map(l=>`<div class="version"><img src="${esc(l.src)}" alt=""><strong>${esc(l.label)}</strong><div class="row">${btn('deleteLook','移除',l.id,'quiet')}</div></div>`).join('')||'<p>还没有立绘。请导入图片，再将其关联到本片人物。</p>'}</div></div></section>
 </div></div>`;
}
function backgroundPage(){
 return `<div class="wrap">${visualHeader()}<div class="bgpage">
 <section class="panel pad scroll" data-scroll>${P.acts.map(a=>`<button class="bgact ${actId===a.id?'tint':''}" data-act="act" data-value="${a.id}">${a.bg?`<img alt="" src="${esc(a.bg)}">`:'<small>纯色背景</small> '}${esc(actNames()[a.id])}</button>`).join('')}</section>
 <section class="panel pad stack"><div class="row"><input type="search" data-field="bgQuery" class="grow" placeholder="搜索已导入图片" value="${esc(bgQuery)}">${btn('bgFile','＋ 导入背景','','primary')}${btn('setBg','恢复纯色')}</div>
 <div class="scroll" data-scroll id="bgList">${bgList()}</div></section></div></div>`;
}
function bgList(){
 const list=images().filter(f=>f.name.toLowerCase().includes(bgQuery.toLowerCase()));
 return `<div class="bggrid">${list.slice(0,bgMax).map(f=>`<button data-act="setBg" data-value="/file/${esc(f.id)}" class="${act().bg==='/file/'+f.id?'tint':''}"><img loading="lazy" alt="" src="/file/${esc(f.id)}"><span>${esc(f.name)}</span></button>`).join('')}</div>`+(list.length>bgMax?btn('moreBg','加载更多','','file'):list.length?'':'<p>还没有图片。导入一张图片作为当前幕的背景。</p>');
}
function chooseLocal(accept,onFile){
 const input=document.createElement('input');input.type='file';input.accept=accept;
 input.onchange=()=>onFile([...input.files]).catch(failure);input.click();
}
inputs.bgQuery=v=>{bgQuery=v;bgMax=48;$('#bgList').innerHTML=bgList()};
actions.moreBg=()=>{bgMax+=48;$('#bgList').innerHTML=bgList()};
actions.visual=v=>{visualTab=v;render()};
actions.setBg=src=>{act().bg=src;changed()};
actions.lookFile=()=>chooseLocal('image/jpeg,image/png,image/webp',files=>importFiles(files));
actions.bgFile=()=>chooseLocal('image/jpeg,image/png,image/webp',files=>importFiles(files,null,act()));
actions.addLook=()=>{
 const speaker=$('[data-field=lookActor]')?.value,file=images().find(f=>f.id===$('[data-field=lookImage]')?.value);
 if(!speaker||!file)return;
 if(P.looks.some(l=>l.speaker===speaker&&l.src==='/file/'+file.id))return notice('已关联此立绘');
 P.looks.push({id:uid(),speaker,label:`${nameOf(speaker)} · ${file.name.replace(/\.[^.]+$/,'')}`,src:'/file/'+file.id,scale:.72});
 changed();notice('已添加，可在剪辑页放上时间轴');
};
actions.deleteLook=id=>{
 if(P.pictures.some(p=>p.look===id))return notice('请先移除时间轴上使用这张立绘的片段');
 P.looks=P.looks.filter(l=>l.id!==id);changed();
};
