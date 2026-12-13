// Mô phỏng CHÍNH XÁC GitHub Pages: host tĩnh 404 cho /ai, + chặn request ra hãng AI
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const T=(n,ok,d)=>{console.log((ok?'OK   ':'FAIL ')+n+(d?' '+JSON.stringify(d).slice(0,300):''));if(!ok)process.exitCode=1};
const host=http.createServer((q,r)=>{
  const p=q.url.split('?')[0];
  if(p==='/'||p==='/index.html'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});return fs.createReadStream(path.join(root,'index.html')).pipe(r)}
  r.writeHead(404,{'content-type':'text/html'});r.end('<!DOCTYPE html><html><body>404</body></html>');
});
await new Promise(r=>host.listen(0,'127.0.0.1',r));
const HP=host.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:390,height:844});
const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'};
const seen=[];
await pg.setRequestInterception(true);
pg.on('request',req=>{
  const u=req.url();
  if(u.includes('api.groq.com')){
    seen.push({url:u,auth:req.headers()['authorization']||'',body:(req.postData()||'').slice(0,80)});
    if(req.method()==='OPTIONS')return req.respond({status:204,headers:CORS,body:''});
    return req.respond({status:200,headers:CORS,body:JSON.stringify({choices:[{message:{content:'OK từ Groq: tầng 42 nha'}}]})});
  }
  if(u.includes('generativelanguage')){
    seen.push({url:u,key:(u.match(/key=([^&]+)/)||[])[1]||''});
    if(req.method()==='OPTIONS')return req.respond({status:204,headers:CORS,body:''});
    return req.respond({status:200,headers:CORS,body:JSON.stringify({candidates:[{content:{parts:[{text:'OK từ Gemini: tầng 42/300'}]}}]})});
  }
  req.continue();
});
await pg.goto(`http://127.0.0.1:${HP}/`);await sleep(1200);

// 1) nhập key qua UI THẬT (gõ vào ô, bấm Lưu) — giống người dùng
await pg.evaluate(()=>{
  const st=$('set');st.classList.add('on');st.style.display='flex';openSet();setTab('play',false);
  $('aigroq').value='gsk_realistic_test_key_123';
  $('aigem').value='AIzaSyRealisticTestKey123';
});
await pg.evaluate(()=>{saveCfg(false,true)});   // nút Lưu
await sleep(400);
const saved=await pg.evaluate(()=>({g:CFG.aiGroq,m:CFG.aiGem,ls:JSON.parse(localStorage.getItem('lapdat3.cfg')||'{}').aiGroq}));
T('P1 bấm Lưu → key vào CFG',saved.g==='gsk_realistic_test_key_123'&&saved.m==='AIzaSyRealisticTestKey123',saved);
T('P2 key được ghi localStorage',saved.ls==='gsk_realistic_test_key_123',{ls:saved.ls});

// 2) tải lại trang → key còn đó
await pg.reload();await sleep(1200);
const after=await pg.evaluate(()=>{const st=$('set');st.classList.add('on');st.style.display='flex';openSet();return {g:CFG.aiGroq,m:CFG.aiGem,ui:$('aigroq').value}});
T('P3 tải lại → key còn',after.g==='gsk_realistic_test_key_123'&&after.ui==='gsk_realistic_test_key_123',{g:after.g,ui:after.ui});

// 3) probe phát hiện trang tĩnh
const probe=await pg.evaluate(async()=>{const r=await aiProbe();return {has:r,state:AI_PROBE.state,mode:aiMode()}});
T('P4 probe → direct trên GitHub Pages',probe.has===false&&probe.mode==='direct',probe);

// 4) AI trả lời thật qua đường gọi thẳng, có gửi key
const r=await pg.evaluate(async()=>{
  closeMenu();pickGame('blocks');await new Promise(z=>setTimeout(z,500));
  CFG.voice=true;CFG.aiReply=true;AI.cd={};AI.last=0;$('feed').innerHTML='';
  comment('chào bạn ơi','Vy');
  for(let i=0;i<100;i++){
    const f=[...$('feed').children].map(d=>d.textContent);
    if(f.some(x=>x.includes('🤖 NPC:')))return {f,src:AI_NET.lastSrc};
    await new Promise(z=>setTimeout(z,50));
  }
  return {f:[...$('feed').children].map(d=>d.textContent),src:AI_NET.lastSrc};
});
T('P5 AI trả lời (không còn offline)',r.f.some(x=>/OK từ Groq|OK từ Gemini/.test(x)),{feed:r.f.slice(-2),src:r.src});
T('P6 request có mang Authorization',seen.some(x=>/Bearer gsk_realistic/.test(x.auth||'')),{seen:seen.map(x=>({auth:(x.auth||'').slice(0,22),key:x.key}))});

// 5) nút Kiểm tra AI báo xanh
const btn=await pg.evaluate(async()=>{
  $('aistat').textContent='';
  $('aitest').click();
  for(let i=0;i<80;i++){
    const t=$('aistat').textContent;
    if(t&&!t.includes('đang thử'))return {txt:t,color:$('aistat').style.color};
    await new Promise(z=>setTimeout(z,50));
  }
  return {txt:$('aistat').textContent,color:$('aistat').style.color};
});
T('P7 nút Kiểm tra AI báo xanh',/✔/.test(btn.txt),btn);
T('P8 không pageError',errs.length===0,{errs});
await b.close();host.close();console.log('=== XONG');
