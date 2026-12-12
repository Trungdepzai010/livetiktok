// Server trung gian: nguồn dữ liệu TikTok LIVE -> chuẩn hoá -> game
// Có 2 nguồn (biến SOURCE):
//   SOURCE=connector (MẶC ĐỊNH, MIỄN PHÍ, không cần key): thư viện tiktok-live-connector tự nối thẳng TikTok
//   SOURCE=tiktools : dùng dịch vụ tik.tools (cần UPSTREAM_KEY còn hạn)
// Biến môi trường (đặt trên Railway → Variables):
//   SOURCE        : connector (mặc định) | tiktools
//   EULER_API_KEY : (tuỳ chọn, chỉ cho SOURCE=connector) key Euler Stream để tăng giới hạn ký; để trống vẫn chạy
//   UPSTREAM_KEY  : API key của dịch vụ nguồn (chỉ dùng khi SOURCE=tiktools).
//   UPSTREAM_URL  : (tuỳ chọn) địa chỉ WebSocket nguồn, mặc định wss://api.tik.tools
//   TOKEN         : (tuỳ chọn) mã bảo vệ, game phải gửi đúng mới được dùng
//   PORT          : cổng (Railway tự đặt)
// Cần Node 22+ (dùng WebSocket có sẵn của Node để nối tới nguồn).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { aiAnswer, aiReset, aiMeta } from './ai.js';

/* ---------- chuẩn hoá sự kiện (thuần, không cần thư viện ngoài) ---------- */
export const num = (...v) => { for (const x of v) { const n = Number(x); if (Number.isFinite(n) && n > 0) return n } return 0 };
const isTrue = v => v === true || v === 1 || v === '1' || v === 'true';
export const imgOf = (d, g = {}) => {
  for (const x of [d?.giftPictureUrl, d?.gift_picture_url, d?.giftImage, d?.image, d?.giftIcon, g.giftPictureUrl, g.giftImage, g.image, g.icon]) {
    if (!x) continue;
    if (typeof x === 'string') { if (/^https?:/i.test(x)) return x.replace(/^http:/i, 'https:'); continue }
    const u = x.urlList || x.url_list || x.urls;
    if (Array.isArray(u) && u[0]) return String(u[0]).replace(/^http:/i, 'https:');
    if (typeof x.url === 'string') return x.url.replace(/^http:/i, 'https:');
  }
  return '';
};
const pickUrl = x => {
  if (!x) return '';
  if (typeof x === 'string') return /^https?:/i.test(x) ? x.replace(/^http:/i, 'https:') : '';
  const u = x.urlList || x.url_list || x.urls;
  if (Array.isArray(u) && u[0]) return String(u[0]).replace(/^http:/i, 'https:');
  return typeof x.url === 'string' ? x.url.replace(/^http:/i, 'https:') : '';
};
export const avOf = d => {
  const u = (d?.user && typeof d.user === 'object') ? d.user : {};
  for (const x of [u.profilePictureUrl, u.profilePicture, u.avatarThumb, u.avatarMedium, u.avatarLarger, u.avatar, u.avatarUrl, u.profile_picture_url, d?.profilePictureUrl, d?.userAvatar, d?.avatar]) { const r = pickUrl(x); if (r) return r }
  return '';
};
export const userOf = d => {
  const u = d?.user ?? {};
  return u.nickname || u.uniqueId || u.unique_id || d?.nickname || d?.uniqueId || 'khách';
};

// Quà combo (streak) gửi nhiều sự kiện với repeatCount tăng dần: chỉ chuyển phần tăng thêm, tránh đếm trùng.
export function makeGiftNorm() {
  const last = new Map();
  return d => {
    const g = d?.giftDetails || d?.extendedGiftInfo || d?.gift || {};
    const name = d?.giftName || d?.gift_name || g.giftName || g.name || (d?.giftId != null ? `gift_${d.giftId}` : 'unknown');
    const user = userOf(d);
    const key = `${user}|${d?.giftId ?? name}`;
    const rc = Math.max(1, num(d?.repeatCount, d?.repeat_count, 1));
    const end = isTrue(d?.repeatEnd ?? d?.repeat_end);
    const now = Date.now();
    const prev = last.get(key);
    let n = rc;
    if (prev && now - prev.t < 10000) {
      if (rc > prev.rc) n = rc - prev.rc;
      else if (rc === prev.rc && end) n = 0;
    }
    if (end) last.delete(key); else last.set(key, { rc, t: now });
    if (last.size > 500) for (const k of last.keys()) { last.delete(k); if (last.size < 250) break }
    if (n <= 0) return null;
    return { type: 'gift', user, name: String(name), id: d?.giftId, count: n, img: imgOf(d, g), diamonds: num(d?.diamondCount, d?.diamond_count, g.diamondCount, g.diamond_count) };
  };
}
export const normFollow = d => ({ type: 'follow', user: userOf(d) });
export const normShare = d => ({ type: 'share', user: userOf(d) });
export const normChat = d => ({ type: 'chat', user: userOf(d), text: String(d?.comment ?? d?.text ?? d?.content ?? '') });

// Mỗi phòng có 1 bộ chuẩn hoá riêng (nhớ tổng tim để tính phần tăng thêm nếu nguồn chỉ gửi tổng).
export function makeNormalizer() {
  const gift = makeGiftNorm();
  let lastTotal = 0;
  const inner = function normalize(m) {
    const ev = String(m?.event ?? m?.type ?? m?.eventType ?? '').toLowerCase();
    const d = m?.data ?? m?.payload ?? m;
    if (ev.includes('gift')) return gift(d);
    if (ev.includes('like')) {
      const total = num(d?.totalLikeCount, d?.total_like_count, d?.totalLikes, d?.total);
      let count = num(d?.likeCount, d?.like_count, d?.count, d?.likes);
      if (!count && total) count = lastTotal && total > lastTotal ? total - lastTotal : 1;
      if (total) lastTotal = total;
      return { type: 'like', user: userOf(d), count: Math.max(1, Math.min(count || 1, 1000)), total };
    }
    if (ev.includes('member') || ev.includes('join')) return { type: 'member', user: userOf(d) };
    if (ev.includes('social')) { // tik.tools: follow/share/repost gộp chung 1 sự kiện "social", phân loại bằng data.action
      const act = String(d?.action ?? d?.displayType ?? d?.display_type ?? d?.label ?? '').toLowerCase();
      if (act.includes('follow')) return normFollow(d);
      if (act.includes('share') || act.includes('repost')) return normShare(d);
      return undefined;
    }
    if (ev.includes('follow')) return normFollow(d);
    if (ev.includes('share')) return normShare(d);
    if (ev.includes('chat') || ev.includes('comment')) return normChat(d);
    return undefined; // sự kiện không dùng
  };
  return m => { const o = inner(m); if (o && typeof o === 'object') { const a = avOf(m?.data ?? m?.payload ?? m); if (a) o.avatar = a } return o };
}

/* ---------- 1 phòng = 1 kết nối tới nguồn, chia cho nhiều client ---------- */
export class Room {
  constructor(id, cfg, deps = {}) {
    this.id = id; this.cfg = cfg; this.WS = deps.WS || globalThis.WebSocket;
    this.clients = new Set(); this.up = null; this.connected = false;
    this.retryT = null; this.idleT = null; this.closed = false;
    this.norm = makeNormalizer(); this.seen = new Set();
  }
  emit(one) {
    let out;
    try { out = this.norm(one) } catch (e) { console.error('normalize', e); return }
    if (out && out.type === 'gift' && out.id != null && this.cfg.gifts) this.cfg.gifts.set(String(out.id), { id: out.id, name: out.name, diamond_count: out.diamonds, icon: out.img });
    if (out) { if (process.env.DEBUG) console.log(JSON.stringify(out)); this.send(out) }
    else if (out === undefined) {
      const ev = String(one?.event ?? one?.type ?? '?');
      if (!this.seen.has(ev)) { this.seen.add(ev); console.log(`[${this.id}] sự kiện bỏ qua: ${ev}`) }
    }
  }
  // Nguồn "connector": thư viện tiktok-live-connector nối thẳng TikTok (miễn phí)
  openConnector() {
    if (this.up || this.closed) return;
    let conn;
    try { conn = this.cfg.connector(this.id) } catch (e) { this.status('Lỗi tạo kết nối: ' + String(e?.message || e).slice(0, 150)); this.retry(15000); return }
    this.up = conn; const me = conn;
    const alive = () => this.up === me;
    for (const ev of ['gift', 'like', 'member', 'chat', 'follow', 'share'])
      conn.on(ev, d => { if (alive()) this.emit({ event: ev, data: d }) });
    const lost = (why, ms) => { if (!alive()) return; this.up = null; this.connected = false; this.status(why); try { me.disconnect?.() } catch {} this.retry(ms) };
    conn.on('disconnected', () => lost('Mất kết nối TikTok, đang nối lại…', 8000));
    conn.on('streamEnd', () => lost('Live đã kết thúc', 20000));
    conn.on('error', e => { if (alive()) console.error(`[${this.id}] lỗi`, String(e?.message || e).slice(0, 200)) });
    this.status(`Đang nối @${this.id}…`);
    Promise.resolve().then(() => conn.connect()).then(() => { if (alive()) { this.connected = true; this.blk = 0; this.status(`Đã nối @${this.id}`) } })
      .catch(e => {
        const m = String(e?.message || e);
        const off = /offline|not live|isn't live|LIVE_END|UserOffline/i.test(m + ' ' + (e?.name || ''));
        const blocked = /DEVICE_BLOCKED|blocked/i.test(m);
        if (blocked) { // TikTok từ chối thiết bị/IP: thử lại vài lần liên tiếp (mỗi lần xin thiết bị mới), hết lượt thì nghỉ lâu
          this.blk = (this.blk || 0) + 1;
          const quick = this.blk <= 6;
          lost(quick ? `TikTok chặn (DEVICE_BLOCKED), thử lại lần ${this.blk}/6…`
                     : 'TikTok đang chặn IP của server (DEVICE_BLOCKED). Nghỉ 2 phút rồi thử lại. Xem hướng dẫn: đổi nơi chạy server hoặc dùng PROXY_URL', quick ? 3000 : 120000);
          if (!quick) this.blk = 0;
          return;
        }
        lost(off ? `@${this.id} chưa bật live (hoặc không thấy phòng live)` : 'Không nối được TikTok: ' + m.slice(0, 160), off ? 15000 : 12000);
      });
  }
  send(obj) { const s = JSON.stringify(obj); for (const c of this.clients) if (c.readyState === 1) c.send(s) }
  status(msg) { console.log(`[${this.id}] ${msg}`); this.send({ type: 'status', msg }) }
  open() {
    if (this.cfg.mode === 'connector') return this.openConnector();
    if (this.up || this.closed) return;
    const url = this.cfg.upstream(this.id);
    let up;
    try { up = new this.WS(url) } catch (e) { this.status('Lỗi mở kết nối nguồn: ' + String(e?.message || e).slice(0, 150)); this.retry(); return }
    this.up = up;
    up.addEventListener('open', () => { this.connected = true; this.status(`Đã nối @${this.id}`) });
    up.addEventListener('message', ev => this.onMsg(ev.data));
    up.addEventListener('error', () => { this.status('Lỗi kết nối tới nguồn dữ liệu') });
    up.addEventListener('close', ev => {
      if (this.up !== up) return;
      this.up = null; this.connected = false;
      this.status(`Nguồn đóng kết nối (mã ${ev?.code ?? '?'}${ev?.reason ? ': ' + String(ev.reason).slice(0, 100) : ''})`);
      this.retry();
    });
  }
  retry(ms = 6000) {
    if (this.closed || this.retryT || !this.clients.size) return;
    this.retryT = setTimeout(() => { this.retryT = null; this.open() }, ms);
  }
  onMsg(data) {
    if (typeof data !== 'string') { if (!this.seen.has('#bin')) { this.seen.add('#bin'); this.status('Nguồn gửi dữ liệu nhị phân – server chưa đọc được') } return }
    let m; try { m = JSON.parse(data) } catch { return }
    for (const one of (Array.isArray(m) ? m : [m])) this.emit(one);
  }
  add(ws) { this.clients.add(ws); clearTimeout(this.idleT); this.idleT = null; if (!this.up) this.open(); else this.send({ type: 'status', msg: this.connected ? `Đã nối @${this.id}` : `Đang nối @${this.id}…` }) }
  remove(ws, onEmpty) {
    this.clients.delete(ws);
    if (!this.clients.size) this.idleT = setTimeout(() => { if (!this.clients.size) { this.close(); onEmpty?.() } }, 60000);
  }
  close() { this.closed = true; clearTimeout(this.retryT); clearTimeout(this.idleT); try { this.cfg.mode === 'connector' ? this.up?.disconnect?.() : this.up?.close() } catch {} this.up = null }
}

/* ---------- giọng đọc Microsoft (miễn phí, qua thư viện node-edge-tts) ---------- */
/* ============================================================
   /ai  —  AI trả lời comment người xem (thật, tự suy nghĩ)
   POST { comment, who, persona?, game? }  →  { text, src, ms }
   Key lấy từ biến môi trường: GROQ_API_KEY, GEMINI_API_KEY
   (hoặc header x-groq-key / x-gemini-key để chủ live tự nhập trong game)
   ============================================================ */
const AI_RATE = new Map();          // ip → [timestamps]
const AI_RATE_MAX = 30, AI_RATE_WIN = 60000;
let aiLastCall = 0;
export async function handleAI(url, req, res) {
  const send = (code, obj) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify(obj));
  };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-groq-key, x-gemini-key', 'access-control-allow-methods': 'POST, GET, OPTIONS' });
    return res.end();
  }
  if (req.method === 'GET') {
    const m = aiMeta();
    return send(200, { ok: true, ...m, keys: { groq: !!process.env.GROQ_API_KEY, gemini: !!process.env.GEMINI_API_KEY } });
  }
  if (req.method !== 'POST') return send(405, { ok: false, error: 'method' });

  // giới hạn tần suất theo IP (chống spam / đốt quota)
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now();
  const arr = (AI_RATE.get(ip) || []).filter(t => now - t < AI_RATE_WIN);
  if (arr.length >= AI_RATE_MAX) return send(429, { ok: false, error: 'quá nhiều yêu cầu, thử lại sau' });
  arr.push(now); AI_RATE.set(ip, arr);
  if (AI_RATE.size > 500) for (const [k, v] of AI_RATE) if (!v.some(t => now - t < AI_RATE_WIN)) AI_RATE.delete(k);

  let body = '';
  req.on('data', c => { body += c; if (body.length > 20000) req.destroy() });
  req.on('end', async () => {
    let j = {};
    try { j = JSON.parse(body || '{}') } catch { return send(400, { ok: false, error: 'JSON lỗi' }) }
    const comment = String(j.comment || '').slice(0, 400);
    if (!comment.trim()) return send(400, { ok: false, error: 'thiếu comment' });
    const grokKey = req.headers['x-groq-key'] || j.groqKey || process.env.GROQ_API_KEY || '';
    const geminiKey = req.headers['x-gemini-key'] || j.geminiKey || process.env.GEMINI_API_KEY || '';
    const t0 = Date.now();
    aiLastCall = t0;
    const r = await aiAnswer(comment, String(j.who || 'bạn').slice(0, 40), {
      grokKey: String(grokKey), geminiKey: String(geminiKey),
      persona: String(j.persona || 'vui'), game: (j.game && typeof j.game === 'object') ? j.game : {}
    });
    send(200, { ok: true, text: r.text, src: r.src, ms: Date.now() - t0, error: r.error || undefined });
  });
}

export async function handleTTS(url, res, { token = '', gen = null, cache = new Map() } = {}) {
  const cors = { 'access-control-allow-origin': '*' };
  const q = k => url.searchParams.get(k) || '';
  if (token && q('token') !== token) { res.writeHead(401, cors); return res.end('bad token') }
  if (!gen) { res.writeHead(503, cors); return res.end('node-edge-tts chua cai') }
  const text = q('text').trim().slice(0, 300);
  if (!text) { res.writeHead(400, cors); return res.end('no text') }
  const voice = /^[a-z]{2}-[A-Z]{2}-\w+Neural$/.test(q('voice')) ? q('voice') : 'vi-VN-HoaiMyNeural';
  const rate = /^[+-]\d{1,3}%$/.test(q('rate')) ? q('rate') : 'default';
  const key = `${voice}|${rate}|${text}`;
  try {
    let buf = cache.get(key);
    if (!buf) {
      const file = path.join(os.tmpdir(), `tts-${Date.now()}-${Math.random().toString(36).slice(2)}.mp3`);
      try { await gen(text, voice, rate, file); buf = fs.readFileSync(file) } finally { try { fs.unlinkSync(file) } catch {} }
      if (cache.size >= 150) cache.delete(cache.keys().next().value);
      cache.set(key, buf);
    }
    res.writeHead(200, { ...cors, 'content-type': 'audio/mpeg', 'content-length': buf.length, 'cache-control': 'public, max-age=86400' });
    res.end(buf);
  } catch (e) {
    console.error('tts', e?.message || e);
    res.writeHead(502, cors); res.end('tts error');
  }
}
export async function handleGifts(url, res, { token = '', key = '', fetchFn = globalThis.fetch, cache = {} } = {}) {
  const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
  if (token && url.searchParams.get('token') !== token) { res.writeHead(401, cors); return res.end('{"error":"bad token"}') }
  if (!key) { res.writeHead(503, cors); return res.end('{"error":"server chua co UPSTREAM_KEY"}') }
  try {
    if (!cache.body || Date.now() - cache.t > 6 * 3600e3) {
      const r = await fetchFn('https://api.tik.tools/webcast/gift_info', { headers: { 'x-api-key': key } });
      const body = await r.text();
      if (!r.ok) { res.writeHead(r.status, cors); return res.end(body.slice(0, 400) || '{"error":"upstream"}') }
      cache.body = body; cache.t = Date.now();
    }
    res.writeHead(200, cors); res.end(cache.body);
  } catch (e) { console.error('gifts', e?.message || e); res.writeHead(502, cors); res.end('{"error":"fetch failed"}') }
}
// Danh sách quà ở chế độ connector: thử lấy từ thư viện + gộp các quà đã thấy trong live (có ảnh)
export async function handleGiftsConnector(url, res, { token = '', lib = null, seen = new Map(), cache = {} } = {}) {
  const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
  if (token && url.searchParams.get('token') !== token) { res.writeHead(401, cors); return res.end('{"error":"bad token"}') }
  if (!cache.map || Date.now() - cache.t > 6 * 3600e3) {
    const map = new Map();
    try {
      const uid = (url.searchParams.get('uniqueId') || '').replace(/^@/, '').trim();
      if (lib?.TikTokLiveConnection && uid) {
        // cần roomId của live thật mới lấy được danh sách quà
        const c = new lib.TikTokLiveConnection(uid, { enableExtendedGiftInfo: true, processInitialData: false });
        const w = (p) => Promise.race([Promise.resolve(p), new Promise((_, rj) => setTimeout(() => rj(new Error('timeout')), 12000))]);
        const rid = await w(c.fetchRoomId());
        c.webClient.roomId = rid;
        const arr = await w(c.fetchAvailableGifts());
        for (const g of (Array.isArray(arr) ? arr : [])) {
          const name = g?.name ?? g?.giftName, id = g?.id ?? g?.giftId;
          if (!name || id == null) continue;
          map.set(String(id), { id, name, diamond_count: num(g.diamondCount, g.diamond_count), icon: pickUrl(g.image) || pickUrl(g.icon) || pickUrl(g.giftPictureUrl) || '' });
        }
      }
    } catch (e) { console.error('gifts(connector)', String(e?.message || e).slice(0, 150)) }
    cache.map = map; cache.t = Date.now();
  }
  const all = new Map(cache.map);
  for (const [k, v] of seen) all.set(k, { ...(all.get(k) || {}), ...v, icon: v.icon || all.get(k)?.icon || '' });
  if (!all.size) { res.writeHead(404, cors); return res.end('{"error":"chua co danh sach qua"}') }
  res.writeHead(200, cors); res.end(JSON.stringify({ data: { gifts: [...all.values()] } }));
}
async function makeEdgeGen() {
  try {
    const mod = await import('node-edge-tts');
    const EdgeTTS = mod.EdgeTTS || mod.default?.EdgeTTS;
    if (!EdgeTTS) throw new Error('no EdgeTTS export');
    return async (text, voice, rate, file) => {
      const t = new EdgeTTS({ voice, lang: voice.slice(0, 5), outputFormat: 'audio-24khz-48kbitrate-mono-mp3', rate, timeout: 15000 });
      await t.ttsPromise(text, file);
    };
  } catch (e) { console.error('⚠ Không nạp được node-edge-tts:', e?.message || e); return null }
}

/* ---------- server ---------- */
export function makeConfig(env = process.env, lib = null) {
  const mode = String(env.SOURCE || 'connector').toLowerCase() === 'tiktools' ? 'tiktools' : 'connector';
  if (mode === 'connector') {
    const key = env.EULER_API_KEY || '';
    const gifts = new Map();
  return { mode, gifts, connector: id => {
      if (!lib?.TikTokLiveConnection) throw new Error('chưa cài tiktok-live-connector (kiểm tra package.json)');
      const opts = { ...(key ? { signApiKey: key } : {}), enableExtendedGiftInfo: false, processInitialData: false };
      if (env.PROXY_URL && lib.proxyAgent) { // thử nghiệm: đi qua proxy (nên dùng proxy dân cư) để tránh bị TikTok chặn IP trung tâm dữ liệu
        const ag = new lib.proxyAgent(env.PROXY_URL);
        opts.webClientOptions = { httpsAgent: ag, httpAgent: ag }; opts.wsClientOptions = { agent: ag };
      }
      return new lib.TikTokLiveConnection(id, opts);
    } };
  }
  const BASE = env.UPSTREAM_URL || 'wss://api.tik.tools';
  const KEY = env.UPSTREAM_KEY || env.TIKTOOLS_API_KEY || '';
  return { mode, upstream: id => { const u = new URL(BASE); u.searchParams.set('uniqueId', id); if (KEY) u.searchParams.set('apiKey', KEY); return u.toString() } };
}

async function start() {
  const { WebSocketServer } = await import('ws');
  process.on('uncaughtException', e => console.error('uncaughtException', e));
  process.on('unhandledRejection', e => console.error('unhandledRejection', e));
  const TOKEN = process.env.TOKEN || '';
  const PORT = Number(process.env.PORT) || 8080;
  let lib = null;
  if (String(process.env.SOURCE || 'connector').toLowerCase() !== 'tiktools') {
    try { lib = await import('tiktok-live-connector') } catch (e) { console.error('⚠ Không nạp được tiktok-live-connector:', e?.message || e) }
    if (lib && process.env.PROXY_URL) { try { lib = { ...lib, proxyAgent: (await import('https-proxy-agent')).HttpsProxyAgent } } catch (e) { console.error('⚠ Không nạp được https-proxy-agent:', e?.message || e) } }
  }
  const cfg = makeConfig(process.env, lib);
  console.log('Nguồn dữ liệu:', cfg.mode);
  if (cfg.mode === 'tiktools' && typeof globalThis.WebSocket !== 'function') console.error('⚠ Node quá cũ: cần Node 22+ (đặt "engines": {"node":"22.x"} trong package.json)');
  if (cfg.mode === 'tiktools' && !process.env.UPSTREAM_KEY && !process.env.TIKTOOLS_API_KEY) console.warn('⚠ Chưa đặt UPSTREAM_KEY – sẽ thử chạy không có key.');

  const ttsGen = await makeEdgeGen(), ttsCache = new Map(), giftCache = {};
  let gcache = { html: '', at: 0 };   // đệm index.html (chỉ đọc lại khi request tới)
  const server = http.createServer((req, res) => {
    let u; try { u = new URL(req.url, 'http://x') } catch { u = null }
    if (u && u.pathname === '/tts') return handleTTS(u, res, { token: TOKEN, gen: ttsGen, cache: ttsCache });
    if (u && u.pathname === '/gifts' && cfg.mode === 'connector') return handleGiftsConnector(u, res, { token: TOKEN, lib, seen: cfg.gifts, cache: giftCache });
    if (u && u.pathname === '/gifts') return handleGifts(u, res, { token: TOKEN, key: process.env.UPSTREAM_KEY || process.env.TIKTOOLS_API_KEY || '', cache: giftCache });
    if (u && u.pathname === '/ai') return handleAI(u, req, res);
    // phục vụ game (index.html) để mở thẳng bằng link Railway / localhost
    if (u && (u.pathname === '/' || u.pathname === '/index.html')) {
      let html = '';
      try { html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8'); gcache = { html, at: Date.now() } }
      catch (e) { if (gcache.html && Date.now() - gcache.at < 5000) html = gcache.html;
        else { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('không đọc được index.html: ' + (e?.message || e)) } }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
      return res.end(html);
    }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.end('relay ok');
  });
  const wss = new WebSocketServer({ server });
  const rooms = new Map();

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, 'http://x');
    const id = (url.searchParams.get('uniqueId') || '').replace(/^@/, '').trim();
    console.log('client connected', id);
    if (TOKEN && url.searchParams.get('token') !== TOKEN) { ws.send(JSON.stringify({ type: 'status', msg: 'Sai mã bảo vệ' })); return ws.close(4401) }
    if (!id) { ws.send(JSON.stringify({ type: 'status', msg: 'Thiếu tên TikTok (uniqueId)' })); return ws.close(4400) }
    let room = rooms.get(id);
    if (!room) { room = new Room(id, cfg); rooms.set(id, room) }
    room.add(ws);
    ws.on('close', () => room.remove(ws, () => rooms.delete(id)));
    ws.on('error', () => {});
  });
  setInterval(() => { for (const c of wss.clients) { try { c.ping() } catch {} } }, 25000);
  server.listen(PORT, () => console.log('relay listening on', PORT));
}

if (process.env.NO_START !== '1') start().catch(e => { console.error(e); process.exit(1) });
