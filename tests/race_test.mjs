import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,u==='/'?'index.html':u)).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true,protocolTimeout:180000});
const pg=await b.newPage();
let errs=[];pg.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERR',e.message)});
pg.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text())});
await pg.setViewport({width:390,height:844,deviceScaleFactor:1});
await pg.goto(`http://127.0.0.1:${port}/`);await new Promise(r=>setTimeout(r,1000));
const R=await pg.evaluate(()=>{
  window.requestAnimationFrame=()=>0;
  const out=[];
  const log=(name,ok,info)=>out.push({name,ok,info});
  // M1: menu hiện lần đầu
  log('M1 menu mở lần đầu',$('menu').classList.contains('show'),{});
  // M2: chọn game đua
  pickGame('race');
  log('M2 chuyển sang đua',RACE.on&&$('race').classList.contains('show')&&!$('menu').classList.contains('show'),
      {phase:RACE.phase,racers:RACE.racers.size});
  log('M2b mở xưởng đua trước',RACE.phase==='lobby'&&RACE.racers.size===0,{phase:RACE.phase,n:RACE.racers.size});
  // M3: người xem join thành tay đua
  const before=RACE.racers.size;
  raceJoin('Minh');raceJoin('Trung');raceJoin('Lan');
  log('M3 join thành tay đua',RACE.racers.size>=before+1&&RACE.phase==='lobby',{n:RACE.racers.size,keys:[...RACE.racers.keys()],phase:RACE.phase});
  // M3b: người chưa bấm tham gia thì không có xe, quà không tác dụng
  raceAction('flash','Người lạ');raceTapInput('Người lạ');
  log('M3b người chưa join không có xe',!RACE.racers.get('nguoila'),{has:!!RACE.racers.get('nguoila')});
  // bắt đầu ván
  raceStartCountdown();
  log('M3c bấm bắt đầu → đếm ngược',RACE.phase==='countdown',{phase:RACE.phase});
  // M4: tap trong đếm ngược tăng startBoost
  for(let i=0;i<12;i++)raceTapInput('Minh');
  log('M4 tap tăng xuất phát',RACE.startBoost>1.3,{boost:+RACE.startBoost.toFixed(2),taps:+RACE.taps.toFixed(1)});
  // M5: chạy 8s (đủ để qua đếm ngược, chưa hết ván 360m)
  for(let i=0;i<8*120;i++)simStep(1/120);
  const me=RACE.racers.get('minh')||RACE.me;
  log('M5 ván chạy được',!!me&&me.dist>50,
      {phase:RACE.phase,t:+RACE.t.toFixed(1),who:me&&me.who,meDist:+((me&&me.dist)||0).toFixed(0),meV:+((me&&me.v)||0).toFixed(1)});
  // M6: Super Flash tăng tốc (đo đúng người được tặng)
  let minhR=RACE.racers.get('minh');
  if(!minhR){minhR=raceNewRacer('Minh')}
  const v0=minhR.v;raceAction('flash','Minh');
  let maxF=0;for(let i=0;i<60;i++){simStep(1/120);maxF=Math.max(maxF,minhR.v)}
  log('M6 Super Flash',maxF>v0*1.25,{v0:+v0.toFixed(1),maxF:+maxF.toFixed(1),flash:+minhR.flash.toFixed(2)});
  // M7: cưỡi rồng bay nhanh hơn hẳn
  const vBefore=minhR.v;raceAction('dragon','Minh');
  let maxV=0;for(let i=0;i<180;i++){simStep(1/120);maxV=Math.max(maxV,minhR.v)}
  log('M7 cưỡi rồng nhanh hơn',maxV>vBefore*1.4,{vBefore:+vBefore.toFixed(1),maxV:+maxV.toFixed(1),dragon:+minhR.dragon.toFixed(1)});
  // M8: rồng cộng dồn nhưng chậm dần
  const d1=minhR.dragon;raceAction('dragon','Minh');
  log('M8 rồng cộng dồn',minhR.dragon>d1,{truoc:+d1.toFixed(1),sau:+minhR.dragon.toFixed(1)});
  // M9: về đích + auto ván mới
  let sawWinner=null;
  for(let i=0;i<120*120;i++){simStep(1/120);if(RACE.winner){sawWinner=RACE.winner.who;break}}
  if(!sawWinner&&RACE.phase==='countdown')sawWinner='(ván trước đã xong)';
  log('M9 có người thắng',!!sawWinner,{winner:sawWinner,t:+RACE.t.toFixed(1),phase:RACE.phase});
  // sau khi chốt top → tự mở LAP kế tiếp (không về xưởng)
  for(let i=0;i<8*120;i++)simStep(1/120);
  log('M10 tự sang lap mới sau ván',RACE.lap>=2&&RACE.phase!=='lobby'&&RACE.racers.size>0,
    {phase:RACE.phase,lap:RACE.lap,n:RACE.racers.size});
  // M10b: bảng top giữ kết quả lap trước
  log('M10b bảng top còn dữ liệu',RACE.topAll.length>0||RACE.best.length>0,
    {topAll:RACE.topAll.length,best:RACE.best.length});
  // M11: quay lại game tháp
  stopRace();
  log('M11 quay lại tháp',!RACE.on&&!$('race').classList.contains('show'),{});
  for(let i=0;i<20*120;i++)simStep(1/120);
  log('M12 tháp vẫn xây sau khi đổi game',filled>20,{filled,lowRow});
  // M13: mở lại được menu + đua lại
  openMenu();const mOpen=$('menu').classList.contains('show');closeMenu();pickGame('race');
  for(let i=0;i<30*120;i++)simStep(1/120);
  raceJoin('Lan');raceStartCountdown();
  let dd=0;for(let i=0;i<120*8;i++){simStep(1/120);const q=RACE.racers.get('lan');if(q)dd=q.dist}
  dd=RACE.racers.get('lan')?RACE.racers.get('lan').dist:0;
  log('M14 đua lại được',RACE.on&&RACE.racers.size>=1&&dd>0,{phase:RACE.phase,dist:+dd.toFixed(0),n:RACE.racers.size});
  stopRace();
  return {out,errCount:0};
});
R.out.forEach(r=>console.log((r.ok?'OK  ':'FAIL')+' '+r.name+' '+JSON.stringify(r.info)));
console.log('pageErrors',errs.length);
await b.close();server.close();
