'use strict';
function newLine(speaker){return {id:uid(),act:actId,speaker,kind:'silent',ja:'',zh:'',duration:2,gap:P.gap??.3}}
const voiceFiles=()=>P.imports.filter(f=>f.kind==='audio');
function lineCard(l,i){
 const open=l.id===lineId;
 return `<div class="line ${open?'active':''}">
 <button class="summary" data-act="chooseLine" data-value="${l.id}"><small>${pad(i+1)}</small>${avatar(l.speaker)}<strong>${esc(nameOf(l.speaker))}</strong><span>${esc(l.zh||l.ja||'写下台词…')}</span><small>${l.kind==='recorded'?(l.audio?'已关联音频':'待选音频'):fmt(l.duration)+' s'}</small></button>
 ${open?`<div class="stack pad form"><div class="row lineTools">
 ${select('speaker',names(storyCast(l)),l.speaker,'aria-label="说话人"')}
 ${select('mode',modes,l.kind,'aria-label="发声方式"')}
 ${P.acts.length>1?`<label class="row">移至${select('lineAct',actNames(),l.act,'title="将这句台词移动到另一幕"')}</label>`:''}
 <span class="grow"></span>${btn('move','↑',-1,'','title="上移一句"')}${btn('move','↓',1,'','title="下移一句"')}${btn('copyLine','复制')}${btn('removeLine','删除','','danger')}</div>
 ${label('日语原文 · 可选',`<textarea data-field="ja" lang="ja" placeholder="给自己或配音者留一份日语原稿">${esc(l.ja)}</textarea>`)}
 ${label('中文字幕',`<textarea data-field="zh" placeholder="这句要显示的台词">${esc(l.zh)}</textarea>`)}
 ${l.kind==='recorded'?`<div class="row wraprow">${select('lineAudio',{'':'选择音频',...Object.fromEntries(voiceFiles().map(f=>[f.id,f.name]))},l.audio||'','aria-label="本句音频"')}${btn('lineAudioFile','＋ 导入音频')}${l.audio?btn('take','▶ 试听',l.audio):''}</div>`:''}
 <div class="row wraprow">${l.kind==='silent'?`显示时长 ${num('duration',l.duration||2,.1,60)} 秒`:l.trimLength?`使用素材的 ${fmt(l.trimStart||0)} – ${fmt((l.trimStart||0)+l.trimLength)} 秒`:'显示时长由音频决定'}
 <span class="grow"></span>句后停顿 ${num('gap',l.gap,0,60)} 秒</div></div>`:''}</div>`;
}
function scriptPage(){
 return `<div class="wrap">${head('剧本','',nextBtn())}<div class="columns wide">
 <section class="stack"><div class="row scriptToolbar"><label class="row">当前幕${select('actScript',actNames(),actId)}</label><small>${P.lines.filter(l=>l.act===actId).length} 句</small>${btn('insertLine','在句后插入')}${btn('addLine','＋ 新建台词','','primary')}</div>
 <div class="scroll lines" data-scroll>${P.lines.map((l,i)=>l.act===actId?lineCard(l,i):'').join('')||'<div class="empty">本幕还没有台词</div>'}</div></section>
 <aside class="scriptSide"><div class="panel pad stack"><h2>台词演出</h2><p>填写中文字幕，日语原文可以留空。要让一句台词跟随录音长度，选择「使用音频」并导入录音。背景声音请放到剪辑的音轨。</p>${btn('expand',writing?'写作中…':'扩写本幕','','',writing?'disabled':'')}</div></aside></div></div>`;
}
function resetTrim(l){delete l.trimStart;delete l.trimLength}
function focusLine(l){lineId=l.id;changed();$('.line.active')?.scrollIntoView({block:'nearest'})}
function addLine(after){const l=newLine(line()?.speaker||act().cast[0]||'narrator');P.lines.splice(after&&line()?P.lines.indexOf(line())+1:P.lines.length,0,l);sortLines();focusLine(l)}
Object.assign(actions,{
 chooseLine(id){lineId=id;render(true);$('.line.active')?.scrollIntoView({block:'nearest'})},addLine:()=>addLine(false),insertLine:()=>addLine(true),
 move(dir){const i=P.lines.indexOf(line()),j=i+Number(dir);if(P.lines[j]?.act===actId){const l=line();P.lines.splice(i,1);P.lines.splice(j,0,l);focusLine(l)}},
 copyLine(){const l={...clone(line()),id:uid()};P.lines.splice(P.lines.indexOf(line())+1,0,l);focusLine(l)},
 removeLine(){const i=P.lines.indexOf(line());P.lines.splice(i,1);lineId=(P.lines[i]?.act===actId?P.lines[i]:P.lines.findLast(l=>l.act===actId))?.id;changed()},
 take(id){const l=line(),start=l.trimStart||0;return sample('/file/'+id+(l.trimLength?`#t=${start},${start+l.trimLength}`:''))},
 lineAudioFile(){
  const target=line();chooseLocal('audio/*',async files=>{
   const [f]=await importFiles(files)||[];
   if(!f||!P.lines.includes(target))return;
   if(f.kind!=='audio')throw Error('请选择音频文件');
   target.audio=f.id;target.kind='recorded';resetTrim(target);changed();
  });
 },listen:src=>sample(src)
});
changes.actScript=id=>{setAct(id);render()};
changes.lineAct=id=>{
 const l=line(),a=P.acts.find(x=>x.id===id);
 if(P.cast.includes(l.speaker)&&!a.cast.includes(l.speaker))a.cast.push(l.speaker);
 l.act=id;actId=id;sortLines();changed();
};
inputs.ja=v=>{line().ja=v;mark()};
inputs.zh=v=>{line().zh=v;$('.active .summary span:last-of-type').textContent=v;mark()};
changes.speaker=v=>{line().speaker=v;changed()};
changes.mode=v=>{line().kind=v;changed()};
changes.lineAudio=v=>{const l=line();l.audio=v;resetTrim(l);changed()};
for(const key of ['duration','gap'])changes[key]=v=>{line()[key]=v;changed()};
