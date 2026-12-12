// Giả lập GitHub Pages: host tĩnh, KHÔNG có /ai. Chặn request ra ngoài và trả
// về response giống Groq/Gemini thật (kèm CORS) để kiểm tra luồng gọi thẳng.
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const T=(n,ok,d)=>{console.log((ok?'OK   ':'FAIL ')+n+(d?' '+JSON.stringify(d):''));if(!ok)process.exitCode=1};

const host=http.createServer((q,r)=>{
  const p=q.url.split('?')[0];
  if(p==='/'||p==='/index.html'){
    r.writeHead(200,{'content-type':'text/html; charset=utf-8'});
    return fs.createReadStream(path.join(root,'index.html')).pipe(r);
  }
  // GitHub Pages: path lạ → 404 HTML
  r.writeHead(404,{'content-type':'text/html; charset=utf-8'});
  r.end('<html><body>404</body></html>');
});
await new Promise(r=>host.listen(0,'127.0.0.1',r));const HP=host.address().port;

const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:390,height:844});
const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'};
await pg.setRequestInterception(true);
pg.on('request',req=>{
  const u=req.url();
  if(u.includes('api.groq.com')){
    if(req.method()==='OPTIONS')return req.respond({status:204,headers:CORS,body:''});
    return req.respond({status:200,headers:CORS,body:JSON.stringify({choices:[{message:{content:'Groq trả lời: tháp đang tầng 42 nha Vy'}}]})});
  }
  if(u.includes('googleapis')){
    if(req.method()==='OPTIONS')return req.respond({status:204,headers:CORS,body:''});
    return req.respond({status:200,headers:CORS,body:JSON.stringify({candidates:[{content:{parts:[{text:'Gemini trả lời: tầng 42/300 rồi nhé'}]}}]})});
  }
  req.continue();
});
await pg.goto(`http://127.0.0.1:${HP}/`);await sleep(1000);

// 1) có key, không có server → chế độ direct
const mode=await pg.evaluate(async()=>{
  CFG.ws='';CFG.aiUrl='';CFG.aiGroq='gsk_test';CFG.aiGem='';
  const has=await aiProbe();          // dò thật: 404 HTML → không có /ai
  return {has,state:AI_PROBE.state,m:aiMode()};
});
T('D1 host tĩnh + có key → direct',mode.has===false&&mode.m==='direct',mode);

// 2) gọi thẳng Groq, trả lời thật, có feed
const r=await pg.evaluate(async()=>{
  closeMenu();pickGame('blocks');await new Promise(z=>setTimeout(z,600));
  CFG.voice=true;CFG.aiReply=true;AI.cd={};AI.last=0;
  $('feed').innerHTML='';
  comment('chào bạn ơi','Vy');
  for(let i=0;i<100;i++){
    const f=[...$('feed').children].map(d=>d.textContent);
    if(f.some(x=>x.includes('🤖 NPC:')))return {f,src:AI_NET.lastSrc};
    await new Promise(z=>setTimeout(z,50));
  }
  return {f:[...$('feed').children].map(d=>d.textContent),src:AI_NET.lastSrc};
});
T('D2 gọi thẳng Groq thành công',r.f.some(x=>/Groq trả lời/.test(x)),{feed:r.f.slice(-2),src:r.src});

// 3) 2 key → câu ngắn dùng Groq (nhanh), ưu tiên đúng
const dual=await pg.evaluate(async()=>{
  CFG.aiGroq='gsk_test';CFG.aiGem='AIza_test';AI_NET.lastSrc='';
  const r=await aiReplyNet('chào bạn','Vy');
  return {src:r&&r.src,text:r&&r.text};
});
T('D3 2 key → chọn model nhanh',dual.src==='groq',dual);

// 4) chỉ Gemini
const gem=await pg.evaluate(async()=>{
  CFG.aiGroq='';CFG.aiGem='AIza_test';
  const r=await aiReplyNet('chào bạn','Vy');
  return {src:r&&r.src,text:r&&r.text};
});
T('D4 chỉ Gemini vẫn chạy',gem.src==='gemini'&&/Gemini/.test(gem.text||''),gem);

// 5) key sai (401) → offline, không crash
await pg.setRequestInterception(false);
const bad=await pg.evaluate(async()=>{
  CFG.aiGroq='gsk_bad';CFG.aiGem='';
  // chặn bằng cách trỏ fetch vào domain không tồn tại
  const old=window.fetch;
  window.fetch=()=>Promise.resolve({ok:false,status:401,json:async()=>({})});
  const r=await aiReplyNet('chào','Vy');
  window.fetch=old;
  return {r,feed:null};
});
T('D5 key sai → không crash',bad.r===null,{r:bad.r});

T('D6 không pageError',errs.length===0,{errs});
await b.close();host.close();console.log('=== XONG');
