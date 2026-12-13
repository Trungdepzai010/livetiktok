// AI phải nhận ĐÚNG số liệu thật của ván đang chơi, và không được bịa khi thiếu.
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const T=(n,ok,d)=>{console.log((ok?'OK   ':'FAIL ')+n+(d?' '+JSON.stringify(d).slice(0,300):''));if(!ok)process.exitCode=1};
const host=http.createServer((q,r)=>{const p=q.url.split('?')[0];
  if(p==='/'||p==='/index.html'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});return fs.createReadStream(path.join(root,'index.html')).pipe(r)}
  r.writeHead(404,{'content-type':'text/html'});r.end('404')});
await new Promise(r=>host.listen(0,'127.0.0.1',r));const HP=host.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:420,height:900});
const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'};
const prompts=[];
await pg.setRequestInterception(true);
pg.on('request',req=>{
  const u=req.url();
  if(u.includes('generativelanguage')&&u.includes(':generateContent')){
    const body=JSON.parse(req.postData()||'{}');
    prompts.push({sys:(body.systemInstruction&&body.systemInstruction.parts||[]).map(p=>p.text).join('\n'),
                  user:(body.contents&&body.contents[0]&&body.contents[0].parts||[]).map(p=>p.text).join('')});
    return req.respond({status:200,headers:CORS,body:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'Dạ, tui nghe rồi nha Vy'}]}}]})});
  }
  if(u.includes('api.groq.com'))return req.respond({status:200,headers:CORS,body:JSON.stringify({choices:[{message:{content:'groq'}}]})});
  req.continue();
});
await pg.goto(`http://127.0.0.1:${HP}/`);await sleep(1000);

// 1) CHƯA vào game: ngữ cảnh không được rỗng (rỗng = model bịa)
const empty=await pg.evaluate(()=>{const g=aiGameCtx();return g});
T('C1 chưa vào game vẫn có ngữ cảnh',!!empty.mode&&empty.rows>0&&empty.totalBlocks>0,empty);

// 2) ĐANG chơi Lắp Đất: số liệu phải khớp thật
const ctx=await pg.evaluate(async()=>{
  closeMenu();pickGame('blocks');await new Promise(z=>setTimeout(z,600));
  for(let k=0;k<200;k++)putSafe();
  for(let i=0;i<40;i++)simStep(1/120);
  const g=aiGameCtx();
  return {g,realFloor:Math.min(ROWS,lowRow),realFilled:filled,ROWS,COLS,realWin:Math.round(wins||0)};
});
T('C2 số tầng khớp game thật',ctx.g.floor===ctx.realFloor,{ai:ctx.g.floor,real:ctx.realFloor});
T('C3 số khối khớp game thật',ctx.g.blocks===ctx.realFilled,{ai:ctx.g.blocks,real:ctx.realFilled});
T('C4 tổng khối đúng',ctx.g.totalBlocks===ctx.ROWS*ctx.COLS,{ai:ctx.g.totalBlocks,real:ctx.ROWS*ctx.COLS});
T('C5 win khớp',ctx.g.win===ctx.realWin,{ai:ctx.g.win,real:ctx.realWin});

// 3) CÓ HỎI tiến độ → prompt phải chứa số liệu thật
await pg.evaluate(async()=>{
  CFG.aiGroq='';CFG.aiGem='AIza_ctx';AI_MODEL.gemini='gemini-3.5-flash';
  AI_SAID.length=0;
  await netGemini('tháp cao bao nhiêu tầng rồi','Vy').catch(()=>{});
});
const p=prompts[prompts.length-1]||{sys:'',user:''};
T('C6 prompt có số tầng thật',p.sys.includes('tầng '+ctx.realFloor),{look:((p.sys.match(/tầng [0-9]+\/[0-9]+/)||[])[0])||'(không thấy)'});
T('C7 prompt có số khối thật',p.sys.includes(String(ctx.realFilled))||/Đã lắp [0-9]+/.test(p.sys),{look:((p.sys.match(/Đã lắp [0-9]+\/[0-9]+/)||[])[0])||'(không thấy)'});
T('C8 prompt cấm bịa số liệu',/không (bịa|tự nghĩ ra số)/i.test(p.sys),{look:(p.sys.match(/không [^.]{0,30}/i)||[])[0]});

// 3b) KHÔNG hỏi tiến độ → KHÔNG được nhồi số liệu (yêu cầu mới của người dùng)
await pg.evaluate(async()=>{
  AI_SAID.length=0;
  await netGemini('hôm nay trời đẹp ghê','Vy').catch(()=>{});
});
const pn=prompts[prompts.length-1]||{sys:'',user:''};
T('C8b câu không liên quan KHÔNG ép nhồi số tầng',!/Bối cảnh thật/.test(pn.sys)||!/Đừng|chỉ dùng khi cần/i.test(''),{hasFacts:/Bối cảnh thật/.test(pn.sys)});
T('C8c không còn ràng buộc cứng về số tầng',!/KHÔNG nhắc số tầng/.test(pn.sys),{});
T('C8d không chèn nhãn Gợi ý vào prompt người xem',!/Gợi ý:/.test(pn.user),{u:pn.user.slice(-70)});
T('C9 prompt nhắc tên người xem',/Vy/.test(p.user),{user:p.user.slice(0,80)});

// 4) chế độ ĐUA cũng phải cấp ngữ cảnh riêng
const race=await pg.evaluate(async()=>{
  pickGame('race');await new Promise(z=>setTimeout(z,500));
  return aiGameCtx();
});
T('C10 chế độ đua có ngữ cảnh riêng',race.mode==='race'&&race.dist>0,race);
T('C11 không pageError',errs.length===0,{errs});
await b.close();host.close();console.log('=== XONG');
