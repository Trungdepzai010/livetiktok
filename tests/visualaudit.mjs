import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const server=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(root,'index.html')).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();let errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.setViewport({width:390,height:844,deviceScaleFactor:2});
await pg.goto(`http://127.0.0.1:${port}/`);await sleep(900);

// 1) Tháp: dò NaN trong mọi phép vẽ
await pg.evaluate(()=>{closeMenu();pickGame('blocks')});await sleep(500);
await pg.evaluate(()=>{for(let k=0;k<800;k++)putSafe();for(let i=0;i<200;i++)simStep(1/120)});
await sleep(800);
const nanBlocks=await pg.evaluate(()=>{
  const bad=[];const os=['fillRect','strokeRect','createLinearGradient','createRadialGradient','arc','ellipse','drawImage','moveTo','lineTo','quadraticCurveTo','fillText'];
  const saved={};
  os.forEach(fn=>{saved[fn]=ctx[fn].bind(ctx);
    ctx[fn]=function(...a){
      if(a.some(v=>typeof v==='number'&&!isFinite(v))){bad.push(fn+': '+a.slice(0,6).join(','));}
      return saved[fn](...a);
    };});
  for(let i=0;i<12;i++)draw(1/60);
  return bad.slice(0,6);
});
// 2) pixel audit: mép trái/phải không được là màu trời sáng bất thường
const edge=await pg.evaluate(()=>{
  const d=ctx.getImageData(0,0,cv.width,cv.height).data,W=cv.width;
  const at=(x,y)=>{const i=((y*2)*W+(x*2))*4;return [d[i],d[i+1],d[i+2]]};
  const lum=c=>(c[0]+c[1]+c[2])/3;
  return {col0:at(0,400),col389:at(389,400),col0b:at(0,700),lumMax:Math.max(lum(at(0,300)),lum(at(1,500)),lum(at(0,650)))};
});
// 3) Đua: dò NaN
await pg.evaluate(()=>{pickGame('race')});await sleep(400);
await pg.evaluate(()=>{['Minh','Trung','Lan','Hùng','Nam','Vy'].forEach(n=>raceJoin(n))});
await pg.evaluate(()=>{RACE.phase='run';RACE.racers.forEach((r,i)=>{r.dist=[95,120,108,86,74,62][i];r.v=40});CAM.z=49;CAM_BEND=bend(62)});
await sleep(1200);
const nanRace=await pg.evaluate(()=>{
  const bad=[];const os=['fillRect','strokeRect','createLinearGradient','createRadialGradient','arc','drawImage','moveTo','lineTo','fillText'];
  const saved={};
  os.forEach(fn=>{saved[fn]=ctx[fn].bind(ctx);
    ctx[fn]=function(...a){
      if(a.some(v=>typeof v==='number'&&!isFinite(v)))bad.push(fn+': '+a.slice(0,6).join(','));
      return saved[fn](...a);};});
  for(let i=0;i<12;i++)drawRace(1/60);
  return bad.slice(0,6);
});
const state=await pg.evaluate(()=>({camz:+CAM.z.toFixed(1),dists:[...RACE.racers.values()].map(r=>+r.dist.toFixed(1)),allFinite:[...RACE.racers.values()].every(r=>isFinite(r.dist)&&isFinite(r.v))}));
console.log(JSON.stringify({pageErrors:errs,nanBlocks,nanRace,state,edge},null,1));
await b.close();server.close();
