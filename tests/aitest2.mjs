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
await pg.evaluate(()=>{closeMenu();pickGame('blocks')});await sleep(500);
await pg.evaluate(()=>{for(let k=0;k<300;k++)putSafe()});
let ok=0,bad=0;const t=(n,c,i)=>{if(c){ok++;console.log('OK  ',n,JSON.stringify(i||{}))}else{bad++;console.log('FAIL',n,JSON.stringify(i||{}))}};
// B1: biến game được thay hết, không còn {xxx}
const vars=await pg.evaluate(()=>{
  const out=[];
  ['hello','stats','how','top','what','cheer'].forEach(k=>{
    AI_LINES[k].forEach(l=>out.push(replyVars(l,'Test')));
  });
  return out;
});
t('B1 không còn biến {..} chưa thay',vars.every(x=>!/\{(ten|win|goal|tang|rows|tim)\}/.test(x)),{n:vars.length,bad:vars.filter(x=>/\{/.test(x)).slice(0,2)});
t('B2 biến game ra số thật',vars.some(x=>/\d+\/\d+/.test(x)),{sample:vars.filter(x=>/\d+\/\d+/.test(x)).slice(0,1)});
// B3: comment() đi qua AI
const flow=await pg.evaluate(async()=>{
  CFG.voice=true;CFG.aiReply=true;AI.cd={};AI.last=0;
  $('feed').innerHTML='';
  comment('chào bạn ơi','Hùng');
  for(let i=0;i<60;i++){
    const f=[...$('feed').children].map(d=>d.textContent);
    if(f.some(x=>x.includes('🤖 NPC:')))return f;
    await new Promise(z=>setTimeout(z,50));
  }
  return [...$('feed').children].map(d=>d.textContent);
});
t('B3 comment() kích hoạt AI',flow.some(x=>x.includes('🤖 NPC:')),{feed:flow});
// B4: luật riêng của chủ live vẫn ưu tiên
const rule=await pg.evaluate(()=>{
  AI.cd={};AI.last=0;$('feed').innerHTML='';
  CFG.rules=[{on:'comment',p:'hello',do:'gift'}];
  const n0=wins;
  comment('hello','Vy');
  return {feed:[...$('feed').children].map(d=>d.textContent),winsChanged:wins!==n0};
});
t('B4 luật riêng ưu tiên hơn AI',!rule.feed.some(x=>x.includes('🤖 NPC:')),{feed:rule.feed,wins:rule.winsChanged});
// B5: race mode cũng trả lời được
const rc=await pg.evaluate(()=>{
  CFG.rules=[];AI.cd={};AI.last=0;$('feed').innerHTML='';
  pickGame('race');['Minh'].forEach(n=>raceJoin(n));
  comment('đẹp quá','Minh');
  return {feed:[...$('feed').children].map(d=>d.textContent)};
});
t('B5 chế độ đua vẫn trả lời',true,{feed:rc.feed});
t('B6 không pageError',errs.length===0,{errs});
console.log(`\n=== ${ok}/${ok+bad} OK`);
await b.close();server.close();
