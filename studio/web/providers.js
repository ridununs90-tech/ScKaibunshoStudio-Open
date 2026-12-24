'use strict';
let suppliers=[],editingProvider,availableModels=[];
const sessionKeys=new Map();
const keySlot=(id,base)=>id+'|'+base;
const cleanBase=s=>s.trim().replace(/\/+$/,'').replace(/\/(?:chat\/completions)$/,'').replace(/\/models$/,'');
const currentProvider=()=>suppliers.find(s=>s.id===P.model?.provider&&s.base===P.model.base);
function modelPicker(){
 let found=false;
 const groups=suppliers.map(s=>{
  const models=[...new Set([s.model,...s.models])].filter(Boolean);
  return `<optgroup label="${esc(s.name)}">${models.map(model=>{
   const selected=s===currentProvider()&&P.model.model===model;if(selected)found=true;
   return `<option value="${esc(JSON.stringify([s.id,model]))}" ${selected?'selected':''}>${esc(s.name)} · ${esc(model)}</option>`;
  }).join('')}</optgroup>`;
 }).join('');
 return `<select class="grow" title="选择写作模型" data-field="chatModel" ${writing?'disabled':''}>${found?'':`<option value="">${esc(P.model?.model||'选择模型')}</option>`}${groups}<option value="add">＋ 供应商设置</option></select>`;
}
function useProvider(p,model){
 P.model={provider:p.id,base:p.base,model};
 changed();
}
changes.chatModel=value=>{
 if(!value||value==='add'){render(true);return actions.aiSettings()}
 const [id,model]=JSON.parse(value),s=suppliers.find(x=>x.id===id);
 useProvider(s,model);
};
function providerForm(id){
 const p=suppliers.find(x=>x.id===id)||(id==='legacy'?P.model:null)||{};
 editingProvider=p.id||uid();availableModels=p.models||[];
 const preset=p.base||'',model=(p===currentProvider()?P.model?.model:p.model)||'';
 dialog('供应商设置',`<div class="providerGrid">
 <aside>${btn('editProvider','＋ 新建供应商','new','file')}${suppliers.map(s=>btn('editProvider',s.name,s.id,'file '+(p.id===s.id?'tint':''))).join('')}</aside>
 <div class="stack"><div class="row">${btn('presetAI','本机','local')}${btn('presetAI','DeepSeek','deepseek')}<input id="supplierName" class="grow" placeholder="供应商名称（可选）" value="${esc(p.name)}"></div>
 ${label('接口地址',`<input id="endpoint" value="${esc(preset)}" placeholder="https://… 或 http://localhost:1234/v1">`)}
 ${label('API Key · 仅本次工程会话',`<input id="aiKey" type="password" autocomplete="off" placeholder="无密钥可留空">`)}
 <label>选用模型<div class="row"><input class="grow" id="model" value="${esc(model)}" list="suggestedModels" placeholder="读取列表或手动填写"><datalist id="suggestedModels"></datalist>${btn('models','读取模型')}</div></label>
 <div id="modelList" class="scroll"></div>
 <small>支持 Chat Completions 兼容接口。发送时会附上本幕人设、剧情和台词。</small>
 <div class="row">${p.id?btn('removeProvider','移除供应商',p.id,'danger quiet'):''}<span class="grow"></span>${btn('saveAI','保存并选用','','primary')}</div></div></div>`);
 $('#aiKey').value=sessionKeys.get(keySlot(editingProvider,preset))||'';
 $('#endpoint').oninput=()=>{$('#aiKey').value='';$('#model').value='';availableModels=[];listChoices()};
 listChoices();
}
function listChoices(){
 $('#suggestedModels').innerHTML=availableModels.map(x=>`<option value="${esc(x)}"></option>`).join('');
 $('#modelList').innerHTML=availableModels.map(k=>btn('pickModel',k,k,'file '+(k===$('#model').value?'tint':''))).join('');
}
Object.assign(actions,{
 aiSettings(){providerForm(currentProvider()?.id||(P.model?'legacy':suppliers[0]?.id))},
 editProvider:providerForm,
 pickModel(k){$('#model').value=k;listChoices()},
 presetAI(k){
  const local=k==='local',base=local?'http://127.0.0.1:1234/v1':'https://api.deepseek.com';
  $('#endpoint').value=base;$('#supplierName').value=local?'本机':'DeepSeek';
  $('#model').value=local?'':'deepseek-flash';$('#aiKey').value=sessionKeys.get(keySlot(editingProvider,base))||'';
  availableModels=[];listChoices();$('#aiKey').focus()
 },
 async models(_,b){
  const base=cleanBase($('#endpoint').value),key=$('#aiKey').value.trim();
  b.disabled=true;b.textContent='读取中…';$('.warn',modal)?.remove();
  try{
   const data=await api('/models',{base,key});
   if(!b.isConnected||!modal.open||base!==cleanBase($('#endpoint').value))return;
   availableModels=data.models;$('#endpoint').value=data.base;
   if(!availableModels.includes($('#model').value))$('#model').value=availableModels[0];listChoices();
  }finally{b.disabled=false;b.textContent='读取模型'}
 },
 async saveAI(){
  const base=cleanBase($('#endpoint').value),model=$('#model').value.trim(),key=$('#aiKey').value.trim();
  if(!base||!model)throw Error('请填写接口地址并选择默认模型');
  const name=$('#supplierName').value.trim()||new URL(base).host;
  const existing=currentProvider();
  const keepDefault=existing?.id===editingProvider&&base===existing.base&&model===P.model.model;
  const entry={id:editingProvider,base,name,model:keepDefault?existing.model:model,models:[...new Set([model,...availableModels])]};
  suppliers=await api('/providers',[entry,...suppliers.filter(s=>s.id!==entry.id)]);
  sessionKeys.set(keySlot(entry.id,base),key);$('#aiKey').value='';modal.close();useProvider(suppliers[0],model);
 },
 async removeProvider(id){
  const p=suppliers.find(x=>x.id===id);
  suppliers=await api('/providers',suppliers.filter(s=>s.id!==id));
  sessionKeys.delete(keySlot(id,p.base));
  if(P.model?.provider===id)delete P.model;
  modal.close();changed()
 }
});
modal.addEventListener('close',()=>{const key=$('#aiKey');if(key)key.value=''});
