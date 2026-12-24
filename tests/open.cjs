const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {createInterface} = require('node:readline');
const {chromium} = require('playwright');

const cwd = path.join(__dirname, '..');

(async () => {
 const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-open-'));
 fs.mkdirSync(path.join(work,'导出'));
 const server = spawn(process.env.SC_PYTHON || path.join(cwd,'.venv','Scripts','python.exe'),
  ['-X','utf8','-B','-u','studio/server.py','--desktop'], {
   cwd, windowsHide:true, env:{...process.env, SC_WORK:work,
    SC_IRODORI:path.join(work,'absent-tts'),SC_ENZA:path.join(work,'absent-library')},
   stdio:['pipe','pipe','inherit']
  });
 const stopped = once(server, 'close');
 const log = createInterface({input:server.stdout});
 let browser;
 try {
  const origin = await Promise.race([once(log,'line').then(([url])=>url),
   stopped.then(()=>{throw Error('验证进程提前退出')})]);
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  browser = await chromium.launch({channel:process.env.SC_BROWSER || 'chrome',headless:true});
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const unwanted=[], errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.route('**/*', r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||u.pathname.startsWith('/assets/')){
    unwanted.push(u.pathname);return r.abort();
   }
   return r.continue();
  });
  await page.goto(origin);
  await page.waitForSelector('.projects-home');
  const legacy='a'.repeat(32);
  const old=JSON.stringify({id:legacy,title:'旧版测试'});
  const oldPath=path.join(work,'工程',legacy+'.json');
  fs.mkdirSync(path.dirname(oldPath),{recursive:true});
  fs.writeFileSync(oldPath,old);
  assert.deepEqual(await (await page.request.get(`${origin}/projects`)).json(),[]);
  const oldSave=await page.request.post(`${origin}/project/${legacy}`,{
   data:{id:legacy,title:'旧版测试',format:'sc-open-1'}
  });
  assert.equal(oldSave.status(),400);
  assert.equal(fs.readFileSync(oldPath,'utf8'),old);
  await require('./creative.cjs')(page,path.join(work,'导出'),process.env.SC_FFPROBE||'ffprobe');
  await require('./recording.cjs')(page);
  assert.deepEqual(unwanted, []);
  assert.deepEqual(errors, []);
  assert.equal(await page.evaluate(()=>typeof window.PIXI),'undefined');
  console.log('独立 Python；原版工程无法被覆盖；未发起外部请求或素材库请求。');
 } finally {
  await browser?.close();
  server.stdin.end();
  await stopped;
 }
})().catch(e=>{console.error(e);process.exitCode=1});
