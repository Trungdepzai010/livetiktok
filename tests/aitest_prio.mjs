// ĐÚNG ca của người dùng: server Railway chạy nhưng KHÔNG cấu hình key,
// trả {ok:true, src:'offline'}. Máy có key → phải dùng key của máy.
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const T=(n,ok,d)=>{console.log((ok?'OK   ':'FAIL ')+n+(d?' '+JSON.stringify(d).slice(0,260):''));if(!ok)process.exitCode=1};

// server giả: /ai trả offline (không có key), trang thì phục vụ bình thường
let aiHits=0, aiMode='offline';
const srv=http.createServer((q,r)=>{
  const p=q.url.split('?')[0];
  if(p==='/ai'){
    aiHits++;
    r.writeHead(200,{'content-type':'application/json'});
    return r.end(JSON.stringify({ok:true,text:'Chào Tester nha! Ở lại coi tui chơi nha',src:aiMode,ms:100}));
  }
  if(p==='/'||p==='/index.html'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});return fs.createReadStream(path.join(root,'index.html')).pipe(r)}
  r.writeHead(404,{'content-type':'text/html'});r.end('404');
});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const SP=srv.address().port;

const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:420,height:900});
const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'};
const direct=[];
await pg.setRequestInterception(true);
pg.on('request',req=>{
  const u=req.url();
  if(u.includes('api.groq.com')){
    direct.push('groq');
    if(req.method()==='OPTIONS')return req.respond({status:204,headers:CORS,body:''});
    return req.respond({status:200,headers:CORS,body:JSON.stringify({choices:[{message:{content:'[GROQ THẬT] Tầng 42 rồi nha Vy'}}]})});
  }
  if(u.includes('generativelanguage')){direct.push('gemini');
    if(req.method()==='OPTIONS')return req.respond({status:204,headers:CORS,body:''});
    return req.respond({status:200,headers:CORS,body:JSON.stringify({candidates:[{content:{parts:[{text:'[GEMINI THẬT] Tầng 42/300 nhé'}]}}]})});
  }
  req.continue();
});
await pg.goto(`http://127.0.0.1:${SP}/`);await sleep(1000);

// giống hệt người dùng: server set, 2 key đã dán
await pg.evaluate(()=>{
  CFG.ws='';CFG.aiUrl='';CFG.aiGroq='gsk_fIxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxctQ5';CFG.aiGem='AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx54XM';
  const st=$('set');st.classList.add('on');st.style.display='flex';openSet();setTab('play',false);
  $('aigroq').value=CFG.aiGroq;$('aigem').value=CFG.aiGem;$('aiurl').value='';
});
await sleep(300);

// 1) bấm kiểm tra AI
const diag=await pg.evaluate(async()=>{
  $('aistat').innerHTML='';$('aitest').click();
  for(let i=0;i<150;i++){const t=$('aistat').textContent;
    if(t&&!t.includes('đang chẩn đoán')&&!t.includes('đang gọi'))return t;
    await new Promise(z=>setTimeout(z,50))}
  return $('aistat').textContent;
});
T('R1 chẩn đoán KHÔNG còn "THÀNH CÔNG qua offline"',!/THÀNH CÔNG.*offline/.test(diag),{d:diag.slice(0,220)});
T('R2 chẩn đoán nói gọi thẳng từ máy',/gọi thẳng/.test(diag));
T('R3 chẩn đoán in câu trả lời thật của model',/GROQ THẬT|GEMINI THẬT/.test(diag),{d:diag.slice(0,220)});

// 2) AI trả lời comment trong game → phải dùng key máy, không dùng câu offline của server
const flow=await pg.evaluate(async()=>{
  closeMenu();pickGame('blocks');await new Promise(z=>setTimeout(z,500));
  CFG.voice=true;CFG.aiReply=true;AI.cd={};AI.last=0;$('feed').innerHTML='';
  comment('chào bạn ơi','Vy');
  for(let i=0;i<120;i++){const f=[...$('feed').children].map(d=>d.textContent);
    if(f.some(x=>x.includes('🤖 NPC:')))return {f,src:AI_NET.lastSrc};
    await new Promise(z=>setTimeout(z,50))}
  return {f:[...$('feed').children].map(d=>d.textContent),src:AI_NET.lastSrc};
});
T('R4 comment → dùng model thật, không phải câu sẵn',flow.f.some(x=>/GROQ THẬT|GEMINI THẬT/.test(x)),{feed:flow.f.slice(-2),src:flow.src});
T('R5 nguồn là groq/gemini',/groq|gemini/.test(flow.src||''),{src:flow.src});
T('R6 request thật sự đi tới hãng',direct.length>0,{direct});

// 3) server có key thật (src='groq') + máy không có key → dùng server
aiMode='groq';
const srvOnly=await pg.evaluate(async()=>{
  CFG.aiGroq='';CFG.aiGem='';AI.cd={};AI.last=0;
  const r=await aiReplyNet('chào','Vy');
  return {src:r&&r.src,txt:r&&r.text};
});
T('R7 không key máy → dùng server',srvOnly.src==='groq',srvOnly);

// 4) máy có key nhưng key hỏng → tự thử server
const fallback=await pg.evaluate(async()=>{
  CFG.aiGroq='gsk_broken';CFG.aiGem='';
  const old=window.fetch;
  window.fetch=(u,o)=>String(u).includes('groq')?Promise.resolve({ok:false,status:401,text:async()=>'Invalid',headers:{get:()=>'application/json'},json:async()=>({})}):old(u,o);
  const r=await aiReplyNet('chào','Vy');
  window.fetch=old;
  return {src:r&&r.src};
});
T('R8 key máy hỏng → server cứu',fallback.src==='groq',fallback);
T('R9 không pageError',errs.length===0,{errs});
await b.close();srv.close();console.log('=== XONG');
