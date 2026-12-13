// ĐÚNG ca người dùng: câu trả lời bị cụt vì thinking model ăn hết token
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
const bodies=[];
let mode='good';
await pg.setRequestInterception(true);
pg.on('request',req=>{
  const u=req.url();
  if(u.includes('generativelanguage')&&u.includes(':generateContent')){
    const body=JSON.parse(req.postData()||'{}');
    bodies.push({model:(u.match(/models\/([^:]+)/)||[])[1],cfg:body.generationConfig});
    if(mode==='truncated')
      return req.respond({status:200,headers:CORS,body:JSON.stringify({
        candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'Dạ chào Tester nha, tháp nhà mình vừa'}]}}]})});
    if(mode==='thoughtOnly')
      return req.respond({status:200,headers:CORS,body:JSON.stringify({
        candidates:[{finishReason:'MAX_TOKENS',content:{parts:[
          {text:'Người dùng chào...',thought:true},
          {text:'...tôi nên chào lại',thought:true}]}}]})});
    if(mode==='empty')
      return req.respond({status:200,headers:CORS,body:JSON.stringify({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[]}}]})});
    // good: câu ĐẦY ĐỦ, có cả part thought (phải bị bỏ qua)
    return req.respond({status:200,headers:CORS,body:JSON.stringify({
      candidates:[{finishReason:'STOP',content:{parts:[
        {text:'[suy luận nội bộ không được lộ ra]',thought:true},
        {text:'Dạ chào Tester nha! Tháp đang ở tầng 42 rồi, cố lên nhé.'}]}}]})});
  }
  if(u.includes('api.groq.com')){ // Groq không dùng trong test này
    return req.respond({status:200,headers:CORS,body:JSON.stringify({choices:[{message:{content:'groq'}}]})});
  }
  req.continue();
});
await pg.goto(`http://127.0.0.1:${HP}/`);await sleep(1000);
await pg.evaluate(()=>{CFG.ws='';CFG.aiUrl='';CFG.aiGroq='';CFG.aiGem='AIza_test_trunc'});

// 1) câu đầy đủ: bỏ part thought, lấy câu thật
const good=await pg.evaluate(async()=>{AI_MODEL.gemini='';const r=await netGemini('chào','Vy').catch(e=>'ERR '+e.message);return r});
T('T1 bỏ part "thought", lấy câu trả lời thật',/tầng 42/.test(good)&&!/suy luận nội bộ/.test(good),{r:good});

// 2) request phải tắt thinking + đủ token
const cfg=bodies[0]&&bodies[0].cfg||{};
T('T2 tắt thinking (thinkingBudget=0)',cfg.thinkingConfig&&cfg.thinkingConfig.thinkingBudget===0,{cfg});
T('T3 trần token đủ lớn (>=600)',(cfg.maxOutputTokens||0)>=600,{max:cfg.maxOutputTokens});

// 3) model chỉ trả 'thought' → coi như rỗng, không hiện suy luận ra ngoài
mode='thoughtOnly';
const th=await pg.evaluate(async()=>{AI_LAST_ERR.gemini='';const r=await netGemini('chào','Vy').catch(()=>null);return {r,err:AI_LAST_ERR.gemini}});
T('T4 không lộ suy luận nội bộ',th.r===null||!/Người dùng chào/.test(th.r),th);
T('T5 báo lỗi rõ khi rỗng',/rỗng|MAX_TOKENS/.test(th.err||''),{err:th.err});

// 4) cụt thật (MAX_TOKENS có text) → vẫn dùng được nhưng KHÔNG lan man
mode='truncated';
const tr=await pg.evaluate(async()=>{const r=await netGemini('chào','Vy').catch(()=>null);return r});
T('T6 câu cụt vẫn trả về (không chặn)',!!tr,{r:tr});

// 5) chẩn đoán: câu trả lời phải trọn ý, không cắt giữa từ
mode='good';
const diag=await pg.evaluate(async()=>{
  const st=$('set');st.classList.add('on');st.style.display='flex';openSet();setTab('play',false);
  $('aistat').innerHTML='';$('aitest').click();
  for(let i=0;i<160;i++){const t=$('aistat').textContent;
    if(t&&!t.includes('đang chẩn đoán')&&!t.includes('đang gọi'))return t;
    await new Promise(z=>setTimeout(z,50))}
  return $('aistat').textContent;
});
T('T7 chẩn đoán hiện câu đầy đủ',/tầng 42/.test(diag),{d:diag.slice(0,300)});
T('T7b câu mẫu không bị cắt giữa từ',!/(vừa\s*$|,\s*$)/.test(diag.replace(/[•✔✖]/g,'').trim()),{tail:diag.slice(-60)});
T('T8 nói rõ "gọi thẳng API từ máy"',/gọi thẳng/.test(diag),{d:diag.slice(0,180)});
T('T9 không pageError',errs.length===0,{errs});
await b.close();host.close();console.log('=== XONG');
