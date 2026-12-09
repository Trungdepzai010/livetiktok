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
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();let e=[];pg.on('pageerror',x=>{console.log('ERR',x.message);e.push(x.message)});
await pg.setViewport({width:390,height:844,deviceScaleFactor:2});
await pg.goto(`http://127.0.0.1:${port}/`);await pg.addStyleTag({url:'/__font.css'});await sleep(900);
await pg.evaluate(()=>{closeMenu();pickGame('race')});await sleep(300);
await pg.evaluate(()=>{['Minh','Trung','Lan','Hùng','Nam','Vy'].forEach(n=>raceJoin(n))});
// chốt lap 1 với thời gian khác nhau
await pg.evaluate(()=>{
  RACE.phase='run';RACE.t=0;RACE.lap=1;RACE.best=[];RACE.lapDone=0;
  RACE.racers.forEach((r,i)=>{r.lapStart=-([12.4,11.8,13.9,14.6,15.2,16.1][i]);r.dist=RACE.dist-1;r.v=40;r.lapDone=0});
});
await sleep(900);
console.log(JSON.stringify(await pg.evaluate(()=>({phase:RACE.phase,lap:RACE.lap,best:RACE.best,topAll:RACE.topAll.length,dom:$('rcTop').children.length,hidden:$('rcTop').style.display}))));
await pg.screenshot({path:'n1_top.png'});
await b.close();server.close();console.log('errs',e.length);
