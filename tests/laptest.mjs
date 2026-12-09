import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const server=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,'index.html')).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true,protocolTimeout:200000});
const pg=await b.newPage();let errs=[];pg.on('pageerror',e=>{errs.push(e.message);console.log('ERR',e.message)});
await pg.setViewport({width:390,height:844});
await pg.goto(`http://127.0.0.1:${port}/`);await sleep(800);
const R=await pg.evaluate(()=>{
  window.requestAnimationFrame=()=>0;closeMenu();
  const out=[];const log=(n,ok,i)=>out.push({n,ok,i});
  pickGame('race');
  ['Minh','Trung','Lan','Hùng'].forEach(n=>raceJoin(n));
  raceStartCountdown();
  // chạy tới khi mọi người xong lap 1
  let guard=0;
  while(RACE.phase!=='finish'&&guard++<120*200)simStep(1/120);
  log('L1 chốt lap khi mọi người xong',RACE.best.length>=1&&RACE.phase==='finish',
    {phase:RACE.phase,best:RACE.best.map(x=>({w:x.who,ms:x.ms})),lap:RACE.lap});
  log('L2 top tối đa 3',RACE.best.length<=3,{n:RACE.best.length});
  log('L3 top đã sắp xếp nhanh nhất trước',RACE.best.every((x,i,a)=>i===0||a[i-1].ms<=x.ms),{});
  log('L4 lapDone mỗi người =1',[...RACE.racers.values()].every(r=>r.lapDone>=1),{done:[...RACE.racers.values()].map(r=>r.lapDone)});
  log('L5 lưu top vào localStorage',(RACE.topAll||[]).length>0,{top:localStorage.getItem('lapdat3.racetop')?'có':'không'});
  log('L6 bảng top có DOM',($('rcTop').children.length>0),{n:$('rcTop').children.length});
  // lap kế tiếp
  raceNextLap();
  log('L7 lap 2 bắt đầu',RACE.lap===2&&RACE.phase==='countdown'&&[...RACE.racers.values()].every(r=>r.dist===0),
    {lap:RACE.lap,phase:RACE.phase});
  log('L8 top reset cho lap mới',RACE.best.length===0,{n:RACE.best.length});
  // chạy lap 2
  guard=0;while(RACE.phase!=='finish'&&guard++<120*200)simStep(1/120);
  log('L9 lap 2 cũng chốt được',RACE.phase==='finish'&&RACE.best.length>=1,{phase:RACE.phase,ms:RACE.best[0]&&RACE.best[0].ms});
  log('L10 lap 2 chốt top riêng',RACE.lap===2&&RACE.best.length>=1&&[...RACE.racers.values()].every(r=>r.lapDone>=1),
    {lap:RACE.lap,best:RACE.best.length,done:[...RACE.racers.values()].map(r=>r.lapDone)});
  return out;
});
R.forEach(r=>console.log((r.ok?'OK  ':'FAIL')+' '+r.n+' '+JSON.stringify(r.i)));
console.log('pageErrors',errs.length);
await b.close();server.close();
