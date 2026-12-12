import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const server=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,'index.html')).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:390,height:844});
await pg.goto(`http://127.0.0.1:${port}/`);await sleep(900);
await pg.evaluate(()=>{closeMenu();pickGame('race')});await sleep(300);
console.log(JSON.stringify(await pg.evaluate(()=>{
  LAPLEN=240; // test với cự ly 240
  const at0=bend(0), atL=bend(240), atMid=bend(120);
  LAPLEN=360;
  return {bend0:+at0.toFixed(3),bendL:+atL.toFixed(3),khepKin:Math.abs(at0-atL)<1e-9,
          giuaVong:+atMid.toFixed(2),laplen:LAPLEN};
}),null,1));
await b.close();server.close();
