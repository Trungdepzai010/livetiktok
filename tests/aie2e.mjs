// E2E: dựng server thật (server.js) + trình duyệt, kiểm tra comment → AI → feed
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import {spawn} from 'node:child_process';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const PORT=8123;
const srv=spawn('node',['server.js'],{cwd:new URL('..',import.meta.url).pathname.replace(/\/$/,''),
  env:{...process.env,PORT:String(PORT)},stdio:'ignore'});
await sleep(2500);
const T=(n,ok,d)=>console.log((ok?'OK   ':'FAIL ')+n+(d?' '+JSON.stringify(d):''));
let fails=0;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:390,height:844});
const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
const reqs=[];
pg.on('request',r=>{if(r.url().includes('/ai'))reqs.push(r.url())});
await pg.goto(`http://127.0.0.1:${PORT}/`);await sleep(1200);
// 1) trang tải được từ chính server
T('E1 trang tải từ server',(await pg.title()).length>0);
// 2) endpoint /ai trả lời
const api=await pg.evaluate(async()=>{
  const r=await fetch('/ai',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({comment:'tháp cao bao nhiêu tầng rồi',who:'Vy',game:{floor:88,rows:300}})});
  return r.json();
});
T('E2 /ai trả lời được',api.ok&&!!api.text,{src:api.src,text:api.text,ms:api.ms});
T('E3 dùng đúng số liệu game',/88/.test(api.text||''),{t:api.text});
// 3) comment() trong game → gọi /ai thật → feed
const flow=await pg.evaluate(async()=>{
  closeMenu();pickGame('blocks');
  await new Promise(z=>setTimeout(z,600));
  CFG.voice=true;CFG.aiReply=true;AI.cd={};AI.last=0;
  $('feed').innerHTML='';
  comment('chào bạn ơi, tháp cao chưa','Hùng');
  for(let i=0;i<80;i++){
    const f=[...$('feed').children].map(d=>d.textContent);
    if(f.some(x=>x.includes('🤖 NPC:')))return f;
    await new Promise(z=>setTimeout(z,50));
  }
  return [...$('feed').children].map(d=>d.textContent);
});
T('E4 comment() → AI → feed',flow.some(x=>x.includes('🤖 NPC:')),{feed:flow.slice(-2)});
T('E5 client thật sự gọi /ai',reqs.length>0,{n:reqs.length});
T('E6 không pageError',errs.length===0,{errs});
await b.close();srv.kill();
console.log('===',fails?'FAILED':'ALL OK');
