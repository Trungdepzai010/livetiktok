// Test logic hybrid: stub global.fetch để mô phỏng Groq/Gemini
const realFetch = globalThis.fetch;

globalThis.fetch = async () => { throw new Error('x') };
const { aiAnswer, aiReset, aiMeta } = await import('../ai.js');
const T = (n, ok, d) => { console.log((ok ? 'OK   ' : 'FAIL ') + n + (d ? ' ' + JSON.stringify(d) : '')); if (!ok) process.exitCode = 1 };

const mkGroq = (txt, ms = 120) => async () => { await new Promise(r => setTimeout(r, ms)); return { ok: true, json: async () => ({ choices: [{ message: { content: txt } }] }) } };
const mkGem = (txt, ms = 500) => async () => { await new Promise(r => setTimeout(r, ms)); return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: txt }] } }] }) } };

// 1) câu ngắn, có cả 2 key → Groq về trước
aiReset(); globalThis.fetch = mkGroq('Groq nói: tầng 57 nha bạn');
let r = await aiAnswer('chào bạn', 'Vy', { grokKey: 'g', geminiKey: 'm', game: { floor: 57 } });
T('T1 câu ngắn → Groq', r.src === 'groq' && /Groq/.test(r.text), { src: r.src, text: r.text });

// 2) câu hỏi phức tạp → ưu tiên Gemini (900ms, vẫn thắng vì job ưu tiên)
aiReset(); globalThis.fetch = mkGem('Gemini nói: tầng 57/300 nhé');
r = await aiAnswer('tại sao tháp lại xây chậm thế bạn có biết không?', 'Vy', { grokKey: 'g', geminiKey: 'm' });
T('T2 câu hỏi → Gemini', r.src === 'gemini' && /Gemini/.test(r.text), { src: r.src });

// 3) chỉ Groq
aiReset(); globalThis.fetch = mkGroq('Groq only');
r = await aiAnswer('chào', 'Vy', { grokKey: 'g' });
T('T3 chỉ Groq', r.src === 'groq', { src: r.src });

// 4) không key → offline nhưng có số liệu thật
aiReset(); r = await aiAnswer('tháp cao bao nhiêu tầng rồi', 'Vy', { game: { floor: 42, rows: 300 } });
T('T4 no key → offline', r.src === 'offline' && /42/.test(r.text), { src: r.src, text: r.text });

// 5) mạng lỗi hoàn toàn → offline, không crash
globalThis.fetch = async () => { throw new Error('mạng chết') };
aiReset(); r = await aiAnswer('xin chào', 'Vy', { grokKey: 'g', geminiKey: 'm' });
T('T5 mạng lỗi → offline', r.src === 'offline' && r.text.length > 3, { src: r.src, text: r.text });

// 6) bộ nhớ
T('T6 nhớ hội thoại', aiMeta().history > 0, { h: aiMeta().history });

// 7) HTTP 429
globalThis.fetch = async () => ({ ok: false, status: 429, text: async () => 'rate limited' });
aiReset(); r = await aiAnswer('chào', 'Vy', { grokKey: 'g' });
T('T7 429 → offline', r.src === 'offline', { src: r.src });

// 8) làm sạch markdown
globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '"**Chào bạn** nha!"' } }] }) });
aiReset(); r = await aiAnswer('chào', 'Vy', { grokKey: 'g' });
T('T8 sạch markdown', !/[*"]/.test(r.text) && r.text.length > 2, { text: r.text });

// 9) lọc câu vô dụng
globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'I cannot answer that.' } }] }) });
aiReset(); r = await aiAnswer('chào', 'Vy', { grokKey: 'g' });
T('T9 lọc câu vô dụng', r.src === 'offline', { src: r.src, text: r.text });

// 10) ưu tiên: Groq cực nhanh vs Gemini ưu tiên chậm 900ms → sau 700ms lấy Groq
aiReset();
globalThis.fetch = async (url) => {
  if (String(url).includes('googleapis')) { await new Promise(r => setTimeout(r, 900)); return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Gemini chậm' }] } }] }) } }
  await new Promise(r => setTimeout(r, 100)); return { ok: true, json: async () => ({ choices: [{ message: { content: 'Groq nhanh' } }] }) };
};
const t0 = Date.now();
r = await aiAnswer('tại sao tháp cao vậy bạn nhỉ, giải thích giúp mình với nha?', 'Vy', { grokKey: 'g', geminiKey: 'm' });
const ms = Date.now() - t0;
T('T10 ưu tiên chậm → lấy nhanh', r.src === 'groq' && ms < 800, { src: r.src, ms });
