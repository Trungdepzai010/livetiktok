import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const server=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,'index.html')).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:390,height:844,deviceScaleFactor:2});
await pg.goto(`http://127.0.0.1:${port}/`);await sleep(900);
await pg.evaluate(()=>{closeMenu();pickGame('race')});await sleep(300);
await pg.evaluate(()=>{['Minh'].forEach(n=>raceJoin(n))});
await sleep(300);
// đặt 1 tay đua ngay trước camera, đóng băng vận tốc
await pg.evaluate(()=>{
  const r=RACE.racers.get('minh');RACE.phase='run';
  RACE.dist=360;
  let fake=18; // 18m trước camera
  Object.defineProperty(r,'dist',{configurable:true,get:()=>fake,set:v=>{fake=v}});
  r.v=38;r.tapV=3;
  CAM.z=0;CAM.y=3.4;
});
await sleep(900);
console.log('info',JSON.stringify(await pg.evaluate(()=>{const r=RACE.racers.get('minh');const q=proj(0,0,18);return {cam:{...CAM},q:q?{x:+q.x.toFixed(1),y:+q.y.toFixed(1),s:+q.s.toFixed(2)}:null,h:q?+clamp(q.s*1.75,11,Math.min(V.H*.19,120)).toFixed(1):null}})));
await pg.screenshot({path:'m1_closeup.png',clip:{x:80,y:430,width:230,height:200}});
await b.close();server.close();console.log('ok');
