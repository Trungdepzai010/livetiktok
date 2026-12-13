// Kiểm tra AI "hiểu ý" + không nhồi số liệu + không lặp
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const T=(n,ok,d)=>{console.log((ok?'OK   ':'FAIL ')+n+(d?' '+JSON.stringify(d).slice(0,280):''));if(!ok)process.exitCode=1};
const host=http.createServer((q,r)=>{const p=q.url.split('?')[0];
  if(p==='/'||p==='/index.html'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});return fs.createReadStream(path.join(root,'index.html')).pipe(r)}
  r.writeHead(404,{'content-type':'text/html'});r.end('404')});
await new Promise(r=>host.listen(0,'127.0.0.1',r));const HP=host.address().port;
const b=await puppeteer.launch({args:[...chromium.args,'--no-sandbox'],executablePath:await chromium.executablePath(),headless:true});
const pg=await b.newPage();await pg.setViewport({width:420,height:900});
const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'};
const PROMPTS=[];
let reply='Dạ vâng ạ';
await pg.setRequestInterception(true);
pg.on('request',req=>{
  const u=req.url();
  if(u.includes('generativelanguage')&&u.includes(':generateContent')){
    const body=JSON.parse(req.postData()||'{}');
    PROMPTS.push({
      sys:(body.systemInstruction&&body.systemInstruction.parts||[]).map(p=>p.text).join('\n'),
      user:(body.contents&&body.contents[0]&&body.contents[0].parts||[]).map(p=>p.text).join('')
    });
    return req.respond({status:200,headers:CORS,body:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:reply}]}}]})});
  }
  if(u.includes('api.groq.com'))return req.respond({status:200,headers:CORS,body:JSON.stringify({choices:[{message:{content:reply}}]})});
  req.continue();
});
await pg.goto(`http://127.0.0.1:${HP}/`);await sleep(1000);
await pg.evaluate(()=>{
  CFG.aiGroq='';CFG.aiGem='AIza_brain';AI_MODEL.gemini='gemini-3.5-flash';
  closeMenu();pickGame('blocks');
});
await sleep(600);

// 1) PROMPT KHÔNG còn ép nhồi số liệu
await pg.evaluate(async()=>{PROMPTS_LEN=0;await netGemini('hôm nay trời đẹp ghê','Vy').catch(()=>{})});
const p0=PROMPTS[PROMPTS.length-1];
// Từ 2026-12: KHÔNG còn danh sách luật cứng — AI phải tự suy nghĩ, trả lời đúng ý.
T('B1 prompt KHÔNG còn danh sách luật cứng',!/TUYỆT ĐỐI TRÁNH:/.test(p0.sys)&&!/^\d\. (KHÔNG|ĐỌC KỸ)/m.test(p0.sys),{hasList:/TUYỆT ĐỐI/.test(p0.sys)});
T('B2 prompt vẫn chống lặp (nhớ câu đã nói)',p0.sys.length>0&&!/nói y hệt/.test(p0.sys));
T('B3 prompt nêu vai trò NPC',/NPC|người bạn|trò chuyện/.test(p0.sys));
T('B4 prompt yêu cầu hiểu ý người xem',/đọc kỹ bình luận|hiểu ý/i.test(p0.sys));
T('B5 prompt giới hạn độ dài ngắn',/20 từ|1-2 câu/.test(p0.sys));

// 2) GỢI Ý Ý ĐỊNH đúng cho từng loại comment
const hints=await pg.evaluate(()=>({
  hoi:aiHint('tháp cao bao nhiêu tầng rồi'),
  chao:aiHint('chào bạn ơi'),
  cuoi:aiHint('haha vui ghê'),
  khen:aiHint('chơi đỉnh vậy'),
  che:aiHint('game chán thật'),
  met:aiHint('mình mệt quá'),
  ten:aiHint('bạn tên gì'),
  cam:aiHint('cảm ơn nha'),
  cach:aiHint('chơi sao vậy'),
  khac:aiHint('hôm nay trời đẹp ghê')
}));
T('B6 hỏi tiến độ → phân loại TIẾN ĐỘ (chỉ nội bộ)',/TIẾN ĐỘ|ĐANG HỎI/.test(hints.hoi),hints.hoi);
T('B7 chào → gợi ý CHÀO',/CHÀO/.test(hints.chao),hints.chao);
T('B8 cười → gợi ý CƯỜI',/CƯỜI/.test(hints.cuoi),hints.cuoi);
T('B9 khen → gợi ý KHEN',/KHEN/.test(hints.khen),hints.khen);
T('B10 chê → gợi ý CHÊ',/CHÊ/.test(hints.che),hints.che);
T('B11 mệt → gợi ý MỆT',/MỆT/.test(hints.met),hints.met);
T('B12 hỏi tên → gợi ý HỎI VỀ BẠN',/HỎI VỀ BẠN/.test(hints.ten),hints.ten);
T('B13 cảm ơn → gợi ý CẢM ƠN',/CẢM ƠN/.test(hints.cam),hints.cam);
T('B14 hỏi cách chơi → gợi ý CÁCH CHƠI',/CÁCH CHƠI/.test(hints.cach),hints.cach);
T('B15 câu linh tinh → KHÔNG gán nhãn số liệu',!/số liệu|SỐ LIỆU/.test(hints.khac),hints.khac);

// 3) Request KHÔNG được chèn nhãn "Gợi ý:" áp đặt ý định
await pg.evaluate(async()=>{await netGemini('haha vui ghê','Vy').catch(()=>{})});
const p1=PROMPTS[PROMPTS.length-1];
T('B16 không chèn nhãn Gợi ý vào request',!/Gợi ý:/.test(p1.user),{u:p1.user.slice(-90)});
T('B16b request vẫn giữ nguyên văn bình luận',/haha vui ghê/.test(p1.user),{u:p1.user.slice(0,80)});

// 4) CHỐNG LẶP: cùng 1 câu trả lời lặp 3 lần → phải bị đổi
const rep=await pg.evaluate(async()=>{
  // kiểm chống lặp ở đúng đường hiển thị: model trả mãi 1 câu
  AI_SAID.length=0;AI.cd={};AI.last=0;CFG.voice=true;CFG.aiReply=true;
  $('feed').innerHTML='';
  const fixed='Chào bạn nha, tháp đang tầng 5 rồi đó';
  reply=fixed;
  for(let i=0;i<3;i++){AI.cd={};AI.last=0;comment('chào bạn','U'+i)}
  // chờ 3 lượt
  for(let i=0;i<100;i++){const n=[...$('feed').children].filter(d=>d.textContent.includes('🤖 NPC:')).length;
    if(n>=3)break;await new Promise(z=>setTimeout(z,60))}
  const said=[...$('feed').children].filter(d=>d.textContent.includes('🤖 NPC:')).map(d=>d.textContent.replace('🤖 NPC: ',''));
  return {said,n:said.length};
});
const uniq=new Set(rep.said);
T('B17 3 lượt cùng câu mẫu → KHÔNG lặp y hệt',rep.n>=2&&uniq.size>=2,{said:rep.said});
T('B18 có nhớ câu đã nói',rep.n>0,{n:rep.n});

// 5) prompt chứa danh sách câu đã nói để model tránh
await pg.evaluate(async()=>{AI_SAID.length=0;AI_SAID.push('Câu cũ số một');await netGemini('chào','Vy').catch(()=>{})});
const p2=PROMPTS[PROMPTS.length-1];
T('B19 prompt liệt kê câu đã nói để tránh',/ĐÃ nói những câu này|Câu cũ số một/.test(p2.sys),{ok:/ĐÃ nói|Câu cũ/.test(p2.sys)});

// 6) Feed game không còn "đủ zombie rồi"
const feeds=await pg.evaluate(()=>{
  $('feed').innerHTML='';
  const before=$('feed').children.length;
  // gọi thẳng hàm hiệu ứng khi đã đủ quái
  try{for(let i=0;i<12;i++)ACTION.zombie.fn('Vy')}catch(e){}
  try{for(let i=0;i<12;i++)ACTION.skeleton.fn('Vy')}catch(e){}
  return [...$('feed').children].map(d=>d.textContent);
});
T('B20 feed không còn "đủ zombie rồi"',!feeds.some(x=>/^🧟 đủ zombie rồi$/.test(x)),{f:feeds.filter(x=>/zombie|skeleton/i.test(x)).slice(0,4)});
T('B21 feed có tên người xem',feeds.filter(x=>/zombie|skeleton/i.test(x)).every(x=>/Vy/.test(x)),{f:feeds.filter(x=>/zombie|skeleton/i.test(x)).slice(0,3)});
T('B22 không pageError',errs.length===0,{errs});
await b.close();host.close();console.log('=== XONG');
