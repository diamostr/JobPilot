'use strict';
/* Источники вакансий (работает в основном процессе приложения).
   hh.ru      — автоматически не читается (robots.txt запрещает, API для соискателей закрыт): встроенное окно + кнопка «Добавить в JobPilot»;
   Работа России (trudvsem.ru) — официальный открытый API без регистрации;
   Jooble     — агрегатор, нужен бесплатный API-ключ пользователя;
   Хабр Карьера — публичный JSON-эндпоинт сайта;
   Telegram   — публичные каналы через веб-превью t.me/s/<канал> (бот не нужен).
   Остальные площадки открываются в браузере по ссылке поиска — автоматически не читаются. */

const cv = require('./cvlib');

const UA = 'JobPilot/0.4 (personal job search assistant)';
const DAY = 86400000;

const decode = (s) => String(s || '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(Number(n)); } catch (e) { return ''; } })
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch (e) { return ''; } })
  .replace(/&amp;/g, '&');
const htmlToText = (h) => decode(String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

async function getText(fetchFn, url, headers, timeoutMs, init) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs || 20000);
  try {
    const res = await fetchFn(url, Object.assign({ headers: Object.assign({ 'User-Agent': UA, 'Accept-Language': 'ru' }, headers || {}), signal: ctl.signal, redirect: 'follow' }, init || {}));
    const text = await res.text();
    return { status: res.status, ok: res.ok, text };
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('сервер не ответил за 20 секунд');
    throw new Error('нет соединения (' + (e.cause && e.cause.code || e.message) + ')');
  } finally { clearTimeout(timer); }
}

function cutText(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

// ---------- Работа России (trudvsem.ru, открытый API) ----------
async function searchTrudvsem(fetchFn, queries, days) {
  const out = []; const cutoff = Date.now() - days * DAY;
  for (const q of queries.slice(0, 3)) {
    const r = await getText(fetchFn, 'https://opendata.trudvsem.ru/api/v1/vacancies?' + new URLSearchParams({ text: q, limit: '100', offset: '0' }).toString(), { Accept: 'application/json' });
    if (!r.ok) throw new Error('Работа России вернула HTTP ' + r.status);
    let j; try { j = JSON.parse(r.text); } catch (e) { throw new Error('Работа России вернула не JSON'); }
    const list = j && j.results && j.results.vacancies;
    if (!Array.isArray(list)) throw new Error('Работа России: неожиданный формат ответа');
    list.forEach((w) => {
      const v = (w && w.vacancy) || {};
      const t = v['creation-date'] ? new Date(v['creation-date']).getTime() : null;
      if (t && t < cutoff) return;
      const sch = String(v.schedule || '') + ' ' + String(v['job-name'] || '');
      const format = /удал[её]нн/i.test(sch) ? 'remote' : null;
      const from = Number(v.salary_min) || null, to = Number(v.salary_max) || null;
      out.push({
        title: v['job-name'] || '', company: (v.company && v.company.name) || '', url: v['vac_url'] || '', source: 'Работа России',
        postedAt: t ? new Date(t).toISOString() : null, city: (v.region && v.region.name) || '', format,
        salaryFrom: from, salaryTo: to, salaryCurrency: 'RUB', salaryPeriod: 'month', salaryText: from || to ? [from && 'от ' + from, to && 'до ' + to, 'руб.'].filter(Boolean).join(' ') : '',
        snippet: cutText(htmlToText(v.duty || ''), 500), skills: []
      });
    });
  }
  return out.filter((x) => x.title && x.url);
}

// ---------- Jooble (нужен бесплатный API-ключ) ----------
async function searchJooble(fetchFn, queries, days, key) {
  if (!key) throw new Error('не указан ключ Jooble (Настройки → Подключения)');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(key)) throw new Error('ключ Jooble выглядит неверно');
  const out = []; const cutoff = Date.now() - days * DAY;
  for (const q of queries.slice(0, 3)) {
    const r = await getText(fetchFn, 'https://jooble.org/api/' + key, { 'Content-Type': 'application/json' }, 20000, { method: 'POST', body: JSON.stringify({ keywords: q, page: '1' }) });
    if (r.status === 403 || r.status === 401) throw new Error('Jooble не принял ключ (HTTP ' + r.status + ')');
    if (!r.ok) throw new Error('Jooble вернул HTTP ' + r.status);
    let j; try { j = JSON.parse(r.text); } catch (e) { throw new Error('Jooble вернул не JSON'); }
    if (!Array.isArray(j.jobs)) throw new Error('Jooble: неожиданный формат ответа');
    j.jobs.forEach((it) => {
      const t = it.updated ? new Date(it.updated).getTime() : null;
      if (t && t < cutoff) return;
      const loc = String(it.location || '');
      out.push({
        title: htmlToText(it.title), company: String(it.company || ''), url: String(it.link || ''), source: 'Jooble' + (it.source ? ' · ' + it.source : ''),
        postedAt: t ? new Date(t).toISOString() : null, city: loc, format: /удал[её]нн|remote/i.test(loc + ' ' + (it.type || '')) ? 'remote' : null,
        salaryText: String(it.salary || ''), snippet: cutText(htmlToText(it.snippet), 500), skills: []
      });
    });
  }
  return out.filter((x) => x.title && /^https?:\/\//.test(x.url));
}

// ---------- Хабр Карьера ----------
async function searchHabr(fetchFn, queries, days, opts) {
  const out = [];
  const cutoff = Date.now() - days * DAY;
  for (const q of queries.slice(0, 3)) {
    const params = { q, type: 'all', sort: 'date', page: '1' };
    if (opts && opts.onlyRemote) params.remote = 'true';
    const r = await getText(fetchFn, 'https://career.habr.com/api/frontend/vacancies?' + new URLSearchParams(params).toString(), { Accept: 'application/json' });
    if (!r.ok) throw new Error('Хабр Карьера вернул HTTP ' + r.status);
    let j; try { j = JSON.parse(r.text); } catch (e) { throw new Error('Хабр Карьера вернул не JSON — формат сайта мог измениться'); }
    if (!Array.isArray(j.list)) throw new Error('Хабр Карьера: неожиданный формат ответа');
    j.list.forEach((it) => {
      const dateStr = it.publishedDate && (it.publishedDate.date || it.publishedDate) || it.publishedAt || null;
      const d = dateStr ? new Date(dateStr) : null;
      const posted = d && !isNaN(d) ? d.toISOString() : null;
      if (posted && new Date(posted).getTime() < cutoff) return;
      const sal = it.salary || {};
      const skills = (it.skills || []).map((s) => s.title || s.name || s).filter((x) => typeof x === 'string');
      const loc = (it.locations && it.locations[0] && (it.locations[0].title || it.locations[0].name)) || (it.location && (it.location.title || it.location)) || '';
      out.push({
        title: it.title, company: it.company && (it.company.title || it.company.name) || '', url: 'https://career.habr.com' + (it.href || ('/vacancies/' + it.id)),
        source: 'Хабр Карьера', postedAt: posted, city: typeof loc === 'string' ? loc : '', format: it.remoteWork ? 'remote' : null,
        salaryFrom: sal.from || null, salaryTo: sal.to || null, salaryCurrency: cv.currency(sal.currency || sal.formatted), salaryPeriod: sal.period || '', salaryText: sal.formatted || (sal.from || sal.to ? [sal.from && 'от ' + sal.from, sal.to && 'до ' + sal.to].filter(Boolean).join(' ') : ''),
        snippet: cutText([it.qualification && (it.qualification.title || it.qualification), it.employment && (it.employment.title || it.employment), skills.join(', ')].filter(Boolean).join(' · '), 500), skills
      });
    });
  }
  return out;
}

// ---------- Telegram (публичные каналы) ----------
const SAL_RE = /(?:от\s*)?(\d{1,3}(?:[\s ]?\d{3})+|\d{1,3}\s?[кkК]|\d{1,7})\s*(?:[-–—]|до)?\s*(\d{1,3}(?:[\s ]?\d{3})+|\d{1,3}\s?[кkК]|\d{1,7})?\s*(₽|руб|р\.|rub|\$|usd|€|eur)/i;
function numFrom(s) { if (!s) return null; const t = String(s).replace(/[\s ]/g, ''); if (/[кkК]$/.test(t)) return parseInt(t, 10) * 1000; return parseInt(t, 10) || null; }

function parseTelegramHtml(html, channel) {
  const posts = [];
  String(html || '').split('tgme_widget_message_wrap').slice(1).forEach((blk) => {
    const post = (blk.match(/data-post="([^"]+)"/) || [])[1];
    const tm = (blk.match(/<time[^>]*datetime="([^"]+)"/) || [])[1];
    const tx = blk.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    if (!post || !tx) return;
    const text = htmlToText(tx[1]);
    const links = []; String(tx[1]).replace(/href="(https?:\/\/[^"]+)"/g, (m, u) => { if (!/t\.me\//.test(u)) links.push(decode(u)); return m; });
    const id = parseInt(post.split('/')[1], 10);
    posts.push({ id, post, postedAt: tm ? new Date(tm).toISOString() : null, text, links });
  });
  return posts;
}

function tgToVacancy(p, channel) {
  const lines = p.text.split('\n').map((l) => l.trim()).filter(Boolean);
  let title = (lines.find((l) => l.replace(/[#\p{Emoji_Presentation}\p{Extended_Pictographic}\s]/gu, '').length > 3) || lines[0] || '').replace(/^[^\p{L}\p{N}#]+/u, '').replace(/#\S+/g, '').trim();
  title = cutText(title, 120);
  const comp = p.text.match(/(?:компания|company|работодатель)[:\s—-]+([^\n,.;]{2,60})/i);
  const sal = p.text.match(SAL_RE);
  const salFrom = sal ? numFrom(sal[1]) : null; const salTo = sal && sal[2] ? numFrom(sal[2]) : null;
  const cityM = p.text.match(/(?:город|локация|location)[:\s—-]+([А-ЯЁA-Z][а-яёa-z -]{2,25})/i);
  return {
    title, company: comp ? comp[1].trim() : '', url: 'https://t.me/' + p.post, applyUrl: p.links[0] || '',
    source: 'Telegram @' + channel, postedAt: p.postedAt, city: cityM ? cityM[1].trim() : '', format: cv.detectFormat(p.text),
    salaryFrom: salFrom, salaryTo: salTo, salaryCurrency: sal ? cv.currency(sal[3]) : '', salaryPeriod: /в месяц|per month|monthly/i.test(p.text) ? 'month' : '', salaryText: sal ? sal[0].trim() : '', snippet: cutText(p.text, 500), skills: []
  };
}

function stem(w) { return w.length > 5 ? w.slice(0, 5) : w; }
function queryStems(queries) {
  const set = new Set();
  queries.forEach((q) => cv.words(q).forEach((w) => set.add(stem(w))));
  ['продакт', 'product'].forEach((x) => { if ([...set].some((s) => s === 'прод' || s === 'продак')) set.add(stem(x)); });
  return set;
}
function relevant(text, stems) {
  if (!stems.size) return true;
  const t = text.toLowerCase().replace(/ё/g, 'е');
  for (const s of stems) { if (t.includes(s)) return true; }
  return false;
}

// Страница t.me/<имя>: есть ли такой канал/группа и что это (у групп «members», у каналов «subscribers»)
async function probeChannel(fetchFn, name) {
  try {
    const r = await getText(fetchFn, 'https://t.me/' + name);
    if (!r.ok) return { exists: false };
    const m = /tgme_page_extra[^>]*>\s*([\d\s ]+)\s*(subscribers|members|подписчик\S*|участник\S*)/i.exec(r.text);
    if (!m) return { exists: false };
    return { exists: true, group: /members|участник/i.test(m[2]), count: parseInt(m[1].replace(/\D/g, ''), 10) || 0 };
  } catch (e) { return { exists: false }; }
}

function noWeb(group) { const e = new Error(group ? 'группа или канал без публичной ленты: нужен вход Telegram' : 'у канала нет публичного веб-просмотра (закрытый канал, чат или имя неверное)'); e.noweb = true; e.group = !!group; return e; }

async function fetchChannel(fetchFn, channel, days, queries, maxPages, tg) {
  const name = String(channel).replace(/^@/, '').trim();
  if (!/^[A-Za-z0-9_]{4,32}$/.test(name)) throw new Error('неверное имя канала');
  const cutoff = Date.now() - days * DAY;
  const stems = queryStems(queries);
  const out = []; let total = 0; let latest = 0;
  const feed = (posts) => {
    let oldest = Infinity; total += posts.length;
    posts.forEach((p) => {
      const t = p.postedAt ? new Date(p.postedAt).getTime() : Date.now();
      oldest = Math.min(oldest, t); if (p.postedAt && t > latest) latest = t;
      if (t < cutoff || p.text.length < 40) return;
      if (!relevant(p.text, stems)) return;
      out.push(tgToVacancy(p, name));
    });
    return oldest;
  };
  const viaTg = async () => { const r = await tg.read(name, days); feed(r.posts); return { items: out, scanned: total, latest: latest ? new Date(latest).toISOString() : null, via: 'tg', kind: r.kind }; };
  let before = null;
  for (let page = 0; page < (maxPages || 4); page++) {
    const r = await getText(fetchFn, 'https://t.me/s/' + name + (before ? '?before=' + before : ''));
    if (!r.ok) { if (tg && tg.ready) return viaTg(); throw new Error('Telegram вернул HTTP ' + r.status); }
    if (!/tgme_widget_message/.test(r.text)) {
      if (page > 0) break;
      if (tg && tg.ready) return viaTg();
      const pr = await probeChannel(fetchFn, name); throw noWeb(pr.exists && pr.group);
    }
    const posts = parseTelegramHtml(r.text, name);
    if (!posts.length) break;
    const oldest = feed(posts);
    const minId = Math.min.apply(null, posts.map((p) => p.id));
    if (oldest < cutoff || !isFinite(minId) || minId <= 1) break;
    before = minId;
  }
  return { items: out, scanned: total, latest: latest ? new Date(latest).toISOString() : null };
}

// ---------- Общий поиск ----------
async function searchAll(params, fetchFn) {
  fetchFn = fetchFn || fetch;
  const { queries = [], days = 7, sites = [], channels = [], joobleKey = '', onlyRemote = false, tg: tgAcc = null } = params || {};
  const items = []; const status = {};
  const jobs = [];
  sites.filter((s) => s.enabled).forEach((s) => {
    if (s.id === 'trudvsem') jobs.push(['trudvsem', async () => searchTrudvsem(fetchFn, queries, days)]);
    else if (s.id === 'jooble') jobs.push(['jooble', async () => searchJooble(fetchFn, queries, days, joobleKey)]);
    else if (s.id === 'habr') jobs.push(['habr', async () => searchHabr(fetchFn, queries, days, { onlyRemote })]);
  });
  channels.filter((c) => c.enabled).forEach((c) => jobs.push(['tg:' + c.name, async () => { const r = await fetchChannel(fetchFn, c.name, days, queries, 4, tgAcc); status['tg:' + c.name] = { scanned: r.scanned, via: r.via }; return r.items; }]));
  // параллельно, но каналы Telegram — небольшими порциями, чтобы не получить ограничение
  const run = async ([key, fn]) => {
    try { const r = await fn(); items.push(...r); status[key] = Object.assign(status[key] || {}, { ok: true, count: r.length }); }
    catch (e) { status[key] = Object.assign(status[key] || {}, { ok: false, error: String(e && e.message || e) }); }
  };
  const net = jobs.filter((j) => !j[0].startsWith('tg:')); const tg = jobs.filter((j) => j[0].startsWith('tg:'));
  await Promise.all(net.map(run));
  for (let i = 0; i < tg.length; i += 4) await Promise.all(tg.slice(i, i + 4).map(run));
  return { items, status };
}

// Проверка канала: есть ли публичный веб-просмотр и пишут ли в него. Давно молчащий канал считается нерабочим (stale).
const STALE_DAYS = 120;
async function checkChannel(name, fetchFn, tg) {
  const n = String(name || '').replace(/^@/, '').trim();
  const viaTg = async () => { try { return await tg.check(n); } catch (e) { return { ok: false, error: String(e && e.message || e) }; } };
  try {
    const r = await fetchChannel(fetchFn || fetch, n, 14, [], 1);
    const lastAt = r.latest || null;
    const stale = lastAt ? (Date.now() - new Date(lastAt).getTime()) > STALE_DAYS * DAY : false;
    if (!r.scanned) return { ok: false, error: 'в канале нет постов' };
    if (stale) return { ok: false, stale: true, lastAt, error: 'канал давно молчит (последний пост ' + lastAt.slice(0, 10) + ')' };
    return { ok: true, scanned: r.scanned, lastAt };
  } catch (e) {
    if (e && e.noweb) {
      if (tg && tg.ready) return viaTg();
      if (e.group) return { ok: false, group: true, needsLogin: true, error: e.message };
      const pr = await probeChannel(fetchFn || fetch, n);
      if (pr.exists) return { ok: false, group: true, needsLogin: true, error: 'канал без публичной ленты: нужен вход Telegram' };
      return { ok: false, error: 'канала с таким именем нет или он удалён' };
    }
    // нет сети, таймаут, ответ 429/5xx — это не «канал мёртв»: попробуем позже, ничего не отключаем
    return { ok: false, retry: true, error: String(e && e.message || e) };
  }
}

module.exports = { searchTrudvsem, searchJooble, searchAll, checkChannel, parseTelegramHtml, tgToVacancy, fetchChannel, probeChannel, htmlToText };
