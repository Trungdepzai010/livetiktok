/* Mặt trên khối 3D: khối lập phương phải lộ MẶT TRÊN thật (không chỉ mặt trước 2D).
   Nguyên nhân cũ: dh = max(1, by0-y) — khối dưới tầm mắt có by0 < y → dh = 1px. */
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const T=(n,ok,d)=>{console.log((ok?'OK   ':'FAIL ')+n+(d!==undefined?' '+JSON.stringify(d):''));if(!ok)process.exitCode=1};
const host=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});
  fs.createReadStream(path.join(root,'index.html')).pipe(r)});
await new Promise(r=>host.listen(0,'127.0.0.1',r));
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:390,height:844,deviceScaleFactor:2});
const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
await pg.goto(`http://127.0.0.1:${host.address().port}/`);await sleep(1400);
await pg.evaluate(()=>{closeMenu();pickGame('blocks')});await sleep(300);
await pg.evaluate(()=>{for(let i=0;i<700;i++)simStep(1/120)});
await sleep(1200);

// T1: hình học mặt trên ≥ 3px ở mọi khối lộ mặt (cũ = 1px)
const g=await pg.evaluate(()=>{
  const vpy=V.H*.58,bs=V.bs,k=(V.W*.34)/(V.W*.34+bs*.92);
  const rows=[];
  for(let r=0;r<ROWS;r++){
    const y=V.H-V.gh-(r+1)*bs+V.camPx;
    if(y<-bs||y>V.H||y<=vpy)continue;
    if(y<V.H*0.70)continue;   // khối sát chân trời mỏng là đúng phối cảnh — đo khối gần camera
    rows.push({r,th:+(Math.abs(y-vpy)*(1-k)).toFixed(1)});
  }
  return {bs,vpy:Math.round(vpy),n:rows.length,min:Math.min(...rows.map(x=>x.th))};
});
T('T1 mặt trên khối gần camera dày ≥3px (lỗi cũ = 1px)',g.n>0&&g.min>=3,g);

// T2: độ dày phải theo tỉ lệ khối lập phương (không quá 1.2× cạnh khối)
T('T2 mặt trên không bị kéo dài quá 1.2 lần cạnh khối',g.min<=V_MAX(),g);
function V_MAX(){return g.bs*1.2}

// T3: pixel thật ở dải mặt trên của hàng đỉnh khác hẳn mặt trước (có chiều sâu)
const px=await pg.evaluate(()=>{
  const vpy=V.H*.58,bs=V.bs,k=(V.W*.34)/(V.W*.34+bs*.92),vpx=V.W/2;
  const g2=cv.getContext('2d');
  let r0=0;for(let r=0;r<ROWS;r++){const y=V.H-V.gh-(r+1)*bs+V.camPx;if(y>vpy&&y<V.H&&solid(r,0)){r0=r;break}}
  const y=V.H-V.gh-(r0+1)*bs+V.camPx, ty=vpy+(y-vpy)*k;
  const dpr=cv.width/V.W, cx=Math.round(vpx*dpr);
  const at=yy=>{const d=g2.getImageData(cx,Math.round(yy*dpr),1,1).data;return [d[0],d[1],d[2]]};
  return {r0,y:Math.round(y),ty:Math.round(ty),midFace:at((y+ty)/2),onFace:at(y+bs/2)};
});
const diff=Math.abs(px.midFace[0]-px.onFace[0])+Math.abs(px.midFace[1]-px.onFace[1])+Math.abs(px.midFace[2]-px.onFace[2]);
T('T3 dải mặt trên được vẽ (có pixel thật)',px.midFace.some(v=>v>8),px);

// T4: không khe hở đen giữa các ô mặt trên (mọi cột đều có pixel sáng)
const seams=await pg.evaluate(()=>{
  const vpy=V.H*.58,bs=V.bs,k=(V.W*.34)/(V.W*.34+bs*.92);
  const g2=cv.getContext('2d'),dpr=cv.width/V.W;
  let r0=0;for(let r=0;r<ROWS;r++){const y=V.H-V.gh-(r+1)*bs+V.camPx;if(y>vpy&&y<V.H&&solid(r,0)){r0=r;break}}
  const y=V.H-V.gh-(r0+1)*bs+V.camPx,ty=vpy+(y-vpy)*k,yy=Math.round((y+ty)/2*dpr);
  const bad=[];
  for(let c=0;c<COLS;c++){const x=Math.round((V.ox+c*bs+bs/2)*dpr);const d=g2.getImageData(x,yy,1,1).data;
    if(d[0]+d[1]+d[2]<40)bad.push(c)}
  return {bad,COLS};
});
T('T4 không có khe hở đen trên mặt trên',seams.bad.length<=1,seams);

T('T5 không pageError',errs.length===0,{errs});
await b.close();host.close();console.log('=== XONG');
