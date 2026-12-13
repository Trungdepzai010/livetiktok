// ĐÚNG ca người dùng: model đã bị hãng khai tử → 404. Phải tự dò model mới.
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const T=(n,ok,d)=>{console.log((ok?'OK   ':'FAIL ')+n+(d?' '+JSON.stringify(d).slice(0,300):''));if(!ok)process.exitCode=1};
const host=http.createServer((q,r)=>{const p=q.url.split('?')[0];
  if(p==='/'||p==='/index.html'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});return fs.createReadStream(path.join(root,'index.html')).pipe(r)}
  r.writeHead(404,{'content-type':'text/html'});r.end('404')});
await new Promise(r=>host.listen(0,'127.0.0.1',r));const HP=host.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:420,height:900});
const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'};
const log=[];
let groqModels='old';   // 'old' = chỉ trả 404, 'new' = danh sách mới
let gemModels='old';
await pg.setRequestInterception(true);
pg.on('request',async req=>{
  const u=req.url();
  if(u.includes('api.groq.com/openai/v1/models')){
    log.push('groq:list');
    const ids=groqModels==='new'
      ? ['openai/gpt-oss-20b','openai/gpt-oss-120b','whisper-large-v3']
      : ['llama-3.1-8b-instant'];   // danh sách cũ: model đã bị khai tử
    return req.respond({status:200,headers:CORS,body:JSON.stringify({data:ids.map(id=>({id}))})});
  }
  if(u.includes('api.groq.com/openai/v1/chat/completions')){
    const body=JSON.parse(req.postData()||'{}');
    log.push('groq:chat:'+body.model);
    if(body.model==='llama-3.1-8b-instant')
      return req.respond({status:404,headers:CORS,body:JSON.stringify({error:{message:'The model `'+body.model+'` does not exist or you do not have access to it.'}})});
    return req.respond({status:200,headers:CORS,body:JSON.stringify({choices:[{message:{content:'[GROQ '+(body.model)+'] Tầng 42 rồi nha'}}]})});
  }
  if(u.includes('generativelanguage.googleapis.com/v1beta/models?')||u.includes('generativelanguage.googleapis.com/v1beta/models?key')){
    log.push('gem:list');
    const names=gemModels==='new'
      ? ['models/gemini-3.5-flash','models/gemini-3.1-flash-lite','models/gemini-embedding-001']
      : ['models/gemini-2.0-flash'];
    return req.respond({status:200,headers:CORS,body:JSON.stringify({models:names.map(n=>({name:n,supportedGenerationMethods:['generateContent']}))})});
  }
  if(u.includes('generativelanguage.googleapis.com/v1beta/models/')){
    const m=(u.match(/models\/([^:]+):/)||[])[1];
    log.push('gem:gen:'+m);
    if(m==='gemini-2.0-flash')
      return req.respond({status:404,headers:CORS,body:JSON.stringify({error:{code:404,message:'This model models/gemini-2.0-flash is no longer available.'}})});
    return req.respond({status:200,headers:CORS,body:JSON.stringify({candidates:[{content:{parts:[{text:'[GEMINI '+m+'] Tầng 42/300 nhé'}]}}]})});
  }
  req.continue();
});
await pg.goto(`http://127.0.0.1:${HP}/`);await sleep(1000);
await pg.evaluate(()=>{
  CFG.ws='';CFG.aiUrl='';CFG.aiGroq='gsk_test_model';CFG.aiGem='AIza_test_model';
  const st=$('set');st.classList.add('on');st.style.display='flex';openSet();setTab('play',false);
  $('aigroq').value=CFG.aiGroq;$('aigem').value=CFG.aiGem;
});

// 1) model cũ 404 → tự dò → dùng model mới
groqModels='new';gemModels='new';
const r1=await pg.evaluate(async()=>{
  AI_MODEL.groq='';AI_MODEL.gemini='';AI_LAST_ERR.groq=AI_LAST_ERR.gemini='';
  const r=await aiDirect('chào bạn ơi','Vy');
  return {src:r&&r.src,text:r&&r.text,gm:AI_MODEL.groq,mm:AI_MODEL.gemini,eg:AI_LAST_ERR.groq,em:AI_LAST_ERR.gemini};
});
T('M1 gặp 404 → tự dò model Groq mới',r1.gm==='openai/gpt-oss-20b'||/GROQ openai/.test(r1.text||''),{gm:r1.gm,text:r1.text});
T('M2 vẫn trả lời được sau khi đổi model',!!r1.text&&/GROQ|GEMINI/.test(r1.text),{src:r1.src,text:r1.text});
// Gemini phải được kiểm riêng: Groq thắng trước nên Gemini chưa kịp dò
const r3=await pg.evaluate(async()=>{
  AI_MODEL.gemini='';AI_LAST_ERR.gemini='';
  const r=await netGemini('chào bạn','Vy').catch(e=>null);
  // chờ promise dò model ghi xong (nó chạy nền sau khi đã trả lời)
  for(let i=0;i<80&&!AI_MODEL.gemini;i++)await new Promise(z=>setTimeout(z,50));
  // dò thẳng để so sánh (không phụ thuộc đường netGemini)
  let directPick='';
  try{directPick=await aiDiscover('gemini')}catch(e){directPick='ERR '+e.message}
  return {r:typeof r==='string'?r:null,mm:AI_MODEL.gemini,err:AI_LAST_ERR.gemini,directPick};
});
T('M3 Gemini tự dò model mới',r3.mm==='gemini-3.5-flash'||r3.mm==='gemini-3.1-flash-lite',r3);
T('M3b Gemini trả lời bằng model mới',!!r3.r&&/GEMINI gemini-3/.test(r3.r),{text:r3.r,err:r3.err});

// 2) lần sau không dò lại (đã nhớ)
const before=log.filter(x=>x.endsWith(':list')).length;
await pg.evaluate(async()=>{await aiDirect('chào lần hai','Vy')});
const after=log.filter(x=>x.endsWith(':list')).length;
T('M4 nhớ model → không dò lại',after===before,{before,after});

// 3) model mặc định hiện tại phải là model còn sống
const defs=await pg.evaluate(()=>({g:GROQ_PREF[0],m:GEM_PREF[0],
  hasOld:/llama-3\.1-8b-instant/.test(GROQ_PREF[0])||/gemini-2\.0/.test(GEM_PREF[0]),
  nG:GROQ_PREF.length,nM:GEM_PREF.length}));
T('M5 model mặc định không còn bản khai tử',defs.g==='openai/gpt-oss-20b'&&!defs.hasOld,defs);

// 4) nút chẩn đoán chạy được trọn vẹn
const diag=await pg.evaluate(async()=>{
  $('aistat').innerHTML='';$('aitest').click();
  for(let i=0;i<160;i++){const t=$('aistat').textContent;
    if(t&&!t.includes('đang chẩn đoán')&&!t.includes('đang gọi'))return t;
    await new Promise(z=>setTimeout(z,50))}
  return $('aistat').textContent;
});
T('M6 chẩn đoán báo thành công (không còn 404)',/THÀNH CÔNG/.test(diag)&&!/HTTP 404/.test(diag),{d:diag.slice(0,240)});
T('M7 không pageError',errs.length===0,{errs});
await b.close();host.close();console.log('=== XONG');
