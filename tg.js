'use strict';
// Вход в Telegram под аккаунтом пользователя (MTProto) — чтение закрытых каналов, групп и разделов (форумов).
// Модуль не зависит от Electron: файл сессии и шифрование отдаёт main.js. Библиотека подгружается лениво.

const DAY = 86400000;
const TOPIC_JOB = /ваканс|job|работ|hiring|подработк|проект|заказ|freelanc|фриланс|стажиров|интерн|remote|удалён|удален/i;
const TOPIC_SKIP = /флуд|оффтоп|offtop|off-topic|(^|[^а-яёa-z])чат($|[^а-яёa-z])|\bchat\b|правил|rules|резюме|\bcv\b|resume|менторств|карьера|аналитика|переход|как стать/i;

function pickTopics(topics, max) {
  const list = (topics || []).filter((t) => t && t.id != null && t.title != null);
  const jobs = list.filter((t) => TOPIC_JOB.test(t.title) && !/резюме|\bcv\b|resume/i.test(t.title));
  const chosen = jobs.length ? jobs : list.filter((t) => !TOPIC_SKIP.test(t.title));
  return chosen.slice(0, max || 6);
}

function msgToPost(m, name, topicId) {
  const text = String((m && (m.message || m.text)) || '').trim();
  if (!m || !text) return null;
  const links = [];
  (m.entities || []).forEach((e) => { if (e && e.url && !/t\.me\//.test(e.url)) links.push(e.url); });
  text.replace(/https?:\/\/[^\s)]+/g, (u) => { if (!/t\.me\//.test(u) && !links.includes(u)) links.push(u); return u; });
  const t = m.date ? new Date(m.date * 1000).toISOString() : null;
  return { id: m.id, post: name + '/' + (topicId ? topicId + '/' : '') + m.id, postedAt: t, text, links };
}

function kindOf(e) {
  const c = e && e.className;
  if (c === 'Channel') return e.forum ? 'forum' : e.megagroup ? 'group' : 'channel';
  if (c === 'Chat') return 'group';
  return 'user';
}

function waitOf(err) { const m = /FLOOD_WAIT_(\d+)|wait of (\d+) seconds/i.exec(String(err && (err.errorMessage || err.message) || '')); return m ? parseInt(m[1] || m[2], 10) : 0; }
function codeOf(err) { return String(err && (err.errorMessage || err.message) || err || ''); }

class Tg {
  constructor(opts) {
    this.apiId = Number(opts.apiId) || 0; this.apiHash = String(opts.apiHash || '');
    this.sessionStr = String(opts.session || ''); this.onSession = opts.onSession || (() => {});
    this.lib = opts.lib || null; this.client = null; this.ready = false; this.me = null;
    this.pw = null; this.phone = null; this.qrCancel = false;
  }
  load() { if (!this.lib) { const g = require('telegram'); this.lib = { TelegramClient: g.TelegramClient, Api: g.Api, StringSession: require('telegram/sessions').StringSession, Logger: require('telegram/extensions').Logger }; } return this.lib; }
  async connect() {
    if (!this.apiId || !this.apiHash) throw new Error('не указаны api_id и api_hash');
    if (this.client) return this.client;
    const L = this.load();
    this.client = new L.TelegramClient(new L.StringSession(this.sessionStr), this.apiId, this.apiHash, { connectionRetries: 3, useWSS: false, deviceModel: 'JobPilot', appVersion: '0.8' });
    try { this.client.setLogLevel('none'); } catch (e) { /* нет такого уровня — не страшно */ }
    await this.client.connect();
    return this.client;
  }
  async restore() {
    if (!this.sessionStr) return false;
    try { const c = await this.connect(); this.ready = await c.checkAuthorization(); if (this.ready) await this._me(); } catch (e) { this.ready = false; }
    return this.ready;
  }
  async _me() { const u = await this.client.getMe(); this.me = { name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username || 'аккаунт', username: u.username || '' }; return this.me; }
  _saved() { this.sessionStr = this.client.session.save(); this.onSession(this.sessionStr); }
  async _done() { this.ready = true; await this._me(); this._saved(); return this.me; }

  // --- вход по QR ---
  async qrLogin(handlers) {
    const c = await this.connect(); this.qrCancel = false;
    await c.signInUserWithQrCode({ apiId: this.apiId, apiHash: this.apiHash }, {
      qrCode: async (q) => { if (this.qrCancel) throw new Error('QR_CANCELLED'); handlers.qr('tg://login?token=' + Buffer.from(q.token).toString('base64url')); },
      password: async () => new Promise((res, rej) => { this.pw = { res, rej }; handlers.password(); }),
      onError: async (e) => { handlers.error(codeOf(e)); return true; }
    });
    return this._done();
  }
  cancelQr() { this.qrCancel = true; if (this.pw) { this.pw.rej(new Error('QR_CANCELLED')); this.pw = null; } }
  givePassword(p) { if (this.pw) { const r = this.pw.res; this.pw = null; r(String(p)); return true; } return false; }

  // --- вход по номеру ---
  async sendCode(phone) {
    const c = await this.connect(); const r = await c.sendCode({ apiId: this.apiId, apiHash: this.apiHash }, String(phone).trim());
    this.phone = { number: String(phone).trim(), hash: r.phoneCodeHash }; return { viaApp: !!r.isCodeViaApp };
  }
  async signInCode(code) {
    if (!this.phone) throw new Error('сначала запросите код');
    const { Api } = this.load();
    try { await this.client.invoke(new Api.auth.SignIn({ phoneNumber: this.phone.number, phoneCodeHash: this.phone.hash, phoneCode: String(code).trim() })); }
    catch (e) { if (/SESSION_PASSWORD_NEEDED/.test(codeOf(e))) return { needPassword: true }; throw e; }
    return { me: await this._done() };
  }
  async signInPassword(pw) {
    await this.client.signInWithPassword({ apiId: this.apiId, apiHash: this.apiHash }, { password: async () => String(pw), onError: async (e) => { throw e; } });
    return { me: await this._done() };
  }
  async logout() {
    try { if (this.client) await this.client.invoke(new (this.load().Api).auth.LogOut()); } catch (e) { /* уже вышли */ }
    try { if (this.client) await this.client.destroy(); } catch (e) { /* ничего */ }
    this.client = null; this.ready = false; this.me = null; this.sessionStr = ''; this.onSession('');
  }

  // --- чтение ---
  async entity(name) { return this.client.getEntity(String(name).replace(/^@/, '')); }
  async check(name) {
    if (!this.ready) throw new Error('Telegram не подключён');
    try {
      const e = await this.entity(name); const kind = kindOf(e);
      if (kind === 'user') return { ok: false, error: 'это не канал и не группа' };
      const probe = await this.client.getMessages(e, { limit: 1 });
      const last = probe && probe[0] && probe[0].date ? new Date(probe[0].date * 1000).toISOString() : null;
      const stale = last ? Date.now() - new Date(last).getTime() > 120 * DAY : false;
      const base = { kind, tg: true, joined: !e.left, lastAt: last, title: e.title || '' };
      if (stale) return Object.assign({ ok: false, stale: true, error: 'канал давно молчит (последний пост ' + last.slice(0, 10) + ')' }, base);
      return Object.assign({ ok: true }, base);
    } catch (err) {
      const w = waitOf(err); if (w) return { ok: false, wait: w, retry: true, error: 'Telegram просит подождать ' + w + ' с' };
      const c = codeOf(err);
      if (/USERNAME_NOT_OCCUPIED|USERNAME_INVALID|Cannot find any entity/i.test(c)) return { ok: false, error: 'канала с таким именем нет' };
      if (/CHANNEL_PRIVATE|CHANNEL_BANNED/i.test(c)) return { ok: false, needJoin: true, error: 'нужно вступить в канал' };
      return { ok: false, error: c };
    }
  }
  async read(name, days, opts) {
    if (!this.ready) throw new Error('Telegram не подключён');
    const { Api } = this.load(); const cutoff = Date.now() - (days || 7) * DAY; const per = (opts && opts.perTopic) || 100;
    const e = await this.entity(name); const kind = kindOf(e); const out = [];
    const take = (msgs, topicId) => { (msgs || []).forEach((m) => { if (m.date && m.date * 1000 < cutoff) return; const p = msgToPost(m, String(name).replace(/^@/, ''), topicId); if (p) out.push(p); }); };
    if (kind === 'forum') {
      const r = await this.client.invoke(new Api.channels.GetForumTopics({ channel: e, offsetDate: 0, offsetId: 0, offsetTopic: 0, limit: 100 }));
      for (const t of pickTopics(r.topics, opts && opts.maxTopics)) {
        take(await this.client.getMessages(e, { replyTo: t.id, limit: per }), t.id);
        await new Promise((res) => setTimeout(res, (opts && opts.gap) != null ? opts.gap : 400));
      }
    } else { take(await this.client.getMessages(e, { limit: per }), 0); }
    return { posts: out, kind };
  }
  async join(name) {
    const { Api } = this.load();
    try { const e = await this.entity(name); if (kindOf(e) === 'user') return { ok: false, error: 'это не канал' }; if (!e.left && e.left !== undefined) return { ok: true, already: true }; await this.client.invoke(new Api.channels.JoinChannel({ channel: e })); return { ok: true }; }
    catch (err) {
      const w = waitOf(err); if (w) return { ok: false, wait: w, error: 'Telegram просит подождать ' + w + ' с' };
      const c = codeOf(err); if (/USER_ALREADY_PARTICIPANT/.test(c)) return { ok: true, already: true };
      if (/CHANNELS_TOO_MUCH/.test(c)) return { ok: false, full: true, error: 'достигнут лимит каналов аккаунта (500)' };
      if (/INVITE_REQUEST_SENT/.test(c)) return { ok: true, pending: true };
      return { ok: false, error: c };
    }
  }
}

module.exports = { Tg, pickTopics, msgToPost, kindOf, waitOf };
