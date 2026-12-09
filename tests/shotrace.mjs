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
const pg=await b.newPage();let e=[];pg.on('pageerror',x=>{console.log('ERR',x.message);e.push(x.message)});
await pg.setViewport({width:390,height:844,deviceScaleFactor:2});
await pg.goto(`http://127.0.0.1:${port}/`);await pg.addStyleTag({url:'/__font.css'});await sleep(900);
await pg.evaluate(()=>{closeMenu();pickGame('race')});await sleep(400);
await pg.evaluate(()=>{['Minh','Trung','Lan','Hùng','Nam','Vy'].forEach(n=>raceJoin(n))});await sleep(300);
await pg.evaluate(()=>{RACE.phase='run';let i=0;RACE.racers.forEach(r=>{r.dist=[95,120,108,86,74,62][i++]||40;r.v=38});CAM.z=49});
await sleep(1600);
await pg.screenshot({path:'./h1_race_scenery.png'});
// tắt khán giả để khoanh vùng đốm lạ
await pg.evaluate(()=>{SCEN.fansOn=false});await sleep(500);
await pg.screenshot({path:'./h2_nofans.png'});
// tắt cả biển
await pg.evaluate(()=>{SCEN.fansOn=false;SCEN.boards=[]});await sleep(500);
await pg.screenshot({path:'./h3_noboards.png'});
// đo hiệu năng vẽ
console.log(JSON.stringify(await pg.evaluate(()=>{const t=performance.now();for(let i=0;i<30;i++)drawRace(1/60);return {ms:+((performance.now()-t)/30).toFixed(2)}})));
console.log('errs',e.length);await b.close();server.close();
