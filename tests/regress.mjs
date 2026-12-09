import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const server=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,'index.html')).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true,protocolTimeout:180000});
const pg=await b.newPage();let errs=[];pg.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERR',e.message)});
await pg.setViewport({width:390,height:844,deviceScaleFactor:1});
await pg.goto(`http://127.0.0.1:${port}/`);await new Promise(r=>setTimeout(r,900));
const R=await pg.evaluate(()=>{
  window.requestAnimationFrame=()=>0;closeMenu();
  const out=[];const log=(n,ok,i)=>out.push({n,ok,i});
  // A) game tháp cũ: xây 60s
  clearTower();wins=0;over=false;clock=0;P.x=COLS/2;P.y=0;P.vx=P.vy=0;P.on=true;cam=0;
  for(let i=0;i<60*120;i++)simStep(1/120);
  const fillOK=filled>300;
  log('A tháp xây 60s',fillOK,{filled,lowRow,y:+P.y.toFixed(1)});
  // B) TNT vẫn nổ đúng sau khi chạm đất
  clearTower();ents.length=0;for(let r=0;r<20;r++)for(let c=0;c<COLS;c++)put(r*COLS+c);
  let low=0;while(low<ROWS&&rowCnt[low]===COLS)low++;lowRow=low;
  for(let i=0;i<240;i++)simStep(1/120);
  let air=0;
  for(let k=0;k<6;k++){
    spawnTNT();const id=ents[ents.length-1];let lastLand=false;
    for(let i=0;i<900;i++){simStep(1/120);if(!ents.includes(id))break;lastLand=id.land}
    if(!lastLand)air++;
    for(let i=0;i<40;i++)simStep(1/120);
  }
  log('B TNT nổ sau chạm đất',air===0,{airBoom:air});
  // C) inv bất biến
  let bad=0,n=0;
  for(let r=0;r<ROWS;r++){let k=0;for(let c=0;c<COLS;c++)if(grid[r*COLS+c])k++;if(k!==rowCnt[r])bad++}
  for(let i=0;i<N;i++)if(grid[i])n++;
  log('C bất biến lưới',bad===0&&n===filled,{bad,n,filled});
  // D) bộ setting riêng của game đua: mở Cài đặt → tab Đua → sửa → Lưu
  CFG.raceDist=200;CFG.raceBase=40;CFG.raceTapKick=5;CFG.raceDragMax=20;CFG.raceCd=1.2;
  pickGame('race');
  openSet();
  const tabShown=$('tabRace').style.display!=='none';
  $('rdist').value=240;$('rbase').value=33;$('rdragmax').value=25;$('rcd').value=1.5;
  saveCfg(false,true);
  const applied=CFG.raceDist===240&&CFG.raceBase===33&&RACE_CFG.dragonMax===25&&RACE_CFG.startWin===1.5;
  log('D cài đặt đua áp dụng',applied&&tabShown,{dist:CFG.raceDist,base:CFG.raceBase,dragMax:RACE_CFG.dragonMax,cd:RACE_CFG.startWin,tab:tabShown});
  closeSet();
  // D2) ẩn tab Đua khi về game tháp
  stopRace();openSet();
  const hidden=$('tabRace').style.display==='none';
  closeSet();
  log('D2 tab Đua ẩn khi chơi tháp',hidden,{hidden});
  pickGame('race');
  // cự ly mới áp vào RACE khi mở xưởng
  log('D3 cự ly vào xưởng',RACE.dist===240,{dist:RACE.dist});
  // E) đua với cài đặt mới, xong ván
  raceJoin('Minh');raceJoin('Lan');raceStartCountdown();
  let saw=null;for(let i=0;i<120*120;i++){simStep(1/120);if(RACE.winner){saw=RACE.winner.who;break}}
  log('E đua xong ván',!!saw,{winner:saw,phase:RACE.phase});
  // F) tắt nhận comment tap
  CFG.raceTapCmt=false;const r1=raceNewRacer('X');
  const hit=raceCommentTaps('tap tap tap','X');
  CFG.raceTapCmt=true;const hit2=raceCommentTaps('tap','X');
  log('F công tắc comment tap',hit===false&&hit2===true,{off:hit,on:hit2});
  // G) danh sách tay đua không vượt giới hạn
  for(let i=0;i<80;i++)raceJoin('u'+i);
  log('G giới hạn tay đua',RACE.racers.size<=RACE_CFG.maxRacers,{n:RACE.racers.size,max:RACE_CFG.maxRacers});
  // H) quay lại tháp + reset
  stopRace();resetPlay();
  log('H reset sạch',filled===0&&ents.length===0&&!RACE.on,{filled,ents:ents.length});
  return out;
});
R.forEach(r=>console.log((r.ok?'OK  ':'FAIL')+' '+r.n+' '+JSON.stringify(r.i)));
console.log('pageErrors',errs.length);
await b.close();server.close();
