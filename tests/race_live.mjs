import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const out=new URL('.',import.meta.url).pathname.replace(/\/$/,'');
const fr=new URL('./node_modules/@fontsource/noto-color-emoji',import.meta.url).pathname.replace(/\/$/,'');
const css=fs.readFileSync(fr+'/400.css','utf8').replace(/url\(\.\/files\//g,'url(/__font/files/');
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
 if(u==='/__font.css'){r.writeHead(200,{'content-type':'text/css'});return r.end(css)}
 if(u.startsWith('/__font/files/')){const f=path.join(fr,'files',path.basename(u));if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':'font/woff2'});return fs.createReadStream(f).pipe(r)}
 r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,u==='/'?'index.html':u)).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox','--hide-scrollbars'],executablePath:await chromium.executablePath(),headless:true,protocolTimeout:200000});
const pg=await b.newPage();let errs=0;pg.on('pageerror',e=>{errs++;console.log('ERR',e.message)});
pg.on('console',m=>{if(m.type()==='error'){console.log('CONSOLE',m.text());errs++}});
await pg.setViewport({width:390,height:844,deviceScaleFactor:2});
await pg.goto(`http://127.0.0.1:${port}/`);await pg.addStyleTag({url:'/__font.css'});await sleep(1000);
await pg.evaluate(()=>{closeMenu();pickGame('race')});
await sleep(600);
// join vài người + tap + quà như thật
await pg.evaluate(()=>{['Minh','Trung','Lan'].forEach(n=>raceJoin(n))});
await sleep(1500);
await pg.evaluate(()=>{for(let i=0;i<20;i++)raceCommentTaps('tap','Minh');like(15,'Lan')});
await sleep(2500);
await pg.screenshot({path:path.join(out,'l1_race_live.png')});
await pg.evaluate(()=>{act('ride','Trung');act('flash','Lan')});
await sleep(1200);
await pg.screenshot({path:path.join(out,'l2_race_dragon.png')});
console.log(JSON.stringify(await pg.evaluate(()=>({phase:RACE.phase,t:+RACE.t.toFixed(1),n:RACE.racers.size,
  list:[...RACE.racers.values()].map(r=>({w:r.who,d:Math.round(r.dist),v:Math.round(r.v),dr:+r.dragon.toFixed(1),fl:+r.flash.toFixed(1)})),
  legend:document.querySelectorAll('#tkL .tc,#tkR .tc').length}))));
// chờ hết ván
await sleep(16000);
await pg.screenshot({path:path.join(out,'l3_race_end.png')});
console.log(JSON.stringify(await pg.evaluate(()=>({phase:RACE.phase,winner:RACE.winner&&RACE.winner.who,t:+RACE.t.toFixed(1)}))));
console.log('errors',errs);
await b.close();server.close();
