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
await pg.setViewport({width:390,height:844,deviceScaleFactor:2});
await pg.goto(`http://127.0.0.1:${port}/`);await pg.addStyleTag({url:'/__font.css'});await sleep(800);
await pg.evaluate(()=>{closeMenu();pickGame('race')});await sleep(500);
await pg.evaluate(()=>{openSet();setTab('race',false)});await sleep(600);
await pg.screenshot({path:'./v1_set_race.png'});
await pg.evaluate(()=>{$('sbody').scrollTop=620});await sleep(500);
await pg.screenshot({path:'./v2_set_race2.png'});
console.log(JSON.stringify(await pg.evaluate(()=>({tab:$('tabRace').style.display,fields:['rdist','rbase','rcd','rmax','rtapkick','rtapcap','rstartmax','rstartper','rflashdur','rflashmul','rdragdur','rdragmax','rdragmul','rdragend','rboost','rslow','rice','rliketap'].filter(id=>!$(id)).length}))));
console.log('errs',e.length);await b.close();server.close();
