import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const server=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,'index.html')).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();let errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.setViewport({width:390,height:844});await pg.goto(`http://127.0.0.1:${port}/`);await sleep(900);
await pg.evaluate(()=>{closeMenu();pickGame('blocks')});await sleep(600);
let ok=0,bad=0;
const t=(name,cond,info)=>{if(cond){ok++;console.log('OK  ',name,JSON.stringify(info||{}))}else{bad++;console.log('FAIL',name,JSON.stringify(info||{}))}};
// A1: nhận diện ý định
const intents=await pg.evaluate(()=>{
  const cases={hello:'xin chào bạn',bye:'tạm biệt nha',thanks:'cảm ơn bạn',praise:'đẹp quá',
    hate:'game chán thế',laugh:'hahaha',who:'bạn là ai',where:'ở đâu đó',how:'chơi sao vậy',
    beg:'cho quà đi',stats:'mấy tầng rồi',top:'ai thắng',cheer:'cố lên',what:'live gì đây',tired:'mệt quá'};
  const out={};for(const k in cases)out[k]=aiIntent(' '+fold(cases[k])+' ');
  return out;
});
t('A1 nhận diện đủ 15 ý định',Object.entries(intents).every(([k,v])=>v===k),intents);
// A2: AI trả lời + hiện feed
const before=await pg.evaluate(()=>$('feed').children.length);
const res=await pg.evaluate(async()=>{
  CFG.voice=true;CFG.aiReply=true;AI.cd={};AI.last=0;
  const r=aiReply('xin chào bạn','Minh');
  // AI giờ gọi mạng bất đồng bộ → chờ feed xuất hiện (tối đa 3s)
  for(let i=0;i<60;i++){
    const f=[...$('feed').children].map(d=>d.textContent);
    if(f.some(x=>x.includes('🤖 NPC:')))return {handled:r,feed:f};
    await new Promise(z=>setTimeout(z,50));
  }
  return {handled:r,feed:[...$('feed').children].map(d=>d.textContent)};
});
t('A2 AI có trả lời',res.handled===true,{handled:res.handled});
t('A3 hiện comment + câu trả lời cho người xem',res.feed.some(x=>x.includes('🤖 NPC:')),{n:res.feed.length,last:res.feed.slice(-2)});
// A4: chống spam cùng người
const spam=await pg.evaluate(()=>{const r=[];for(let i=0;i<5;i++)r.push(aiReply('chào bạn','Minh'));return r});
t('A4 chống spam cùng 1 người',spam.filter(Boolean).length===0,{calls:spam});
// A5: cá nhân hoá tên
const named=await pg.evaluate(()=>{
  AI.cd={};AI.last=0;
  const out=[];for(let i=0;i<40;i++){AI.cd={};AI.last=0;const l=replyVars(aiPick('hello'),'Vy');out.push(l)}
  return out;
});
t('A5 chèn đúng tên người xem',named.every(x=>x.includes('Vy')),{sample:named.slice(0,2)});
// A6: chống lặp
const uniq=new Set(named);
t('A6 câu trả lời đa dạng',uniq.size>=2,{uniq:uniq.size,total:named.length});
// A7: công tắc tắt
const off=await pg.evaluate(()=>{CFG.aiReply=false;AI.cd={};AI.last=0;return aiReply('chào bạn','Lan')});
t('A7 tắt AI thì không trả lời',off===false,{});
// A8: aiIntent trả null với câu lạ
const junk=await pg.evaluate(()=>['zzz qqq','12345','...'].map(x=>aiIntent(' '+fold(x)+' ')));
t('A8 câu vô nghĩa không khớp',junk.every(v=>v===null),{junk});
// A9: không lỗi trang
t('A9 không pageError',errs.length===0,{errs});
console.log(`\n=== ${ok}/${ok+bad} OK`);
await b.close();server.close();
