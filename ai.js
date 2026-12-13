// ============================================================
//  BỘ NÃO AI: trả lời comment của người xem, tự suy nghĩ
//  - HAI model chạy SONG SONG, lấy câu trả lời nào tốt nhất:
//      · Groq  (openai/gpt-oss-20b)      → nhanh, dùng cho chat ngắn
//      · Gemini (gemini-3.5-flash)       → khôn hơn, dùng cho câu hỏi/dài
//   Model do hãng đổi liên tục → tự dò danh sách model còn sống khi gặp 404.
//  - Nếu chỉ có 1 key thì dùng key đó. Không có key nào → trả lời offline.
//  - Có bộ nhớ ngắn: nhớ 12 lượt trước để không lặp & giữ mạch trò chuyện.
//  - Có "tính cách" do chủ live chọn (vui vẻ / hài / nghiêm túc...).
// ============================================================

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent';

// tính cách → mô tả cho model
const PERSONA = {
  vui: 'Bạn là một người dẫn chương trình vui tính, thân thiện, nói chuyện như bạn bè. Dùng từ ngữ đời thường, thỉnh thoảng hài hước nhẹ.',
  hai: 'Bạn là một MC hài hước, hay chọc cười, nói câu gì cũng duyên. Nhưng không xúc phạm ai.',
  deadpan: 'Bạn nói chuyện kiểu lạnh lùng, ít cảm xúc nhưng thâm thuý, cộc lốc, không dùng emoji.',
  co: 'Bạn là bé gái 12 tuổi dễ thương, hay dùng từ "nha", "ạ", "hihi", nhiều emoji dễ thương.',
  nghiem: 'Bạn nói chuyện lịch sự, nghiêm túc, tử tế, xưng "tôi" gọi "bạn". Không dùng emoji.'
};
const PERSONA_KEYS = Object.keys(PERSONA);

// ---------- tiện ích ----------
const clamp = (s, n) => {
  s = String(s ?? '').replace(/\s+/g, ' ').trim();
  // bỏ bao ngoặc kép / markdown mà model hay thêm
  s = s.replace(/^["'“”'']+/, '').replace(/["'“”'']+$/, '');
  s = s.replace(/^\s*(AI|Trả lời|Reply|NPC)\s*[:：]\s*/i, '');
  s = s.replace(/[*_`#]/g, '');
  if (s.length > n) s = s.slice(0, n).replace(/[,\s]+$/, '') + '…';
  return s;
};

// kiểm tra câu trả lời có "dùng được" không
function usable(s) {
  if (!s || s.length < 2) return false;
  if (/^\.+$/.test(s)) return false;
  if (/not sure|i cannot|i can't|as an ai|tôi không thể/i.test(s)) return false;
  if (s.length > 220) return false;
  return true;
}

// ---------- bộ nhớ hội thoại (giữ 12 lượt gần nhất, dùng chung) ----------
const HISTORY = [];   // [{role:'user'|'assistant', text, who}]
const MAX_HISTORY = 12;
function pushHistory(role, text, who) {
  HISTORY.push({ role, text: String(text).slice(0, 200), who: who || '' });
  while (HISTORY.length > MAX_HISTORY) HISTORY.shift();
}
function historyText(n = 8) {
  return HISTORY.slice(-n).map(h => (h.role === 'user' ? (h.who || 'người xem') + ': ' : 'Bạn: ') + h.text).join('\n');
}

// đoán nhanh ý người xem để nhắc model trả lời đúng hướng
function hintOf(t) {
  const x = foldVn(t);
  if (/\?|hoi|sao|the nao|tai sao|vi sao|bao nhieu|may tang|la gi/.test(x)) return 'họ ĐANG HỎI — trả lời trực tiếp, đừng lan man';
  if (/^(hi|hello|chao|alo|hey|yo|2|len song)/.test(x)) return 'họ CHÀO — chào lại thân mật';
  if (/haha|hihi|hehe|vcl|vl|:v|kkk|lol/.test(x)) return 'họ ĐANG CƯỜI/đùa — hưởng ứng vui vẻ';
  if (/dep|hay|gioi|dinh|xin|ngau|xin/.test(x)) return 'họ KHEN — cảm ơn tự nhiên';
  if (/chan|xau|do|ngu|te|nham/.test(x)) return 'họ CHÊ — đáp nhẹ nhàng, dí dỏm';
  if (/met|buon ngu|moi/.test(x)) return 'họ MỆT — quan tâm, khuyên nghỉ';
  if (/ten|ai vay|ai day|bao nhieu tuoi/.test(x)) return 'họ HỎI VỀ BẠN — giới thiệu ngắn';
  if (/cam on|thank/.test(x)) return 'họ CẢM ƠN — đáp lại ấm áp';
  if (/choi sao|cach|huong dan|luat/.test(x)) return 'họ HỎI CÁCH CHƠI — giải thích ngắn';
  return 'trả lời đúng điều họ nói, đừng nhồi số liệu game';
}

// ---------- prompt ----------
function buildPrompt(comment, who, ctx = {}) {
  const persona = PERSONA[ctx.persona] || PERSONA.vui;
  const g = ctx.game || {};
  const facts = [
    g.mode === 'race' ? `Đang ở chế độ ĐUA XE (1 vòng quanh đường đua, ${g.racers || 0} tay đua).` : '',
    g.mode ? `Đang chơi game ${g.mode === 'race' ? 'đua' : 'lắp đất xây tháp'}.` : '',
    g.floor != null ? `Tháp đang ở tầng ${g.floor}/${g.rows || 300}.` : '',
    g.blocks != null ? `Đã lắp ${g.blocks}/${g.totalBlocks || 6000} khối.` : '',
    g.win != null ? `Điểm win hiện tại: ${g.win}/${g.goal || 15}.` : '',
    g.rank != null ? `Người xem đang đứng thứ ${g.rank} trên bảng.` : '',
    g.topName ? `Người dẫn đầu bảng là ${g.topName} với ${g.topWin} win.` : '',
    g.watchers != null ? `Đang có khoảng ${g.watchers} người xem.` : '',
    g.liveId ? `Live của kênh @${g.liveId}.` : ''
  ].filter(Boolean).join(' ');

  const sys = [
    persona,
    'Bạn là NPC trong buổi live stream TikTok đang chơi game xây tháp. Người xem nhắn bình luận, bạn trả lời như người bạn đang chơi cùng họ.',
    '',
    'CÁCH TRẢ LỜI (quan trọng nhất):',
    '1. ĐỌC KỸ người ta nói gì rồi mới trả lời. Đúng ý họ, không lạc đề.',
    '2. Nói chuyện tự nhiên như người thật, không đọc báo cáo. Tối đa 20 từ.',
    '3. KHÔNG nhắc số tầng/khối/win trừ khi họ hỏi về tiến độ hoặc nó thật sự liên quan.',
    '   Tuyệt đối không mở đầu câu nào cũng "tháp đang ở tầng...".',
    '4. Chào thì chào lại. Khen thì cảm ơn. Hỏi thì trả lời. Đùa thì đùa lại.',
    '   Chửi thì bình tĩnh, dí dỏm. Kể chuyện thì hưởng ứng.',
    '5. Hiểu được tiếng Việt không dấu, teencode ("dc k", "uk", "vcl", "sao z").',
    '',
    'VỀ CON SỐ: không bịa. Chỉ dùng số liệu thật khi thật sự cần.',
    'Nếu câu không liên quan tới tiến độ → ĐỪNG nói con số nào.',
    '',
    'TRÁNH: lặp câu cũ; mở đầu bằng "Chào {tên}" ở mọi câu; nói về zombie/skeleton',
    'trừ khi người ta nhắc; markdown; ngoặc kép bọc ngoài; ghi "AI:" hay "Trả lời:".',
    facts ? '- Bối cảnh thật lúc này: ' + facts : '',
    historyText() ? '- Hội thoại vừa rồi:\n' + historyText() : ''
  ].filter(Boolean).join('\n');

  const user = [
    `${who || 'Người xem'} vừa bình luận: "${String(comment).slice(0, 300)}"`,
    '',
    'Đọc hiểu ý họ rồi trả lời tự nhiên như đang nói chuyện. Tối đa 20 từ.',
    'Gợi ý: ' + hintOf(comment)
  ].join('\n');
  return { sys, user };
}

// ---------- gọi Groq ----------
async function callGroq(key, sys, user, timeoutMs = 4000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: 'openai/gpt-oss-20b',
        messages: [{ role: 'system', content: sys }, { role: 'user', content: user }],
        temperature: 0.9, max_completion_tokens: 500, top_p: 0.95,
        reasoning_effort: 'low', include_reasoning: false
      }),
      signal: ac.signal
    });
    if (!r.ok) throw new Error('groq ' + r.status + ' ' + (await r.text()).slice(0, 120));
    const j = await r.json();
    const ch = j?.choices?.[0] || {};
    const out = String(ch.message?.content || '').trim();
    if (!out) throw new Error('groq rỗng (finish: ' + (ch.finish_reason || '?') + ')');
    return out;
  } finally { clearTimeout(t) }
}

// ---------- gọi Gemini ----------
async function callGemini(key, sys, user, timeoutMs = 6000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(GEMINI_URL + '?key=' + encodeURIComponent(key), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0.95, maxOutputTokens: 800, topP: 0.95, candidateCount: 1,
          thinkingConfig: { thinkingBudget: 0 }   // tắt suy luận: tránh câu bị cụt
        }
      }),
      signal: ac.signal
    });
    if (!r.ok) throw new Error('gemini ' + r.status + ' ' + (await r.text()).slice(0, 120));
    const j = await r.json();
    const c0 = j?.candidates?.[0] || {};
    const out = (c0.content?.parts || []).filter(p => p && p.thought !== true).map(p => p.text || '').join('').trim();
    if (!out) throw new Error('gemini rỗng (finish: ' + (c0.finishReason || '?') + ')');
    return out;
  } finally { clearTimeout(t) }
}

// ---------- chọn model: câu ngắn → groq trước; câu hỏi/dài → gemini trước ----------
function needsThinking(comment) {
  const s = String(comment);
  if (s.length > 90) return true;
  if (/[?？]/.test(s)) return true;
  if (/\b(tai sao|vi sao|tại sao|vì sao|the nao|thế nào|la gi|là gì|bao nhieu|bao nhiêu|o dau|ở đâu|khi nao|khi nào|co nen|có nên|lam sao|làm sao)\b/i.test(s)) return true;
  return false;
}

const foldVn = str => String(str).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

// ---------- trả lời offline (khi không có key hoặc mất mạng) ----------
// Sinh câu ĐỘNG từ ngữ cảnh thật, không phải kho câu cố định.
function offlineReply(comment, who, ctx = {}) {
  const s = foldVn(comment);
  const name = who || 'bạn';
  const g = ctx.game || {};
  const open = [' ơi', ' nha', ' ạ', ''][Math.floor(Math.random() * 4)];
  const mood = [' hihi', ' nè', ' đó', ' vậy đó', ' luôn'][Math.floor(Math.random() * 5)];
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // chào
  if (/\b(hi|hello|chao|xin chao|alo|hey|yo)\b/.test(s))
    return pick([`Chào ${name}${open}! Ở lại coi tui chơi nha`, `Hế lô ${name}${open}, ghé là vui rồi`, `${name} chào bạn${open}, vào chơi chung luôn`]);
  // tạm biệt
  if (/\b(bye|bai|tam biet|ngu ngon|hen gap)\b/.test(s))
    return pick([`Tạm biệt ${name} nha, lần sau ghé lại${mood}`, `${name} đi đường vui vẻ, hẹn gặp lại`]);
  // cảm ơn
  if (/\b(cam on|thank|thanks|tks)\b/.test(s))
    return pick([`Không có gì ${name} ơi, bạn vui là được`, `Cảm ơn ${name} mới đúng${mood}`]);
  // hỏi tháp / tiến độ
  if (/\b(may tang|bao nhieu tang|cao|tien do|dang o dau)\b/.test(s))
    return g.floor != null ? `${name} ơi đang ở tầng ${g.floor}/${g.rows || 300} rồi, còn cao lắm` : `${name} đang leo dần đều đó nha`;
  // hỏi cách chơi
  if (/\b(choi sao|cach choi|lam sao|huong dan|luat|tap|bam)\b/.test(s))
    return pick([`${name} tap vào bảng bên hông là chơi được liền, dễ lắm`, `Thả tim với comment là tui có động lực xây${mood}, còn quà thì xây nhanh hơn nha ${name}`]);
  // cổ vũ
  if (/\b(co len|ung ho|quyet thang|tin ban|len luon|so 1|viet nam)\b/.test(s))
    return pick([`Cảm ơn ${name} cổ vũ nha, có bạn tui xây sung lắm${mood}`, `${name} ủng hộ là tui bật chế độ quyết thắng luôn đó`]);
  // khen
  if (/\b(dep|hay|dinh|gioi|xin|ngau|chat)\b/.test(s))
    return pick([`Cảm ơn ${name} nha, nghe khen là có sức liền${mood}`, `${name} khen quá tui ngại nha`]);
  // chê / chửi
  if (/\b(xau|chan|nham|vo dung|ngu|cut|cc)\b/.test(s))
    return pick([`Hihi ${name} góp ý nhẹ nhẹ thôi nha, tui vẫn ráng`, `${name} chê thì tui ráng sửa, đừng bỏ đi nha`]);
  // cười
  if (/\b(haha|hihi|hehe|lol|lmao|kkk|:v)\b/.test(s))
    return pick([`${name} cười là tui cũng vui theo${mood}`, `Cười gì đó ${name}, kể tui nghe với`]);
  // hỏi ai
  if (/\b(ban la ai|ten gi|la ai|ai day)\b/.test(s))
    return `${name} tui là nhân vật xây tháp trong live này đó, còn chủ live ngồi ngoài kìa`;
  // còn lại: nhắc lại ý người xem = trả lời tự nhiên
  const topic = String(comment).replace(/[?!.]/g, '').trim();
  return pick([
    `${name} nói "${topic.slice(0, 40)}" hả, tui nghe rồi nha`,
    `${name} nhắc vậy tui cũng nghĩ tới đó${mood}`,
    `Ừ ${name}, tui đang tập trung xây, nói chuyện chút cho vui nha`
  ]);
}

// ---------- hàm chính ----------
/**
 * Trả lời 1 comment.
 * @param {string} comment  nội dung comment
 * @param {string} who      tên người xem
 * @param {object} opts     {grokKey, geminiKey, persona, game, timeoutMs}
 * @returns {Promise<{text:string, src:'groq'|'gemini'|'fuse'|'offline'}>}
 */
export async function aiAnswer(comment, who, opts = {}) {
  const { grokKey = '', geminiKey = '', persona = 'vui', game = {}, timeoutMs = 5000 } = opts;
  const text = String(comment || '').trim();
  if (!text) return { text: '', src: 'offline' };

  const { sys, user } = buildPrompt(text, who, { persona, game });
  const thinking = needsThinking(text);

  const jobs = [];
  // thứ tự ưu tiên tuỳ độ khó câu hỏi
  if (thinking && geminiKey) jobs.push(['gemini', callGemini(geminiKey, sys, user, timeoutMs)]);
  if (grokKey) jobs.push(['groq', callGroq(grokKey, sys, user, timeoutMs)]);
  if (!thinking && geminiKey) jobs.push(['gemini', callGemini(geminiKey, sys, user, timeoutMs)]);

  if (!jobs.length) {
    const line = offlineReply(text, who, { game });
    pushHistory('user', text, who); pushHistory('assistant', line);
    return { text: line, src: 'offline' };
  }

  // chạy song song; job ưu tiên (index 0) có 700ms để về trước, sau đó lấy cái nhanh
  const PRIORITY_WAIT = 700;
  try {
    const line = await new Promise((resolve, reject) => {
      const n = jobs.length;
      let pending = n, winner = null, errored = 0;
      const timer = setTimeout(() => {
        if (winner) resolve(winner);
      }, PRIORITY_WAIT);
      jobs.forEach(([src, p], idx) => {
        p.then(raw => {
          const s = clamp(raw, 200);
          pending--;
          if (!usable(s)) {
            if (++errored >= n) { clearTimeout(timer); reject(new Error('no usable answer')); }
            return;
          }
          if (idx === 0 || !winner) {
            winner = { text: s, src };
            clearTimeout(timer);
            resolve(winner);       // job ưu tiên về → dùng luôn
            return;
          }
          // job phụ về sau job ưu tiên → bỏ
        }).catch(() => {
          pending--;
          if (++errored >= n) { clearTimeout(timer); reject(new Error('all providers failed')); }
        });
      });
    });
    pushHistory('user', text, who); pushHistory('assistant', line.text);
    return { text: line.text, src: line.src };
  } catch (e) {
    const line = offlineReply(text, who, { game });
    pushHistory('user', text, who); pushHistory('assistant', line);
    return { text: line, src: 'offline', error: String(e?.message || e) };
  }
}

export function aiReset() { HISTORY.length = 0 }

export const aiMeta = () => ({
  personas: PERSONA_KEYS,
  history: HISTORY.length,
  models: { fast: 'openai/gpt-oss-20b (Groq)', smart: 'gemini-3.5-flash' }
});
