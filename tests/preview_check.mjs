// Kiểm tra server phục vụ game đúng qua HTTP (port 8080)
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const PORT=process.env.PORT||8080;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();let errs=[];
pg.on('pageerror',e=>errs.push(e.message));
pg.on('requestfailed',r=>errs.push('REQFAIL '+r.url()));
await pg.setViewport({width:390,height:844,deviceScaleFactor:2});
const resp=await pg.goto(`http://127.0.0.1:${PORT}/`,{waitUntil:'load',timeout:30000});
await sleep(1200);
const st=await pg.evaluate(()=>({
  title:document.title,
  menu:!!document.querySelector('#menu.show'),
  cards:[...document.querySelectorAll('#menu .gcard .gn')].map(h=>h.textContent.trim()),
  hasRace:typeof RACE==='object'&&typeof startRace==='function',
  hasBlocks:typeof simStep==='function'&&typeof draw==='function',
  canvas:!!document.querySelector('#c'), canvasW:(document.querySelector('#c')||{}).width,
}));
console.log(JSON.stringify({http:resp.status(),...st},null,0));
await pg.screenshot({path:'./p1_preview.png'});
// chọn game đua + chạy thử
const r2=await pg.evaluate(()=>{pickGame('race');return {raceOn:RACE.on,phase:RACE.phase}});
await sleep(900);
await pg.evaluate(()=>{raceJoin('Minh');raceJoin('Lan')});
await sleep(2500);
await pg.screenshot({path:'./p2_preview_race.png'});
const r3=await pg.evaluate(()=>({phase:RACE.phase,n:RACE.racers.size,t:+RACE.t.toFixed(1)}));
// quay lại tháp
const r4=await pg.evaluate(()=>{pickGame('blocks');return {raceOn:RACE.on,filled:filled}});
await sleep(800);
await pg.screenshot({path:'./p3_preview_blocks.png'});
console.log(JSON.stringify({toRace:r2,race:r3,toBlocks:r4}));
console.log('pageErrors',errs.length,errs.slice(0,3));
await b.close();
