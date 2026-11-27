'use strict';
/* Thiên AI - Operations Center — server độc lập, chỉ dùng thư viện có sẵn của Node.js.
   - API key chỉ admin nhập, lưu phía server, không bao giờ gửi xuống trình duyệt người dùng.
   - Dữ liệu lưu trong file JSON ở thư mục data/ (tự tạo khi chạy lần đầu). */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_USER = 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const MOMO_NUMBER = '0941615312';
const GUEST_DAILY_FREE = 50;
const REGISTER_BONUS_TURNS = 20;
const POINTS_PER_TURN = 2; // 2 điểm = 1 lượt

const PACKAGES = [
  { id: 'p50', points: 50, price: 10000 },
  { id: 'p75', points: 75, price: 15000 },
  { id: 'p150', points: 150, price: 25000 },
  { id: 'p250', points: 250, price: 35000 },
  { id: 'p500', points: 500, price: 45000 },
  { id: 'p650', points: 650, price: 55000 },
  { id: 'p800', points: 800, price: 65000 },
  { id: 'p1000', points: 1000, price: 80000 },
  { id: 'p2000', points: 2000, price: 120000 },
  { id: 'p5000', points: 5000, price: 250000 },
];

function todayStr() { return new Date().toISOString().slice(0, 10); }
function loadDb() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch { return { users: [], guests: {}, conversations: [], orders: [], config: {}, counters: { user: 0, order: 0, conv: 0 } }; }
}
let db = loadDb();
function saveDb() { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }
function hashPw(pw) { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(String(pw), s, 64).toString('hex'); }
function checkPw(pw, stored) { try { const [s, h] = String(stored).split(':'); return crypto.timingSafeEqual(Buffer.from(h, 'hex'), crypto.scryptSync(String(pw), s, 64)); } catch { return false; } }
function getConfig() {
  return {
    apiKey: db.config.apiKey || process.env.AI_API_KEY || '',
    baseUrl: db.config.baseUrl || process.env.AI_BASE_URL || 'https://api.openai.com/v1',
    model: db.config.model || process.env.AI_MODEL || 'gpt-4o-mini',
  };
}

const sessions = new Map(); // token -> {kind:'user'|'admin', userId}
function newToken() { return crypto.randomBytes(32).toString('hex'); }
function parseCookies(req) { const o = {}; String(req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }
function send(res, code, obj, headers) { const body = typeof obj === 'string' ? obj : JSON.stringify(obj); res.writeHead(code, Object.assign({ 'Content-Type': typeof obj === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8' }, headers || {})); res.end(body); }
function readBody(req) { return new Promise((resolve, reject) => { let d = ''; req.on('data', c => { d += c; if (d.length > 2e6) req.destroy(); }); req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch { reject(new Error('bad json')); } }); req.on('error', reject); }); }
function auth(req) {
  const t = parseCookies(req).ta_session;
  if (t && sessions.has(t)) { const s = sessions.get(t); if (s.kind === 'admin') return { kind: 'admin' }; const u = db.users.find(x => x.id === s.userId); if (u) return { kind: 'user', user: u }; }
  return null;
}
function guestOf(req, res) {
  if (req._gid && db.guests[req._gid]) { const g0 = db.guests[req._gid]; if (g0.date !== todayStr()) { g0.date = todayStr(); g0.used = 0; saveDb(); } return { id: req._gid, g: g0 }; }
  const c = parseCookies(req); let gid = c.ta_guest;
  if (!gid || !db.guests[gid]) { gid = 'g' + crypto.randomBytes(8).toString('hex'); db.guests[gid] = { date: todayStr(), used: 0 }; saveDb(); res.setHeader('Set-Cookie', 'ta_guest=' + gid + '; Path=/; HttpOnly; Max-Age=31536000; SameSite=Lax'); }
  const g = db.guests[gid]; if (g.date !== todayStr()) { g.date = todayStr(); g.used = 0; saveDb(); }
  req._gid = gid; return { id: gid, g };
}
function balanceOf(a, req, res) {
  if (a && a.kind === 'user') { const u = a.user; return { turns: u.turns + Math.floor(u.points / POINTS_PER_TURN), points: u.points, bonusTurns: u.turns }; }
  if (a && a.kind === 'admin') return { turns: 999999, points: 0, bonusTurns: 0 };
  const { g } = guestOf(req, res); return { turns: Math.max(0, GUEST_DAILY_FREE - g.used), points: 0, bonusTurns: 0 };
}
function consumeTurn(a, req, res) {
  if (a && a.kind === 'admin') return true;
  if (a && a.kind === 'user') { const u = a.user; if (u.turns > 0) { u.turns--; saveDb(); return true; } if (u.points >= POINTS_PER_TURN) { u.points -= POINTS_PER_TURN; saveDb(); return true; } return false; }
  const { g } = guestOf(req, res); if (g.used < GUEST_DAILY_FREE) { g.used++; saveDb(); return true; } return false;
}
function ownerKey(a, req, res) { if (a && a.kind === 'user') return 'u:' + a.user.id; if (a && a.kind === 'admin') return 'admin'; return 'g:' + guestOf(req, res).id; }
function publicUser(u) { return { id: u.id, uid: u.uid, name: u.name, username: u.username, turns: u.turns, points: u.points }; }

async function callAI(messages) {
  const cfg = getConfig();
  if (!cfg.apiKey) { const e = new Error('NO_KEY'); e.code = 'NO_KEY'; throw e; }
  const r = await fetch(cfg.baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
    body: JSON.stringify({ model: cfg.model, messages, temperature: 0.7 }),
  });
  if (!r.ok) { const t = await r.text().catch(() => ''); const e = new Error('AI_ERROR ' + r.status + ' ' + t.slice(0, 200)); e.code = 'AI_ERROR'; throw e; }
  const j = await r.json();
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'); const p = url.pathname;
  try {
    if (p === '/logo.png') { try { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(fs.readFileSync(path.join(PUBLIC_DIR, 'logo.png'))); } catch { return send(res, 404, { error: 'no logo' }); } }
    if (p === '/' || p === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'))); }
    if (!p.startsWith('/api/')) return send(res, 404, { error: 'Không tìm thấy.' });

    if (p === '/api/packages') return send(res, 200, { packages: PACKAGES, momo: MOMO_NUMBER, pointsPerTurn: POINTS_PER_TURN });

    if (p === '/api/me' && req.method === 'GET') { const a = auth(req); const bal = balanceOf(a, req, res); return send(res, 200, { auth: a ? a.kind : 'guest', user: a && a.kind === 'user' ? publicUser(a.user) : null, balance: bal }); }

    if (p === '/api/register' && req.method === 'POST') {
      const b = await readBody(req); const name = String(b.name || '').trim(), username = String(b.username || '').trim().toLowerCase(), pw = String(b.password || '');
      if (username === ADMIN_USER) return send(res, 400, { error: 'Tên đăng nhập này được giữ riêng cho quản trị viên.' });
      if (!name || username.length < 3 || pw.length < 6) return send(res, 400, { error: 'Nhập họ tên, tên đăng nhập (≥3 ký tự) và mật khẩu (≥6 ký tự).' });
      if (db.users.some(u => u.username === username)) return send(res, 400, { error: 'Tên đăng nhập đã tồn tại.' });
      db.counters.user++; const uid = 'TA' + String(db.counters.user).padStart(6, '0');
      const u = { id: 'u' + db.counters.user, uid, name, username, pwHash: hashPw(pw), turns: REGISTER_BONUS_TURNS, points: 0, createdAt: new Date().toISOString() };
      db.users.push(u); saveDb(); const t = newToken(); sessions.set(t, { kind: 'user', userId: u.id });
      return send(res, 200, { user: publicUser(u), bonus: REGISTER_BONUS_TURNS }, { 'Set-Cookie': 'ta_session=' + t + '; Path=/; HttpOnly; Max-Age=2592000; SameSite=Lax' });
    }
    if (p === '/api/login' && req.method === 'POST') {
      const b = await readBody(req); const u = db.users.find(x => x.username === String(b.username || '').trim().toLowerCase());
      if (!u || !checkPw(b.password || '', u.pwHash)) return send(res, 401, { error: 'Tên đăng nhập hoặc mật khẩu chưa đúng.' });
      const t = newToken(); sessions.set(t, { kind: 'user', userId: u.id });
      return send(res, 200, { user: publicUser(u) }, { 'Set-Cookie': 'ta_session=' + t + '; Path=/; HttpOnly; Max-Age=2592000; SameSite=Lax' });
    }
    if (p === '/api/logout' && req.method === 'POST') { const t = parseCookies(req).ta_session; if (t) sessions.delete(t); return send(res, 200, { ok: true }, { 'Set-Cookie': 'ta_session=; Path=/; Max-Age=0' }); }

    if (p === '/api/admin/login' && req.method === 'POST') {
      const b = await readBody(req);
      if (!ADMIN_PASSWORD) return send(res, 500, { error: 'Server chưa đặt biến môi trường ADMIN_PASSWORD.' });
      if (String(b.username || '').trim().toLowerCase() !== ADMIN_USER || String(b.password || '') !== ADMIN_PASSWORD) return send(res, 401, { error: 'Tên đăng nhập hoặc mật khẩu admin chưa đúng.' });
      const t = newToken(); sessions.set(t, { kind: 'admin' });
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'ta_session=' + t + '; Path=/; HttpOnly; Max-Age=2592000; SameSite=Lax' });
    }

    const a = auth(req);
    const isAdmin = a && a.kind === 'admin';

    if (p === '/api/admin/config') {
      if (!isAdmin) return send(res, 403, { error: 'Chỉ admin mới mở được Cài đặt API.' });
      if (req.method === 'GET') { const c = getConfig(); return send(res, 200, { baseUrl: c.baseUrl, model: c.model, hasKey: !!c.apiKey, keyHint: c.apiKey ? '••••••••' + c.apiKey.slice(-4) : '' }); }
      if (req.method === 'POST') { const b = await readBody(req); if (b.apiKey) db.config.apiKey = String(b.apiKey).trim(); if (b.baseUrl) db.config.baseUrl = String(b.baseUrl).trim(); if (b.model) db.config.model = String(b.model).trim(); saveDb(); return send(res, 200, { ok: true }); }
    }
    if (p === '/api/admin/orders' && req.method === 'GET') { if (!isAdmin) return send(res, 403, { error: 'Chỉ admin.' }); return send(res, 200, { orders: db.orders.slice().reverse() }); }
    if (p.startsWith('/api/admin/orders/') && req.method === 'POST') {
      if (!isAdmin) return send(res, 403, { error: 'Chỉ admin.' });
      const id = p.split('/')[4]; const action = p.split('/')[5]; const o = db.orders.find(x => x.id === id);
      if (!o) return send(res, 404, { error: 'Không thấy đơn.' });
      if (o.status !== 'PENDING') return send(res, 400, { error: 'Đơn đã được xử lý.' });
      if (action === 'approve') { o.status = 'APPROVED'; const u = db.users.find(x => x.id === o.userId); if (u) u.points += o.points; }
      else if (action === 'reject') { o.status = 'REJECTED'; } else return send(res, 400, { error: 'Hành động không hợp lệ.' });
      o.decidedAt = new Date().toISOString(); saveDb(); return send(res, 200, { order: o });
    }
    if (p === '/api/admin/conversations' && req.method === 'GET') { if (!isAdmin) return send(res, 403, { error: 'Chỉ admin.' }); return send(res, 200, { conversations: db.conversations.slice().reverse() }); }

    if (p === '/api/conversations' && req.method === 'GET') { const key = ownerKey(a, req, res); const list = isAdmin ? db.conversations : db.conversations.filter(c => c.owner === key); return send(res, 200, { conversations: list.slice().reverse() }); }
    if (p === '/api/conversations' && req.method === 'POST') { const b = await readBody(req); db.counters.conv++; const c = { id: 'c' + db.counters.conv, owner: ownerKey(a, req, res), ownerLabel: a && a.kind === 'user' ? a.user.name + ' (' + a.user.uid + ')' : (isAdmin ? 'Admin' : 'Khách'), title: String(b.title || 'Cuộc trò chuyện mới').slice(0, 80), messages: [], createdAt: new Date().toISOString() }; db.conversations.push(c); saveDb(); return send(res, 200, { conversation: c }); }

    if (p === '/api/orders' && req.method === 'POST') {
      if (!a || a.kind !== 'user') return send(res, 401, { error: 'Đăng nhập tài khoản để mua điểm.' });
      const b = await readBody(req); const pkg = PACKAGES.find(x => x.id === b.packageId); if (!pkg) return send(res, 400, { error: 'Gói không hợp lệ.' });
      db.counters.order++; const code = 'DH' + String(db.counters.order).padStart(6, '0');
      const o = { id: 'o' + db.counters.order, code, userId: a.user.id, uid: a.user.uid, userName: a.user.name, packageId: pkg.id, points: pkg.points, price: pkg.price, status: 'PENDING', transferContent: a.user.uid + ' ' + code, createdAt: new Date().toISOString() };
      db.orders.push(o); saveDb(); return send(res, 200, { order: o, momo: MOMO_NUMBER });
    }
    if (p === '/api/orders' && req.method === 'GET') { if (!a || a.kind !== 'user') return send(res, 401, { error: 'Chưa đăng nhập.' }); return send(res, 200, { orders: db.orders.filter(o => o.userId === a.user.id).reverse() }); }

    if (p === '/api/chat' && req.method === 'POST') {
      const b = await readBody(req); const text = String(b.message || '').trim(); if (!text) return send(res, 400, { error: 'Tin nhắn trống.' });
      const bal = balanceOf(a, req, res); if (bal.turns <= 0) return send(res, 402, { error: 'OUT_OF_TURNS', message: 'Bạn đã hết lượt. Đăng nhập để nhận thêm lượt hoặc mua điểm uy tín để tiếp tục.' });
      let conv = db.conversations.find(c => c.id === b.conversationId && (isAdmin || c.owner === ownerKey(a, req, res)));
      if (!conv) { db.counters.conv++; conv = { id: 'c' + db.counters.conv, owner: ownerKey(a, req, res), ownerLabel: a && a.kind === 'user' ? a.user.name + ' (' + a.user.uid + ')' : (isAdmin ? 'Admin' : 'Khách'), title: text.slice(0, 60), messages: [], createdAt: new Date().toISOString() }; db.conversations.push(conv); }
      const history = conv.messages.slice(-12).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));
      let reply;
      try { reply = await callAI([{ role: 'system', content: 'Bạn là Thiên AI, trợ lý tiếng Việt hữu ích, trả lời rõ ràng, đúng trọng tâm. Cuối câu trả lời, gợi ý ngắn 1 câu hỏi tiếp liên quan.' }, ...history, { role: 'user', content: text }]); }
      catch (e) { if (e.code === 'NO_KEY') return send(res, 503, { error: 'Admin chưa cấu hình API key. Vui lòng liên hệ quản trị viên.' }); return send(res, 502, { error: 'AI chưa trả lời được: ' + e.message }); }
      if (!consumeTurn(a, req, res)) return send(res, 402, { error: 'OUT_OF_TURNS' });
      conv.messages.push({ role: 'user', content: text, at: new Date().toISOString() }, { role: 'assistant', content: reply, at: new Date().toISOString() });
      saveDb(); return send(res, 200, { reply, conversationId: conv.id, balance: balanceOf(a, req, res) });
    }
    return send(res, 404, { error: 'Không tìm thấy.' });
  } catch (e) { return send(res, 500, { error: 'Lỗi server: ' + e.message }); }
});
server.listen(PORT, () => console.log('Thiên AI đang chạy tại cổng ' + PORT + (ADMIN_PASSWORD ? '' : ' — CẢNH BÁO: chưa đặt ADMIN_PASSWORD!')));
