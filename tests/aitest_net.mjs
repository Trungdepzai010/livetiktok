// Kiểm tra AI hoạt động trong các tình huống triển khai khác nhau
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const T=(n,ok,d)=>{console.log((ok?'OK   ':'FAIL ')+n+(d?' '+JSON.stringify(d):''));if(!ok)process.exitCode=1};

// giả lập server game.py (chỉ trả index.html) — KHÔNG có /ai
const staticOnly=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,'index.html')).pipe(r)});
await new Promise(r=>staticOnly.listen(0,'127.0.0.1',r));
const SP=staticOnly.address().port;

const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});

async function page(url){
  const pg=await b.newPage();await pg.setViewport({width:390,height:844});
  const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
  await pg.goto(url);await sleep(1000);
  return {pg,errs};
}

// 1) mở qua server KHÔNG có /ai → phải fallback offline, không crash
{
  const {pg,errs}=await page(`http://127.0.0.1:${SP}/`);
  const r=await pg.evaluate(async()=>{
    closeMenu();pickGame('blocks');await new Promise(z=>setTimeout(z,500));
    CFG.voice=true;CFG.aiReply=true;CFG.aiUrl='';CFG.ws='';AI.cd={};AI.last=0;
    $('feed').innerHTML='';
    comment('tháp cao bao nhiêu tầng rồi','Vy');
    for(let i=0;i<60;i++){
      const f=[...$('feed').children].map(d=>d.textContent);
      if(f.some(x=>x.includes('🤖 NPC:')))return {feed:f,ep:aiEndpoint()};
      await new Promise(z=>setTimeout(z,50));
    }
    return {feed:[...$('feed').children].map(d=>d.textContent),ep:aiEndpoint()};
  });
  T('N1 server không có /ai → fallback offline',r.feed.some(x=>x.includes('🤖 NPC:')),{feed:r.feed.slice(-2)});
  T('N2 không pageError',errs.length===0,{errs});
  await pg.close();
}

// 3) suy ra server từ link WS Railway
{
  const {pg}=await page(`http://127.0.0.1:${SP}/`);
  const ep=await pg.evaluate(()=>{
    CFG.aiUrl='';
    CFG.ws='wss://my-relay.up.railway.app';
    return aiEndpoint();
  });
  T('N3 suy ra server từ link WS',ep==='https://my-relay.up.railway.app',{ep});
  await pg.close();
}

// 4) URL cấu hình tay được ưu tiên
{
  const {pg}=await page(`http://127.0.0.1:${SP}/`);
  const ep=await pg.evaluate(()=>{
    CFG.ws='wss://other.up.railway.app';
    CFG.aiUrl='https://my-ai.example.com/';
    return aiEndpoint();
  });
  T('N4 URL tay ưu tiên + bỏ / cuối',ep==='https://my-ai.example.com',{ep});
  await pg.close();
}

// 5) mở dạng file:// → báo lý do rõ ràng, vẫn chạy offline
{
  const {pg}=await page('file://'+path.join(root,'index.html'));
  const r=await pg.evaluate(async()=>{
    CFG.ws='';CFG.aiUrl='';
    const ep=aiEndpoint(),why=aiWhyFail();
    return {ep,why,proto:location.protocol};
  });
  T('N5 file:// → giải thích được nguyên nhân',r.ep===''&&/file/.test(r.why),r);
  await pg.close();
}

await b.close();staticOnly.close();
console.log('=== XONG');
