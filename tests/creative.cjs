const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

module.exports=async function creative(p,output,probe){
 const shot=name=>process.env.SC_SHOTS&&p.screenshot({animations:'disabled',path:path.join(process.env.SC_SHOTS,name+'.png')});
 const click=k=>p.locator(`[data-act="${k}"]`).first().click();
 const field=k=>p.locator(`[data-field="${k}"]`).first();
 const ready=()=>p.waitForSelector('#export:enabled');
 await p.setViewportSize({width:1440,height:900});
 await p.waitForSelector('#notice.show',{state:'hidden',timeout:10000});
 await click('create');
 await p.fill('#projectName','放学后的礼物');
 assert.equal(await field('fps').inputValue(),'60');
 await field('defaultTail').fill('0');
 await shot('render-settings');
 await click('confirmProject');
 await p.waitForSelector('.rolepage');
 await p.evaluate(()=>{
  const l=newLine('narrator');
  Object.assign(l,{zh:'这份礼物，是给你的。',duration:3});
  P.lines.push(l);mark();go(4);
 });
 await ready();
 await p.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=240;c.height=240;
  const g=c.getContext('2d');
  g.fillStyle='#00ff00';g.fillRect(0,0,240,240);
  g.fillStyle='#c84a19';g.fillRect(40,91,160,120);
  g.fillStyle='#ff812f';g.fillRect(32,70,176,36);
  g.fillStyle='#ffe8b6';g.fillRect(106,70,28,141);
  g.strokeStyle='#ffe8b6';g.lineWidth=10;
  for(const s of [-1,1]){
   g.beginPath();g.ellipse(120+26*s,50,33,14,s*.57,0,2*Math.PI);g.stroke();
  }
  const blob=await new Promise(cb=>c.toBlob(cb));
  await importFiles([new File([blob],'礼物.png',{type:'image/png'})],0);
 });
 await ready();
 const pic=p.locator('.block.pictures').first();
 await pic.click({button:'right',position:{x:96,y:12}});
 await click('asProp');
 await click('matchLine');
 await field('c_popIn').check();
 await field('c_keyGreen').check();
 await p.waitForFunction(()=>stage.plan.pictures[0].keyGreen);
 await p.waitForFunction(()=>document.querySelector('#popup').getBoundingClientRect().bottom<=innerHeight);
 await shot('matte');
 await click('applyClip');
 await ready();
 assert.ok(await p.evaluate(()=>P.pictures[0].popIn&&P.pictures[0].end===plan.lines[0].duration));
 assert.deepEqual(await p.evaluate(()=>{
  const keyed=pictureSource(stage.pictures[0],plan.pictures[0]).getContext('2d');
  return [keyed.getImageData(1,1,1,1).data[3],keyed.getImageData(120,120,1,1).data[3],P.pictures[0].scale];
 }),[0,255,.32]);
 const box=await p.locator('#screen canvas').boundingBox();
 await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await p.mouse.down();await p.mouse.move(box.x+box.width/2+50,box.y+box.height/2-20);await p.mouse.up();
 assert.ok(await p.evaluate(()=>P.pictures[0].x>0&&P.pictures[0].y<0));
 await pic.click({position:{x:135,y:12}});
 await p.keyboard.press('s');
 await p.waitForFunction(()=>plan?.pictures.length===2);
 await shot('props');
 await field('query').fill('s');
 await p.keyboard.press('Delete');
 assert.equal(await p.locator('.block.pictures').count(),2);
 await p.locator('.block.pictures').last().click({position:{x:55,y:12}});
 await p.keyboard.press('Delete');
 await p.waitForFunction(()=>plan?.pictures.length===1);
 await p.keyboard.press('Control+z');
 await p.waitForFunction(()=>plan?.pictures.length===2);
 await p.keyboard.press('Control+z');
 await p.waitForFunction(()=>plan?.pictures.length===1);
 await p.locator('.talk').first().click({position:{x:80,y:12}});
 await p.keyboard.press('s');
 await p.waitForFunction(()=>plan?.lines.length===2);
 assert.equal(await p.evaluate(()=>total()),3);
 await p.keyboard.press('Control+z');
 await p.waitForFunction(()=>plan?.lines.length===1);
 console.log('图片绿幕、道具拖动、切分、删除、输入焦点和撤销通过');
 await p.evaluate(async()=>{
  P.lines[0].duration=.5;P.pictures[0].shake=45;
  mark();await flush();await actions.open(P.id);go(4);
 });
 await ready();
 assert.deepEqual(await p.evaluate(()=>[plan.fps,plan.shutter,plan.pictures[0].keyGreen]),[60,180,true]);
 assert.ok(await p.evaluate(()=>{
  const pixels=()=>stage.ctx.getImageData(500,200,900,500).data;
  stage.draw(.1);const a=pixels();stage.renderFrame(.1);const b=pixels();
  let diff=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>10)diff++;
  return diff>150;
 }));
 for(const fps of [60,47]){
  if(fps!==60){
   await p.evaluate(()=>go(-1));
   await click('settings');await field('fps').fill(String(fps));
   await field('shutter').selectOption('0');
   await click('confirmProject');await p.waitForSelector('#modal',{state:'hidden'});
   await p.evaluate(()=>go(4));await ready();
  }
  const before=new Set(fs.readdirSync(output));
  await click('export');
  await p.waitForSelector('#modal[open] [data-act=folder]',{timeout:45000});
  await click('close');
  const video=fs.readdirSync(output).find(name=>!before.has(name)&&name.endsWith('.mp4'));
  const {streams}=JSON.parse(execFileSync(probe,['-v','error','-show_streams','-of','json',path.join(output,video)],{windowsHide:true}));
  const v=streams.find(s=>s.codec_type==='video'),a=streams.find(s=>s.codec_type==='audio');
  assert.equal(v.r_frame_rate,`${fps}/1`);
  assert.equal(+v.nb_frames,Math.ceil(.5*fps));
  assert.ok(Math.abs(v.duration-a.duration)<.01);
  console.log(`${fps} fps / ${v.nb_frames} 帧，视频 ${v.duration}s，音频 ${a.duration}s`);
 }
};
