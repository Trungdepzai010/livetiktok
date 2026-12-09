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
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox','--hide-scrollbars'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();let e=[];pg.on('pageerror',x=>e.push(x.message));
await pg.setViewport({width:390,height:844,deviceScaleFactor:3});
await pg.goto(`http://127.0.0.1:${port}/`);await pg.addStyleTag({url:'/__font.css'});await sleep(800);
await pg.evaluate(()=>{closeMenu();pickGame('race')});await sleep(400);
await pg.evaluate(()=>{['Minh','Trung','Lan','Hùng','Nam','Vy'].forEach(n=>raceJoin(n))});await sleep(300);
// đoàn đua sát nhau để thấy rõ nhân vật
await pg.evaluate(()=>{RACE.phase='run';let i=0;RACE.racers.forEach(r=>{r.dist=[26,24,22,20,18,16][i++]||10;r.v=35});CAM.z=0;CAM.y=3.4});
await sleep(1600);
await pg.screenshot({path:'./x1_closeup.png'});
// đo riêng 1 nhân vật to
await pg.evaluate(()=>{RACE.racers.forEach((r,i)=>r.dist=i%2?14:16);CAM.z=-2});
await sleep(1200);
await pg.screenshot({path:'./x2_closeup2.png',clip:{x:60,y:380,width:280,height:400}});
console.log('errs',e.length,e.slice(0,3));await b.close();server.close();
