import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const fr=new URL('./node_modules/@fontsource/noto-color-emoji',import.meta.url).pathname.replace(/\/$/,'');
const css=fs.readFileSync(fr+'/400.css','utf8').replace(/url\(\.\/files\//g,'url(/__font/files/');
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
 if(u==='/__font.css'){r.writeHead(200,{'content-type':'text/css'});return r.end(css)}
 if(u.startsWith('/__font/files/')){const f=path.join(fr,'files',path.basename(u));if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':'font/woff2'});return fs.createReadStream(f).pipe(r)}
 r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,'index.html')).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox','--hide-scrollbars'],executablePath:await chromium.executablePath(),headless:true,protocolTimeout:200000});
const pg=await b.newPage();let errs=[];pg.on('pageerror',e=>{errs.push(e.message);console.log('ERR',e.message)});
await pg.setViewport({width:390,height:844,deviceScaleFactor:2});
await pg.goto(`http://127.0.0.1:${port}/`);await pg.addStyleTag({url:'/__font.css'});await sleep(900);
// ---- 1) tháp 3D ----
await pg.evaluate(()=>{closeMenu();pickGame('blocks')});
await sleep(600);
// xây nhanh một tháp để thấy phối cảnh
await pg.evaluate(()=>{for(let k=0;k<400;k++)putSafe();for(let i=0;i<60;i++)simStep(1/120)});
await sleep(900);
await pg.screenshot({path:'./s1_blocks3d.png'});
// ---- 2) xưởng đua (chưa ai join) ----
await pg.evaluate(()=>{pickGame('race')});
await sleep(1200);
await pg.screenshot({path:'./s2_lobby.png'});
const lobby=await pg.evaluate(()=>({phase:RACE.phase,n:RACE.racers.size,joinBtn:getComputedStyle($('rcJoinB')).display,startBtn:getComputedStyle($('rcStart')).display,startDisabled:$('rcStart').disabled}));
// ---- 3) join 4 người rồi bắt đầu ----
await pg.evaluate(()=>{['Minh','Trung','Lan','Hùng'].forEach(n=>raceJoin(n))});
await sleep(700);
await pg.screenshot({path:'./s3_lobby_joined.png'});
await pg.evaluate(()=>raceStartCountdown());
await sleep(3000);
await pg.evaluate(()=>{for(let i=0;i<200;i++)raceCommentTaps('tap','Minh')});
await sleep(2500);
await pg.evaluate(()=>{act('ride','Trung');act('flash','Lan')});
await sleep(1400);
await pg.screenshot({path:'./s4_race3d.png'});
const st=await pg.evaluate(()=>({phase:RACE.phase,n:RACE.racers.size,list:[...RACE.racers.values()].map(r=>({w:r.who,d:Math.round(r.dist),v:Math.round(r.v)}))}));
console.log(JSON.stringify({lobby,st}));
console.log('errors',errs.length);
await b.close();server.close();
