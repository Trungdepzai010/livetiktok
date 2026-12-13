// Kiểm tra nút chẩn đoán nói đúng nguyên nhân trong 4 tình huống
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const T=(n,ok,d)=>{console.log((ok?'OK   ':'FAIL ')+n+(d?' '+JSON.stringify(d).slice(0,260):''));if(!ok)process.exitCode=1};
const host=http.createServer((q,r)=>{const p=q.url.split('?')[0];
  if(p==='/'||p==='/index.html'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});return fs.createReadStream(path.join(root,'index.html')).pipe(r)}
  r.writeHead(404,{'content-type':'text/html'});r.end('404')});
await new Promise(r=>host.listen(0,'127.0.0.1',r));
const HP=host.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'};

async function fresh(){
  const pg=await b.newPage();await pg.setViewport({width:420,height:900});
  const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
  await pg.setRequestInterception(true);
  pg.on('request',req=>{req.continue()});
  await pg.goto(`http://127.0.0.1:${HP}/`);await sleep(900);
  await pg.evaluate(()=>{const st=$('set');st.classList.add('on');st.style.display='flex';openSet();setTab('play',false)});
  return {pg,errs};
}
async function diag(pg){
  return pg.evaluate(async()=>{
    $('aistat').innerHTML='';$('aitest').click();
    for(let i=0;i<120;i++){
      const t=$('aistat').textContent;
      if(t&&!t.includes('đang chẩn đoán')&&!t.includes('đang gọi'))return t;
      await new Promise(z=>setTimeout(z,50));
    }
    return $('aistat').textContent;
  });
}

// 1) chưa có key
{
  const {pg,errs}=await fresh();
  const t=await diag(pg);
  T('G1 chưa key → nói rõ phải dán key',/Chưa có key/.test(t),{t:t.slice(0,160)});
  T('G1b nhắc bấm Lưu',/Lưu/.test(t));
  T('G1c no error',errs.length===0);
  await pg.close();
}
// 2) key sai định dạng
{
  const {pg}=await fresh();
  await pg.evaluate(()=>{CFG.aiGroq='abc123';CFG.aiGem=''});
  const t=await diag(pg);
  T('G2 key sai định dạng → cảnh báo gsk_',/không bắt đầu bằng gsk_/.test(t),{t:t.slice(0,200)});
  await pg.close();
}
// 3) key bị server từ chối (401) → hiện lỗi thật của hãng
{
  const pg=await b.newPage();await pg.setViewport({width:420,height:900});
  await pg.setRequestInterception(true);
  pg.on('request',req=>{
    if(req.url().includes('api.groq.com')){
      if(req.method()==='OPTIONS')return req.respond({status:204,headers:CORS,body:''});
      return req.respond({status:401,headers:CORS,body:JSON.stringify({error:{message:'Invalid API Key'}})});
    }
    req.continue();
  });
  await pg.goto(`http://127.0.0.1:${HP}/`);await sleep(900);
  await pg.evaluate(()=>{const st=$('set');st.classList.add('on');st.style.display='flex';openSet();setTab('play',false);
    CFG.aiGroq='gsk_bad_key_test';$('aigroq').value='gsk_bad_key_test'});
  const t=await diag(pg);
  T('G3 401 → hiện mã lỗi hãng trả về',/HTTP 401/.test(t)&&/Invalid API Key/.test(t),{t:t.slice(0,240)});
  await pg.close();
}
// 4) mạng bị chặn (CORS/offline)
{
  const pg=await b.newPage();await pg.setViewport({width:420,height:900});
  await pg.setRequestInterception(true);
  pg.on('request',req=>{
    if(req.url().includes('api.groq.com'))return req.abort('failed');
    req.continue();
  });
  await pg.goto(`http://127.0.0.1:${HP}/`);await sleep(900);
  await pg.evaluate(()=>{const st=$('set');st.classList.add('on');st.style.display='flex';openSet();setTab('play',false);
    CFG.aiGroq='gsk_test_key';$('aigroq').value='gsk_test_key'});
  const t=await diag(pg);
  T('G4 mạng bị chặn → gợi ý tắt adblock',/bị chặn mạng|adblock|trình chặn/i.test(t),{t:t.slice(0,240)});
  await pg.close();
}
await b.close();host.close();console.log('=== XONG');
