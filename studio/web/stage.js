// The same explicit timestamp drives scrubbing and full-resolution export.
const loadImage = async url => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};
const ease = x => (x = Math.min(1, Math.max(0, x)), x*x*(3-2*x));
// Retain the decoded source and at most one matte for each image.
const greenCache=new WeakMap();
function pictureSource(image,p){
  if(!image||!p.keyGreen)return image;
  const key=[p.keyStrength,p.keySoft,p.despill].join('/');
  const cached=greenCache.get(image);
  if(cached?.key===key)return cached.canvas;
  const canvas=document.createElement('canvas');
  canvas.width=image.width;canvas.height=image.height;
  const g=canvas.getContext('2d',{willReadFrequently:true});
  g.drawImage(image,0,0);
  const pixels=g.getImageData(0,0,canvas.width,canvas.height);
  const data=pixels.data,threshold=108-(p.keyStrength??65),soft=Math.max(1,p.keySoft??26);
  for(let i=0;i<data.length;i+=4){
    const other=Math.max(data[i],data[i+2]);
    const green=data[i+1]-other;
    if(green<=0)continue;
    const matte=ease((green-threshold)/soft+.5);
    data[i+3]*=1-matte;
    if(p.despill!==false)data[i+1]-=green*ease(green/(threshold+soft));
  }
  g.putImageData(pixels,0,0);
  greenCache.set(image,{key,canvas});
  return canvas;
}
function pictureFrame(p,img,t){
  const elapsed=t-p.start+(p.elapsed||0);
  const length=p.span||p.end-p.start;
  const shake=p.shake||0;
  const phase=p.popIn?Math.min(1,elapsed/Math.min(.32,length*.6)):1;
  const pop=phase<.64 ? .55+.54*ease(phase/.64) : 1+.09*(1-ease((phase-.64)/.36));
  const scale=pop*(p.fit==="contain"?Math.min:Math.max)(1136/img.width,640/img.height)*
    (p.scale||1)*(1+(p.zoom||0)*elapsed/length);
  return {
    x:568+(p.x||0)+shake*Math.sin(elapsed*73),
    y:320+(p.y||0)+shake*Math.cos(elapsed*51),
    angle:(p.rotation||0)*Math.PI/180,scale,
    alpha:ease(phase*3)*(p.opacity??1)*(p.fade?Math.max(0,Math.min(1,elapsed/p.fade,(length-elapsed)/p.fade)):1)
  };
}

class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = 1920;
    canvas.height = 1080;
    this.ctx = canvas.getContext("2d", {alpha:false});
  }
  async prepare(plan, preview=false) {
    this.plan = plan;
    const load = async (task, issue) => {
      try {
        return await task;
      } catch (error) {
        if (!preview) throw error;
        plan.issues.push(issue);
        return null;
      }
    };
    this.backgrounds=new Map();
    const used = new Set(plan.lines.map(l => l.act));
    const acts = (plan.acts || []).filter(a => used.has(a.id) && a.bg);
    await Promise.all([...new Set(acts.map(a => a.bg))].map(async src=>{
      const act = acts.find(a => a.bg === src);
      const image = await load(loadImage(src), {
        act:act.id, message:`「${act.title}」背景无法读取，请在视觉页更换`
      });
      this.backgrounds.set(src,image);
    }));
    this.pictures = await Promise.all((plan.pictures||[]).map(p => load(loadImage(p.src), {
      clip:p.id, message:`图片「${p.label}」无法读取，请移除或重新导入`
    })));
  }
  overlays(t, id) {
    const g=this.ctx;
    (this.plan.pictures||[]).forEach((p,i)=>{
      if(t<p.start || t>=p.end || p.id!==id)return;
      const img=pictureSource(this.pictures[i],p);
      if (!img) return;
      const {x,y,angle,scale,alpha}=pictureFrame(p,img,t);
      g.save();
      g.globalAlpha=alpha;
      g.translate(x,y);
      g.rotate(angle);
      g.scale(scale,scale);
      g.drawImage(img,-img.width/2,-img.height/2);
      g.restore();
    });
  }
  draw(t,frameTime=t) {
    const plan=this.plan;
    const line=plan.lines.findLast(l=>l.at<=frameTime)||plan.lines[0];
    const dt=Math.max(0,frameTime-line.at);
    const g=this.ctx;
    g.setTransform(1920/1136,0,0,1080/640,0,0);
    const bg=this.backgrounds.get(plan.acts?.find(a=>a.id===line.act)?.bg);
    g.fillStyle="#101216";g.fillRect(0,0,1136,640);
    if(bg){
      const fit=Math.max(1136/bg.width,640/bg.height);
      g.drawImage(bg,(1136-bg.width*fit)/2,(640-bg.height*fit)/2,bg.width*fit,bg.height*fit);
    }
    const order=plan.layers||['dialog',...plan.pictures.map(x=>x.id)];
    for(const id of order.toReversed()){
      if(id==='dialog'){this.caption(g,line,dt);continue}
      this.overlays(t,id);
    }
    const fade=Math.min(1,plan.fadeIn?frameTime/.18:1,(plan.frames/plan.fps-frameTime)/.3);
    if(fade<1){g.fillStyle=`rgba(14,17,28,${1-fade})`;g.fillRect(0,0,1136,640);}
  }
  renderFrame(t){
    const {shutter,samples,fps,pictures=[]}=this.plan;
    if(!shutter||![3,5,9].includes(samples))return this.draw(t);
    // Sample within a shot; never blend an insert across its in/out point.
    const radius=Math.min(360,shutter)/(720*fps);
    let first=Math.max(0,t-radius),last=t+radius;
    for(const clip of pictures){
      for(const cut of [clip.start,clip.end]){
        if(cut<=t)first=Math.max(first,cut);
        else last=Math.min(last,cut);
      }
    }
    if(!this.accumulator){
      const c=document.createElement('canvas');
      c.width=this.canvas.width;c.height=this.canvas.height;
      this.accumulator=c.getContext('2d',{alpha:false});
    }
    const acc=this.accumulator;
    for(let i=0;i<samples;i++){
      this.draw(first+(last-first)*(i+.5)/samples,t);
      acc.globalAlpha=1/(i+1);
      acc.drawImage(this.canvas,0,0);
    }
    this.ctx.resetTransform();
    this.ctx.drawImage(acc.canvas,0,0);
  }
  caption(g,line,dt) {
    const plan=this.plan;
    const label=plan.names[line.speaker]||"";
    g.save();
    g.shadowColor="#1a163456"; g.shadowBlur=22; g.shadowOffsetY=7;
    g.fillStyle="#f2ede6"; g.beginPath(); g.roundRect(184,459,744,162,12); g.fill();
    g.restore();
    g.fillStyle="#262336"; g.textBaseline="top";
    g.font="22px 'Microsoft YaHei UI',sans-serif";
    g.fillText(label,239,474);
    const size = fitText(g,line.zh);
    g.font=`${size}px 'Microsoft YaHei UI',sans-serif`;
    const letters=Array.from(line.zh).slice(0,1+Math.floor(dt/line.tick));
    let x=219,y=518;
    for (const ch of letters) {
      const w=g.measureText(ch).width;
      if (x+w>898 || ch==="\n") {x=219;y+=size+5;}
      if(ch!=="\n"){g.fillText(ch,x,y);x+=w;}
    }
  }
}

function fitText(g,text){
  for (let size=25;size>=17;size--){
    g.font=`${size}px 'Microsoft YaHei UI',sans-serif`;
    let rows=1,width=0;
    for(const ch of text){
      const w=g.measureText(ch).width;
      if(width+w>679||ch==="\n"){rows++;width=0;}
      if(ch!=="\n")width+=w;
    }
    if(rows*(size+5)<=99)return size;
  }
  throw new Error("中文对话框放不下，请拆行："+text.slice(0,16)+"…");
}

async function exportVideo(stage, report, signal) {
  const {frames,fps,token} = stage.plan;
  let batch=[];
  for(let i=0; i<frames; i++){
    signal?.throwIfAborted();
    stage.renderFrame(i/fps);
    const jpeg=await new Promise(resolve=>stage.canvas.toBlob(resolve,"image/jpeg",.975));
    if (!jpeg) throw new Error("画面渲染失败");
    batch.push(jpeg);
    if (batch.length===8 || i===frames-1) {
      const last=i===frames-1;
      const response=await fetch(`/encode/${token}${last?"?finish=1":""}`,{method:"POST",body:new Blob(batch)});
      if (!response.ok) throw new Error(await response.text());
      report(i+1,frames);
      if(last) return (await response.json()).path;
      batch=[];
    }
  }
}
